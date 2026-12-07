import { Html, Line } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { IconCircleDot, IconCirclePlus, IconCopy, IconLineDashed, IconPoint, IconSquareDot, IconX, type Icon } from '@tabler/icons-react';
import { useEffect, useMemo, useRef } from 'react';
import { Vector3, type Color } from 'three';
import { useTranslation } from 'react-i18next';

import { useStudio, type BodyModel, type MeasureEnd, type Measurement, type Pick } from '../state/store';
import { IconButton } from '../ui/Button';
import { stackLabels, type LabelBox } from './labelLayout';
import { angleArc, angleOf, edgePoints, snapOf, spanOf, type SnapKind, type Vec3 } from './measure';

const noRaycast = () => null;

/** What each snap looks like at the pointer and at a measure's end (Tabler icons, B11). */
const SNAP_ICONS: Record<SnapKind, Icon> = { vertex: IconSquareDot, center: IconCirclePlus, middle: IconLineDashed, edge: IconCircleDot, face: IconPoint };

/** The measure point a pick gives: corners as they are, a round edge's centre, a straight edge's middle near it. */
export function snapOfPick(bodies: BodyModel[], pick: Pick): MeasureEnd {
  if (pick.kind === 'edge') {
    const model = bodies[pick.body]?.model;
    const points = model ? edgePoints(model.edgeSegments, model.edgeRanges, pick.edge) : [];
    return snapOf('edge', pick.point, points);
  }
  return snapOf(pick.kind === 'vertex' ? 'vertex' : 'face', pick.point);
}

/**
 * "42.0 mm · ΔX 40.0 · ΔZ 12.8": a distance, then the parts along the axes that are not nought; "90.0°": an angle at its
 * middle point.
 */
export function useMeasureText(): (measurement: Measurement) => string {
  const { t, i18n } = useTranslation();
  const number = new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return ({ kind, points }) => {
    const [a, b, c] = points.map((end) => end.point) as [Vec3, Vec3, Vec3 | undefined];
    if (kind === 'angle' && c) return t('measure.degrees', { value: number.format(angleOf(a, b, c)) });
    const span = spanOf(a, b);
    const parts = (['x', 'y', 'z'] as const).flatMap((axis) => {
      const value = span[`d${axis}`];
      return Math.abs(value) < 0.05 ? [] : [`Δ${axis.toUpperCase()} ${number.format(Math.abs(value))}`];
    });
    return [t('measure.distance', { value: number.format(span.distance) }), ...parts].join(' · ');
  };
}

const middleOf = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];

function SnapMark({ end, color, testId }: { end: MeasureEnd; color: Color; testId: string }) {
  const { t } = useTranslation();
  const Glyph = SNAP_ICONS[end.kind];
  return (
    <Html position={end.point} center zIndexRange={[15, 11]} style={{ pointerEvents: 'none' }}>
      <span className="flex size-icon items-center justify-center rounded-full bg-surface-raised shadow-1" style={{ color: `#${color.getHexString()}` }} aria-label={t(`measure.snap.${end.kind}`)} data-testid={testId} data-kind={end.kind}>
        <Glyph className="size-icon-sm" stroke={2} aria-hidden />
      </span>
    </Html>
  );
}

/** How far above a distance's middle its label stands, in CSS pixels: the length of its leader (W5). */
const LIFT = 12;

/**
 * Where a finished measure's label belongs: its leader starts at `anchor` on the measure (a distance's middle, an
 * angle's arc), the label stands `LIFT` above it or, for an angle, at `at` beyond the arc.
 */
function labelOf({ kind, points }: Measurement): { anchor: Vec3; at: Vec3 | null; lines: Vec3[] } {
  const [a, b, c] = points.map((end) => end.point) as [Vec3, Vec3, Vec3 | undefined];
  if (kind !== 'angle' || !c) return { anchor: middleOf(a, b), at: null, lines: [a, b] };
  const radius = 0.4 * Math.min(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]));
  const arc = angleArc(a, b, c, radius);
  // Both legs from the vertex and the arc between them, as one set of segments (one draw call).
  const lines: Vec3[] = [b, a, b, c, ...arc.slice(1).flatMap((point, i) => [arc[i] as Vec3, point])];
  const middle = arc[Math.floor(arc.length / 2)] ?? b;
  // Well beyond the arc, so the label sits between the legs rather than on one (review W5).
  return { anchor: middle, at: [b[0] + (middle[0] - b[0]) * 2, b[1] + (middle[1] - b[1]) * 2, b[2] + (middle[2] - b[2]) * 2], lines };
}

