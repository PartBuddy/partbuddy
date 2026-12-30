import { IconAlertTriangle, IconCircleCheck } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useStudio, type ScanModel } from '../state/store';
import { Button } from '../ui/Button';
import { fillScan, markScan } from './actions';
import { joinHalves } from './mergeActions';

/** What the scan still lacks, each with the button that helps where there is one. */
export function ScanCheck({ scan }: { scan: ScanModel }) {
  const { t, i18n } = useTranslation();
  const busy = useStudio((s) => s.scanBusy);
  const { check } = scan;
  if (!check) return null;
  const number = (value: number, digits: number) => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: digits }).format(value);
  const { walls } = check;
  const row = (id: string, text: string, help?: { label: string; onPress: () => void }): ReactNode => (
    <li key={id} className="flex flex-col gap-1" data-testid={`scan-check-${id}`}>
      <span className="flex gap-1">
        <IconAlertTriangle className="size-icon-sm shrink-0 text-warning" aria-hidden />
        <span className="min-w-0">{text}</span>
      </span>
      {help ? (
        <Button size="sm" isDisabled={busy} onPress={help.onPress} className="self-end" data-testid={`scan-check-${id}-do`}>
          {help.label}
        </Button>
      ) : null}
    </li>
  );
  const rows = [
    walls ? row('walls', t(walls.halves ? 'scan.check.halves' : 'scan.check.walls', { apart: number(walls.apart, 2) }), walls.halves ? { label: t('scan.merge.join'), onPress: () => void joinHalves(scan.id, t) } : undefined) : null,
    check.loose > 0 ? row('loose', t('scan.check.loose', { count: check.loose }), { label: t('scan.check.show'), onPress: () => void markScan(scan.id, { call: 'loose' }, t) }) : null,
    // Merged first: that closes some of the holes and moves the rims of the others.
    check.holes > 0 ? row('holes', t('scan.check.holes', { count: check.holes, widest: number(check.widest, 1) }), walls?.halves ? undefined : { label: t('scan.do.fill'), onPress: () => void fillScan(scan.id, t, (value) => number(value, 1)) }) : null,
    check.open && !walls?.halves ? row('open', t('scan.fill.open')) : null,
    check.heavy ? row('heavy', t('scan.check.heavy', { triangles: number(scan.triangles, 0) })) : null,
  ].filter((entry) => entry !== null);
  return (
    <section aria-label={t('scan.check.title')} className={`rounded-md border p-2 text-xs text-text ${rows.length > 0 ? 'border-warning-border bg-warning-subtle' : 'border-border'}`} data-testid="scan-check" data-found={rows.length}>
      {rows.length > 0 ? (
        <ul className="flex flex-col gap-2">{rows}</ul>
      ) : (
        <p className="flex gap-1">
          <IconCircleCheck className="size-icon-sm shrink-0 text-success" aria-hidden />
          <span className="min-w-0">{t('scan.check.good')}</span>
        </p>
      )}
    </section>
  );
}
