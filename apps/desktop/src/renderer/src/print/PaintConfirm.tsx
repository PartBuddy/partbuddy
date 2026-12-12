import { useTranslation } from 'react-i18next';
import { IconAlertTriangle } from '@tabler/icons-react';

import type { ExportTarget } from '../state/store';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';

/** A send to a slicer that would lose what is painted on parts of its project. */
export interface LostPaint {
  target: ExportTarget;
  parts: string[];
}

/** Asks before PartBuddy puts a new shape where the user painted in the slicer: paint hangs on triangles and cannot follow. */
export function PaintConfirm({ paint, onClose, onConfirm }: { paint: LostPaint | null; onClose: () => void; onConfirm: (target: ExportTarget) => void }) {
  const { t } = useTranslation();
  return (
    <Dialog
      isOpen={paint !== null}
      onClose={onClose}
      role="alertdialog"
      closeButton={false}
      title={t('actions.paint.title')}
      icon={<IconAlertTriangle className="size-icon shrink-0 text-warning" aria-hidden />}
      testId="paint-confirm"
      bodyClassName="flex flex-col gap-3 overflow-y-auto px-5 py-4"
      footer={
        <>
          <Button onPress={onClose} data-testid="paint-confirm-cancel" autoFocus className="data-[focused]:focus-ring">
            {t('actions.paint.cancel')}
          </Button>
          <Button
            data-testid="paint-confirm-go"
            onPress={() => {
              if (paint) onConfirm(paint.target);
              onClose();
            }}
          >
            {t('actions.paint.go')}
          </Button>
        </>
      }
    >
      <p className="text-sm text-text">{t('actions.paint.body', { parts: paint?.parts.join(', ') ?? '' })}</p>
    </Dialog>
  );
}
