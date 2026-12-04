import { IconChevronDown } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton, Dialog, DialogTrigger, Heading, Popover, RadioButton, RadioField, RadioGroup } from 'react-aria-components';

import type { AgentKind, AgentStatus, ModelChoice } from '../../../shared/contract';
import { platform } from '../platform';
import { useStudio } from '../state/store';
import { StatusDot, badgeClass, dotTone } from '../ui/Feedback';
import { selectedStatus, useAssistant } from './store';
import { linkClass, pressable } from '../ui/Button';
import { Tip } from '../ui/Tooltip';
import { choiceRowClass, RadioMark, segmentClass, segmentGroupClass, SelectField } from '../ui/Choice';
import { popoverPanelClass } from '../ui/Overlay';

type T = ReturnType<typeof useTranslation>['t'];
type Tone = 'success' | 'neutral' | 'warning';

const ROUTES: AgentKind[] = ['claude-code', 'chatgpt', 'local', 'opencode'];
const CHATGPT_USAGE = 'https://chatgpt.com/settings/usage';

function signedIn(status: AgentStatus): boolean {
  return status.state === 'ready' || status.state === 'busy';
}


/** From this share of the context window on, a new chat is recommended. */
const CONTEXT_FULL = 0.8;
const contextShare = (status: AgentStatus) => (status.context ? Math.min(1, status.context.used / status.context.size) : 0);

