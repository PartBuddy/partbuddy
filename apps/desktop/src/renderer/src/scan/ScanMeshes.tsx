import { curvePoints, RESTORED } from '@partbuddy/geometry';
import { Html, Line } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, type RefObject } from 'react';
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Matrix4, type Group, type Mesh, type Plane, Quaternion, Vector3 } from 'three';

import { FindingNumber } from '../print/FindingNumber';
import { currentDeviation, currentRoom, shownScans, useStudio, type ScanCompared, type ScanCut, type ScanForm, type ScanInsert } from '../state/store';
import { laidOut } from './actions';
import type { ViewerColors } from '../viewer/useTokenColors';

const noRaycast = () => null;
const WHITE = new Color(1, 1, 1);
const BLACK = new Color(0, 0, 0);
const HOME = new Matrix4();
function poseOf(placed = HOME): { position: Vector3; quaternion: Quaternion } {
  const pose = { position: new Vector3(), quaternion: new Quaternion() };
  placed.decompose(pose.position, pose.quaternion, new Vector3());
  return pose;
}
/** As it stays in the completed scan. */
const GREEN = new Color(...RESTORED);

/** The camera's view as the lasso over the canvas needs it: world to -1…1. */
export const viewLink: { matrix: (() => Matrix4) | null } = { matrix: null };

/** The scan coloured by its distance to the body: one colour where it lies inside, one where it stands out, grey too far off. */
function comparedGeometry(geometry: BufferGeometry, { deviation, scale }: ScanCompared, colors: ViewerColors): BufferGeometry {
  const { off } = deviation;
  const shades = new Float32Array(off.length * 3);
  const shade = new Color();
  off.forEach((value, v) => {
    if (Number.isNaN(value)) shade.copy(colors.body);
    else shade.lerpColors(colors.paper, value < 0 ? colors.selection : colors.removed, Math.min(1, Math.abs(value) / scale));
    shade.toArray(shades, v * 3);
  });
  const coloured = new BufferGeometry().setIndex(geometry.index).setAttribute('position', geometry.getAttribute('position')).setAttribute('normal', geometry.getAttribute('normal')).setAttribute('color', new BufferAttribute(shades, 3));
  coloured.boundingSphere = geometry.boundingSphere;
  coloured.boundingBox = geometry.boundingBox;
  if (geometry.boundsTree) coloured.boundsTree = geometry.boundsTree;
  return coloured;
}

/** A cut's loops and the gaps closed in them as ends of line segments; `left`: the loops that are not taken. */
function cutLines({ axis, at, sketch, used }: ScanCut): Record<'used' | 'left' | 'gaps', [number, number, number][]> {
  const place = ([u, v]: [number, number]): [number, number, number] => (axis === 0 ? [at, u, v] : axis === 1 ? [u, at, v] : [u, v, at]);
  const lines: ReturnType<typeof cutLines> = { used: [], left: [], gaps: [] };
  sketch.loops.forEach(({ curves, gaps }, i) => {
    for (const curve of curves) {
      const points = curvePoints(curve).map(place);
      for (let k = 1; k < points.length; k += 1) lines[used[i] ? 'used' : 'left'].push(points[k - 1] ?? [0, 0, 0], points[k] ?? [0, 0, 0]);
    }
    if (used[i]) for (const { from, to } of gaps) lines.gaps.push(place(from), place(to));
  });
  return lines;
}

/** A drawer insert to be: the pockets and troughs at its upper rim, and the block round them. */
function insertLines(insert: ScanInsert): Record<'cuts' | 'block', [number, number, number][]> {
  const { corner, size, pockets, grips, height } = laidOut(insert);
  const top = insert.bottom + insert.depth;
  const lines: ReturnType<typeof insertLines> = { cuts: [], block: [] };
  for (const curve of [...pockets, ...grips].flat()) {
    const points = curvePoints(curve);
    for (let k = 1; k < points.length; k += 1) lines.cuts.push([...(points[k - 1] ?? [0, 0]), top], [...(points[k] ?? [0, 0]), top]);
  }
  const rim = ([[0, 0], [1, 0], [1, 1], [0, 1]] as const).map(([i, j]) => [corner[0] + i * size[0], corner[1] + j * size[1]] as const);
  rim.forEach((from, i) => {
    const to = rim[(i + 1) % 4] ?? from;
    for (const z of [top, top - height]) lines.block.push([...from, z], [...to, z]);
    lines.block.push([...from, top], [...from, top - height]);
  });
  return lines;
}

