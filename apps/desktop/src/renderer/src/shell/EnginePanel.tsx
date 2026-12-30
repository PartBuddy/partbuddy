import { IconChevronRight } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton, Disclosure, DisclosurePanel } from 'react-aria-components';

import type { EngineChoiceError, EngineInfo } from '../../../shared/contract';
import { platform } from '../platform';
import { Button, pressable } from '../ui/Button';
import { badgeClass, Busy, ErrorState, type Tone } from '../ui/Feedback';
import { rawMessage, showFailure } from '../ui/failure';

/** Where a SolidCraft release is downloaded; the version follows (the first start and the settings link there). */
export const SOLIDCRAFT_RELEASE = 'https://github.com/tangency-labs/solidcraft/releases/tag/v';

const supportTone: Record<EngineInfo['support'], Tone> = {
  recommended: 'success',
  // Supported works: green as well, not the warning colour a newcomer reads as trouble (polish round 3).
  supported: 'success',
  tooOld: 'danger',
  unknown: 'neutral',
};

/**
 * Which SolidCraft PartBuddy runs (R0, ADR 0024): the program, its version and whether PartBuddy
 * supports it, with a way to choose another program (such as a portable copy beside an installed
 * one). A new choice takes effect after a restart, so the open design never changes kernel. In
 * the first start and in the settings (B6); no Close of its own, the settings close as a whole (audit A-23).
 * `onInfo` hears every state it reads or chooses (the first start shows its step state from it).
 */
export function EnginePanel({ onInfo }: { onInfo?: (info: EngineInfo) => void } = {}) {
  const { t } = useTranslation();
  const [info, setInfo] = useState<EngineInfo | null>(null);
  const [error, setError] = useState<EngineChoiceError | null>(null);
  /** The choice that runs (`auto` or `choose`): its button spins, the other waits. */
  const [busy, setBusy] = useState<'auto' | 'choose' | null>(null);

  // Why the check failed (raw, for "Details"): without it "Checking …" stood for ever (audit SH-274).
  const [readError, setReadError] = useState<string | null>(null);
  const [reads, setReads] = useState(0);

  useEffect(() => {
    if (info) onInfo?.(info);
  }, [info, onInfo]);

  useEffect(() => {
    let current = true;
    void platform()
      .solidcraft.engine()
      .then((next) => {
        if (!current) return;
        setInfo(next);
        setError(null);
      })
      .catch((failure: unknown) => {
        console.warn('PartBuddy: checking SolidCraft failed', failure);
        if (current) setReadError(rawMessage(failure));
      });
    return () => {
      current = false;
    };
  }, [reads]);

  const choose = async (automatic: boolean) => {
    setBusy(automatic ? 'auto' : 'choose');
    try {
      const result = await platform().solidcraft.chooseEngine(automatic);
      setInfo(result.info);
      if (!result.cancelled) setError(result.error);
    } catch (failure) {
      showFailure(failure, t);
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
    {info ? (
      <div className="flex flex-col gap-3 text-sm text-text">
        <div className="flex flex-col gap-1">
          <span className="text-xs text-text-muted">{t('engine.path')}</span>
          <span className="break-all" data-testid="engine-path">
            {info.path ? info.path.replace(/\//g, '\\') : t('engine.none')}
          </span>
          <span className="text-xs text-text-subtle">
            {t(`engine.source.${info.source}`)}
            {/* The variable that sets it, written out instead of a hover-only title (audit SH-223). */}
            {info.source === 'override' ? <span className="ml-1">(PARTBUDDY_SOLIDCRAFT_EXE)</span> : null}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-text-muted">{t('engine.version')}</span>
          <span className="tabular-nums" data-testid="engine-version">
            {info.version ?? t('engine.unknownVersion')}
          </span>
          {info.path && info.support !== 'unknown' ? (
            <span className={badgeClass(supportTone[info.support])} data-testid="engine-support">
              {t(`engine.support.${info.support}`)}
            </span>
          ) : null}
        </div>
        {info.support === 'recommended' || info.support === 'supported' ? <p className="text-text-muted">{t('engine.works')}</p> : null}
        {/* The versions in detail, for those who want to know; folded so the first start stays short. */}
        {/* A React Aria disclosure: a 24 px target with the app's chevron instead of the native summary (audit SH-267). */}
        <Disclosure className="group text-text-muted" data-testid="engine-details">
          <AriaButton slot="trigger" className={`-ml-1 inline-flex h-control-sm items-center gap-1 rounded-sm px-1 text-sm hover:text-text ${pressable}`}>
            <IconChevronRight className="size-icon-sm shrink-0 transition-transform group-data-[expanded]:rotate-90 motion-reduce:transition-none" aria-hidden />
            {t('engine.detailsTitle')}
          </AriaButton>
          <DisclosurePanel>
            <p className="mt-1 max-w-chat-max">{t('engine.hint', { recommended: info.recommended, minimum: info.minimum })}</p>
          </DisclosurePanel>
        </Disclosure>
        {error ? (
          <p role="alert" className="rounded-md bg-danger-subtle px-3 py-2 text-danger" data-testid="engine-error">
            {t(`engine.error.${error}`, { minimum: info.minimum })}
          </p>
        ) : null}
        {info.restartNeeded ? (
          <p role="status" className="rounded-md bg-warning-subtle px-3 py-2 text-text" data-testid="engine-restart-hint">
            {t('engine.restartHint')}
          </p>
        ) : null}
      </div>
    ) : readError !== null ? (
      <ErrorState
        text={t('engine.readFailed')}
        detail={readError}
        onRetry={() => {
          setReadError(null);
          setReads((count) => count + 1);
        }}
        testId="engine-read-failed"
      />
    ) : (
      <Busy label={t('engine.reading')} />
    )}
    <div className="flex flex-wrap justify-end gap-2">
      {info?.source === 'setting' ? (
        <Button isPending={busy === 'auto'} isDisabled={busy === 'choose'} disabledReason={t('reasons.waitForAction')} onPress={() => void choose(true)} data-testid="engine-automatic">
          {t('engine.automatic')}
        </Button>
      ) : null}
      <Button
        isPending={busy === 'choose'}
        isDisabled={busy === 'auto' || info?.source === 'override'}
        disabledReason={info?.source === 'override' ? t('engine.source.override') : t('reasons.waitForAction')}
        onPress={() => void choose(false)}
        data-testid="engine-choose"
      >
        {t('engine.choose')}
      </Button>
      {info?.restartNeeded ? (
        <Button variant="primary" onPress={() => void platform().relaunch()} data-testid="engine-restart">
          {t('engine.restart')}
        </Button>
      ) : null}
    </div>
    </>
  );
}
