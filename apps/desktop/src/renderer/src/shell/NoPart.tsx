import { IconRefresh } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';

import { platform } from '../platform';
import { useStudio } from '../state/store';
import { Button } from '../ui/Button';
import { EmptyState, ErrorState, Skeleton } from '../ui/Feedback';

/**
 * A tab of the project panel while there is no part to show (UI 2027, A16; concept section 3): loading while
 * SolidCraft is connected and the part is on its way, the error when it could not be read, otherwise empty with
 * what comes here; each with its next step. The tab stays, so the panel does not jump.
 */
export function NoPart({ body, testId }: { body: string; testId: string }) {
  const { t } = useTranslation();
  const model = useStudio((s) => s.model);
  const connected = useStudio((s) => s.connection.state === 'connected');
  const retry = () => {
    void platform().solidcraft.retry();
  };
  if (model.status === 'error') {
    return (
      <div className="p-3">
        <ErrorState text={t('viewer.errorTitle')} detail={model.message} onRetry={retry} testId={`${testId}-part-failed`} />
      </div>
    );
  }
  if (connected && model.status === 'waiting') {
    return (
      <div className="px-3 py-2">
        <Skeleton label={t('viewer.loading')} rows={4} testId={`${testId}-part-loading`} />
      </div>
    );
  }
  return (
    <EmptyState
      title={t('layout.empty.noPart')}
      body={body}
      // Without SolidCraft the next step is to look for it again; the view beside says why it is missing.
      action={
        connected ? undefined : (
          <Button size="sm" onPress={retry} data-testid={`${testId}-retry`}>
            <IconRefresh className="size-icon-sm" aria-hidden />
            {t('connection.retry')}
          </Button>
        )
      }
      testId={`${testId}-no-part`}
    />
  );
}
