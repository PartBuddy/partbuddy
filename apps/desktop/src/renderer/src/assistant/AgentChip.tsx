import { IconChevronDown, IconChevronRight, IconExternalLink } from '@tabler/icons-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton, Dialog, DialogTrigger, Disclosure, DisclosurePanel, Heading, Popover } from 'react-aria-components';

import type { AgentKind, AgentStatus, ModelChoice } from '../../../shared/contract';
import { useCommand } from '../commands/useCommand';
import { platform } from '../platform';
import { useStudio, type StudioState } from '../state/store';
import { StatusDot, badgeClass, dotTone } from '../ui/Feedback';
import { nextStatus, selectedStatus, useAssistant } from './store';
import { AssistantSetup } from './AssistantPanel';
import { Button, linkClass, pressable } from '../ui/Button';
import { TextTip, Tip, tipTextClass } from '../ui/Tooltip';
import { Radio, RadioGroup, SegmentedControl, Select } from '../ui/Choice';
import { POPOVER_OFFSET, popoverPanelClass } from '../ui/Overlay';

type T = ReturnType<typeof useTranslation>['t'];
type Tone = 'success' | 'neutral' | 'warning';

const hasBodies = (s: StudioState) => s.model.status === 'ready' && s.model.structure.bodies.length > 0;

const ROUTES: AgentKind[] = ['claude-code', 'chatgpt', 'local', 'opencode'];
const CHATGPT_USAGE = 'https://chatgpt.com/settings/usage';

export function signedIn(status: AgentStatus): boolean {
  return status.state === 'ready' || status.state === 'busy';
}


/** "Details" of the plan's limit: opens the assistant's menu on its usage. */
export const USAGE_EVENT = 'partbuddy:assistant-usage';

/** When a plan window is free again: the time today, the weekday and time later (one form in the menu and the composer). */
export function resetTime(at: number, language: string): string {
  const today = new Date(at).toDateString() === new Date().toDateString();
  return new Date(at).toLocaleString(language, today ? { hour: '2-digit', minute: '2-digit' } : { weekday: 'short', hour: '2-digit', minute: '2-digit' });
}

/** From this share of the context window on, a new chat is recommended. */
const CONTEXT_FULL = 0.8;
const contextShare = (status: AgentStatus) => (status.context ? Math.min(1, status.context.used / status.context.size) : 0);

/** From this share of a plan window on, the dot and the menu warn, as the composer does. */
const USAGE_HIGH = 0.8;

function toneOf(status: AgentStatus): Tone {
  if (signedIn(status)) return contextShare(status) >= CONTEXT_FULL || (status.usage ?? []).some((entry) => entry.used >= USAGE_HIGH) ? 'warning' : 'success';
  return status.state === 'checking' ? 'neutral' : 'warning';
}

/** The full status, as the menu shows it: version and plan, or what is missing. */
export function statusLabel(t: T, status: AgentStatus): string {
  if (!signedIn(status)) return t(`assistant.state.${status.agent}.${status.state}`);
  if (status.agent === 'chatgpt') return t('assistant.chatgpt.signedIn', { account: status.account ?? '', model: status.model ?? '' });
  if (status.agent === 'opencode') return t('assistant.opencode.ready', { version: status.version ?? '' });
  if (status.agent === 'local') return t('assistant.local.ready', { server: `${status.account ?? ''} ${status.version ?? ''}`.trim(), model: status.models?.find((model) => model.id === status.model)?.name ?? status.model ?? '' });
  // Not the plan's name: Claude Code reports an Ultra plan as "max" (seen 2026-11-06).
  const plan = status.method === 'claude.ai' ? t('assistant.plan') : t('assistant.apiKey');
  return t('assistant.signedIn', { plan, version: status.version ?? '' });
}

/** An effort level in words; levels PartBuddy does not know yet show as they come. */
export function effortLabel(t: T, effort: string): string {
  return t(`assistant.effort.level.${effort}`, { defaultValue: effort });
}

