import { Billboard, calculateScaleFactor, Html, PivotControls } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { IconPointFilled, IconX } from '@tabler/icons-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { MeshBVH } from 'three-mesh-bvh';
import { DoubleSide, Matrix4, Mesh, Quaternion, Vector3, type Box3, type Group, type Intersection, type Plane, type Raycaster } from 'three';

import { useStudio, type BodyModel, type Section } from '../state/store';
import { arrowSeen, BADGE_CLEAR, badgeOffset, bodiesBox, handlePoint, keeps, leaveSection, middleLines, ScreenEdges, sectionPlane, sectionSpan, segmentDistance, type ScreenLine } from './section';
import { sectionSegments } from './sectionCap';
import type { ViewerColors } from './useTokenColors';

const Z = new Vector3(0, 0, 1);
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const noRaycast = () => null;
/** The foot's hits a hair nearer than they are: seen along the normal it lies where drei's arrow begins, and wins the press. */
function footRaycast(this: Mesh, raycaster: Raycaster, hits: Intersection[]) {
  const from = hits.length;
  Mesh.prototype.raycast.call(this, raycaster, hits);
  for (const hit of hits.slice(from)) hit.distance *= 0.9999;
}
const at = new Vector3();
const eye = new Vector3();
const tip = new Vector3();
const out = new Vector3();
const mark = new Vector3();
const step = new Vector3();
/** Seen this near edge-on (|normal · eye|, ~6°) a plane is a line on screen, its trace through the bodies (B10 trace). */
const EDGE_ON = 0.1;
/** The arrow's length on screen (px). */
const ARROW_PX = 70;
/** How far (px) the number's centre stands off the foot's outer ring: half the 20 px number and a 5 px gap (B10 edge). */
const BADGE_PX = 9.5 + 5;
const pv = new Matrix4();
const probe = new Vector3();
/** How far (px) around a spot the drawn edges are looked for: a little over the room a number keeps. */
const EDGE_REACH = 16;
/** The arrow's width (px; drei's 4 read thin before the blue plane in the dark, B10 review) and its foot's radius. */
const LINE_PX = 5;
const FOOT_PX = 9;
/** The dark ring round the arrow (px), as round the foot (B10 edge), a hair thinner: the foot's 1.5 made the tips blotchy. */
const RING_PX = 1;

/** The arrow's dark ring (B10 edge): drei's shaft (0 to 0.8) and cone (0.8 to 1, `lineWidth` × 1.6 px wide) a ring wider. */
function ArrowRing({ width, color }: { width: number; color: ViewerColors['edge'] }) {
  const cone = (width * 1.6) / ARROW_PX;
  const slope = cone / 0.2;
  const back = RING_PX / ARROW_PX;
  const length = 0.2 + back + back * (Math.hypot(1, slope) / slope);
  return (
    <group rotation={[Math.PI / 2, 0, 0]}>
      <mesh renderOrder={496} raycast={noRaycast} position={[0, 0.4, 0]}>
        <cylinderGeometry args={[(width / 2 + RING_PX) / ARROW_PX, (width / 2 + RING_PX) / ARROW_PX, 0.8, 12]} />
        <meshBasicMaterial color={color} depthTest={false} />
      </mesh>
      <mesh renderOrder={496} raycast={noRaycast} position={[0, 0.8 - back + length / 2, 0]}>
        <coneGeometry args={[length * slope, length, 24]} />
        <meshBasicMaterial color={color} depthTest={false} />
      </mesh>
    </group>
  );
}
/** drei's hit cylinder round the arrow (radius, in arrow lengths), and ours a hair wider and longer, so a ray meets ours first. */
// Measured on the lit arrow (wider): else the lit arrow outgrows ours and the hover flickers.
const HIT = (((LINE_PX + 2) * 1.6 * 1.4) / ARROW_PX) * 1.15;

