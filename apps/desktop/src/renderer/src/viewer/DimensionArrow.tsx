import { Html } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { IconArrowsHorizontal } from '@tabler/icons-react';
import { useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Vector3, type OrthographicCamera } from 'three';

import { useStudio, type DraggedDimension } from '../state/store';
import { buttonVariants } from '../ui/Button';
import { acrossView, draggedValue, gripShift } from './dimensionOf';
import { selectionBarRect } from './ViewportMenu';

/** Measured over this many mm along the arrow, so a short step on screen keeps its precision. */
const REACH_MM = 10;

/**
 * The drag arrow of the dimension field (dimension round, step 4): pulled along its line it sets
 * the field's value in whole mm (tenths with Alt), and when let go PartBuddy applies the value as
 * soon as SolidCraft has tried it. Pointer only: the field's arrow keys do the same by keyboard.
 */
export function DimensionArrow() {
  const { t } = useTranslation();
  const handle = useStudio((s) => s.dimensionHandle);
  return handle ? <DragArrow handle={handle} label={t('hud.dragArrow')} testId="dimension-arrow" /> : null;
}

/** The arrows of a picked logo (across, up, depth) or of an open block (across, up); each moves it along its own line. */
export function LogoArrows() {
  const { t } = useTranslation();
  const handles = useStudio((s) => s.logoHandles);
  return (
    <>
      {handles.map((handle, i) => (
        <DragArrow key={i} handle={handle} label={handle.label ?? t(['logoMove.dragAcross', 'logoMove.dragUp', handle.raised ? 'logoMove.dragHeight' : 'logoMove.dragDepth'][i] ?? '')} testId={handle.testId ?? ['logo-arrow-x', 'logo-arrow-y', 'logo-arrow-depth'][i] ?? 'logo-arrow'} />
      ))}
    </>
  );
}

function DragArrow({ handle, label, testId }: { handle: DraggedDimension; label: string; testId: string }) {
  const { camera, size, gl, invalidate } = useThree();
  // The view draws on demand: an arrow that comes after the pick's frames (a logo's, once its read is back) needs one to
  // turn to its line and stand at its place. Html mounts its content a moment later, so the icon's ref asks for it too.
  useEffect(() => {
    invalidate();
  }, [handle, invalidate]);
  const icon = useRef<HTMLDivElement | null>(null);
  const iconRef = useCallback(
    (node: HTMLDivElement | null) => {
      icon.current = node;
      if (node) invalidate();
    },
    [invalidate],
  );
  const grip = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; step: { x: number; y: number }; base: number; value: number | null } | null>(null);

  // From the arrow's foot to the eye.
  const eye = () => ((camera as OrthographicCamera).isOrthographicCamera ? camera.getWorldDirection(new Vector3()).negate() : camera.position.clone().sub(new Vector3(...handle.origin)).normalize());
  // Where 1 mm along the arrow lands on screen, from its foot; a cylinder's arrow runs across it.
  const step = () => {
    const to = eye();
    const direction = handle.axis ? acrossView(handle.direction, handle.axis, [to.x, to.y, to.z], [camera.up.x, camera.up.y, camera.up.z]) : handle.direction;
    const foot = new Vector3(...handle.origin).project(camera);
    const tip = new Vector3(...handle.origin).addScaledVector(new Vector3(...direction), REACH_MM).project(camera);
    return { x: ((tip.x - foot.x) / 2) * size.width / REACH_MM, y: ((foot.y - tip.y) / 2) * size.height / REACH_MM };
  };

  useFrame(() => {
    if (!icon.current) return;
    const s = step();
    icon.current.style.transform = `rotate(${Math.atan2(s.y, s.x)}rad)`;
    if (!grip.current || !handle.outline) return;
    // Beside a small face instead of on it, so a picked hole stays visible.
    const point = new Vector3();
    const toPx = (p: readonly number[]) => {
      point.set(p[0] ?? 0, p[1] ?? 0, p[2] ?? 0).project(camera);
      return { x: ((point.x + 1) / 2) * size.width, y: ((1 - point.y) / 2) * size.height };
    };
    const bar = selectionBarRect(gl.domElement);
    // A hole's wall is seen from inside: its own radial points away from the eye.
    const hole = eye().dot(new Vector3(...handle.direction)) < 0;
    const shift = gripShift(toPx(handle.origin), s, handle.outline.map(toPx), grip.current.offsetWidth, { view: size, avoid: bar ? [bar] : [], hole });
    grip.current.style.transform = `translate(${shift.x}px, ${shift.y}px)`;
  });

  return (
    <Html position={handle.origin} center zIndexRange={[20, 15]}>
      <div
        ref={grip}
        aria-hidden
        title={label}
        data-testid={testId}
        // White rim and a ring in the part edges' colour, as the section planes' foot (B10 edge): set off a picked blue face.
        className={`flex size-control-sm cursor-grab touch-none items-center justify-center rounded-full shadow-2 ring-[1.5px] ring-(--cs-viewer-edge) ring-offset-2 ring-offset-on-accent active:cursor-grabbing ${buttonVariants.primary}`}
        onPointerDown={(event) => {
          event.stopPropagation();
          event.currentTarget.setPointerCapture(event.pointerId);
          // The value at the press: dragging adds to it, also while the panel already shows the moved value.
          drag.current = { x: event.clientX, y: event.clientY, step: step(), base: handle.value, value: null };
        }}
        onPointerMove={(event) => {
          const start = drag.current;
          if (!start) return;
          const value = draggedValue(start.base, handle, start.step, { x: event.clientX - start.x, y: event.clientY - start.y }, event.altKey);
          if (value === null || value === start.value) return;
          start.value = value;
          handle.onDrag(value, false);
        }}
        onPointerUp={() => {
          const value = drag.current?.value ?? null;
          drag.current = null;
          if (value !== null) handle.onDrag(value, true);
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      >
        <div ref={iconRef} className="flex items-center justify-center">
          <IconArrowsHorizontal className="size-icon-sm" aria-hidden />
        </div>
      </div>
    </Html>
  );
}
