import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useStudio, type ScanModel } from '../state/store';
import { Button } from '../ui/Button';
import { Checkbox, SegmentedControl } from '../ui/Choice';
import { NumberField } from '../ui/Field';
import { cutThrough, keepCut } from './actions';

const AXES = ['0', '1', '2'] as const;
type Axis = 0 | 1 | 2;
const round = (value: number) => Math.round(value * 100) / 100;

/** A cut through the scan as lines and arcs: its gaps shown, its loops chosen, then kept as a sketch or a body. */
export function ScanSection({ scan }: { scan: ScanModel }) {
  const { t, i18n } = useTranslation();
  const busy = useStudio((s) => s.scanBusy);
  const cut = useStudio((s) => s.scanCut);
  const box = scan.geometry?.boundingBox;
  const range = (axis: Axis) => ({ from: round(box?.min.getComponent(axis) ?? 0), to: round(box?.max.getComponent(axis) ?? 0) });
  const axis = cut?.axis ?? 2;
  // How far the body reaches along the axis: as far as the scan, until the user says otherwise.
  const [reach, setReach] = useState(() => range(axis));
  const show = (next: Axis, at?: number) => {
    const { from, to } = range(next);
    if (next !== axis) setReach({ from, to });
    void cutThrough(scan.id, next, at ?? round((from + to) / 2), t);
  };
  if (!cut) return null;
  const number = (value: number, digits = 2) => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: digits }).format(value);
  const { loops, stray, usual } = cut.sketch;
  const any = cut.used.some(Boolean);
  const gaps = loops.flatMap((loop, i) => (cut.used[i] ? loop.gaps : []));
  const place = (key: 'from' | 'to') => (
    <NumberField label={t(`scan.cut.${key}`)} size="sm" unit="mm" stepper={false} value={reach[key]} onChange={(value) => setReach({ ...reach, [key]: value })} formatOptions={{ maximumFractionDigits: 2 }} className="min-w-0 flex-1" inputTestId={`scan-cut-${key}`} />
  );
  return (
    <div className="flex flex-col gap-2 px-1" data-testid="scan-cut" data-loops={loops.length} data-gaps={gaps.length}>
      <p className="text-xs text-text-muted">{t('scan.hint.cut')}</p>
      <SegmentedControl aria-label={t('scan.cut.axis')} value={AXES[axis]} isDisabled={busy} options={AXES.map((id) => ({ id, label: t(`scan.cut.across.${id}`), testId: `scan-cut-axis-${id}` }))} onChange={(id) => show(Number(id) as Axis)} />
      <NumberField label={t('scan.cut.at')} size="sm" unit="mm" value={round(cut.at)} step={0.5} isDisabled={busy} onChange={(at) => Number.isFinite(at) && show(axis, at)} formatOptions={{ maximumFractionDigits: 2 }} inputTestId="scan-cut-at" />
      {loops.length > 0 ? (
        <>
          <div role="group" aria-label={t('scan.cut.loops')} className="flex flex-col gap-1">
            {loops.map((loop, i) => (
              <Checkbox key={i} isSelected={cut.used[i] ?? false} onChange={(on) => useStudio.setState({ scanCut: { ...cut, used: cut.used.map((was, k) => (k === i ? on : was)) } })} testId={`scan-cut-loop-${String(i)}`}>
                <span className="text-xs">{t('scan.cut.loop', { number: i + 1, curves: loop.curves.length, gaps: loop.gaps.length })}</span>
              </Checkbox>
            ))}
          </div>
          {gaps.length > 0 ? (
            <p className="text-xs text-text" role="status" data-testid="scan-cut-gaps">
              {t('scan.cut.gaps', { count: gaps.length, size: number(Math.max(...gaps.map((gap) => gap.length)), 1) })}
            </p>
          ) : null}
          <p className="text-xs text-text-muted tabular-nums">{t('scan.cut.stray', { usual: number(usual), most: number(stray) })}</p>
          <div className="flex items-end gap-2">
            {place('from')}
            {place('to')}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" isDisabled={busy || !any} onPress={() => void keepCut(cut, null, t)} data-testid="scan-cut-sketch">
              {t('scan.cut.sketch')}
            </Button>
            <Button size="sm" variant="primary" isDisabled={busy || !any || !(reach.to - reach.from >= 0.01)} onPress={() => void keepCut(cut, reach, t)} data-testid="scan-cut-body">
              {t('scan.cut.body')}
            </Button>
          </div>
        </>
      ) : null}
    </div>
  );
}
