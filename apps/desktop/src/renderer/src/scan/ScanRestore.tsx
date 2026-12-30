import { IconPuzzle } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';

import { useStudio, type ScanModel } from '../state/store';
import { Button } from '../ui/Button';
import { Radio, RadioGroup, SegmentedControl } from '../ui/Choice';
import { completeScan, insertPiece, leaveScanTools, restoreScan } from './actions';

/** Room for the glue between the piece and the break, in mm. */
const GAPS = ['0.1', '0.2', '0.3'] as const;
type Gap = (typeof GAPS)[number];

/** What broke off: a click on the break, one of up to three proposals, then the piece to glue on or the whole part to rebuild. */
export function ScanRestore({ scan }: { scan: ScanModel }) {
  const { t, i18n } = useTranslation();
  const busy = useStudio((s) => s.scanBusy);
  const tool = useStudio((s) => s.scanTool);
  const restore = useStudio((s) => s.scanRestore);
  const number = (value: number, digits: number) => new Intl.NumberFormat(i18n.language, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
  const active = tool === 'break' || restore !== null;
  return (
    <section aria-label={t('scan.restore.title')} className="flex flex-col gap-2">
      <h4 className="px-1 text-xs font-medium text-text-subtle">{t('scan.restore.title')}</h4>
      <Button
        size="sm"
        variant={active ? 'primary' : 'secondary'}
        aria-pressed={active}
        isDisabled={busy}
        onPress={() => {
          leaveScanTools();
          if (!active) useStudio.setState({ scanTool: 'break', measuring: false });
        }}
        className="justify-start"
        data-testid="scan-break"
      >
        <IconPuzzle className="size-icon-sm" aria-hidden />
        {t('scan.restore.pick')}
      </Button>
      {tool === 'break' && busy ? (
        <p className="px-1 text-xs text-text-muted" role="status">
          {t('scan.restore.working')}
        </p>
      ) : null}
      {restore ? (
        <div className="flex flex-col gap-2 rounded-md bg-surface-sunken p-2" data-testid="scan-restore">
          <RadioGroup label={t('scan.restore.choose')} value={String(restore.chosen)} isDisabled={busy} onChange={(next) => useStudio.setState({ scanRestore: { ...restore, chosen: Number(next) } })}>
            {restore.proposals.map(({ source, join }, i) => (
              <Radio key={i} value={String(i)} testId={`scan-proposal-${String(i)}`}>
                <span className="flex min-w-0 flex-col">
                  <span>{t(source.kind === 'mirror' ? 'scan.restore.mirror' : source.count === null ? 'scan.restore.round' : source.count === 1 ? 'scan.restore.turned' : 'scan.restore.divided', { count: source.kind === 'turn' ? (source.count ?? 0) : 0 })}</span>
                  <span className="text-xs text-text-muted">{t('scan.restore.join', { share: number(join.share * 100, 0) })}</span>
                </span>
              </Radio>
            ))}
          </RadioGroup>
          <p className="text-xs text-text-muted">{t('scan.restore.unsure')}</p>
          <SegmentedControl
            aria-label={t('scan.restore.gap')}
            value={String(restore.gap) as Gap}
            isDisabled={busy}
            options={GAPS.map((id) => ({ id, label: t('scan.restore.mm', { size: number(Number(id), 1) }), testId: `scan-gap-${id}` }))}
            onChange={(next) => void restoreScan(scan.id, restore.at, Number(next), t)}
          />
          <p className="text-xs text-text-muted">{t('scan.restore.gapHint')}</p>
          <Button size="sm" variant="primary" isDisabled={busy} onPress={() => void completeScan(scan.id, restore.chosen, t)} data-testid="scan-complete">
            {t('scan.restore.whole')}
          </Button>
          <Button size="sm" isDisabled={busy} onPress={() => void insertPiece(t)} data-testid="scan-piece">
            {t('scan.restore.piece')}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
