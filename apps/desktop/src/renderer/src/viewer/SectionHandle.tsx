import { PivotControls } from '@react-three/drei';
import { useMemo, useRef, useState } from 'react';
import { Quaternion, Vector3, type Box3, type Color } from 'three';

import { useStudio, type BodyModel, type Section } from '../state/store';
import { bodiesBox, sectionSpan } from './section';

const Z = new Vector3(0, 0, 1);
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/**
 * One plane's handle (UI 2027 B10b): drei's PivotControls with its arrow along the plane's normal only, at the middle
 * of the bodies on the plane; pulling it moves the cut there at once. While pulled the handle stays where the pull
 * began (it carries its own offset), and starts afresh when let go.
 */
function PlaneHandle({ section, box, color, onMove }: { section: Section; box: Box3; color: string; onMove: (position: number) => void }) {
  const { axis, min, max } = sectionSpan(section, box);
  const at = min + clamp01(section.position) * (max - min);
  const start = useRef<{ center: Vector3; at: number } | null>(null);
  const [held, setHeld] = useState<Vector3 | null>(null);
  const [serial, setSerial] = useState(0);
  const centre = box.getCenter(new Vector3());
  const onPlane = centre.addScaledVector(axis, at - axis.dot(centre));
  const position = held ?? onPlane;
  const quaternion = new Quaternion().setFromUnitVectors(Z, axis);
  if (max <= min) return null;
  return (
    <group position={position} quaternion={quaternion}>
      <PivotControls
        key={serial}
        // The same size on screen at any zoom (pixels), as the move handle.
        scale={70}
        fixed
        depthTest={false}
        activeAxes={[false, false, true]}
        disableRotations
        disableSliders
        disableScaling
        axisColors={[color, color, color]}
        onDragStart={() => {
          useStudio.setState({ handleDown: true });
          start.current = { center: onPlane.clone(), at };
          setHeld(onPlane.clone());
        }}
        onDrag={(local) => {
          // The arrow is the group's Z: its pull along Z is the distance along the plane's normal.
          const from = start.current;
          if (from) onMove(clamp01((from.at + local.elements[14] - min) / (max - min)));
        }}
        onDragEnd={() => {
          start.current = null;
          setHeld(null);
          setSerial((n) => n + 1);
        }}
      />
    </group>
  );
}

/** The handles of every open section plane. */
export function SectionHandle({ bodies, color }: { bodies: BodyModel[]; color: Color }) {
  const section = useStudio((s) => s.section);
  const extra = useStudio((s) => s.extraSections);
  const box = useMemo(() => bodiesBox(bodies), [bodies]);
  if (!section || box.isEmpty()) return null;
  const hex = `#${color.getHexString()}`;
  return (
    <>
      <PlaneHandle
        section={section}
        box={box}
        color={hex}
        onMove={(position) => {
          const current = useStudio.getState().section;
          if (current) useStudio.getState().setSection({ ...current, position });
        }}
      />
      {extra.map((entry, i) => (
        <PlaneHandle
          key={String(i)}
          section={entry}
          box={box}
          color={hex}
          onMove={(position) => {
            const list = useStudio.getState().extraSections;
            useStudio.getState().setExtraSections(list.map((other, j) => (j === i ? { ...other, position } : other)));
          }}
        />
      ))}
    </>
  );
}
