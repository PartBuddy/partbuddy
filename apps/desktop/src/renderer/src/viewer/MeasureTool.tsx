import { Html, Line } from '@react-three/drei';
import { IconCircleDot, IconCirclePlus, IconCopy, IconLineDashed, IconPoint, IconSquareDot, IconX, type Icon } from '@tabler/icons-react';
import type { Color } from 'three';
import { useTranslation } from 'react-i18next';

import { useStudio, type BodyModel, type MeasureEnd, type Pick } from '../state/store';
import { IconButton } from '../ui/Button';
import { edgePoints, snapOf, spanOf, type SnapKind, type Vec3 } from './measure';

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

/** "42.0 mm · ΔX 40.0 · ΔZ 12.8": the distance, then the parts along the axes that are not nought. */
export function useMeasureText(): (a: Vec3, b: Vec3) => string {
  const { t, i18n } = useTranslation();
  const number = new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return (a, b) => {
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

/**
 * The measure tool in the 3D view (UI 2027 B11): where the pointer would snap, the line from a started point to it,
 * and every measurement as a line in space with its label (distance, the axes' parts, copy, remove). Lines are
 * drawn over the part, so a measurement through it stays visible.
 */
export function MeasureLayer({ bodies, color }: { bodies: BodyModel[]; color: Color }) {
  const { t } = useTranslation();
  const measuring = useStudio((s) => s.measuring);
  const hover = useStudio((s) => s.hover);
  const start = useStudio((s) => s.measureStart);
  const measurements = useStudio((s) => s.measurements);
  const drop = useStudio((s) => s.dropMeasure);
  const text = useMeasureText();
  if (!measuring) return null;
  const snap = hover ? snapOfPick(bodies, hover) : null;
  return (
    <group name="measurements">
      {snap ? <SnapMark end={snap} color={color} testId="measure-snap" /> : null}
      {start ? <SnapMark end={start} color={color} testId="measure-start" /> : null}
      {start && snap ? <Line points={[start.point, snap.point]} color={color} lineWidth={1.5} dashed dashSize={1} gapSize={0.6} depthTest={false} renderOrder={4} raycast={noRaycast} /> : null}
      {measurements.map(({ a, b }, i) => (
        <group key={`${String(i)}-${a.point.join()}-${b.point.join()}`}>
          <Line points={[a.point, b.point]} color={color} lineWidth={2} depthTest={false} renderOrder={4} raycast={noRaycast} />
          <SnapMark end={a} color={color} testId="measure-end" />
          <SnapMark end={b} color={color} testId="measure-end" />
          <Html position={middleOf(a.point, b.point)} center zIndexRange={[16, 12]}>
            {/* Above the line's middle, so the line itself stays in sight. */}
            <span className="flex items-center gap-1 whitespace-nowrap rounded-md border border-border bg-surface-raised py-hairline pl-2 pr-hairline text-sm tabular-nums text-text shadow-1" style={{ transform: 'translateY(-140%)' }} data-testid="measure-label">
              {text(a.point, b.point)}
              <IconButton
                label={t('measure.copy')}
                onPress={() => {
                  void navigator.clipboard.writeText(text(a.point, b.point)).catch(() => undefined);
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
      ))}
    </group>
  );
}