/**
 * One plane's handle (UI 2027 B10b): drei's PivotControls with its arrow along the plane's normal only, at `point` on
 * the plane; pulling it moves the cut there at once. While pulled the handle stays where the pull began (it
 * carries its own offset), and starts afresh when let go. The arrow points to the side the cut keeps, the way one looks
 * at the section (as a drawing's section arrows): away from the other planes' handles, which stand in its cut-away
 * side. With several planes `label` stands beside the foot, across the arrow on screen: the number of its row in the
 * section panel (W6b, B10 numbers). Its foot is a disc at the plane, round on screen from any side (B10 fidelity, B10 edge): it anchors the arrow on the plane, and seen along the
 * normal, where the arrow would shrink to a stub, it is a round grip of its own marked with a dot or a cross (B10 direction). Over the arrow or the foot, plane, handle and
 * panel row light up together (`sectionHover`).
 */
function PlaneHandle({ section, index, box, point, planes, colors, label, points, edges, onMove }: { section: Section; index: number; box: Box3; point: Vector3; planes: readonly Plane[]; colors: ViewerColors; label: number | null; points: readonly Vector3[]; edges: { segments: Float32Array; screen: ScreenEdges }; onMove: (position: number) => void }) {
  const { axis, min, max } = sectionSpan(section, box);
  const position_ = min + clamp01(section.position) * (max - min);
  const start = useRef<{ at: number } | null>(null);
  const [held, setHeld] = useState<Vector3 | null>(null);
  const [serial, setSerial] = useState(0);
  // Seen (almost) along the normal the foot shows the arrow's direction instead of the stub (B10 direction).
  const [seen, setSeen] = useState<'toward' | 'away' | null>(null);
  const lit = useStudio((s) => s.sectionHover === index);
  // The camera controls, read when pressed: they rest while the foot is pulled, as drei's arrow does.
  const three = useThree((s) => s.get);
  const rest = (enabled: boolean) => {
    const controls = three().controls as { enabled: boolean } | null;
    if (controls) controls.enabled = enabled;
  };
  const size = useThree((s) => s.size);
  const pull = useRef<{ x: number; y: number; at: number; normal: Vector3; perPx: number } | null>(null);
  useEffect(
    () => () => {
      leaveSection(index);
    },
    [index],
  );
  const position = held ?? point;
  // The kept side, as the clipping plane's normal (sectionPlane): along the axis only when flipped.
  const sign = section.flip ? 1 : -1;
  const arrow = axis.clone().multiplyScalar(sign);
  const quaternion = new Quaternion().setFromUnitVectors(Z, arrow);
  const gizmo = useRef<Group>(null);
  const tag = useRef<HTMLSpanElement>(null);
  // Larger as the only grip along the normal, so its symbol reads; larger again when lit.
  const footScale = (seen ? 1.3 : 1) * (lit ? 1.3 : 1);
  // Aside means away from the middle of the bodies, where the other handles stand (in the plane's own frame).
  const away = point.clone().sub(box.getCenter(new Vector3())).applyQuaternion(quaternion.clone().invert()).setZ(0);
  if (away.lengthSq() < 1e-9) away.set(1, 0, 0);
  away.normalize();
  useFrame(({ camera, size: view, invalidate }) => {
    const own = gizmo.current;
    if (!own?.parent) return;
    // One unit of the foot, the hit cylinder and the number is the arrow's length, as PivotControls scales its arrow.
    // The camera's inverse is the renderer's to refresh, after this: read as it stands it is a frame behind the turn.
    camera.updateMatrixWorld();
    const unit = calculateScaleFactor(own.parent.getWorldPosition(at), ARROW_PX, camera, view);
    if (Math.abs(own.scale.x - unit) > 1e-6 * Math.max(1, unit)) {
      own.scale.setScalar(unit);
      invalidate();
    }
    eye.subVectors(camera.position, at).normalize();
    const now = arrowSeen(arrow, eye);
    if (now !== seen) setSeen(now);
    // The number sits on the foot's rim, across the arrow on screen and on the side away from the other feet, wherever
    // one looks (B10 numbers): past the tip it hid the grip and read as what the arrow pointed at.
    const label = tag.current;
    if (!label) return;
    own.updateWorldMatrix(true, false);
    out.copy(at).project(camera);
    const foot = { x: ((out.x + 1) * view.width) / 2, y: ((1 - out.y) * view.height) / 2 };
    const px = (v: Vector3) => {
      v.project(camera);
      return { x: ((v.x + 1) * view.width) / 2 - foot.x, y: ((1 - v.y) * view.height) / 2 - foot.y };
    };
    // Off the planes seen edge-on, its own included: across the arrow is then along the plane's trace (B10 trace).
    const lines: ScreenLine[] = [];
    for (const plane of planes) {
      if (Math.abs(plane.normal.dot(eye)) > EDGE_ON) continue;
      step.crossVectors(plane.normal, eye).multiplyScalar(unit).add(plane.projectPoint(at, mark));
      const from = px(mark);
      const to = px(step);
      lines.push({ at: from, along: { x: to.x - from.x, y: to.y - from.y } });
    }
    // Seen along the normal, off the lines to the other feet that run through the bodies' middle (parallel planes from above).
    // The others' feet, projected here with this frame's camera: their own handles may not have run yet.
    // With their arrows, which a number keeps off as well (B10 free space).
    const arrows: { x: number; y: number; tx: number; ty: number }[] = [];
    const others = points.flatMap((p, other) => {
      const normal = planes[other]?.normal;
      if (other === index || !normal) return [];
      const reach = calculateScaleFactor(p, ARROW_PX, camera, view);
      out.copy(p).project(camera);
      const there = { x: ((out.x + 1) * view.width) / 2, y: ((1 - out.y) * view.height) / 2 };
      out.copy(p).addScaledVector(normal, reach).project(camera);
      arrows.push({ ...there, tx: ((out.x + 1) * view.width) / 2, ty: ((1 - out.y) * view.height) / 2 });
      return [there];
    });
    if (now) lines.push(...middleLines(others.map((there) => ({ x: there.x - foot.x, y: there.y - foot.y })), px(box.getCenter(mark))));
    // Pushed off by the others' feet, the nearer the harder; the way out of the bodies breaks a tie.
    const way = px(own.localToWorld(eye.copy(away)));
    const side = Math.hypot(way.x, way.y) || 1;
    const aside = { x: (way.x / side) * 1e-4, y: (way.y / side) * 1e-4 };
    for (const there of others) {
      const [dx, dy] = [foot.x - there.x, foot.y - there.y];
      const d2 = dx * dx + dy * dy;
      if (d2 > 1e-6) [aside.x, aside.y] = [aside.x + dx / d2, aside.y + dy / d2];
    }
    // Off the drawn edges and cut outlines too (B10 free space): measured from the foot, in the same pixels.
    edges.screen.update(edges.segments, pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements, view.width, view.height);
    const offset = badgeOffset(now ? { x: 0, y: 0 } : px(own.localToWorld(tip.set(0, 0, 1))), aside, (FOOT_PX + 3.5) * footScale + BADGE_PX, lines, (x, y) => {
        const [sx, sy] = [foot.x + x, foot.y + y];
        // Nearer its own foot than any other, so the number belongs to one handle (B10 free space).
        const mine = Math.hypot(x, y);
        const nearest = Math.min(Infinity, ...others.map((there) => Math.hypot(sx - there.x, sy - there.y)));
        const room = nearest - 1.3 * mine + BADGE_CLEAR;
        return Math.min(room, ...arrows.map((a) => segmentDistance(sx, sy, a.x, a.y, a.tx, a.ty)), edges.screen.distance(sx, sy, EDGE_REACH));
      });
    const transform = `translate(${offset.x.toFixed(1)}px, ${offset.y.toFixed(1)}px)`;
    if (label.style.transform !== transform) label.style.transform = transform;
  });
  if (max <= min) return null;
  const color = `#${colors.sectionPlane.getHexString()}`;
  const endPull = (event: ThreeEvent<PointerEvent>) => {
    if (!pull.current) return;
    event.stopPropagation();
    pull.current = null;
    (event.target as unknown as Element).releasePointerCapture(event.pointerId);
    rest(true);
  };
  return (
    <group position={position} quaternion={quaternion}>
      <PivotControls
        key={serial}
        // The same size on screen at any zoom (pixels), as the move handle.
        scale={ARROW_PX}
        fixed
        // Lit (B10 fidelity) it grows rather than paling, as drei's hover colour did.
        lineWidth={lit ? LINE_PX + 2 : LINE_PX}
        depthTest={false}
        activeAxes={[false, false, true]}
        disableRotations
        disableSliders
        disableScaling
        disableAxes={seen !== null}
        axisColors={[color, color, color]}
        hoveredColor={color}
        onDragStart={() => {
          useStudio.setState({ handleDown: true });
          start.current = { at: position_ };
          setHeld(point.clone());
        }}
        onDrag={(local) => {
          // The arrow is the group's Z: its pull along Z is the distance along the plane's normal.
          const from = start.current;
          if (from) onMove(clamp01((from.at + sign * local.elements[14] - min) / (max - min)));
        }}
        onDragEnd={() => {
          start.current = null;
          setHeld(null);
          setSerial((n) => n + 1);
        }}
      >
        {/* A child of the controls: it goes along while the arrow is pulled. */}
        <group
          ref={gizmo}
          onPointerOver={() => {
            useStudio.setState({ sectionHover: index });
          }}
          onPointerOut={() => {
            leaveSection(index);
          }}
        >
          {seen === null ? (
            <>
              <mesh visible={false} position={[0, 0, 0.5]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[HIT, HIT, 1.1, 8]} />
              </mesh>
              <ArrowRing width={lit ? LINE_PX + 2 : LINE_PX} color={colors.edge} />
            </>
          ) : null}
          {/* Round on screen from any side, as Onshape's and Fusion's: seen edge-on a disc in the plane was a stroke, and
              foot and arrow read as a dimension line (B10 edge). */}
          <Billboard>
            <mesh
              renderOrder={499}
              raycast={footRaycast}
              scale={footScale}
              onPointerDown={(event) => {
                event.stopPropagation();
                (event.target as unknown as Element).setPointerCapture(event.pointerId);
                rest(false);
                useStudio.setState({ handleDown: true });
                // The kept side's normal in the camera's frame: x right, y up, z toward the eye.
                const normal = axis.clone().multiplyScalar(sign).transformDirection(event.camera.matrixWorldInverse);
                pull.current = { x: event.clientX, y: event.clientY, at: position_, normal, perPx: calculateScaleFactor(event.point, 1, event.camera, size) };
              }}
              onPointerMove={(event) => {
                const from = pull.current;
                if (!from) return;
                event.stopPropagation();
                const [dx, dy] = [event.clientX - from.x, event.clientY - from.y];
                // Along the arrow on screen; seen (almost) along the normal, up on screen pulls the cut toward the eye.
                const flat = from.normal.x ** 2 + from.normal.y ** 2;
                const px = flat > 0.12 ? (dx * from.normal.x - dy * from.normal.y) / flat : -dy * (Math.sign(from.normal.z) || 1);
                onMove(clamp01((from.at + sign * px * from.perPx - min) / (max - min)));
              }}
              onPointerUp={endPull}
              onPointerCancel={endPull}
            >
              <circleGeometry args={[FOOT_PX / ARROW_PX, 24]} />
              {/* Transparent at full opacity: drawn after the plane mark, whose frame ran through the foot seen edge-on (B10 trace). */}
              <meshBasicMaterial color={color} side={DoubleSide} depthTest={false} transparent />
            </mesh>
            {/* Set off whatever lies behind in white, light or dark: a dark rim vanished on the dark background (B10). */}
            <mesh renderOrder={498} scale={footScale} raycast={noRaycast}>
              <circleGeometry args={[(FOOT_PX + 2) / ARROW_PX, 24]} />
              <meshBasicMaterial color={colors.onAccent} side={DoubleSide} depthTest={false} transparent />
            </mesh>
            {/* And that rim off a light part, light or dark, as the arrow's ring does: in the part edges' near black (B10 numbers). */}
            <mesh renderOrder={497} scale={footScale} raycast={noRaycast}>
              <circleGeometry args={[(FOOT_PX + 3.5) / ARROW_PX, 24]} />
              <meshBasicMaterial color={colors.edge} side={DoubleSide} depthTest={false} transparent />
            </mesh>
          </Billboard>
          <Html center zIndexRange={[0, 0]} style={{ pointerEvents: 'none' }}>
            <span aria-hidden className="flex text-on-accent" data-testid="section-handle" data-direction={seen ?? undefined}>
              {/* The vector's end, as a drawing marks one seen head-on: a dot coming toward the eye, a cross going away. The
                  white rim is the circle; the symbols fill the disc so they read at 100 % (dot and cross 12 px; B10 numbers, B10 edge). */}
              {seen === 'toward' ? <IconPointFilled className="size-control-md" /> : seen === 'away' ? <IconX className="size-control-sm" stroke={3} /> : null}
            </span>
          </Html>
          {label !== null ? (
            <Html center zIndexRange={[0, 0]} style={{ pointerEvents: 'none' }}>
              <span ref={tag} aria-hidden className="flex" data-testid="section-handle-label">
                <PlaneNumber n={label} pin lit={lit} />
              </span>
            </Html>
          ) : null}
        </group>
      </PivotControls>
    </group>
  );
}

