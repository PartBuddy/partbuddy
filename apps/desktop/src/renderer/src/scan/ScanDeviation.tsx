import { DEVIATION_FAR } from '@partbuddy/geometry';
import { IconTemperature } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { FindingNumber } from '../print/FindingNumber';
import { currentDeviation, useStudio, type ScanModel } from '../state/store';
import { Button } from '../ui/Button';
import { Select } from '../ui/Choice';
import { compareScan, leaveScanTools } from './actions';

/** How far the scan lies from the part rebuilt from it: a map in colours with its scale, and where it is off the most. */
export function ScanDeviation({ scan }: { scan: ScanModel }) {
  const { t, i18n } = useTranslation();
  const busy = useStudio((s) => s.scanBusy);
  const model = useStudio((s) => s.model);
  const compared = useStudio(currentDeviation);
  const [picked, setPicked] = useState<string | null>(null);
  const bodies = model.status === 'ready' ? model.bodies.map((body) => body.name).filter((name) => !model.structure.standardParts?.includes(name)) : [];
  // The part rebuilt is as large as the scan; a holder built round it is not.
  const box = scan.geometry?.boundingBox;
  const unlike = (name: string) => {
    const own = model.status === 'ready' ? model.bodies.find((entry) => entry.name === name)?.model.geometry : undefined;
    if (own && !own.boundingBox) own.computeBoundingBox();
    return box && own?.boundingBox ? box.min.distanceTo(own.boundingBox.min) + box.max.distanceTo(own.boundingBox.max) : Infinity;
  };
  const body = picked !== null && bodies.includes(picked) ? picked : bodies.toSorted((a, b) => unlike(a) - unlike(b))[0];
  // Nothing rebuilt yet, nothing to compare.
  if (body === undefined) return null;
  const number = (value: number, signed = false) => new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 2, maximumFractionDigits: 2, ...(signed ? { signDisplay: 'exceptZero' } : {}) }).format(value);
  const whole = (value: number) => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 0 }).format(value);
  return (
    <section aria-label={t('scan.deviation.title')} className="flex flex-col gap-2">
      <h4 className="px-1 text-xs font-medium text-text-subtle">{t('scan.deviation.title')}</h4>
      {bodies.length > 1 ? (
        <Select
          label={t('scan.deviation.body')}
          value={body}
          isDisabled={busy}
          items={bodies.map((id) => ({ id, label: id }))}
          onChange={(next) => {
            setPicked(next);
            if (compared) void compareScan(scan.id, next, t);
          }}
          testId="scan-deviation-body"
        />
      ) : null}
      <Button size="sm" variant={compared ? 'primary' : 'secondary'} aria-pressed={compared !== null} isDisabled={busy} onPress={() => (compared ? leaveScanTools() : void compareScan(scan.id, body, t))} className="justify-start" data-testid="scan-deviation">
        <IconTemperature className="size-icon-sm" aria-hidden />
        {t('scan.deviation.show')}
      </Button>
      {compared ? (
        <div className="flex flex-col gap-2 px-1 text-xs text-text tabular-nums" data-testid="scan-deviation-result" data-usual={compared.deviation.usual.toFixed(3)}>
          <div>
            <div className="h-2 rounded-sm" style={{ background: 'linear-gradient(to right in srgb-linear, var(--cs-viewer-selection), var(--cs-viewer-paper), var(--cs-viewer-removed))' }} />
            <div className="flex justify-between text-text-muted">
              <span>{number(-compared.scale, true)}</span>
              <span>0</span>
              <span>{t('scan.deviation.mm', { size: number(compared.scale, true) })}</span>
            </div>
          </div>
          <p className="text-text-muted">{t('scan.deviation.sides')}</p>
          <p role="status">{t('scan.deviation.usual', { usual: number(compared.deviation.usual), quarter: whole(compared.deviation.within.quarter * 100) })}</p>
          {compared.deviation.apart > 0.005 ? <p className="text-text-muted">{t('scan.deviation.far', { share: whole(compared.deviation.apart * 100), far: DEVIATION_FAR })}</p> : null}
          <ol aria-label={t('scan.deviation.worst')} className="flex flex-col gap-1">
            {compared.deviation.worst.map(({ at, off }, i) => (
              <li key={i} className="flex items-center gap-2" data-testid="scan-worst">
                <FindingNumber number={i + 1} severity="warn" />
                <span className="font-medium">{t('scan.deviation.mm', { size: number(off, true) })}</span>
                <span className="text-text-muted">{at.map((value, k) => `${'XYZ'.charAt(k)} ${whole(value)}`).join(' · ')}</span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </section>
  );
}
