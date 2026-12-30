import { useMemo, type RefObject } from 'react';
import { Color, DoubleSide, type Group, type Mesh, type Plane } from 'three';

import { shownScans, useStudio } from '../state/store';
import type { ViewerColors } from '../viewer/useTokenColors';

const WHITE = new Color(1, 1, 1);
const BLACK = new Color(0, 0, 0);

/** The scans in the 3D view: in their own colours, or in the scan colour, so none passes for a part. */
export function ScanMeshes({ colors, planes, group, opacity }: { colors: ViewerColors; planes: Plane[]; group: RefObject<Group | null>; opacity: number }) {
  const scans = useStudio((s) => s.scans);
  const hidden = useStudio((s) => s.scanHidden);
  const picked = useStudio((s) => (s.treeSelection?.kind === 'scan' ? s.treeSelection.id : null));
  const shown = useMemo(() => shownScans({ scans, scanHidden: hidden }), [scans, hidden]);
  return (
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
  );
}

/** The meshes drawn under `group`, for raycasts. */
export const scanMeshes = (group: RefObject<Group | null>): Mesh[] => (group.current?.children ?? []) as Mesh[];