/**
 * The number of a section plane (W6b): at its handle in the view (`pin`, larger, its border a halo that breaks the edges
 * beneath; lighter than the foot, which is the grip: B10 edge) and before its row in the section panel, filled in the
 * plane's blue, so handle and row are found together.
 */
export function PlaneNumber({ n, pin = false, lit = false }: { n: number; pin?: boolean; lit?: boolean }) {
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-on-accent tabular-nums ${pin ? 'size-[19px] border-[1.5px] border-on-accent text-xs transition-transform' : 'size-icon text-xs'} ${lit ? 'scale-110 outline-2 outline-accent' : ''}`}
      style={{ background: 'var(--cs-viewer-section-plane)' }}
    >
      {n}
    </span>
  );
}

/** The handles of every open section plane, each in the corner the other planes cut away (W6). */
export function SectionHandle({ bodies, colors }: { bodies: BodyModel[]; colors: ViewerColors }) {
  const section = useStudio((s) => s.section);
  const extra = useStudio((s) => s.extraSections);
  const box = useMemo(() => bodiesBox(bodies), [bodies]);
  const { planes, points } = useMemo(() => {
    const all = [section, ...extra].flatMap((entry) => sectionPlane(entry, box) ?? []);
    return { planes: all, points: all.map((_, i) => handlePoint(all, i, box)) };
  }, [section, extra, box]);
  // What a number keeps off (B10 free space): the bodies' edges where the cut leaves them, and the cut outlines.
  const edges = useMemo(() => {
    const all: number[] = [];
    for (const { model } of bodies) {
      const s = model.edgeSegments;
      for (let i = 0; i + 5 < s.length; i += 6) {
        const mid = probe.set(((s[i] ?? 0) + (s[i + 3] ?? 0)) / 2, ((s[i + 1] ?? 0) + (s[i + 4] ?? 0)) / 2, ((s[i + 2] ?? 0) + (s[i + 5] ?? 0)) / 2);
        if (keeps(planes, mid)) for (let j = 0; j < 6; j++) all.push(s[i + j] ?? 0);
      }
      const bvh = model.geometry.boundsTree as unknown as MeshBVH | undefined;
      if (bvh) for (const plane of planes) all.push(...sectionSegments(bvh, plane));
    }
    return { segments: Float32Array.from(all), screen: new ScreenEdges() };
  }, [bodies, planes]);
  if (!section || box.isEmpty()) return null;
  return (
    <>
      <PlaneHandle
        section={section}
        index={0}
        box={box}
        point={points[0] ?? box.getCenter(new Vector3())}
        planes={planes}
        colors={colors}
        label={extra.length > 0 ? 1 : null}
        points={points}
        edges={edges}
        onMove={(position) => {
          const current = useStudio.getState().section;
          if (current) useStudio.getState().setSection({ ...current, position });
        }}
      />
      {extra.map((entry, i) => (
        <PlaneHandle
          key={String(i)}
          section={entry}
          index={i + 1}
          box={box}
          point={points[i + 1] ?? box.getCenter(new Vector3())}
          planes={planes}
          colors={colors}
          label={i + 2}
          points={points}
          edges={edges}
          onMove={(position) => {
            const list = useStudio.getState().extraSections;
            useStudio.getState().setExtraSections(list.map((other, j) => (j === i ? { ...other, position } : other)));
          }}
        />
      ))}
    </>
  );
}
