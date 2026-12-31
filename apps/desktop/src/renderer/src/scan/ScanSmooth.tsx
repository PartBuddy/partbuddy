import { IconEraser, IconLasso, IconPointer, type Icon } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';

import { useStudio, type ScanModel, type ScanTool } from '../state/store';
import { Button } from '../ui/Button';
import { NumberField } from '../ui/Field';
import { smoothScan } from './actions';

/** Burrs and marker bumps smoothed where the user points, or the noise of the whole scan; edges stay. */
export function ScanSmooth({ scan, take }: { scan: ScanModel; take: (tool: ScanTool) => void }) {
  const { t } = useTranslation();
  const busy = useStudio((s) => s.scanBusy);
  const tool = useStudio((s) => s.scanTool);
  const size = useStudio((s) => s.scanSmooth);
  const pick = (id: 'smooth' | 'smoothLasso', key: string, Glyph: Icon) => (
    <Button size="sm" variant={tool === id ? 'primary' : 'secondary'} isDisabled={busy} aria-pressed={tool === id} onPress={() => take(id)} className="justify-start" data-testid={`scan-smooth-${key}`}>
      <Glyph className="size-icon-sm" aria-hidden />
      {t(`scan.smooth.${key}`)}
    </Button>
  );
  return (
    <section aria-label={t('scan.smooth.title')} className="flex flex-col gap-1">
      <h4 className="px-1 text-xs font-medium text-text-subtle">{t('scan.smooth.title')}</h4>
      {pick('smooth', 'click', IconPointer)}
      {tool === 'smooth' ? (
        <NumberField label={t('scan.smooth.size')} size="sm" unit="mm" value={size} minValue={1} maxValue={15} step={0.5} isDisabled={busy} onChange={(value) => Number.isFinite(value) && useStudio.setState({ scanSmooth: value })} formatOptions={{ maximumFractionDigits: 1 }} className="px-1" inputTestId="scan-smooth-size" />
      ) : null}
      {pick('smoothLasso', 'loop', IconLasso)}
      {tool === 'smooth' || tool === 'smoothLasso' ? (
        <p className="px-1 text-xs text-text-muted" role="status" data-testid="scan-smooth-hint">
          {t(`scan.hint.${tool}`)}
        </p>
      ) : null}
      <Button size="sm" isDisabled={busy} tooltip={t('scan.smooth.allHint')} onPress={() => void smoothScan(scan.id, null, t)} className="justify-start" data-testid="scan-smooth-all">
        <IconEraser className="size-icon-sm" aria-hidden />
        {t('scan.smooth.all')}
      </Button>
    </section>
  );
}
