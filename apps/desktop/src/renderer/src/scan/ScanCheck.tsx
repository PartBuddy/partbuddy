import { IconAlertTriangle, IconCircleCheck } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useStudio, type ScanModel } from '../state/store';
import { Button } from '../ui/Button';
import { fillScan, markScan } from './actions';
import { joinHalves, layAll, layScan } from './mergeActions';

/** What the scan still lacks, each with the button that helps where there is one, in the order to do it: what is joined or cleaned first closes some of the rest. */
export function ScanCheck({ scan }: { scan: ScanModel }) {
  const { t, i18n } = useTranslation();
  const busy = useStudio((s) => s.scanBusy);
  const scans = useStudio((s) => s.scans);
  const hidden = useStudio((s) => s.scanHidden);
  const { check } = scan;
  if (!check) return null;
  const number = (value: number, digits: number) => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: digits }).format(value);
  const { walls, table } = check;
  // A downloaded model is no other side of the scanned part; one already joined is hidden.
  const others = scan.download ? [] : scans.filter((other) => other.id !== scan.id && other.status === 'ready' && !other.download && !hidden.includes(other.id));
  const [other] = others;
  const dirty = others.find((one) => one.check?.table);
  const first = table || walls?.halves === true || other !== undefined;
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
    table ? row('table', t('scan.check.table'), { label: t('scan.check.show'), onPress: () => void markScan(scan.id, { call: 'table' }, t) }) : null,
    walls ? row('walls', t(walls.halves ? 'scan.check.halves' : 'scan.check.walls', { apart: number(walls.apart, 2) }), walls.halves ? { label: t('scan.merge.join'), onPress: () => void joinHalves(scan.id, t) } : undefined) : null,
    check.loose > 0 && !table ? row('loose', t('scan.check.loose', { count: check.loose }), { label: t('scan.check.show'), onPress: () => void markScan(scan.id, { call: 'loose' }, t) }) : null,
    dirty && !table && !walls?.halves ? row('next', t('scan.check.next', { name: dirty.name }), { label: t('scan.check.goOn'), onPress: () => useStudio.getState().selectInTree({ kind: 'scan', id: dirty.id }) }) : null,
    other && !dirty && !table && !walls?.halves ? row('sides', t('scan.check.sides', { count: others.length }), { label: t('scan.merge.fitAll'), onPress: () => void (others.length > 1 ? layAll(scan.id, others.map(({ id }) => id), t) : layScan(scan.id, other.id, t)) }) : null,
    // Merged first: that closes some of the holes and moves the rims of the others.
    check.holes > 0 && !table ? row('holes', t('scan.check.holes', { count: check.holes, widest: number(check.widest, 1) }), first ? undefined : { label: t('scan.do.fill'), onPress: () => void fillScan(scan.id, t, (value) => number(value, 1)) }) : null,
    check.open && !first ? row('open', t('scan.fill.open')) : null,
    check.heavy && !first ? row('heavy', t('scan.check.heavy', { triangles: number(scan.triangles, 0) })) : null,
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
