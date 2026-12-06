import { PivotControls } from '@react-three/drei';
import { useMemo, useRef, useState } from 'react';
import { Quaternion, Vector3, type Box3, type Color } from 'three';

import { useStudio, type BodyModel, type Section } from '../state/store';
import { bodiesBox, handlePoint, sectionPlane, sectionSpan } from './section';

const Z = new Vector3(0, 0, 1);
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/**
 * One plane's handle (UI 2027 B10b): drei's PivotControls with its arrow along the plane's normal only, at `point` on
 * the plane; pulling it moves the cut there at once. While pulled the handle stays where the pull began (it carries its
 * own offset), and starts afresh when let go.
 */
function PlaneHandle({ section, box, point, color, onMove }: { section: Section; box: Box3; point: Vector3; color: string; onMove: (position: number) => void }) {
  const { axis, min, max } = sectionSpan(section, box);
  const at = min + clamp01(section.position) * (max - min);
  const start = useRef<{ at: number } | null>(null);
  const [held, setHeld] = useState<Vector3 | null>(null);
  const [serial, setSerial] = useState(0);
  const position = held ?? point;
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
          start.current = { at };
          setHeld(point.clone());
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

/** The handles of every open section plane, each in the corner the other planes cut away (W6). */
export function SectionHandle({ bodies, color }: { bodies: BodyModel[]; color: Color }) {
  const section = useStudio((s) => s.section);
  const extra = useStudio((s) => s.extraSections);
  const box = useMemo(() => bodiesBox(bodies), [bodies]);
  const points = useMemo(() => {
    const planes = [section, ...extra].flatMap((entry) => sectionPlane(entry, box) ?? []);
    return planes.map((plane, i) => handlePoint(plane, planes.filter((_, j) => j !== i), box));
  }, [section, extra, box]);
  if (!section || box.isEmpty()) return null;
  const hex = `#${color.getHexString()}`;
  return (
    <>
      <PlaneHandle
        section={section}
        box={box}
        point={points[0] ?? box.getCenter(new Vector3())}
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
          point={points[i + 1] ?? box.getCenter(new Vector3())}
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
