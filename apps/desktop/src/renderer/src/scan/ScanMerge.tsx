import { IconAlertTriangle, IconLayersUnion } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useStudio, type ScanModel } from '../state/store';
import { Button } from '../ui/Button';
import { Select } from '../ui/Choice';
import { leaveScanTools } from './actions';
import { askPairs, joinScans, layScan } from './mergeActions';

/** A second scan of the same part, from its other side: laid on this one, how well it fits, then both as one. */
export function ScanMerge({ scan }: { scan: ScanModel }) {
  const { t, i18n } = useTranslation();
  const busy = useStudio((s) => s.scanBusy);
  const merge = useStudio((s) => s.scanMerge);
  const scans = useStudio((s) => s.scans);
  const [picked, setPicked] = useState<string | null>(null);
  const others = scans.filter((entry) => entry.id !== scan.id && entry.status === 'ready');
  // The two halves of the scan's own file are joined (ScanCheck.tsx).
  const own = merge?.other === scan.id;
  const other = own ? scan : others.find((entry) => entry.id === (merge?.other ?? picked)) ?? others[0];
  if (!other) return null;
  const number = (value: number, digits: number) => new Intl.NumberFormat(i18n.language, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
  const clicks = merge?.clicks;
  const fit = clicks ? undefined : merge?.laid?.[0]?.fit;
  return (
    <section aria-label={t('scan.merge.title')} className="flex flex-col gap-2">
      <h4 className="px-1 text-xs font-medium text-text-subtle">{t('scan.merge.title')}</h4>
      {others.length > 1 && !own ? <Select label={t('scan.merge.with')} value={other.id} isDisabled={busy || merge !== null} items={others.map(({ id, name }) => ({ id, label: name }))} onChange={setPicked} testId="scan-merge-with" /> : null}
      {merge ? null : (
        <Button size="sm" isDisabled={busy} onPress={() => void layScan(scan.id, other.id, t)} className="justify-start" data-testid="scan-merge">
          <IconLayersUnion className="size-icon-sm" aria-hidden />
          <span className="min-w-0 truncate">{t('scan.merge.lay', { name: other.name })}</span>
        </Button>
      )}
      {merge ? (
        <div className="flex flex-col gap-2 rounded-md bg-surface-sunken p-2 text-xs text-text" data-testid="scan-merge-panel" data-problem={fit?.problem ?? undefined}>
          {busy ? <p role="status">{t(merge.joining ? 'scan.merge.joining' : 'scan.merge.working')}</p> : null}
          {!busy && clicks ? (
            <>
              <p>{t(merge.laid?.length === 0 ? 'scan.merge.none' : (merge.laid?.length ?? 0) > 1 ? 'scan.merge.several' : 'scan.merge.same')}</p>
              <p role="status" className="font-medium" data-testid="scan-merge-hint">
                {t(clicks.length % 2 === 0 ? 'scan.merge.first' : 'scan.merge.second', { number: Math.floor(clicks.length / 2) + 1, name: clicks.length % 2 === 0 ? scan.name : other.name })}
              </p>
            </>
          ) : null}
          {!busy && fit ? (
            <>
              <p role="status" className="tabular-nums" data-testid="scan-merge-fit" data-off={fit.off.toFixed(3)}>
                {Number.isFinite(fit.off) ? t('scan.merge.fit', { off: number(fit.off, 2), most: number(fit.most, 2), shared: number(fit.shared * 100, 0), name: other.name }) : t('scan.merge.apart')}
              </p>
              {fit.problem ? (
                <div className="flex gap-1 rounded-md border border-warning-border bg-warning-subtle p-2" data-testid="scan-merge-problem">
                  <IconAlertTriangle className="size-icon-sm shrink-0 text-warning" aria-hidden />
                  <span className="min-w-0">{t(`scan.merge.problem.${fit.problem}`)}</span>
                </div>
              ) : null}
              <Button size="sm" variant={fit.problem ? 'secondary' : 'primary'} onPress={() => void joinScans(scan.id, t)} data-testid="scan-merge-join">
                {t(fit.problem ? 'scan.merge.anyway' : 'scan.merge.join')}
              </Button>
            </>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            {!busy && (fit || (clicks && clicks.length > 0)) ? (
              <Button size="sm" variant="quiet" onPress={askPairs} data-testid="scan-merge-points">
                {t(fit ? 'scan.merge.points' : 'scan.merge.again')}
              </Button>
            ) : null}
            <Button size="sm" onPress={leaveScanTools} data-testid="scan-merge-cancel">
              {t('scan.merge.cancel')}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
