import {
  IconArrowRight,
  IconArrowUp,
  IconChevronDown,
  IconChevronRight,
  IconCircleCheckFilled,
  IconClock,
  IconHelpCircle,
  IconHistory,
  IconMessagePlus,
  IconPaperclip,
  IconPlayerStopFilled,
  IconSparkles,
} from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import {
  Button as AriaButton,
  Disclosure,
  DisclosurePanel,
  Heading,
  Label,
  RadioButton,
  RadioField,
  RadioGroup,
  TextArea,
  TextField,
} from 'react-aria-components';
import { useTranslation } from 'react-i18next';

import { run, useCmd, useCtx } from './actions';
import { offers } from './offers';
import { useV } from './store';
import { Button, IconButton, NumberField, ring, Spinner } from './ui';
import { PanelShell } from './Workspace';

function UserMessage({ text }: { text: string }) {
  return <p className="m-0 ml-8 self-end rounded-md bg-surface-sunken px-3 py-2">{text}</p>;
}

function Steps() {
  const { t } = useTranslation();
  return (
    <Disclosure className="rounded-sm border border-separator">
      <Heading className="m-0">
        <AriaButton slot="trigger" className={`group flex w-full cursor-default items-center gap-2 rounded-sm px-3 py-2 text-left data-hovered:bg-surface-hover ${ring}`}>
          <IconChevronRight size={16} stroke={1.5} aria-hidden className="text-text-muted transition-transform group-aria-expanded:rotate-90" />
          {t('chat.stepsSummary', { count: 2 })}
        </AriaButton>
      </Heading>
      <DisclosurePanel>
        <StepList running={false} />
      </DisclosurePanel>
    </Disclosure>
  );
}

function StepList({ running }: { running: boolean }) {
  const { t } = useTranslation();
  const rows: { key: string; secs: number; done: boolean }[] = [
    { key: 'read', secs: 2, done: true },
    { key: 'hook', secs: 7, done: true },
    { key: 'check', secs: 3, done: !running },
  ];
  return (
    <ul className="m-0 flex list-none flex-col p-0 tabular-nums">
      {rows.map((r) => (
        <li key={r.key} className="flex items-center gap-2 border-t border-separator px-3 py-1_5">
          {r.done ? <IconCircleCheckFilled size={16} aria-hidden className="text-success" /> : <Spinner label={t('chat.running')} />}
          <span className="flex-1">{t(`chat.step.${r.key}${r.done ? '' : 'Running'}`)}</span>
          <span className="text-text-muted">{t('common.seconds', { n: r.secs })}</span>
        </li>
      ))}
    </ul>
  );
}

function Working() {
  const { t } = useTranslation();
  return (
    <section aria-label={t('chat.working')} className="flex flex-col gap-2">
      <p className="m-0">{t('chat.workingText')}</p>
      <div className="rounded-sm border border-separator">
        <div className="flex items-center gap-2 px-3 py-2 font-semibold">
          <Spinner />
          <span className="flex-1" role="status">
            {t('chat.working')}
          </span>
          <span className="font-normal text-text-muted tabular-nums">{t('common.seconds', { n: 12 })}</span>
        </div>
        <StepList running />
      </div>
    </section>
  );
}

