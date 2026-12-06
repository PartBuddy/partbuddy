import { Html, Line } from '@react-three/drei';
import { IconCircleDot, IconCirclePlus, IconCopy, IconLineDashed, IconPoint, IconSquareDot, IconX, type Icon } from '@tabler/icons-react';
import type { Color } from 'three';
import { useTranslation } from 'react-i18next';

import { useStudio, type BodyModel, type MeasureEnd, type Measurement, type Pick } from '../state/store';
import { IconButton } from '../ui/Button';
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

/** Where a finished measure's label sits: over a distance's middle, beyond an angle's arc. */
function labelOf({ kind, points }: Measurement): { at: Vec3; lines: Vec3[] } {
  const [a, b, c] = points.map((end) => end.point) as [Vec3, Vec3, Vec3 | undefined];
  if (kind !== 'angle' || !c) return { at: middleOf(a, b), lines: [a, b] };
  const radius = 0.4 * Math.min(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]));
  const arc = angleArc(a, b, c, radius);
  // Both legs from the vertex and the arc between them, as one set of segments (one draw call).
  const lines: Vec3[] = [b, a, b, c, ...arc.slice(1).flatMap((point, i) => [arc[i] as Vec3, point])];
  const middle = arc[Math.floor(arc.length / 2)] ?? b;
  // Well beyond the arc, so the label sits between the legs rather than on one (review W5).
  return { at: [b[0] + (middle[0] - b[0]) * 2, b[1] + (middle[1] - b[1]) * 2, b[2] + (middle[2] - b[2]) * 2], lines };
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
        const { at, lines } = labelOf(measurement);
        return (
          <group key={`${String(i)}-${measurement.points.map((end) => end.point.join()).join('|')}`}>
            <Line points={lines} segments color={color} lineWidth={2} depthTest={false} renderOrder={4} raycast={noRaycast} />
            {measurement.points.map((end, j) => (
              <SnapMark key={String(j)} end={end} color={color} testId="measure-end" />
            ))}
            <Html position={at} center zIndexRange={[16, 12]}>
              {/* Above the line's middle, so the line itself stays in sight. */}
              <span
                className="flex items-center gap-1 whitespace-nowrap rounded-md border border-border bg-surface-raised py-hairline pl-2 pr-hairline text-sm tabular-nums text-text shadow-1"
                style={measurement.kind === 'angle' ? undefined : { transform: 'translateY(-140%)' }}
                data-testid="measure-label"
                data-kind={measurement.kind}
              >
                {text(measurement)}
                <IconButton
                  label={t('measure.copy')}
                  onPress={() => {
                    void navigator.clipboard.writeText(text(measurement)).catch(() => undefined);
                  }}
                  data-testid="measure-copy"
                >
                  <IconCopy className="size-icon-sm" aria-hidden />
                </IconButton>
                <IconButton
                  label={t('measure.remove')}
                  onPress={() => {
                    drop(i);
                  }}
                  data-testid="measure-remove"
                >
                  <IconX className="size-icon-sm" aria-hidden />
                </IconButton>
              </span>
            </Html>
          </group>
        );
      })}
    </group>
  );
}
