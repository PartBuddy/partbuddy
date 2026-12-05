import { IconCheck, IconDownload, IconInfoCircle, IconSearch } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';

import type { EngineInfo, GeneralSettingsInfo } from '../../../shared/contract';
import { AssistantChoice, signedIn } from '../assistant/AgentChip';
import { AssistantSetup } from '../assistant/AssistantPanel';
import { selectedStatus, useAssistant } from '../assistant/store';
import { PrintProfilesEditor } from '../print/PrintProfilesEditor';
import { platform } from '../platform';
import { Button, buttonClass, pressable } from '../ui/Button';
import { AlertDialog, Dialog } from '../ui/Dialog';
import { Busy, ErrorState, StatusDot, type Tone } from '../ui/Feedback';
import { EnginePanel } from './EnginePanel';
import { ProjectsFolderField } from './SettingsDialog';

const STEPS = ['solidcraft', 'assistant', 'print', 'projects'] as const;
type Step = (typeof STEPS)[number];
type StepState = 'done' | 'open' | 'skipped';

const stateTone: Record<StepState, Tone> = { done: 'success', open: 'neutral', skipped: 'warning' };

/**
 * SolidCraft's releases; PartBuddy never installs it itself (ADR 0007). The release the app recommends comes from the
 * main process (`EngineInfo.recommended`), not from here, so a newer SolidCraft the app was not checked on is not what
 * a new user installs.
 */
const SOLIDCRAFT_RELEASE = 'https://github.com/tangency-labs/solidcraft/releases/tag/v';

/** Where SolidCraft stands: still read, missing, too old, found but running only after a restart, or ready. */
export type EngineState = 'searching' | 'missing' | 'tooOld' | 'restart' | 'ready';

export function engineStateOf(engine: EngineInfo | null): EngineState {
  if (!engine) return 'searching';
  if (!engine.path) return 'missing';
  // An unknown version still runs; only a known old one is refused.
  if (engine.support === 'tooOld') return 'tooOld';
  return engine.restartNeeded ? 'restart' : 'ready';
}

/** The number of a step in the stepper: a tick when done, filled while current, in the warning tone when skipped. */
function StepMark({ n, state, current }: { n: number; state: StepState; current: boolean }) {
  const look = current
    ? 'border-accent bg-accent text-on-accent'
    : state === 'done'
      ? 'border-success-border bg-success-subtle text-success'
      : state === 'skipped'
        ? 'border-warning-border bg-warning-subtle text-warning'
        : 'border-border-strong text-text-muted';
  return (
    <span aria-hidden className={`flex size-control-sm shrink-0 items-center justify-center rounded-full border text-xs font-semibold tabular-nums ${look}`}>
      {state === 'done' && !current ? <IconCheck className="size-icon-sm" stroke={2} /> : n}
    </span>
  );
}

/**
 * The first start (plan step B9, rebuilt after the target picture in UI 2027 A13): a setup in four steps built from the
 * same parts as the settings – find SolidCraft, choose and sign in to an assistant, printer and material, the project
 * folder. Every step can be opened from the stepper and says whether it is done, open or skipped. "Skip setup" ends it
 * for good; Escape asks first, so a stray key does not skip it for ever. Shown once.
 */
