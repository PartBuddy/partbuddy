import { IconDownload } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useStudio, type ScanModel } from '../state/store';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/Choice';
import type { ScanSmaller } from '../workers/scan.worker';
import { saveScan, shrinkScan } from './actions';

/** How far (mm) the saved mesh may lie from the scan; 0 keeps every triangle. */
const STEPS = ['0', '0.02', '0.05', '0.1', '0.2'] as const;

/** Saves the scan for another program, on wish with fewer triangles; the scan in the project stays as it is. */
export function ScanExport({ scan }: { scan: ScanModel }) {
  const { t, i18n } = useTranslation();
  const busy = useStudio((s) => s.scanBusy);
  const [within, setWithin] = useState<(typeof STEPS)[number]>('0');
  const [smaller, setSmaller] = useState<ScanSmaller | null>(null);
  const number = (value: number, digits = 0) => new Intl.NumberFormat(i18n.language, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
  return (
    <section aria-label={t('scan.export.title')} className="flex flex-col gap-2">
      <h4 className="px-1 text-xs font-medium text-text-subtle">{t('scan.export.title')}</h4>
      <SegmentedControl
        aria-label={t('scan.export.within')}
        value={within}
        isDisabled={busy}
        options={STEPS.map((id) => ({ id, label: id === '0' ? t('scan.export.all') : new Intl.NumberFormat(i18n.language).format(Number(id)), ...(id === '0' ? {} : { tooltip: t('scan.export.upTo', { size: new Intl.NumberFormat(i18n.language).format(Number(id)) }) }), testId: `scan-export-${id}` }))}
        onChange={(next) => {
          setSmaller(null);
          setWithin(next);
          if (next !== '0') void shrinkScan(scan.id, Number(next), t).then((made) => (made ? setSmaller(made) : setWithin('0')));
        }}
      />
      <p className="px-1 text-xs text-text-muted tabular-nums" role="status" data-testid="scan-export-size" data-triangles={smaller?.triangles}>
        {smaller ? t('scan.export.smaller', { from: number(scan.triangles), to: number(smaller.triangles), usual: number(smaller.usual, 2), most: number(smaller.most, 2) }) : within === '0' ? t('scan.export.triangles', { triangles: number(scan.triangles) }) : t('scan.export.working')}
      </p>
      <div className="flex gap-2">
        {(['stl', '3mf'] as const).map((format) => (
          <Button key={format} size="sm" isDisabled={busy} onPress={() => void saveScan(scan.id, Number(within), format, t)} data-testid={`scan-save-${format}`}>
            <IconDownload className="size-icon-sm" aria-hidden />
            {t('scan.export.save', { format: format.toUpperCase() })}
          </Button>
        ))}
      </div>
    </section>
  );
}
