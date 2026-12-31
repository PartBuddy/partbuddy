import { IconStack2 } from '@tabler/icons-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { useStudio, type ScanModel } from '../state/store';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/Choice';
import { NumberField } from '../ui/Field';
import { buildForm, followForm, leaveScanTools } from './actions';

const WAYS = ['own', '0', '1', '2'] as const;

/** A grip, a knob or another free form: a click on it, the stretch to take, then a body lofted through its sections. */
export function ScanFreeform({ scan }: { scan: ScanModel }) {
  const { t, i18n } = useTranslation();
  const busy = useStudio((s) => s.scanBusy);
  const active = useStudio((s) => s.scanTool === 'form');
  const shown = useStudio((s) => (s.scanForm?.scan === scan.id ? s.scanForm : null));
  const box = useRef<HTMLDivElement>(null);
  // The panel is longer than the view: what the click brought must not lie below its edge.
  useEffect(() => {
    // In braces: Chromium answers with a promise, which React would call as a clean-up.
    box.current?.scrollIntoView({ block: 'nearest' });
  }, [shown]);
  const number = (value: number) => new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
  const round = (value: number) => Math.round(value * 10) / 10;
  const reach = (key: 'from' | 'to') =>
    shown ? (
      <NumberField
        label={t(`scan.form.${key}`)}
        size="sm"
        unit="mm"
        value={round(shown.form[key])}
        step={1}
        minValue={0}
        maxValue={round(shown.form.length)}
        isDisabled={busy}
        onChange={(value) => {
          if (Number.isFinite(value) && value !== round(shown.form[key])) void followForm(scan.id, { ...shown.ask, from: shown.form.from, to: shown.form.to, [key]: value }, t);
        }}
        formatOptions={{ maximumFractionDigits: 1 }}
        className="min-w-0 flex-1"
        inputTestId={`scan-form-${key}`}
      />
    ) : null;
  // Why it stops there, unless the user stopped it.
  const ends = shown ? [...new Set(shown.form.ends)].filter((end) => end !== 'cut' && end !== 'ends') : [];
  return (
    <section aria-label={t('scan.form.title')} className="flex flex-col gap-2">
      <h4 className="px-1 text-xs font-medium text-text-subtle">{t('scan.form.title')}</h4>
      <Button
        size="sm"
        variant={active ? 'primary' : 'secondary'}
        aria-pressed={active}
        isDisabled={busy}
        onPress={() => {
          leaveScanTools();
          if (!active) useStudio.setState({ scanTool: 'form', measuring: false });
        }}
        className="justify-start"
        data-testid="scan-form"
      >
        <IconStack2 className="size-icon-sm" aria-hidden />
        {t('scan.form.pick')}
      </Button>
      {active && !shown ? (
        <p className="px-1 text-xs text-text-muted" role="status">
          {t(busy ? 'scan.form.working' : 'scan.form.hint')}
        </p>
      ) : null}
      {shown ? (
        <div ref={box} className="flex flex-col gap-2 rounded-md bg-surface-sunken p-2" data-testid="scan-form-found" data-usual={shown.form.usual.toFixed(3)} data-rings={shown.form.rings.length}>
          <span className="text-xs text-text-muted">{t('scan.form.across')}</span>
          <SegmentedControl
            aria-label={t('scan.form.across')}
            value={shown.ask.axis === null ? 'own' : WAYS[shown.ask.axis + 1] ?? 'own'}
            isDisabled={busy}
            options={WAYS.map((id) => ({ id, label: t(`scan.form.way.${id}`), testId: `scan-form-way-${id}` }))}
            onChange={(id) => void followForm(scan.id, { point: shown.ask.point, axis: id === 'own' ? null : (Number(id) as 0 | 1 | 2) }, t)}
          />
          <div className="flex items-end gap-2">
            {reach('from')}
            {reach('to')}
          </div>
          {shown.form.bridged.length > 0 ? <p className="text-xs text-text">{t('scan.form.bridged', { count: shown.form.bridged.length })}</p> : null}
          {ends.map((end) => (
            <p key={end} className="text-xs text-text-muted">
              {t(`scan.form.stops.${end}`)}
            </p>
          ))}
          <p className="text-xs text-text tabular-nums" role="status">
            {t('scan.form.expected', { usual: number(shown.form.usual), most: number(Math.abs(shown.form.worst[0]?.off ?? 0)), rings: shown.form.rings.length })}
          </p>
          <Button size="sm" variant="primary" isDisabled={busy} onPress={() => void buildForm(t)} data-testid="scan-form-build">
            {t('scan.form.build')}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