/** A model's name; Claude Code's own "Default (recommended)" in the interface language (polish round 1). */
function modelName(t: T, model: { id: string; name: string }): string {
  return model.id === 'default' ? t('assistant.model.defaultName') : model.name;
}

/** The model in use by its display name, and the effort when one is set (B1). */
function modelLabel(t: T, status: AgentStatus): string | null {
  if (!status.model) return null;
  const found = status.models?.find((model) => model.id === status.model);
  const name = found ? modelName(t, found) : status.model;
  return status.effort ? `${name} · ${effortLabel(t, status.effort)}` : name;
}

/** The short status on the chip: the route and the model with its effort, or the plan or what is missing. */
/**
 * A model's short description in the interface language for the known Claude families; other
 * models keep the text their provider sends (audit C-09).
 */
function modelDescription(t: T, id: string, original: string): string {
  const family = ['opus', 'sonnet', 'haiku'].find((name) => id.toLowerCase().includes(name));
  return family ? t(`assistant.model.describe.${family}`) : original;
}

/** The chip's own words after the provider: the model (or what is missing), the API key beside it; no effort. */
function chipDetail(t: T, status: AgentStatus): string {
  if (!signedIn(status)) return t(`assistant.chip.state.${status.state}`);
  const found = status.models?.find((model) => model.id === status.model);
  const model = (found ? modelName(t, found) : (status.model ?? '')).replace(/\s*\([^)]*\)/g, '');
  const apiKey = status.agent === 'claude-code' && status.method !== 'claude.ai' ? t('assistant.chip.apiKey') : null;
  return [apiKey, model].filter(Boolean).join(' · ') || t('assistant.chip.state.ready');
}

function chipLabel(t: T, status: AgentStatus): string {
  const route = t(`assistant.routes.${status.agent}`);
  let detail: string;
  if (!signedIn(status)) detail = t(`assistant.chip.state.${status.state}`);
  // On the chip without the plan's remarks in brackets ("Default (recommended)"); the menu shows them.
  else {
    const model = modelLabel(t, status)?.replace(/\s*\([^)]*\)/g, '');
    // Billed apart from the subscription: the chip always says so, beside the model.
    const apiKey = status.agent === 'claude-code' && status.method !== 'claude.ai' ? t('assistant.chip.apiKey') : null;
    detail = [apiKey, model].filter(Boolean).join(' · ');
  }
  return detail ? `${route} · ${detail}` : route;
}

const PHASES = ['plan', 'build', 'review'] as const;

/** A step's model as one entry of its list: model and effort, or the model alone. */
const stepId = (choice: ModelChoice | undefined) => (choice ? `${choice.model}|${choice.effort ?? ''}` : '');

/**
 * A model per step of the work (issue #446, Manuel 2026-11-15): automatic per step, each step's model kept for new
 * chats. A model picked in the list below pins this chat to it until "Automatic per step" again.
 */
