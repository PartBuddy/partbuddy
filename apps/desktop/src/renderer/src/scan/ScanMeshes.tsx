import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, type RefObject } from 'react';
import { Color, DoubleSide, Matrix4, type Group, type Mesh, type Plane } from 'three';

import { currentRoom, shownScans, useStudio } from '../state/store';
import type { ViewerColors } from '../viewer/useTokenColors';

const noRaycast = () => null;
const WHITE = new Color(1, 1, 1);
const BLACK = new Color(0, 0, 0);

/** The camera's view as the lasso over the canvas needs it: world to -1…1. */
export const viewLink: { matrix: (() => Matrix4) | null } = { matrix: null };

/** The scans in the 3D view: in their own colours, or in the scan colour, so none passes for a part. */
export function ScanMeshes({ colors, planes, group, opacity }: { colors: ViewerColors; planes: Plane[]; group: RefObject<Group | null>; opacity: number }) {
  const scans = useStudio((s) => s.scans);
  const hidden = useStudio((s) => s.scanHidden);
  const picked = useStudio((s) => (s.treeSelection?.kind === 'scan' ? s.treeSelection.id : null));
  const mark = useStudio((s) => s.scanMark);
  const faces = useStudio((s) => s.scanFaces);
  const hull = useStudio((s) => s.scanHull);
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
  return (
    <>
    {mark ? (
      <mesh geometry={mark.geometry} raycast={noRaycast} name="scan-mark">
        <meshBasicMaterial color={colors.removed} side={DoubleSide} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} clippingPlanes={planes} clipIntersection />
      </mesh>
    ) : null}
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
    {faces.map(({ geometry }, i) => (
      <mesh key={i} geometry={geometry} raycast={noRaycast} name="scan-face">
        <meshBasicMaterial color={colors.selection} transparent opacity={0.6} side={DoubleSide} depthWrite={false} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} clippingPlanes={planes} clipIntersection />
      </mesh>
    ))}
    <group ref={group} name="scans">
      {shown.map(({ id, geometry }) => {
        const coloured = geometry.hasAttribute('color');
        return (
          <mesh key={id} geometry={geometry} userData={{ scan: id }}>
            {/* Both sides: a scan is open, and its inside shows through its holes. */}
            <meshStandardMaterial
              key={`${String(planes.length)}-${String(coloured)}-${String(opacity < 1)}`}
              vertexColors={coloured}
              color={coloured ? WHITE : colors.scan}
              emissive={id === picked ? colors.selection : BLACK}
              emissiveIntensity={id === picked ? 0.25 : 0}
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
