import { IconStack2 } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useStudio, type ScanModel } from '../state/store';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/Choice';
import { NumberField } from '../ui/Field';
import { shellScan } from './actions';

/** A wall (mm) thinner than two lines of a common nozzle does not print; nobody needs a scan thicker than `most`. */
const THICKNESS = { least: 0.8, first: 2, most: 20 } as const;

/** A thin part scanned from one side only gets a wall, to be printed as it is. Only where a side of the scan is open. */
export function ScanShell({ scan }: { scan: ScanModel }) {
  const { t, i18n } = useTranslation();
  const busy = useStudio((s) => s.scanBusy);
  const wall = useStudio((s) => s.scanWall);
  const [thickness, setThickness] = useState<number>(THICKNESS.first);
  const [side, setSide] = useState<'in' | 'out'>('in');
  const [asked, setAsked] = useState(false);
  if (!scan.check?.open && !wall) return null;
  return (
    <section aria-label={t('scan.shell.title')} className="flex flex-col gap-2" data-testid="scan-shell">
      <h4 className="px-1 text-xs font-medium text-text-subtle">{t('scan.shell.title')}</h4>
      {wall ? (
        <p className="px-1 text-xs text-text tabular-nums" role="status" data-testid="scan-shell-least">
          {t('scan.shell.least', { least: new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(wall.thickness) })}
        </p>
      ) : (
        <div className="flex flex-col gap-2 px-1">
          <p className="text-xs text-text-muted">{t('scan.shell.hint')}</p>
          <NumberField label={t('scan.shell.thickness')} size="sm" unit="mm" value={thickness} minValue={THICKNESS.least} maxValue={THICKNESS.most} step={0.2} isDisabled={busy} onChange={(value) => Number.isFinite(value) && setThickness(value)} formatOptions={{ maximumFractionDigits: 2 }} inputTestId="scan-shell-thickness" />
          <SegmentedControl aria-label={t('scan.shell.side')} value={side} isDisabled={busy} options={(['in', 'out'] as const).map((id) => ({ id, label: t(`scan.shell.${id}`), testId: `scan-shell-${id}` }))} onChange={setSide} />
          <p className="text-xs text-text-muted">{t('scan.shell.sides')}</p>
          {(scan.check?.holes ?? 0) > 0 ? <p className="text-xs text-text">{t('scan.shell.holes')}</p> : null}
          <Button
            size="sm"
            isDisabled={busy}
            onPress={() => {
              setAsked(true);
              void shellScan(scan.id, thickness, side, t).finally(() => setAsked(false));
            }}
            className="justify-start"
            data-testid="scan-shell-make"
          >
            <IconStack2 className="size-icon-sm" aria-hidden />
            {t('scan.shell.make')}
          </Button>
          {asked ? (
            <p className="text-xs text-text-muted" role="status">
              {t('scan.shell.working')}
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}