/** Drawn so much larger than they are, the rings stand out of the scan's noise, and the form still hides their far side. */
const CLEAR = 1.03;
/** The rings of a free form as ends of line segments. */
const ringLines = ({ form }: ScanForm): Vector3[] =>
  form.rings.flatMap(({ origin, x, y, points }) => {
    const places = points.map(([u, v]) => new Vector3(...origin).addScaledVector(new Vector3(...x), u * CLEAR).addScaledVector(new Vector3(...y), v * CLEAR));
    return places.flatMap((place, i) => [place, places[(i + 1) % places.length] ?? place]);
  });

/** The scans in the 3D view: in their own colours, or in the scan colour, so none passes for a part. */
export function ScanMeshes({ colors, planes, group, opacity }: { colors: ViewerColors; planes: Plane[]; group: RefObject<Group | null>; opacity: number }) {
  const scans = useStudio((s) => s.scans);
  const hidden = useStudio((s) => s.scanHidden);
  const picked = useStudio((s) => (s.treeSelection?.kind === 'scan' ? s.treeSelection.id : null));
  const mark = useStudio((s) => s.scanMark);
  const faces = useStudio((s) => s.scanFaces);
  const hull = useStudio((s) => s.scanHull);
  const cut = useStudio((s) => s.scanCut);
  const piece = useStudio((s) => s.scanRestore?.proposals[s.scanRestore.chosen]?.geometry);
  const form = useStudio((s) => s.scanForm);
  const rings = useMemo(() => (form ? ringLines(form) : null), [form]);
  const merge = useStudio((s) => s.scanMerge);
  const lines = useMemo(() => (cut ? cutLines(cut) : null), [cut]);
  const wall = useStudio((s) => s.scanWall);
  const insert = useStudio((s) => s.scanInsert);
  const planned = useMemo(() => (insert ? insertLines(insert) : null), [insert]);
  const compared = useStudio(currentDeviation);
  const tight = useStudio((s) => currentRoom(s)?.tight);
  const get = useThree((state) => state.get);
  useEffect(() => {
    viewLink.matrix = () => {
      const { camera } = get();
      return new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    };
    return () => {
      viewLink.matrix = null;
    };
  }, [get]);
  const shown = useMemo(() => shownScans({ scans, scanHidden: hidden }), [scans, hidden]);
  const comparedScan = shown.find((scan) => scan.id === compared?.scan)?.geometry;
  const map = useMemo(() => (compared && comparedScan ? comparedGeometry(comparedScan, compared, colors) : null), [compared, comparedScan, colors]);
  useEffect(() => () => map?.dispose(), [map]);
  return (
    <>
    {compared?.deviation.worst.map(({ at }, i) => (
      <Html key={`${String(compared.revision)}-${String(i)}`} position={at} zIndexRange={[0, 0]} style={{ pointerEvents: 'none' }}>
        <span className="absolute -translate-x-1/2 -translate-y-1/2" data-testid="scan-worst-mark">
          <FindingNumber number={i + 1} severity="warn" pin />
        </span>
      </Html>
    ))}
    {merge?.clicks?.map((at, i) => {
      // By turns on the selected scan and on the other one.
      const placed = i % 2 === 1 ? scans.find((scan) => scan.id === merge.other)?.placed : undefined;
      return (
        <Html key={i} position={placed ? new Vector3(...at).applyMatrix4(placed) : at} zIndexRange={[0, 0]} style={{ pointerEvents: 'none' }}>
          <span className="absolute -translate-x-1/2 -translate-y-1/2" data-testid="scan-pair-mark">
            <FindingNumber number={Math.floor(i / 2) + 1} severity="warn" pin />
          </span>
        </Html>
      );
    })}
    {wall ? (
      <Html position={wall.at} zIndexRange={[0, 0]} style={{ pointerEvents: 'none' }}>
        <span className="absolute -translate-x-1/2 -translate-y-1/2" data-testid="scan-wall-mark">
          <FindingNumber number={1} severity="warn" pin />
        </span>
      </Html>
    ) : null}
    {mark?.parts.map(({ scan, geometry }) => (
      <mesh key={scan} geometry={geometry} raycast={noRaycast} name="scan-mark" {...poseOf(scans.find(({ id }) => id === scan)?.aside)}>
        <meshBasicMaterial color={colors.removed} side={DoubleSide} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} clippingPlanes={planes} clipIntersection />
      </mesh>
    ))}
    {lines
      ? ([[lines.used, colors.selection, 2.5], [lines.left, colors.scan, 1.5], [lines.gaps, colors.overhangBorderline, 4]] as const).map(([points, color, width], i) =>
          points.length > 0 ? <Line key={i} points={points} segments color={color} lineWidth={width} depthTest={false} renderOrder={3 + i} raycast={noRaycast} /> : null,
        )
      : null}
    {planned ? ([[planned.block, colors.scan, 1.5], [planned.cuts, colors.selection, 2.5]] as const).map(([points, color, width], i) => <Line key={`insert-${String(i)}`} points={points} segments color={color} lineWidth={width} depthTest={false} renderOrder={3 + i} raycast={noRaycast} />) : null}
    {tight ? (
      <mesh geometry={tight} raycast={noRaycast} name="scan-tight">
        <meshBasicMaterial color={colors.removed} side={DoubleSide} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} clippingPlanes={planes} clipIntersection />
      </mesh>
    ) : null}
    {hull
      ? ([[hull.near, colors.selection], [hull.filled, colors.overhangBorderline]] as const).map(([geometry, color], i) =>
          geometry ? (
            <mesh key={i} geometry={geometry} raycast={noRaycast} name="scan-hull">
              <meshBasicMaterial color={color} transparent opacity={i === 0 ? 0.3 : 0.6} side={DoubleSide} depthWrite={false} clippingPlanes={planes} clipIntersection />
            </mesh>
          ) : null,
        )
      : null}
    {form && rings ? (
      <>
        <mesh geometry={form.geometry} raycast={noRaycast} name="scan-form">
          <meshBasicMaterial color={colors.selection} transparent opacity={0.45} side={DoubleSide} depthWrite={false} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} clippingPlanes={planes} clipIntersection />
        </mesh>
        <Line points={rings} segments color={colors.selection} lineWidth={2} raycast={noRaycast} />
      </>
    ) : null}
    {piece ? (
      <mesh geometry={piece} raycast={noRaycast} name="scan-piece">
        <meshStandardMaterial color={GREEN} flatShading roughness={0.9} metalness={0} clippingPlanes={planes} clipIntersection />
      </mesh>
    ) : null}
    {faces.map(({ geometry }, i) => (
      <mesh key={i} geometry={geometry} raycast={noRaycast} name="scan-face">
        <meshBasicMaterial color={colors.selection} transparent opacity={0.6} side={DoubleSide} depthWrite={false} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} clippingPlanes={planes} clipIntersection />
      </mesh>
    ))}
    <group ref={group} name="scans">
      {shown.map(({ id, geometry: own, placed, aside, putBack }) => {
        const mapped = map !== null && id === compared?.scan;
        const geometry = mapped ? map : own;
        // The one that is laid on the other is told apart by its colour.
        const coloured = geometry.hasAttribute('color') && !placed;
        return (
          <mesh key={id} geometry={geometry} userData={{ scan: id }} {...poseOf(placed ?? aside)}>
            {/* Both sides: a scan is open, and its inside shows through its holes. */}
            <meshStandardMaterial
              key={`${String(planes.length)}-${String(coloured)}-${String(opacity < 1)}`}
              vertexColors={coloured}
              color={coloured ? WHITE : placed ? colors.selection : colors.scan}
              emissive={id === picked && !mapped ? colors.selection : BLACK}
              // Less over the dark green of what was put back, which it would turn blue.
              emissiveIntensity={id === picked && !mapped ? (putBack.length > 0 ? 0.08 : 0.25) : 0}
              roughness={0.9}
              metalness={0}
              side={DoubleSide}
              transparent={opacity < 1}
              opacity={opacity}
              depthWrite={opacity === 1}
              clippingPlanes={planes}
              clipIntersection
            />
          </mesh>
        );
      })}
    </group>
    </>
  );
}

/** The meshes drawn under `group`, for raycasts. */
export const scanMeshes = (group: RefObject<Group | null>): Mesh[] => (group.current?.children ?? []) as Mesh[];
