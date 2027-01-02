import { IconFocusCentered, IconLayoutAlignCenter, IconLayoutAlignMiddle } from '@tabler/icons-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';

import { planeAt } from '../../../shared/blocks';
import { rotatedPlane } from '../../../shared/drawingPlacement';
import { useStudio, type BodyModel, type Pick } from '../state/store';
import { buttonClass } from '../ui/Button';
import { fieldLabelClass, NumberField } from '../ui/Field';

type Vec = [number, number, number];

const round2 = (value: number) => Math.round(value * 100) / 100 || 0;

/**
 * Where something can go on its face (decided 2026-11-09, like a logo): the face's own frame (the
 * one a block is built in, planeAt) and the face's middle in it, from the face's mesh points,
 * as an offset from the clicked point, and its size across and up.
 */
export function facePlace(body: BodyModel, face: number, point: Vec, normal: Vec): { x: Vec; y: Vec; middle: [number, number]; size: [number, number] } {
  const { x_dir: x, y_dir: y } = planeAt(point, normal);
  const positions = body.model.geometry.getAttribute('position');
  const faces = body.model.vertexFaces;
  let [minU, minV, maxU, maxV] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < faces.length; i += 1) {
    if (faces[i] !== face) continue;
    const [dx, dy, dz] = [positions.getX(i) - point[0], positions.getY(i) - point[1], positions.getZ(i) - point[2]];
    const [u, v] = [dx * x[0] + dy * x[1] + dz * x[2], dx * y[0] + dy * y[1] + dz * y[2]];
    [minU, minV, maxU, maxV] = [Math.min(minU, u), Math.min(minV, v), Math.max(maxU, u), Math.max(maxV, v)];
  }
  if (!Number.isFinite(minU)) return { x, y, middle: [0, 0], size: [0, 0] };
  return { x, y, middle: [(minU + maxU) / 2, (minV + maxV) / 2], size: [maxU - minU, maxV - minV] };
}

/** The size on the face as a dashed line, two points a dash (`logoOutline`); about 60 dashes, however large it is. */
export function dashedBox(spot: (u: number, v: number) => Vec, width: number, height: number): Float32Array {
  const [w, h] = [width / 2, height / 2];
  const corners = [[-w, -h], [w, -h], [w, h], [-w, h], [-w, -h]] as const;
  const dash = (width + height) / 60;
  const points: number[] = [];
  for (let i = 0; i < 4; i += 1) {
    const [[u0, v0], [u1, v1]] = [corners[i] ?? [0, 0], corners[i + 1] ?? [0, 0]];
    const long = Math.hypot(u1 - u0, v1 - v0);
    if (long === 0) continue;
    for (let at = 0; at < long; at += 2 * dash) {
      for (const on of [at, Math.min(long, at + dash)]) points.push(...spot(u0 + ((u1 - u0) * on) / long, v0 + ((v1 - v0) * on) / long));
    }
  }
  return new Float32Array(points);
}

export interface FacePosition {
  /** The face's frame and middle, or null for a face that is not flat. */
  place: ReturnType<typeof facePlace> | null;
  /** Where it sits now, in world mm: the clicked point moved by the fields and arrows. */
  centre: Vec | null;
  /** Across and up from the face's middle, mm. */
  offset: [number, number];
  /** Puts it on the face's middle. */
  toMiddle: () => void;
  /** The fields, and the button that puts it on the middle. */
  controls: ReactNode;
  /** The buttons that centre it one way only. */
  axes: ReactNode;
}

/**
 * Placing something on a picked flat face before it is built (a block, a hole): across and up from
 * the face's middle in fields, centre buttons, and a grip on the part that moves it while `active`; with `box`, its size on
 * the face, a second grip sets the width, a third turns it, and a dashed line shows the size.
 * On a `wall`, a round face without a frame to move along, only the grip that turns it is there.
 * At first it sits where the face was clicked. `testId` prefixes the fields' and grips' test ids.
 */
