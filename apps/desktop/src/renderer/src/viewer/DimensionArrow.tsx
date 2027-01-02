import { Html } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { IconArrowsHorizontal, IconArrowsMove, IconRotate } from '@tabler/icons-react';
import { useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Vector3, type OrthographicCamera } from 'three';

import { useStudio, type DraggedDimension } from '../state/store';
import { buttonVariants } from '../ui/Button';
import { acrossView, clearOf, draggedValue, gripShift, movedOnFace, turnedOnFace } from './dimensionOf';
import { selectionBarRect } from './ViewportMenu';

/** Measured over this many mm along the arrow, so a short step on screen keeps its precision. */
const REACH_MM = 10;
/** Where each of `LogoArrows` stands on screen, drawn in turn, so the next ones keep clear of it. */
const standing: { x: number; y: number }[] = [];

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

/** The arrows of a picked logo (across, up, depth) or of an open block (across, up, its turn); each moves it along its own line. */
export function LogoArrows() {
  const { t } = useTranslation();
  const handles = useStudio((s) => s.logoHandles);
  return (
    <>
      {handles.map((handle, i) => (
        <DragArrow key={i} index={i} handle={handle} label={handle.label ?? t(['logoMove.dragAcross', 'logoMove.dragUp', handle.raised ? 'logoMove.dragHeight' : 'logoMove.dragDepth'][i] ?? '')} testId={handle.testId ?? ['logo-arrow-x', 'logo-arrow-y', 'logo-arrow-depth'][i] ?? 'logo-arrow'} />
      ))}
    </>
  );
}

function DragArrow({ handle, label, testId, index }: { handle: DraggedDimension; label: string; testId: string; /** Its turn among `LogoArrows`; the dimension's arrow stands alone. */ index?: number }) {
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
  const drag = useRef<{ x: number; y: number; step: { x: number; y: number }; base: number; value: number | null; up: { x: number; y: number }; from: [number, number]; middle: { x: number; y: number } } | null>(null);

  // From the arrow's foot to the eye.
  const eye = () => ((camera as OrthographicCamera).isOrthographicCamera ? camera.getWorldDirection(new Vector3()).negate() : camera.position.clone().sub(new Vector3(...handle.origin)).normalize());
  // Where 1 mm along the arrow (or `way`) lands on screen, from its foot; a cylinder's arrow runs across it.
  const step = (way?: [number, number, number]) => {
    const to = eye();
    const direction = way ?? (handle.axis ? acrossView(handle.direction, handle.axis, [to.x, to.y, to.z], [camera.up.x, camera.up.y, camera.up.z]) : handle.direction);
    const foot = new Vector3(...handle.origin).project(camera);
    const tip = new Vector3(...handle.origin).addScaledVector(new Vector3(...direction), REACH_MM).project(camera);
    return { x: ((tip.x - foot.x) / 2) * size.width / REACH_MM, y: ((foot.y - tip.y) / 2) * size.height / REACH_MM };
  };

  useFrame(() => {
    if (!icon.current) return;
    const s = step();
    if (!handle.move && !handle.turn) icon.current.style.transform = `rotate(${Math.atan2(s.y, s.x)}rad)`;
    if (!grip.current) return;
    // Beside a small face instead of on it, so a picked hole stays visible.
    const point = new Vector3();
    const toPx = (p: readonly number[]) => {
      point.set(p[0] ?? 0, p[1] ?? 0, p[2] ?? 0).project(camera);
      return { x: ((point.x + 1) / 2) * size.width, y: ((1 - point.y) / 2) * size.height };
    };
    const foot = toPx(handle.origin);
    if (!handle.outline) {
      if (index === undefined) return;
      const middle = handle.from && toPx(handle.from);
      const way = middle && Math.hypot(foot.x - middle.x, foot.y - middle.y) > 1 ? { x: foot.x - middle.x, y: foot.y - middle.y } : s;
      const spot = clearOf(foot, way, [...(middle ? [middle] : []), ...standing.slice(0, index)]);
      standing[index] = spot;
      grip.current.style.transform = `translate(${spot.x - foot.x}px, ${spot.y - foot.y}px)`;
      return;
    }
    const bar = selectionBarRect(gl.domElement);
    // A hole's wall is seen from inside: its own radial points away from the eye.
    const hole = eye().dot(new Vector3(...handle.direction)) < 0;
    const shift = gripShift(foot, s, handle.outline.map(toPx), grip.current.offsetWidth, { view: size, avoid: bar ? [bar] : [], hole });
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
        className={`relative flex size-control-sm cursor-grab touch-none items-center justify-center rounded-full shadow-2 ring-[1.5px] ring-(--cs-viewer-edge) ring-offset-2 ring-offset-on-accent active:cursor-grabbing ${buttonVariants.primary}`}
        onPointerDown={(event) => {
          event.stopPropagation();
          event.currentTarget.setPointerCapture(event.pointerId);
          // The value at the press: dragging adds to it, also while the panel already shows the moved value.
          const up = handle.move?.up ?? handle.turn?.up;
          const view = gl.domElement.getBoundingClientRect();
          const about = new Vector3(...(handle.turn?.about ?? handle.origin)).project(camera);
          const middle = { x: view.left + ((about.x + 1) / 2) * view.width, y: view.top + ((1 - about.y) / 2) * view.height };
          drag.current = { x: event.clientX, y: event.clientY, step: step(), base: handle.value, value: null, up: up ? step(up) : { x: 0, y: 0 }, from: handle.move?.value ?? [0, 0], middle };
        }}
        onPointerMove={(event) => {
          const start = drag.current;
          if (!start) return;
          if (handle.move) {
            const to = movedOnFace(start.from, start.step, start.up, { x: event.clientX - start.x, y: event.clientY - start.y }, event.altKey);
            if (to && (to[0] !== handle.move.value[0] || to[1] !== handle.move.value[1])) handle.move.onMove(to);
            return;
          }
          const { middle } = start;
          const value = handle.turn
            ? turnedOnFace(start.base, start.step, start.up, { x: start.x - middle.x, y: start.y - middle.y }, { x: event.clientX - middle.x, y: event.clientY - middle.y }, event.altKey)
            : draggedValue(start.base, handle, start.step, { x: event.clientX - start.x, y: event.clientY - start.y }, event.altKey);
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
          {handle.move ? <IconArrowsMove className="size-icon-sm" aria-hidden /> : handle.turn ? <IconRotate className="size-icon-sm" aria-hidden /> : <IconArrowsHorizontal className="size-icon-sm" aria-hidden />}
        </div>
        {handle.caption ? <span className={`pointer-events-none absolute ${handle.captionLeft ? 'right-full mr-2' : 'left-full ml-2'} rounded-md border border-border bg-surface px-2 py-hairline text-xs whitespace-nowrap text-text shadow-1`}>{handle.caption}</span> : null}
      </div>
    </Html>
  );
}