function PhaseSection({ status }: { status: AgentStatus }) {
  const { t } = useTranslation();
  const api = platform().agent;
  const steps = status.phases;
  if (!steps) return null;
  if (status.pinned) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 px-2" data-testid="agent-pinned">
        <span className="text-xs text-text-muted">{t('assistant.phases.pinned')}</span>
        <Button
          size="sm"
          variant="text"
          onPress={() => {
            void api.automatic();
          }}
          data-testid="agent-automatic"
        >
          {t('assistant.phases.automatic')}
        </Button>
      </div>
    );
  }
  const items = (status.models ?? []).flatMap((model) =>
    (model.efforts.length > 0 ? model.efforts : [null]).map((effort) => ({
      id: stepId({ model: model.id, effort }),
      label: effort ? `${modelName(t, model)} · ${effortLabel(t, effort)}` : modelName(t, model),
    })),
  );
  // Folded, its line still says that it is on and with which models.
  const chosen = [...new Set(PHASES.flatMap((phase) => (status.models ?? []).filter((model) => model.id === steps[phase]?.model).map((model) => modelName(t, model))))];
  return (
    // Folded, so the menu fits a 900 px high window without scrolling (A15b).
    <Disclosure className="group flex flex-col px-2" data-testid="agent-phases">
      <AriaButton slot="trigger" className={`-ml-1 inline-flex h-control-sm items-center gap-1 self-start rounded-sm px-1 text-xs font-semibold text-text-muted hover:text-text ${pressable}`} data-testid="agent-phases-toggle">
        <IconChevronRight className="size-icon-sm shrink-0 transition-transform group-data-[expanded]:rotate-90 motion-reduce:transition-none" aria-hidden />
        {t('assistant.phases.title')}
        <span className="font-normal text-text-subtle" data-testid="agent-phases-models">
          {chosen.join(' · ')}
        </span>
      </AriaButton>
      <DisclosurePanel className="flex flex-col gap-2 pt-1">
        {PHASES.map((phase) => (
          <Select
            key={phase}
            label={t(`assistant.phases.${phase}`)}
            value={stepId(steps[phase])}
            items={items}
            onChange={(id) => {
              const [model = '', effort = ''] = id.split('|');
              void api.phaseModel(phase, { model, effort: effort || null });
            }}
            testId={`phase-${phase}`}
          />
        ))}
        <span className="text-xs text-text-subtle">{t('assistant.phases.hint')}</span>
      </DisclosurePanel>
    </Disclosure>
  );
}

/** More levels than this do not fit side by side in the menu (GPT-6.3 lists seven): they become a list. */
const EFFORTS_IN_A_ROW = 5;

/**
 * Model and effort of the selected route (B1, decided 2026-11-05): only what the plan offers, in
 * effect from the next answer, also in a running conversation; "Keep for new chats" stores it.
 */