export function useFacePosition({ bodies, picks, active, busy, testId, box, wall }: { wall?: { point: Vec; normal: Vec } | null | undefined; box?: { width: number; height: number; angle: number; onWidth: (width: number) => void; onAngle: (angle: number) => void } | undefined; bodies: BodyModel[]; picks: Pick[]; active: boolean; busy: boolean; testId: string }): FacePosition {
  const { t } = useTranslation();
  const [pick] = picks;
  const normal = pick?.kind === 'face' && picks.length === 1 ? bodies[pick.body]?.model.table.faces[pick.face]?.planeNormal : undefined;
  // Keyed by plain values: the picks and bodies arrays are new on every store change (the arrows write to it).
  const at = pick && normal ? `${pick.point.join(',')}\u0000${normal.join(',')}` : null;
  const faceIndex = pick?.kind === 'face' ? pick.face : -1;
  const model = pick ? bodies[pick.body] : undefined;
  const place = useMemo(() => {
    if (!at || !model || faceIndex < 0) return null;
    const [point = '', facing = ''] = at.split('\u0000');
    return facePlace(model, faceIndex, point.split(',').map(Number) as Vec, facing.split(',').map(Number) as Vec);
  }, [at, model, faceIndex]);
  const clickedOffset = (): [number, number] => (place ? [round2(-place.middle[0]), round2(-place.middle[1])] : [0, 0]);
  const [offset, setOffset] = useState(clickedOffset);
  // Another spot picked while the panel stays: it starts there, not as far from the new face's middle as on the face before.
  const [offsetAt, setOffsetAt] = useState(at);
  if (offsetAt !== at) {
    setOffsetAt(at);
    setOffset(clickedOffset());
  }
  const centre = useMemo<Vec | null>(() => {
    if (!at) return null;
    const clicked = (at.split('\u0000')[0] ?? '').split(',').map(Number) as Vec;
    if (!place) return clicked;
    const [u, v] = [place.middle[0] + offset[0], place.middle[1] + offset[1]];
    return clicked.map((value, i) => value + u * (place.x[i] ?? 0) + v * (place.y[i] ?? 0)) as Vec;
  }, [at, place, offset]);

  // The grips on the part while active; an inactive one leaves them alone.
  const setHandles = useStudio((s) => s.setLogoHandles);
  const setOutline = useStudio((s) => s.setLogoOutline);
  const change = useRef(box);
  useEffect(() => {
    change.current = box;
  });
  const [width, height, angle] = [box?.width ?? 0, box?.height ?? 0, box?.angle ?? 0];
  const wallAt = wall ? `${wall.point.join(',')}\u0000${wall.normal.join(',')}` : null;
  useEffect(() => {
    if (!active || busy) return;
    if (!place || !centre) {
      if (!wallAt || width <= 0) return;
      const [point = [], normal = []] = wallAt.split('\u0000').map((text) => text.split(',').map(Number));
      const about = point as Vec;
      const { x_dir: x, y_dir: y } = planeAt(about, normal as Vec);
      const { y_dir: up } = rotatedPlane({ origin: about, x_dir: x, y_dir: y }, angle);
      // Over its top's middle, which hangs off the wall less than a corner.
      const origin = about.map((value, i) => value + (height / 2) * (up[i] ?? 0)) as Vec;
      setHandles([{ origin, from: about, direction: x, perMm: 1, value: angle, turn: { about, up: y }, label: t('blocks.dragTurn'), caption: t('blocks.turnNow', { angle }), testId: `${testId}-grip-turn`, onDrag: (dragged: number) => change.current?.onAngle(dragged) }]);
      return () => {
        setHandles([]);
      };
    }
    const { x, y } = place;
    // The box's own across and up, turned on the face with it.
    const { x_dir: across, y_dir: up } = rotatedPlane({ origin: centre, x_dir: x, y_dir: y }, angle);
    const spot = (u: number, v: number) => centre.map((value, i) => value + u * (across[i] ?? 0) + v * (up[i] ?? 0)) as Vec;
    // The words stand on the side of the box their corner is on, off the drawing.
    const [c, s] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)];
    const isLeft = (u: number, v: number) => u * c - v * s < -1e-6;
    setHandles([
      {
        origin: spot(-width / 2, -height / 2),
        from: centre,
        direction: x,
        perMm: 1,
        value: offset[0],
        onDrag: () => undefined,
        move: { up: y, value: offset, onMove: setOffset },
        label: t('blocks.dragMove'),
        caption: t('blocks.move'),
        captionLeft: isLeft(-width / 2, -height / 2),
        testId: `${testId}-grip-move`,
      },
      // It grows about its middle, so its width changes by twice the pull.
      ...(width > 0
        ? [
            { origin: spot(width / 2, -height / 2), from: centre, direction: across, perMm: 2, value: width, label: t('blocks.dragWidth'), caption: t('blocks.widthNow', { width }), captionLeft: isLeft(width / 2, -height / 2), testId: `${testId}-grip-width`, onDrag: (dragged: number) => change.current?.onWidth(dragged) },
            { origin: spot(width / 2, height / 2), from: centre, direction: x, perMm: 1, value: angle, turn: { about: centre, up: y }, label: t('blocks.dragTurn'), caption: t('blocks.turnNow', { angle }), captionLeft: isLeft(width / 2, height / 2), testId: `${testId}-grip-turn`, onDrag: (dragged: number) => change.current?.onAngle(dragged) },
          ]
        : []),
    ]);
    if (width > 0) setOutline(dashedBox(spot, width, height));
    return () => {
      setHandles([]);
      setOutline(null);
    };
  }, [active, place, wallAt, busy, offset, centre, width, height, angle, setHandles, setOutline, t, testId]);

  const button = (axis: 'x' | 'y' | 'both', Glyph: typeof IconFocusCentered, label: 'blocks.middle' | 'logoMove.centreAcross' | 'logoMove.centreUp') => (
    <AriaButton
      isDisabled={busy}
      onPress={() => {
        setOffset([axis === 'y' ? offset[0] : 0, axis === 'x' ? offset[1] : 0]);
      }}
      className={buttonClass('secondary', 'sm')}
      data-testid={`${testId}-centre-${axis}`}
    >
      <Glyph className="size-icon-sm" aria-hidden />
      {t(label)}
    </AriaButton>
  );
  const controls = place ? (
    <div className="flex flex-col gap-1" data-testid={`${testId}-position`}>
      <span className={fieldLabelClass}>{t('blocks.position')}</span>
      <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
        {([0, 1] as const).map((axis) => (
          <NumberField
            key={axis}
            label={t(axis === 0 ? 'logoMove.across' : 'logoMove.up')}
            unit={t('units.mmShort')}
            size="sm"
            value={offset[axis]}
            step={0.1}
            stepper={false}
            isDisabled={busy}
            formatOptions={{ maximumFractionDigits: 2 }}
            onChange={(next) => {
              if (Number.isFinite(next)) setOffset(axis === 0 ? [next, offset[1]] : [offset[0], next]);
            }}
            testId={`${testId}-${axis === 0 ? 'x' : 'y'}`}
          />
        ))}
        {button('both', IconFocusCentered, 'blocks.middle')}
      </div>
    </div>
  ) : null;
  const axes = place ? (
    <div className="flex flex-wrap gap-1">
      {button('x', IconLayoutAlignCenter, 'logoMove.centreAcross')}
      {button('y', IconLayoutAlignMiddle, 'logoMove.centreUp')}
    </div>
  ) : null;

  return { place, centre, offset, toMiddle: () => setOffset([0, 0]), controls, axes };
}
