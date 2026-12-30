import { useTranslation } from 'react-i18next';
import { IconAlertTriangle } from '@tabler/icons-react';

import type { ExportTarget } from '../state/store';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';

/** A send to a slicer that would take parts out of its project, or what is painted on them. */
export interface SlicerLoss {
  target: ExportTarget;
  painted: string[];
  dropped: string[];
}

/**
 * Asks before PartBuddy writes over the slicer's project in a way that loses the user's work there: a part gone from the
 * design goes with its settings, and paint hangs on triangles and cannot follow a new shape.
 */
export function SlicerLossConfirm({ loss, onClose, onConfirm }: { loss: SlicerLoss | null; onClose: () => void; onConfirm: (target: ExportTarget) => void }) {
  const { t } = useTranslation();
  return (
    <Dialog
      isOpen={loss !== null}
      onClose={onClose}
      role="alertdialog"
      closeButton={false}
      title={t('actions.slicerLoss.title')}
      icon={<IconAlertTriangle className="size-icon shrink-0 text-warning" aria-hidden />}
      testId="slicer-loss"
      bodyClassName="flex flex-col gap-3 overflow-y-auto px-5 py-4"
      footer={
        <>
          <Button onPress={onClose} data-testid="slicer-loss-cancel" autoFocus className="data-[focused]:focus-ring">
            {t('actions.slicerLoss.cancel')}
          </Button>
          <Button
            data-testid="slicer-loss-go"
            onPress={() => {
              if (loss) onConfirm(loss.target);
              onClose();
            }}
          >
            {t('actions.slicerLoss.go')}
          </Button>
        </>
      }
    >
      {loss && loss.dropped.length > 0 ? <p className="text-sm text-text">{t('actions.slicerLoss.dropped', { parts: loss.dropped.join(', ') })}</p> : null}
      {loss && loss.painted.length > 0 ? <p className="text-sm text-text">{t('actions.slicerLoss.painted', { parts: loss.painted.join(', ') })}</p> : null}
      <p className="text-sm text-text">{t('actions.slicerLoss.kept')}</p>
    </Dialog>
  );
}
