import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';

import type { ConnectionStatus as Connection } from '../../../shared/contract';
import { platform } from '../platform';
import { useStudio } from '../state/store';
import { textActionClass } from '../ui/Button';
import { dotTone, type Tone } from '../ui/Feedback';
import { TextTip, tipTextClass } from '../ui/Tooltip';

function connectionTone(status: Connection): Tone {
  if (status.state === 'connected') return status.mirror === 'failed' ? 'warning' : status.mirror === 'rebuilding' ? 'info' : 'success';
  if (status.state === 'failed' || status.state === 'notInstalled') return 'danger';
  if (status.state === 'lost' || status.state === 'notRunning') return 'warning';
  return 'neutral';
}

/**
 * The version of the SolidCraft PartBuddy started with, as the engine settings know it (no new
 * process: the main process reads it once at start). Null while unknown or once another program waits
 * for a restart. shortcut: a SolidCraft window the user opened from another install shows this
 * version too; read the version from the connection if that ever matters.
 */
function useSolidCraftVersion(): string | null {
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    void platform()
      .solidcraft.engine()
      .then((info) => {
        if (current) setVersion(info.restartNeeded ? null : info.version);
      });
    return () => {
      current = false;
    };
  }, []);
  return version;
}

/**
 * The next step where SolidCraft is not there, with the ways the app already has: the SolidCraft settings, starting
 * it, or looking again (SH-029, SH-030, SH-035, SH-036).
 */
export function ConnectionAction({ state, testId = 'connection-action', whole = false }: { state: Connection['state']; testId?: string; whole?: boolean }) {
  const { t } = useTranslation();
  const [starting, setStarting] = useState(false);
  const action =
    state === 'notInstalled'
      ? { label: t('home.offline.settings'), name: null, run: () => useStudio.getState().setSettingsSection('solidcraft', 'engine') }
      : state === 'notRunning'
        ? {
            label: t('status.connectionStart'),
            // The short word on screen, the whole step for a screen reader (WCAG 2.5.3: the name holds what shows).
            name: t('connection.start'),
            run: () => {
              setStarting(true);
              void platform()
                .solidcraft.start()
                .finally(() => {
                  setStarting(false);
                });
            },
          }
        : state === 'lost' || state === 'failed'
          ? { label: t('connection.retry'), name: null, run: () => void platform().solidcraft.retry() }
          : null;
  if (!action) return null;
  return (
    <AriaButton onPress={action.run} aria-label={action.name ?? action.label} isPending={starting} className={`shrink-0 ${textActionClass}`} data-testid={testId}>
      {whole ? (action.name ?? action.label) : action.label}
    </AriaButton>
  );
}

/**
 * Whether PartBuddy reaches SolidCraft, first in the status bar (UI 2027, A11): a dot and the state in words, so the
 * colour is never the only sign (WCAG 1.4.1, SH-033); version and model revision on hover and focus.
 */
export function ConnectionStatus() {
  const { t } = useTranslation();
  const connection = useStudio((s) => s.connection);
  const version = useSolidCraftVersion();
  const name = t('solidcraft.label');
  const state = t(`solidcraft.${connection.state}`, { name });
  const rebuilding = connection.state === 'connected' && connection.mirror === 'rebuilding';
  const tip = [version ? `${name} ${version}` : null, connection.revision === undefined ? null : t('solidcraft.revision', { revision: connection.revision })]
    .filter(Boolean)
    .join(' · ');
  const shown = (
    <span
      className={`flex shrink-0 items-center gap-2 ${tip ? tipTextClass : ''}`}
      data-testid="connection-status"
      data-state={connection.state}
      data-engine={connection.engine}
      data-revision={connection.revision}
    >
      <span aria-hidden className={`size-dot shrink-0 rounded-full ${dotTone[connectionTone(connection)]}`} />
      {rebuilding ? t('solidcraft.rebuilding', { name }) : state}
    </span>
  );
  return (
    <span className="flex shrink-0 items-center gap-2">
      {/* Said when the connection changes, not at every rebuild of the model. */}
      <span className="sr-only" role="status">
        {state}
      </span>
      {tip ? (
        <TextTip label={tip} placement="top">
          {shown}
        </TextTip>
      ) : (
        shown
      )}
      <ConnectionAction state={connection.state} />
    </span>
  );
}
