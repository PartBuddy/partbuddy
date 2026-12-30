import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconAlertCircle, IconAlertTriangle, IconLoader2 } from '@tabler/icons-react';

import { useStudio, type ExportTarget } from '../state/store';
import { Button } from '../ui/Button';
import { useFindingText, useLackingLines } from './PrintCheckChip';
import { asksBeforeExport, checkNow } from './report';
import { Dialog } from '../ui/Dialog';

/**
 * Asks once before an export while the ready-to-print check is red (decided 2026-11-05): the user
 * may know better, so it only asks, it does not stop the export. It asks the same while SolidCraft still measures
 * gaps and joints, or when that measure failed (audit X-1): one pattern, and the dialog follows the light, so the user
 * sees the measure come in and decides then. Waiting instead would need a progress and a cancel of its own.
 * UI 2027, A17: the findings named without a colour (WCAG 1.4.1), the measure under way shown as such, and "Export
 * anyway" no longer the primary button: the risky choice is not the one offered first.
 */
export function ExportConfirm({ onConfirm }: { onConfirm: (target: ExportTarget) => void }) {
  const { t } = useTranslation();
  const format = useStudio((s) => s.exportConfirm);
  const setFormat = useStudio((s) => s.setExportConfirm);
  // Selected as it is and read after: a fresh `[]` from the selector would re-render forever.
  const stored = useStudio((s) => s.printCheck);
  const model = useStudio((s) => s.model);
  const connection = useStudio((s) => s.connection);
  const check = checkNow(stored, model, connection);
  // Whether it was still measuring when the dialog opened: only then is "finished in the meantime" news.
  const [openedMeasuring, setOpenedMeasuring] = useState<boolean | null>(null);
  if (format === null && openedMeasuring !== null) setOpenedMeasuring(null);
  if (format !== null && openedMeasuring === null) setOpenedMeasuring(check?.measuring === true);
  const findings = check?.result.findings ?? [];
  const text = useFindingText();
  const lacking = useLackingLines()(check?.unmeasured ?? [], true);
  const blocking = findings.filter((finding) => finding.severity === 'block');
  const close = () => setFormat(null);
  return (
    <Dialog
      isOpen={format !== null}
      onClose={close}
      role="alertdialog"
      closeButton={false}
      title={t('check.confirm.title')}
      icon={blocking.length > 0 ? <IconAlertCircle className="size-icon shrink-0 text-danger" aria-hidden /> : <IconAlertTriangle className="size-icon shrink-0 text-warning" aria-hidden />}
      testId="export-confirm"
      bodyClassName="flex flex-col gap-3 overflow-y-auto px-5 py-4"
      footer={
        <>
          <Button onPress={close} data-testid="export-confirm-cancel" autoFocus className="data-[focused]:focus-ring">
            {t('check.confirm.cancel')}
          </Button>
          <Button
            data-testid="export-confirm-go"
            onPress={() => {
              if (format) onConfirm(format);
              close();
            }}
          >
            {t('check.confirm.go')}
          </Button>
        </>
      }
    >
      {blocking.length > 0 ? (
        <>
          <p className="text-sm text-text">{t('check.confirm.body')}</p>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-text" data-testid="export-confirm-findings">
            {blocking.map((finding, i) => (
              <li key={`${finding.kind}-${String(i)}`}>{text(finding)}</li>
            ))}
          </ul>
        </>
      ) : null}
      <div role="status" className="flex flex-col gap-3 empty:hidden">
        {check?.measuring ? (
          <p className="flex items-start gap-2 text-sm text-text-muted">
            <IconLoader2 className="mt-hairline size-icon-sm shrink-0 animate-spin motion-reduce:animate-none" aria-hidden />
            {t('check.confirm.measuring')}
          </p>
        ) : null}
        {lacking.map((line) => (
          <p key={line} className="text-sm text-text-muted">
            {line}
          </p>
        ))}
        {/* The measure came in green while the dialog stood open. */}
        {openedMeasuring && !asksBeforeExport(stored, model, connection) ? <p className="text-sm text-text-muted">{t('check.confirm.done')}</p> : null}
      </div>
    </Dialog>
  );
}