function Question() {
  const { t } = useTranslation();
  const set = useV((s) => s.set);
  const [choice, setChoice] = useState('7.5');
  const [own, setOwn] = useState(9);
  return (
    <section className="flex flex-col gap-3 rounded-md border border-border p-4" aria-labelledby="question-title">
      <h3 id="question-title" className="m-0 flex items-center gap-2 text-lg font-semibold">
        <IconHelpCircle size={20} stroke={1.5} aria-hidden />
        {t('chat.question')}
      </h3>
      <RadioGroup value={choice} onChange={setChoice} className="flex flex-col gap-1">
        <Label className="mb-1 font-semibold">{t('chat.questionText')}</Label>
        {['7.5', '8', '7', 'own'].map((v) => (
          <RadioField key={v} value={v}>
          <RadioButton
            className={`group flex min-h-control-lg cursor-default items-center gap-2 rounded-sm px-2 outline-none data-selected:bg-surface-selected data-focus-visible:focus-ring`}
          >
            <span className="flex size-4 items-center justify-center rounded-full border border-border-strong bg-surface group-data-selected:border-accent">
              <span className="hidden size-2 rounded-full bg-accent group-data-selected:block" />
            </span>
            {v === 'own' ? t('chat.own') : t('common.mm', { n: Number(v) })}
            {v === '7.5' ? <span className="text-text-muted">({t('chat.recommended')})</span> : null}
          </RadioButton>
          </RadioField>
        ))}
      </RadioGroup>
      {choice === 'own' ? <NumberField label={t('chat.own')} unit="mm" value={own} onChange={setOwn} min={5} max={20} step={0.5} className="ml-8 w-field-number" /> : null}
      <Button variant="primary" className="self-start" onPress={() => set({ work: 'done' })}>
        {t('chat.answer')}
      </Button>
    </section>
  );
}

function Quota() {
  const { t } = useTranslation();
  return (
    <section role="alert" className="flex flex-col gap-2 rounded-md border border-warning-border bg-warning-subtle p-4">
      <h3 className="m-0 flex items-center gap-2 text-lg font-semibold">
        <IconClock size={20} stroke={1.5} aria-hidden className="text-warning" />
        {t('chat.quota')}
      </h3>
      <p className="m-0">{t('chat.quotaText')}</p>
      <span className="mt-1 flex gap-2">
        <Button variant="primary" onPress={() => run('assistant.switch')}>
          {t('chat.switchToChatgpt')}
        </Button>
        <Button onPress={() => run('assistant.status')}>{t('common.details')}</Button>
      </span>
    </section>
  );
}

function EmptyChat() {
  const { t } = useTranslation();
  const set = useV((s) => s.set);
  return (
    <section className="flex flex-col gap-2">
      <p className="m-0 font-medium">{t('chat.emptyTitle')}</p>
      {(['wall', 'case', 'clip'] as const).map((k) => (
        <AriaButton
          key={k}
          onPress={() => set({ chatDraft: t(`chat.idea.${k}`), chatFocus: useV.getState().chatFocus + 1 })}
          className={`flex h-control-lg cursor-default items-center justify-between rounded-sm border border-border px-3 text-left data-hovered:bg-surface-hover ${ring}`}
        >
          {t(`chat.idea.${k}`)}
          <IconArrowRight size={16} stroke={1.5} aria-hidden className="text-text-muted" />
        </AriaButton>
      ))}
    </section>
  );
}

/** Up to three offers above the input; the assistant's suggestion is always last (concept §6). */
function OfferBar() {
  const { t } = useTranslation();
  const c = useCtx();
  // The composer already carries stop and focus.
  const list = offers(c, 'chat').filter((o) => o.id !== 'assistant.stop' && o.id !== 'assistant.focus');
  if (list.length === 0) return null;
  return (
    <div role="group" aria-label={t('chat.offers')} className="flex flex-col gap-1_5">
      {list.map((o) => (o.suggestion ? <Suggestion key={o.id} /> : <OfferRow key={o.id} id={o.id} />))}
    </div>
  );
}

const offerClass = `flex h-control-lg cursor-default items-center gap-2 rounded-sm border border-border bg-surface px-3 text-left data-hovered:bg-surface-hover data-hovered:border-border-hover ${ring}`;

function OfferRow({ id }: { id: string }) {
  const cmd = useCmd(id);
  return (
    <AriaButton onPress={cmd.run} className={offerClass}>
      {cmd.icon ? <cmd.icon size={16} stroke={1.5} aria-hidden className="text-text-muted" /> : null}
      <span className="flex-1 truncate">{cmd.label}</span>
    </AriaButton>
  );
}

function Suggestion() {
  const { t } = useTranslation();
  return (
    <AriaButton onPress={() => run('assistant.next')} className={offerClass}>
      <IconSparkles size={16} stroke={1.5} aria-hidden className="text-accent-text" />
      <span className="flex-1 truncate">{t('chat.next')}</span>
    </AriaButton>
  );
}

