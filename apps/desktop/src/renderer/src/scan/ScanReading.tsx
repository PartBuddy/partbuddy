import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useStudio } from '../state/store';
import { Busy } from '../ui/Feedback';
import { useSelectedScan } from './ScanPanel';

/** Most steps on a small scan are done before this; a line that only flashes tells nothing. */
const SHOWN_AFTER_MS = 400;

/** Whether a step on a scan has been running long enough to say so. */
function useLongStep(): boolean {
  // Laying scans on each other says in its own panel what it does (ScanMerge.tsx).
  const busy = useStudio((s) => s.scanBusy && s.scanMerge === null);
  const [long, setLong] = useState(false);
  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => {
      setLong(true);
    }, SHOWN_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setLong(false);
    };
  }, [busy]);
  return busy && long;
}

/** Says in the view what a scan is waited for: read (a card in the middle while nothing is shown yet, a line over what is) or worked on. */
export function ScanReading() {
  const { t } = useTranslation();
  const scans = useStudio((s) => s.scans);
  // A 3MF with several parts waits for the user, not for the reading (ScanPartDialog.tsx).
  const choices = useStudio((s) => s.scanChoices);
  const shown = useStudio((s) => s.model.status === 'ready' && (s.model.bodies.length > 0 || s.model.sketches.length > 0)) || scans.some((scan) => scan.geometry !== null);
  const working = useLongStep();
  const doing = useStudio((s) => s.scanDoing);
  const panel = useSelectedScan() !== null;
  // Read one after the other, in this order (useScans.ts).
  const [now, ...next] = scans.filter((scan) => scan.status === 'loading' && !choices.some((choice) => choice.scan === scan.id));
  if (!now && !working) return null;
  const label = now ? t('scan.reading.title', { name: now.name }) : t(`scan.working.${doing}`);
  const more = next.length > 0 ? <p className="text-sm text-text-muted">{t('scan.reading.next', { count: next.length })}</p> : null;
  // In the free part of the view: beside the panel of a selected scan, over the notices at the bottom right.
  if (shown) {
    return (
      <div className={`absolute inset-x-0 bottom-[120px] flex justify-center p-3 ${panel ? 'pl-[264px]' : ''}`}>
        <div className="flex max-w-dialog-sm flex-col gap-1 rounded-md border border-border bg-surface-raised px-3 py-2 shadow-2" role="status" data-testid="scan-reading">
          <Busy label={label} />
          {more}
          {now ? null : <p className="text-xs text-text-subtle">{t('scan.working.hint')}</p>}
        </div>
      </div>
    );
  }
  return (
    <div className="absolute inset-0 flex items-center justify-center p-3">
      <div className="flex w-dialog-sm max-w-full flex-col gap-2 rounded-lg border border-border bg-surface-raised p-5 shadow-2" role="status" data-testid="scan-reading">
        <Busy label={label} />
        {more}
        <p className="text-xs text-text-subtle">{t('scan.reading.hint')}</p>
      </div>
    </div>
  );
}