/** A finished measure's React key and label slot: its place in the list and its points. */
const keyOf = (measurement: Measurement, i: number) => `${String(i)}-${measurement.points.map((end) => end.point.join()).join('|')}`;

interface LabelSlot {
  label: HTMLElement | null;
  leader: HTMLElement | null;
}

/**
 * Places the measure labels on screen each frame (W5): a label over its measure with a leader back to it, labels that
 * would cover each other moved the shortest way aside or up (`stackLabels`). Hidden until placed, so none flashes at
 * the anchor.
 */
function useMeasureLabels(measurements: Measurement[]): (key: string) => LabelSlot {
  // By key, not index: a removed measure's Html may let go of its elements after the next one took its place.
  const slots = useRef(new Map<string, LabelSlot>());
  const tries = useRef(0);
  const point = useMemo(() => new Vector3(), []);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const keys = new Set(measurements.map(keyOf));
    for (const key of slots.current.keys()) if (!keys.has(key)) slots.current.delete(key);
    tries.current = 0;
    invalidate();
  }, [measurements, invalidate]);
  useFrame(({ camera, size }) => {
    const screen = (at: Vec3) => {
      point.set(...at).project(camera);
      return { x: ((point.x + 1) / 2) * size.width, y: ((1 - point.y) / 2) * size.height };
    };
    const anchors = new Map<string, { x: number; y: number }>();
    const boxes: LabelBox[] = [];
    let missing = false;
    for (const [i, measurement] of measurements.entries()) {
      const id = keyOf(measurement, i);
      const label = slots.current.get(id)?.label;
      // Html mounts its content a frame later; until then there is nothing to measure.
      if (!label || label.offsetWidth === 0) {
        missing = true;
        continue;
      }
      const { anchor, at } = labelOf(measurement);
      const from = screen(anchor);
      const home = at ? screen(at) : { x: from.x, y: from.y - LIFT - label.offsetHeight / 2 };
      anchors.set(id, from);
      // Copy and × show beside the value on hover: their room stays free, so they never cover a neighbour (B11).
      const tools = label.lastElementChild instanceof HTMLElement ? label.lastElementChild.offsetWidth : 0;
      boxes.push({ id, x: home.x + tools / 2, y: home.y, width: label.offsetWidth + tools, height: label.offsetHeight, anchor: from });
    }
    const placed = stackLabels(boxes);
    for (const box of boxes) {
      const slot = slots.current.get(box.id);
      const from = anchors.get(box.id);
      if (!slot?.label || !slot.leader || !from) continue;
      // The label's top left and the leader, both from the anchor (the Html's origin).
      const shift = placed.get(box.id) ?? { dx: 0, dy: 0 };
      const left = box.x + shift.dx - from.x - box.width / 2;
      const top = box.y + shift.dy - from.y - box.height / 2;
      slot.label.style.transform = `translate(${String(left)}px, ${String(top)}px)`;
      const x = Math.min(Math.max(0, left), left + slot.label.offsetWidth);
      const y = Math.min(Math.max(0, top), top + box.height);
      const length = Math.hypot(x, y);
      slot.leader.style.width = `${String(length)}px`;
      slot.leader.style.transform = `translateY(-50%) rotate(${String(Math.atan2(y, x))}rad)`;
      slot.leader.style.visibility = length < 4 ? 'hidden' : '';
      slot.label.style.visibility = '';
    }
    // A label behind the camera never gets a size; a few frames are enough for the others.
    if (missing && tries.current < 30) {
      tries.current += 1;
      invalidate();
    }
  });
  return (key) => {
    const found = slots.current.get(key) ?? { label: null, leader: null };
    slots.current.set(key, found);
    return found;
  };
}

/**
 * The measure tool in the 3D view (UI 2027 B11, angles W5): where the pointer would snap and the lines from the points
 * already set to it while the tool is on; every finished measure as lines in space with its label (distance with the
 * axes' parts, or the angle; copy, remove), also after the tool is closed. Lines are drawn over the part, so a measure
 * through it stays visible.
 */