export function FirstStart() {
  const { t } = useTranslation();
  const [info, setInfo] = useState<GeneralSettingsInfo | null>(null);
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [index, setIndex] = useState(0);
  /**
   * The steps shown so far and the furthest one: printer and folder work with what PartBuddy filled in, so seeing them
   * is enough; a step not done with a later one already shown was skipped.
   */
  const [seen, setSeen] = useState<ReadonlySet<Step>>(new Set(['solidcraft']));
  const [furthest, setFurthest] = useState(0);
  const [engine, setEngine] = useState<EngineInfo | null>(null);
  /** A new search for SolidCraft mounts the program panel anew, which reads it again. */
  const [search, setSearch] = useState(0);
  const assistant = selectedStatus(useAssistant((s) => s.state));

  useEffect(() => {
    let live = true;
    void platform()
      .settings.general()
      .then((general) => {
        if (!live) return;
        setInfo(general);
        setOpen(!general.setupDone);
      });
    // Read here as well, so the stepper knows SolidCraft's state even when step 1 is left before its panel has read it.
    void platform()
      .solidcraft.engine()
      .then((next) => {
        if (live) setEngine(next);
      })
      .catch((failure: unknown) => {
        console.warn('PartBuddy: checking SolidCraft for the first start failed', failure);
      });
    return () => {
      live = false;
    };
  }, []);

  const finish = () => {
    setAsking(false);
    setOpen(false);
    void platform().settings.finishSetup();
  };
  const step: Step = STEPS[index] ?? 'solidcraft';
  const last = index === STEPS.length - 1;
  const go = (to: number) => {
    setSeen((was) => new Set(was).add(STEPS[to] ?? 'solidcraft'));
    setFurthest((was) => Math.max(was, to));
    setIndex(to);
  };

  const engineState = engineStateOf(engine);
  const engineReady = engineState === 'ready';
  const ready: Record<Step, boolean> = {
    solidcraft: engineReady,
    assistant: signedIn(assistant),
    print: seen.has('print'),
    projects: seen.has('projects') && Boolean(info?.projectsFolder),
  };
  const stateOf = (name: Step, n: number): StepState => (ready[name] ? 'done' : furthest > n ? 'skipped' : 'open');
  const current = stateOf(step, index);
  // SolidCraft's own state says more than "open": searching, missing, too old or waiting for a restart.
  const engineNote = step === 'solidcraft' && current !== 'done' && engineState !== 'ready' ? engineState : null;
  const progress = t('firstStart.progress', { step: index + 1, count: STEPS.length, name: t(`firstStart.step.${step}`) });

  return (
    <Dialog
      isOpen={open}
      onClose={() => setAsking(true)}
      isDismissable={false}
      closeButton={false}
      raised
      size="lg"
      title={t(`firstStart.title.${step === 'solidcraft' && (engineState === 'ready' || engineState === 'restart') ? 'solidcraftFound' : step}`)}
      headExtra={
        <span data-testid="first-start-state" data-state={current} data-engine={engineNote ?? undefined}>
          {engineNote ? (
            <StatusDot tone={engineNote === 'searching' ? 'neutral' : 'warning'} label={t(`firstStart.engine.${engineNote}`)} />
          ) : (
            <StatusDot tone={stateTone[current]} label={t(`firstStart.state.${current}`)} />
          )}
        </span>
      }
      lead={
        <ol
          aria-label={progress}
          className="flex items-center gap-2 rounded-lg bg-surface-sunken p-2"
          data-testid="first-start-steps"
        >
          {STEPS.map((name, n) => {
            const state = stateOf(name, n);
            return (
              <li key={name} className="flex min-w-0 flex-1 items-center gap-2 last:flex-none">
                <AriaButton
                  aria-current={n === index ? 'step' : false}
                  onPress={() => {
                    if (n !== index) go(n);
                  }}
                  className={`flex h-control-sm min-w-0 items-center gap-2 rounded-full pr-2 text-sm hover:bg-surface-hover ${pressable}`}
                  data-testid={`first-start-step-${name}`}
                  data-state={state}
                >
                  <StepMark n={n + 1} state={state} current={n === index} />
                  <span className={`truncate ${n === index ? 'font-semibold text-text' : 'text-text-muted'}`}>{t(`firstStart.step.${name}`)}</span>
                  <span className="sr-only">{t(`firstStart.state.${state}`)}</span>
                </AriaButton>
                {n < STEPS.length - 1 ? <span aria-hidden className="h-hairline min-w-2 flex-1 bg-border-strong" /> : null}
              </li>
            );
          })}
        </ol>
      }
      // One height for every step, so the buttons below stay where they are; never taller than the window allows.
      className="max-h-[min(var(--cs-size-dialog-max-height),calc(100dvh_-_4rem))] min-h-[min(var(--cs-size-dialog-steps),var(--cs-size-dialog-max-height),calc(100dvh_-_4rem))]"
      // Only the step's content scrolls; the hint below it stays in sight in a small window.
      bodyClassName="flex flex-col gap-3 px-5 pb-4"
      testId="first-start"
      data={{ 'data-step': step }}
      footer={
        <>
          <Button variant="quiet" onPress={finish} data-testid="first-start-skip">
            {t('firstStart.skip')}
          </Button>
          <span className="flex-1" />
          <Button isDisabled={index === 0} disabledReason={t('firstStart.firstStep')} onPress={() => go(index - 1)} data-testid="first-start-back">
            {t('firstStart.back')}
          </Button>
          <Button variant="primary" onPress={() => (last ? finish() : go(index + 1))} data-testid="first-start-next">
            {last ? t('firstStart.done') : t('firstStart.next')}
          </Button>
        </>
      }
    >
      {/* The step's name, said when it changes: the focus stays on Next. */}
      <span className="sr-only" aria-live="polite">
        {progress}
      </span>
      <div className="-mx-5 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5">
        {step === 'solidcraft' ? (
          <>
            <p className="text-sm text-text">{t('firstStart.solidcraft')}</p>
            {engine && (engineState === 'missing' || engineState === 'tooOld') ? (
              <ErrorState
                compact
                text={engine.path ? t('firstStart.solidcraftTooOld', { recommended: engine.recommended }) : t('firstStart.solidcraftMissing')}
                testId="first-start-engine-missing"
                action={
                  <>
                    <a href={`${SOLIDCRAFT_RELEASE}${engine.recommended}`} target="_blank" rel="noreferrer" className={buttonClass('secondary', 'sm')} data-testid="first-start-download">
                      <IconDownload className="size-icon-sm" aria-hidden />
                      {t('firstStart.download', { version: engine.recommended })}
                    </a>
                    <Button size="sm" onPress={() => setSearch((n) => n + 1)} data-testid="first-start-search">
                      <IconSearch className="size-icon-sm" aria-hidden />
                      {t('firstStart.search')}
                    </Button>
                  </>
                }
              />
            ) : null}
            <EnginePanel key={search} onInfo={setEngine} />
          </>
        ) : step === 'assistant' ? (
          <>
            <p className="text-sm text-text">{t('firstStart.assistant')}</p>
            <AssistantChoice setup />
            <AssistantSetup />
          </>
        ) : step === 'print' ? (
          <>
            <p className="text-sm text-text">{t('firstStart.print')}</p>
            <PrintProfilesEditor />
          </>
        ) : info ? (
          <>
            <p className="text-sm text-text">{t('firstStart.projects')}</p>
            <ProjectsFolderField info={info} onChange={setInfo} titled={false} />
          </>
        ) : (
          <Busy label={t('firstStart.loading')} />
        )}
      </div>
      <p className="flex shrink-0 items-center gap-2 pt-1 text-sm text-text-muted">
        <IconInfoCircle className="size-icon-sm shrink-0" aria-hidden />
        {t('firstStart.later')}
      </p>
      {/* Inside, so it takes the raised layer of the first start. */}
      <AlertDialog
        isOpen={asking}
        onClose={() => setAsking(false)}
        tone="primary"
        title={t('firstStart.skipQuestion')}
        body={t('firstStart.skipBody')}
        confirmLabel={t('firstStart.skipConfirm')}
        cancelLabel={t('firstStart.skipCancel')}
        onConfirm={finish}
        testId="first-start-skip-question"
        confirmTestId="first-start-skip-confirm"
        cancelTestId="first-start-skip-cancel"
      />
    </Dialog>
  );
}