function toneOf(status: AgentStatus): Tone {
  if (signedIn(status)) return contextShare(status) >= CONTEXT_FULL ? 'warning' : 'success';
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
        <AriaButton
          className={`text-xs ${linkClass}`}
          onPress={() => {
            void api.automatic();
          }}
          data-testid="agent-automatic"
        >
          {t('assistant.phases.automatic')}
        </AriaButton>
      </div>
    );
  }
  const items = (status.models ?? []).flatMap((model) =>
    (model.efforts.length > 0 ? model.efforts : [null]).map((effort) => ({
      id: stepId({ model: model.id, effort }),
      label: effort ? `${modelName(t, model)} · ${effortLabel(t, effort)}` : modelName(t, model),
    })),
  );
  return (
    <div className="flex flex-col gap-2 px-2" data-testid="agent-phases">
      <span className="text-xs font-semibold text-text-muted">{t('assistant.phases.title')}</span>
      {PHASES.map((phase) => (
        <SelectField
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
    </div>
  );
}

/**
 * Model and effort of the selected route (B1, decided 2026-11-05): only what the plan offers, in
 * effect from the next answer, also in a running conversation; "Keep for new chats" stores it.
 */
function ModelChoiceSection({ status }: { status: AgentStatus }) {
  const { t } = useTranslation();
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
        aria-label={t(stepped ? 'assistant.phases.pin' : 'assistant.model.title')}
        value={pinned ? current.id : null}
        onChange={(id) => {
          const next = models.find((model) => model.id === id);
          if (next) choose({ model: next.id, effort: effort !== null && next.efforts.includes(effort) ? effort : null });
        }}
        className="flex max-h-menu-max flex-col gap-1 overflow-auto"
      >
        <span className="px-2 text-xs font-semibold text-text-muted">{t(stepped ? 'assistant.phases.pin' : 'assistant.model.title')}</span>
        {models.map((model) => (
          <RadioField key={model.id} value={model.id}>
            <RadioButton className={choiceRowClass} data-testid="model-option">
              <RadioMark />
              <span className="flex flex-col">
                <span className="text-sm text-text">{modelName(t, model)}</span>
                {model.description ? <span className="text-xs text-text-muted">{modelDescription(t, model.id, model.description)}</span> : null}
              </span>
            </RadioButton>
          </RadioField>
        ))}
      </RadioGroup>
      {pinned && current.efforts.length > 0 ? (
        <RadioGroup
          aria-label={t('assistant.effort.title')}
          value={effort}
          onChange={(value) => {
            choose({ model: current.id, effort: value });
          }}
          orientation="horizontal"
          className="flex flex-col gap-1"
        >
          <span className="px-2 text-xs font-semibold text-text-muted">{t('assistant.effort.title')}</span>
          <div className={`mx-2 self-start ${segmentGroupClass}`}>
            {current.efforts.map((value) => (
              <RadioField key={value} value={value}>
                <RadioButton className={segmentClass('sm')} data-testid="effort-option">
                  {effortLabel(t, value)}
                </RadioButton>
              </RadioField>
            ))}
          </div>
        </RadioGroup>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2 px-2">
        <span className="text-xs text-text-subtle">{t('assistant.model.applies')}</span>
        {!pinned ? null : isDefault ? (
          <span className="text-xs text-text-muted" data-testid="model-is-default">
            {t('assistant.model.isDefault')}
          </span>
        ) : (
          <AriaButton
            className={`text-xs ${linkClass}`}
            onPress={() => {
              choose({ model: current.id, effort }, true);
            }}
            data-testid="model-keep"
          >
            {t('assistant.model.keep')}
          </AriaButton>
        )}
      </div>
    </div>
  );
}

/**
 * The assistant's route, model and effort, and its sign-in state (B1); in the chip's menu and in the
 * settings (B6).
 */
/** `setup`: the first start, where the model choice waits folded under "Advanced" (usability U-01). */
export function AssistantChoice({ setup = false }: { setup?: boolean }) {
  const { t } = useTranslation();
  const state = useAssistant((s) => s.state);
  const status = selectedStatus(state);
  const api = platform().agent;
  const linkButton = `text-xs ${linkClass}`;
  return (
    <>
      <RadioGroup
        aria-label={t('assistant.route')}
        value={state.selected}
        onChange={(key) => {
          if (ROUTES.includes(key as AgentKind)) void api.select(key as AgentKind);
        }}
        className="flex flex-col gap-1"
      >
        {ROUTES.map((kind) => (
          <RadioField key={kind} value={kind}>
            <RadioButton className={choiceRowClass}>
              <RadioMark />
              <span className="flex flex-col">
                <span className="text-sm font-medium text-text">{t(`assistant.routes.${kind}`)}</span>
                <span className="text-xs text-text-muted">{t(`assistant.chip.describe.${kind}`)}</span>
              </span>
            </RadioButton>
          </RadioField>
        ))}
      </RadioGroup>
      {setup ? (
        signedIn(status) && (status.models ?? []).length > 0 ? (
          <details className="text-text-muted" data-testid="first-start-models">
            <summary className="cursor-pointer text-xs outline-none focus-visible:focus-ring">{t('firstStart.models')}</summary>
            <ModelChoiceSection status={status} />
          </details>
        ) : null
      ) : (
        <ModelChoiceSection status={status} />
      )}
      <div className="flex flex-col gap-1 border-t border-border pt-2">
        <span data-testid="agent-detail">
          <StatusDot tone={toneOf(status)} label={statusLabel(t, status)} />
        </span>
        {status.usage && status.usage.length > 0 ? <UsageLine usage={status.usage} /> : null}
        {status.context ? (
          <span className={`text-xs tabular-nums ${contextShare(status) >= CONTEXT_FULL ? 'text-warning' : 'text-text-muted'}`} data-testid="agent-context">
            {t(contextShare(status) >= CONTEXT_FULL ? 'assistant.contextFull' : 'assistant.contextUsed', { used: contextShare(status), size: status.context.size })}
          </span>
        ) : null}
        {status.agent === 'chatgpt' && signedIn(status) ? (
          // Sign in with ChatGPT reports no usage numbers; OpenAI's UI guidelines ask for this line and link instead.
          <span className="text-xs text-text-muted" data-testid="chatgpt-usage">
            {t('assistant.chatgpt.planInUse')} ·{' '}
            <a href={CHATGPT_USAGE} target="_blank" rel="noreferrer" className={linkClass}>
              {t('assistant.chatgpt.manageUsage')}
            </a>
          </span>
        ) : null}
        {status.state === 'unavailable' && status.detail ? (
          // The reason shows here at once; the log file (Settings › About) has the history.
          <span className="break-words text-xs text-text-muted" data-testid="agent-reason">
            {status.detail}
          </span>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          {/* On the first start the sign-in card below has its own "Check again" (usability U-28). */}
          {setup ? null : (
            <AriaButton
              className={linkButton}
              onPress={() => {
                void api.refresh();
              }}
            >
              {t('assistant.refresh')}
            </AriaButton>
          )}
          {status.agent === 'claude-code' && status.apiBillingAllowed ? (
            <AriaButton
              className={linkButton}
              onPress={() => {
                void api.allowApiBilling(false);
              }}
            >
              {t('assistant.subscriptionOnly')}
            </AriaButton>
          ) : null}
          {status.agent === 'chatgpt' && signedIn(status) ? (
            <AriaButton
              className={linkButton}
              onPress={() => {
                void api.signOut();
              }}
            >
              {t('assistant.chatgpt.signOut')}
            </AriaButton>
          ) : null}
          {status.agent === 'opencode' && signedIn(status) ? (
            // OpenCode's own sign-in in a window of its own: GitHub Copilot, an API key or OpenCode Zen (issue #489).
            <AriaButton
              className={linkButton}
              onPress={() => {
                void api.signIn();
              }}
              data-testid="opencode-connect"
            >
              {t('assistant.opencode.connect')}
            </AriaButton>
          ) : null}
        </div>
      </div>
    </>
  );
}

/**
 * The assistant route as a small chip beside the composer (UI upgrade, 2026-11-04): the route is
 * chosen once, so it takes no room above the conversation. The menu holds the choice, the full
 * status and the account actions; what needs doing shows as a notice in the conversation.
 */
export function AgentChip() {
  const { t } = useTranslation();
  const state = useAssistant((s) => s.state);
  const status = selectedStatus(state);
  const label = chipLabel(t, status);

  return (
    <DialogTrigger>
      <Tip label={label} placement="top">
        <AriaButton
          aria-label={t('assistant.chip.label', { status: label })}
          className={`inline-flex h-control-md min-w-0 max-w-full items-center gap-2 rounded-full border border-border bg-surface-sunken pl-3 pr-2 text-sm text-text-muted hover:bg-surface-hover hover:text-text pressed:bg-surface-pressed ${pressable}`}
          data-testid="agent-status"
        >
          {/* One line, cut with an ellipsis when the chat is narrow; the full text is the tooltip and the label. */}
          <span aria-hidden className={`size-dot shrink-0 rounded-full ${dotTone[toneOf(status)]}`} />
          {/* When the chat is narrow the route gives way first, the model last (audit C-07). */}
          <span className="flex min-w-0 whitespace-nowrap">
            {label.includes(' · ') ? (
              // Below 1100 px only the model shows; route and effort stay in the tooltip (usability U-17).
              <>
                <span className="min-w-6 shrink-[8] truncate max-[1100px]:hidden">{label.slice(0, label.indexOf(' · '))}</span>
                <span className="shrink-0 max-[1100px]:hidden">{' · '}</span>
                <span className="min-w-0 truncate">
                  {label.slice(label.indexOf(' · ') + 3).split(' · ')[0]}
                  {label.slice(label.indexOf(' · ') + 3).includes(' · ') ? (
                    <span className="max-[1100px]:hidden">{' · ' + label.slice(label.indexOf(' · ') + 3).split(' · ').slice(1).join(' · ')}</span>
                  ) : null}
                </span>
              </>
            ) : (
              <span className="min-w-0 truncate">{label}</span>
            )}
          </span>
          <IconChevronDown className="size-icon-sm shrink-0 text-text-subtle" aria-hidden />
        </AriaButton>
      </Tip>
      <Popover placement="top start" offset={6} className={popoverPanelClass}>
        {/* The popover gets the room the window has; the menu scrolls inside it instead of running out (audit C-08). */}
        <Dialog aria-label={t('assistant.title')} className="flex max-h-[inherit] flex-col gap-3 overflow-y-auto p-3 outline-none" data-testid="agent-menu">
          {({ close }) => (
            <>
              <div className="flex items-center justify-between gap-2">
                <Heading slot="title" className="text-sm font-semibold text-text">
                  {t('assistant.title')}
                </Heading>
                <span className={badgeClass()}>{t('assistant.preview')}</span>
              </div>
              <AssistantChoice />
              <p className="text-xs text-text-subtle">{t('assistant.chip.switchNote')}</p>
              <AriaButton
                className={`self-start text-xs ${linkClass}`}
                onPress={() => {
                  close();
                  useStudio.getState().setSettingsSection('assistant', 'research');
                }}
                data-testid="agent-settings"
              >
                {t('assistant.chip.moreSettings')}
              </AriaButton>
            </>
          )}
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}

/** The plan's limits as the assistant last reported them (Manuel, 2026-11-06): five hours and week, when it says so. */
function UsageLine({ usage }: { usage: NonNullable<AgentStatus['usage']> }) {
  const { t, i18n } = useTranslation();
  const windows = usage.map((entry) => {
    const window = t(`assistant.usage.windows.${entry.window}`, { defaultValue: entry.window });
    if (entry.resetsAt === null) return t('assistant.usage.window', { window, used: entry.used });
    const reset = new Date(entry.resetsAt * 1000).toLocaleString(i18n.language, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
    return t('assistant.usage.windowReset', { window, used: entry.used, reset });
  });
  const high = usage.some((entry) => entry.used >= 0.8);
  return (
    <span className={`text-xs tabular-nums ${high ? 'text-warning' : 'text-text-muted'}`} data-testid="agent-usage">
      {t('assistant.usage.title')}: {windows.join(' · ')}
    </span>
  );
}