export function MeasureLayer({ bodies, color }: { bodies: BodyModel[]; color: Color }) {
  const { t } = useTranslation();
  const measuring = useStudio((s) => s.measuring);
  const hover = useStudio((s) => s.hover);
  const started = useStudio((s) => s.measurePoints);
  const measurements = useStudio((s) => s.measurements);
  const drop = useStudio((s) => s.dropMeasure);
  const text = useMeasureText();
  const slot = useMeasureLabels(measurements);
  if (!measuring && measurements.length === 0) return null;
  const snap = measuring && hover ? snapOfPick(bodies, hover) : null;
  const last = started[started.length - 1];
  return (
    <group name="measurements">
      {snap ? <SnapMark end={snap} color={color} testId="measure-snap" /> : null}
      {measuring
        ? started.map((end, i) => <SnapMark key={`${String(i)}-${end.point.join()}`} end={end} color={color} testId="measure-start" />)
        : null}
      {measuring && started.length === 2 ? <Line points={started.map((end) => end.point)} color={color} lineWidth={1.5} depthTest={false} renderOrder={4} raycast={noRaycast} /> : null}
      {measuring && last && snap ? <Line points={[last.point, snap.point]} color={color} lineWidth={1.5} dashed dashSize={1} gapSize={0.6} depthTest={false} renderOrder={4} raycast={noRaycast} /> : null}
      {measurements.map((measurement, i) => {
        const { anchor, lines } = labelOf(measurement);
        const key = keyOf(measurement, i);
        return (
          <group key={key}>
            <Line points={lines} segments color={color} lineWidth={2} depthTest={false} renderOrder={4} raycast={noRaycast} />
            {measurement.points.map((end, j) => (
              <SnapMark key={String(j)} end={end} color={color} testId="measure-end" />
            ))}
            {/* The leader from the measure to its label, in the measure's colour and under every label (W5). */}
            <Html position={anchor} zIndexRange={[11, 10]} style={{ pointerEvents: 'none' }}>
              <span
                className="absolute left-0 top-0 block"
                style={{ height: 1.5, background: `#${color.getHexString()}`, transformOrigin: '0 50%', visibility: 'hidden' }}
                data-testid="measure-leader"
                ref={(leader) => {
                  slot(key).leader = leader;
                }}
              />
            </Html>
            <Html position={anchor} zIndexRange={[16, 12]} style={{ pointerEvents: 'none' }}>
              <div className="relative">
                <span
                  style={{ visibility: 'hidden' }}
                  className="group pointer-events-auto absolute left-0 top-0 flex w-max items-center whitespace-nowrap rounded-md border border-border bg-surface-raised px-2 py-hairline text-sm tabular-nums text-text shadow-1"
                  data-testid="measure-label"
                  data-kind={measurement.kind}
                  ref={(label) => {
                    slot(key).label = label;
                  }}
                >
                  {/* The value in the accent's text colour, as the target picture has it (review W5). */}
                  <span className="text-accent-text">{text(measurement)}</span>
                  {/*
                    Copy and × only on hover or focus (B11: the target picture shows the value alone), beside the label so
                    it keeps its size and place; still in the tab order, the focus shows them. The symbols in the text
                    colour: muted, their thin strokes read faint on the dark label.
                  */}
                  <span className="pointer-events-none absolute left-full top-1/2 flex -translate-y-1/2 pl-1 opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100">
                    <span className="flex items-center rounded-md border border-border bg-surface-raised p-hairline shadow-1">
                      <IconButton
                        label={t('measure.copy')}
                        onPress={() => {
                          void navigator.clipboard.writeText(text(measurement)).catch(() => undefined);
                        }}
                        data-testid="measure-copy"
                      >
                        <IconCopy className="size-icon-sm text-text" aria-hidden />
                      </IconButton>
                      <IconButton
                        label={t('measure.remove')}
                        onPress={() => {
                          drop(i);
                        }}
                        data-testid="measure-remove"
                      >
                        <IconX className="size-icon-sm text-text" aria-hidden />
                      </IconButton>
                    </span>
                  </span>
                </span>
              </div>
            </Html>
          </group>
        );
      })}
    </group>
  );
}