function Composer() {
  const { t } = useTranslation();
  const c = useCtx();
  const draft = useV((s) => s.chatDraft);
  const focus = useV((s) => s.chatFocus);
  const set = useV((s) => s.set);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (focus) ref.current?.focus();
  }, [focus]);
  const locked = c.assistant === 'quota';
  const working = c.assistant === 'working';
  const send = () => {
    if (!draft.trim()) return;
    set({ chatDraft: '', work: 'working' });
  };
  return (
    <div className={`flex flex-col rounded-md border bg-surface ${locked ? 'border-separator bg-surface-sunken' : 'border-border focus-within:border-accent'}`}>
      <TextField aria-label={t('chat.inputLabel')} value={draft} onChange={(v) => set({ chatDraft: v })} isDisabled={locked} className="flex">
        <TextArea
          ref={ref}
          rows={2}
          placeholder={locked ? t('chat.lockedPlaceholder') : t('chat.placeholder')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          className="min-h-12 w-full resize-none bg-transparent px-3 pt-2 text-text outline-none placeholder:text-text-subtle disabled:placeholder:text-text-muted"
        />
      </TextField>
      <div className="flex items-center gap-1 px-1 pb-1">
        <IconButton label={t('chat.attach')} icon={IconPaperclip} reason={locked ? t('reason.assistantLocked') : undefined} />
        <AriaButton className={`flex h-control-sm cursor-default items-center gap-1 rounded-sm px-2 text-sm text-text-muted data-hovered:bg-surface-hover ${ring}`} onPress={() => run('assistant.switch')}>
          {t('provider.short')}
          <IconChevronDown size={14} stroke={1.5} aria-hidden />
        </AriaButton>
        <span className="flex-1" />
        {working ? (
          <Button icon={IconPlayerStopFilled} size="sm" onPress={() => run('assistant.stop')}>
            {t('cmd.assistant.stop')}
          </Button>
        ) : (
          <AriaButton
            aria-label={t('chat.send')}
            isDisabled={locked || !draft.trim()}
            onPress={send}
            className={`flex size-control-md cursor-default items-center justify-center rounded-sm bg-accent text-on-accent data-hovered:bg-accent-hover data-disabled:bg-surface-sunken data-disabled:text-text-disabled ${ring}`}
          >
            <IconArrowUp size={18} stroke={1.75} aria-hidden />
          </AriaButton>
        )}
      </div>
    </div>
  );
}

export function AssistantPanel() {
  const { t } = useTranslation();
  const c = useCtx();
  const work = useV((s) => s.work);
  return (
    <PanelShell
      id="assistant"
      title={t('panel.assistant')}
      rail={[{ icon: IconSparkles, label: t('panel.assistant'), onPress: () => undefined }]}
      actions={
        <>
          <CmdIcon id="assistant.newChat" />
          <IconButton label={t('chat.history')} icon={IconHistory} onPress={() => run('chat.history')} />
        </>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto px-4 py-2">
        <div className="mx-auto flex w-full max-w-chat-text flex-col gap-3">
          {work === 'empty' ? (
            <EmptyChat />
          ) : (
            <>
              <UserMessage text={work === 'question' || work === 'quota' ? t('chat.userClip') : t('chat.user')} />
              {work === 'working' ? <Working /> : null}
              {work === 'question' ? <Question /> : null}
              {work === 'quota' ? <Quota /> : null}
              {c.assistant === 'done' || work === 'face' || work === 'body' || work === 'checkWarn' ? (
                <>
                  <Steps />
                  <p className="m-0">{work === 'checkWarn' ? t('chat.answerWarn') : t('chat.answerText')}</p>
                </>
              ) : null}
            </>
          )}
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-chat-text flex-col gap-2 px-4 pt-2 pb-4">
        <OfferBar />
        <Composer />
      </div>
    </PanelShell>
  );
}

function CmdIcon({ id }: { id: string }) {
  const cmd = useCmd(id);
  if (!cmd.icon) return null;
  return <IconButton label={cmd.label} icon={IconMessagePlus} keys={cmd.keys} reason={cmd.reason} onPress={cmd.run} />;
}