function ModelChoiceSection({ status }: { status: AgentStatus }) {
  const { t } = useTranslation();
  const effortId = useId();
  const api = platform().agent;
  const models = status.models ?? [];
  if (!signedIn(status) || models.length === 0) return null;
  const current = models.find((model) => model.id === status.model) ?? models[0];
  if (!current) return null;
  const effort = status.effort ?? null;
  const choose = (choice: ModelChoice, asDefault = false) => {
    void api.chooseModel(choice, asDefault);
  };
  const kept = status.defaultChoice;
  const isDefault = kept?.model === current.id && (kept.effort ?? null) === effort;
  // With a model per step, the list below pins this chat to one model; without a pin no entry is chosen (issue #446).
  const stepped = status.phases !== undefined;
  const pinned = !stepped || status.pinned === true;
  return (
    <div className="flex flex-col gap-2 border-t border-border pt-2" data-testid="agent-model">
      <PhaseSection status={status} />
      <RadioGroup
        value={pinned ? current.id : null}
        onChange={(id) => {
          const next = models.find((model) => model.id === id);
          if (next) choose({ model: next.id, effort: effort !== null && next.efforts.includes(effort) ? effort : null });
        }}
        label={t(stepped ? 'assistant.phases.pin' : 'assistant.model.title')}
        className="px-2"
        listClassName="-mx-2 flex max-h-menu-max flex-col gap-hairline overflow-auto"
      >
        {models.map((model) => (
          <Radio key={model.id} value={model.id} testId="model-option">
            <span className="flex flex-col">
              <span className="text-sm text-text">{modelName(t, model)}</span>
              {model.description ? <span className="text-xs text-text-muted">{modelDescription(t, model.id, model.description)}</span> : null}
            </span>
          </Radio>
        ))}
      </RadioGroup>
      {pinned && current.efforts.length > EFFORTS_IN_A_ROW ? (
        <Select
          label={t('assistant.effort.title')}
          value={effort ?? ''}
          items={current.efforts.map((value) => ({ id: value, label: effortLabel(t, value) }))}
          onChange={(value) => {
            choose({ model: current.id, effort: value });
          }}
          className="px-2"
          testId="effort-select"
          itemTestId="effort-option"
        />
      ) : pinned && current.efforts.length > 0 ? (
        <div className="flex flex-col gap-1 px-2">
          <span id={effortId} className="text-xs font-medium text-text-muted">
            {t('assistant.effort.title')}
          </span>
          <SegmentedControl
            aria-labelledby={effortId}
            value={effort}
            options={current.efforts.map((value) => ({ id: value, label: effortLabel(t, value), testId: 'effort-option' }))}
            onChange={(value) => {
              choose({ model: current.id, effort: value });
            }}
          />
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2 px-2">
        <span className="text-xs text-text-subtle">{t('assistant.model.applies')}</span>
        {!pinned ? null : isDefault ? (
          <span className="text-xs text-text-muted" data-testid="model-is-default">
            {t('assistant.model.isDefault')}
          </span>
        ) : (
          <Button
            size="sm"
            variant="text"
            onPress={() => {
              choose({ model: current.id, effort }, true);
            }}
            data-testid="model-keep"
          >
            {t('assistant.model.keep')}
          </Button>
        )}
      </div>
    </div>
  );
}

/**
 * The assistant's route, model and effort, its state, usage and account actions (B1); in the chip's menu, in the
 * settings (B6) and on the first start. `setup`: the first start, where the model choice waits folded under
 * "Advanced" (usability U-01) and the sign-in card below has its own "Check again" (U-28). `menu`: the chip's menu,
 * where the sign-in card of a route that is not ready shows under the choice.
 */
export function AssistantChoice({ setup = false, menu = false, focusUsage = false }: { setup?: boolean; menu?: boolean; focusUsage?: boolean }) {
  const { t } = useTranslation();
  const state = useAssistant((s) => s.state);
  const status = nextStatus(selectedStatus(state), useStudio(hasBodies));
  const api = platform().agent;
  const ready = signedIn(status);
  return (
    <>
      <RadioGroup
        aria-label={t('assistant.route')}
        value={state.selected}
        onChange={(key) => {
          if (ROUTES.includes(key as AgentKind)) void api.select(key as AgentKind);
        }}
      >
        {ROUTES.map((kind) => (
          <Radio key={kind} value={kind}>
            <span className="flex flex-col">
              <span className="text-sm font-medium text-text">{t(`assistant.routes.${kind}`)}</span>
              <span className="text-xs text-text-muted">{t(`assistant.chip.describe.${kind}`)}</span>
            </span>
          </Radio>
        ))}
      </RadioGroup>
      {/* Sign-in or setup right under the choice: the chat's card, here too when the panel is folded. */}
      {menu && !ready ? <AssistantSetup /> : null}
      {setup ? (
        ready && (status.models ?? []).length > 0 ? (
          <details className="text-text-muted" data-testid="first-start-models">
            <summary className="cursor-pointer text-xs outline-none focus-visible:focus-ring">{t('firstStart.models')}</summary>
            <ModelChoiceSection status={status} />
          </details>
        ) : null
      ) : (
        <ModelChoiceSection status={status} />
      )}
      <div className="flex flex-col gap-2 border-t border-border pt-2">
        <span data-testid="agent-detail">
          <StatusDot tone={toneOf(status)} label={statusLabel(t, status)} />
        </span>
        {status.state === 'unavailable' && status.detail ? (
          // The reason shows here at once; the log file (Settings › About) has the history.
          <span className="break-words text-xs text-text-muted" data-testid="agent-reason">
            {status.detail}
          </span>
        ) : null}
        {status.usage && status.usage.length > 0 ? <UsageList usage={status.usage} focus={focusUsage} /> : null}
        {status.context ? (
          <span className={`text-xs tabular-nums ${contextShare(status) >= CONTEXT_FULL ? 'text-warning' : 'text-text-muted'}`} data-testid="agent-context">
            {t(contextShare(status) >= CONTEXT_FULL ? 'assistant.contextFull' : 'assistant.contextUsed', { used: contextShare(status), size: status.context.size })}
          </span>
        ) : null}
        {status.agent === 'chatgpt' && ready ? (
          // Sign in with ChatGPT reports no usage numbers; OpenAI's UI guidelines ask for this line and link instead.
          <span className="text-xs text-text-muted" data-testid="chatgpt-usage">
            {t('assistant.chatgpt.planInUse')} ·{' '}
            <a href={CHATGPT_USAGE} target="_blank" rel="noreferrer" className={linkClass}>
              {t('assistant.chatgpt.manageUsage')}
              <IconExternalLink className="ml-hairline inline size-icon-sm align-text-bottom" aria-hidden />
            </a>
          </span>
        ) : null}
        <AccountActions setup={setup || (menu && !ready)} status={status} />
      </div>
    </>
  );
}

/**
 * Check again, the subscription only, sign out, connect a provider: buttons of 24 px, not links of 12 (AS-284). Without
 * `Check again` where a sign-in card beside it has its own.
 */
function AccountActions({ setup, status }: { setup: boolean; status: AgentStatus }) {
  const { t } = useTranslation();
  const api = platform().agent;
  const [checking, setChecking] = useState(false);
  const actions = [
    setup ? null : (
      <Button
        key="refresh"
        size="sm"
        variant="text"
        isPending={checking}
        onPress={() => {
          setChecking(true);
          void api.refresh().finally(() => {
            setChecking(false);
          });
        }}
        data-testid="agent-refresh"
      >
        {t('assistant.refresh')}
      </Button>
    ),
    status.agent === 'claude-code' && status.apiBillingAllowed ? (
      <Button
        key="subscription"
        size="sm"
        variant="text"
        onPress={() => {
          void api.allowApiBilling(false);
        }}
      >
        {t('assistant.subscriptionOnly')}
      </Button>
    ) : null,
    status.agent === 'opencode' && signedIn(status) ? (
      // OpenCode's own sign-in in a window of its own: GitHub Copilot, an API key or OpenCode Zen (issue #489).
      <Button
        key="connect"
        size="sm"
        variant="text"
        onPress={() => {
          void api.signIn();
        }}
        data-testid="opencode-connect"
      >
        {t('assistant.opencode.connect')}
      </Button>
    ) : null,
    status.agent === 'chatgpt' && signedIn(status) ? (
      <Button
        key="sign-out"
        size="sm"
        variant="text"
        onPress={() => {
          void api.signOut();
        }}
      >
        {t('assistant.chatgpt.signOut')}
      </Button>
    ) : null,
  ].filter(Boolean);
  if (actions.length === 0) return null;
  return <div className="-mx-2 flex flex-wrap items-center gap-1">{actions}</div>;
}

/**
 * The assistant in the title bar (UI 2027 A15b, target picture `arbeitsbereich`, click dummy `ProviderMenu`): its
 * state as a dot, provider and model, the menu below with the route, model and effort, state and usage, sign-in
 * and account. A narrow bar keeps the dot and the model. The failure card's and the composer's "Details" and the
 * command search open the same menu (command `assistant.menu`).
 */
export function AgentChip() {
  const { t } = useTranslation();
  const state = useAssistant((s) => s.state);
  const status = nextStatus(selectedStatus(state), useStudio(hasBodies));
  const [open, setOpen] = useState(false);
  // "Details" at the plan's limit opens the menu on the usage, which sits below the choice (review A15b, round 1).
  const [toUsage, setToUsage] = useState(false);
  useCommand('assistant.menu', () => {
    setOpen(true);
  });
  useEffect(() => {
    const onUsage = () => {
      setToUsage(true);
      setOpen(true);
    };
    window.addEventListener(USAGE_EVENT, onUsage);
    return () => {
      window.removeEventListener(USAGE_EVENT, onUsage);
    };
  }, []);
  const full = chipLabel(t, status);
  const provider = t(`assistant.chip.provider.${status.agent}`);
  const detail = chipDetail(t, status);

  return (
    <DialogTrigger
      isOpen={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setToUsage(false);
      }}
    >
      <Tip label={full} placement="bottom">
        <AriaButton
          // The visible words start the name (WCAG 2.5.3); the tooltip adds the route in full and the effort.
          aria-label={t('assistant.chip.label', { status: `${provider} · ${detail}` })}
          className={`inline-flex h-control-md max-w-menu shrink-0 items-center gap-2 rounded-md border border-border bg-surface px-2 whitespace-nowrap text-text hover:border-border-hover hover:bg-surface-hover pressed:bg-surface-pressed ${pressable}`}
          data-testid="agent-status"
          data-route={status.agent}
          data-label={full}
        >
          <span aria-hidden className={`size-dot shrink-0 rounded-full ${dotTone[toneOf(status)]}`} />
          <span className="flex min-w-0">
            {/* A narrow bar keeps the model; the provider gives way first (A15b, 1024 × 640). */}
            <span className="shrink-0 whitespace-pre @max-5xl:hidden">{`${provider} · `}</span>
            <span className="max-w-menu-min min-w-0 truncate">{detail}</span>
          </span>
          <IconChevronDown className="size-icon shrink-0 text-text-muted" aria-hidden />
        </AriaButton>
      </Tip>
      <Popover placement="bottom end" offset={POPOVER_OFFSET} className={popoverPanelClass}>
        {/* The popover gets the room the window has; the menu scrolls inside it instead of running out (audit C-08). */}
        <Dialog aria-label={t('assistant.title')} className="flex max-h-[inherit] flex-col gap-3 overflow-y-auto p-3 outline-none" data-testid="agent-menu">
          {({ close }) => (
            <>
              <div className="flex items-center justify-between gap-2">
                <Heading slot="title" className="text-md font-semibold text-text">
                  {t('assistant.title')}
                </Heading>
                {/* What "Preview" means, on hover and focus (AS-247). */}
                <TextTip label={t('assistant.previewHint')} placement="bottom">
                  <span className={`${badgeClass()} ${tipTextClass}`}>{t('assistant.preview')}</span>
                </TextTip>
              </div>
              <AssistantChoice menu focusUsage={toUsage} />
              <div className="flex flex-col items-start gap-1 border-t border-border pt-2">
                <p className="text-xs text-text-subtle">{t('assistant.chip.switchNote')}</p>
                <Button
                  size="sm"
                  variant="text"
                  className="-mx-2"
                  onPress={() => {
                    close();
                    useStudio.getState().setSettingsSection('assistant', 'research');
                  }}
                  data-testid="agent-settings"
                >
                  {t('assistant.chip.moreSettings')}
                </Button>
              </div>
            </>
          )}
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}

/**
 * The plan's limits as the assistant last reported them (Manuel, 2026-11-06), one row a window: its name, how much is
 * used and when it is free again; from 80 % in the warning tone. The overview the failure card's "Details" opens.
 */
function UsageList({ usage, focus }: { usage: NonNullable<AgentStatus['usage']>; focus: boolean }) {
  const { t, i18n } = useTranslation();
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!focus) return;
    // After the popover has placed itself and moved the focus into the dialog.
    const frame = requestAnimationFrame(() => {
      list.current?.scrollIntoView({ block: 'center' });
      list.current?.focus({ preventScroll: true });
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [focus]);
  return (
    <div ref={list} tabIndex={-1} className={`-mx-1 flex flex-col rounded-md px-1 ${tipTextClass}`} data-testid="agent-usage">
      <span className="text-xs font-medium text-text-muted">{t('assistant.usage.title')}</span>
      <ul className="flex flex-col">
        {usage.map((entry) => {
          const reset = entry.resetsAt === null ? null : resetTime(entry.resetsAt * 1000, i18n.language);
          return (
            <li key={entry.window} className="flex min-h-control-sm items-center justify-between gap-3 text-sm tabular-nums" data-testid="agent-usage-row">
              <span className="text-text">{t(`assistant.usage.windows.${entry.window}`, { defaultValue: entry.window })}</span>
              <span className={entry.used >= 0.8 ? 'text-warning' : 'text-text-muted'}>{reset ? t('assistant.usage.rowReset', { used: entry.used, reset }) : t('assistant.usage.row', { used: entry.used })}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
