import {
  IconAlertTriangle,
  IconClockHour4,
  IconCopy,
  IconFileText,
  IconArrowDown,
  IconArrowUp,
  IconArrowUpRight,
  IconDownload,
  IconLock,
  IconLogin,
  IconPencil,
  IconPhoto,
  IconVectorBezier2,
  IconPlayerStopFilled,
  IconPlugConnectedX,
  IconPointer,
  IconRefresh,
  IconServerOff,
  IconSparkles,
  IconWifiOff,
  IconX,
} from '@tabler/icons-react';
import { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Button as AriaButton, Form, ProgressBar, TextArea, TextField, Tooltip, TooltipTrigger } from 'react-aria-components';

import { MAX_PHOTOS, type MessageAnswer, type Selection } from '../../../shared/contract';
import type { OutgoingDrawingMessage } from '../../../shared/api';
import { platform } from '../platform';
import { useStudio } from '../state/store';
import { selectionLabel, selectionName, selectionsOf } from '../viewer/viewState';
import { Button, IconButton, lockedProps, pressable } from '../ui/Button';
import { TextTip, Tip, TipContent, tipTextClass, tooltipClass } from '../ui/Tooltip';
import { Dialog } from '../ui/Dialog';
import { NumberField } from '../ui/Field';
import { Busy } from '../ui/Feedback';
import { ChatResizer, useChatWidth } from '../shell/ChatResizer';
import { AgentChip } from './AgentChip';
import { sendToAssistant } from './send';
import { LOCAL_COMMAND_EVENT, localCommand, type LocalCommand } from './localCommand';
import { ContextButtons } from './ContextButtons';
import { useCommand } from '../commands/useCommand';
import { ASK_EVENT } from '../commands/useOffers';
import { nextOf } from './contextRules';
import { QuestionCard } from './QuestionCard';
import { Answer } from './Answer';
import { retryMessage, ROUNDS, rowsOf, sameEntries, sameList } from './rows';
import { StepCard } from './StepCard';
import { Queries, WorkGroup } from './WorkGroup';
import { selectedStatus, useAssistant, type Attachment, type ConversationItem } from './store';
import { emptySketch, SketchPad, type SketchPicture, type SketchState } from './SketchPad';
import { photoPicture } from './photo';
import { drawingFile, drawingFrom, isSvg, isSvgText, type OutgoingDrawing } from './drawing';
import { DrawingDetailNote } from './DrawingDetailNote';
import { drawingFacts, type DrawingProblem } from '../../../shared/svgDrawing';
import { useChatScroll } from './useChatScroll';
import { labelOf } from '../shell/parameterRange';
import { card } from './Fold';
import { SourceCard } from './SourceCard';
import { ReviewLine } from './ReviewLine';
import { ToolCall } from './ToolCall';
import { MessageActions } from './MessageActions';

type IconType = React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;

/** Why the assistant cannot work yet and what helps (chat polish: a card with its sign). */
function Notice({ title, body, icon: Icon, children }: { title: string; body: string; icon: IconType; children?: React.ReactNode }) {
  // eslint-disable-next-line no-control-regex -- terminal colour codes in a program's output
  const plain = body.replace(/\u001b\[[0-9;]*m/g, '');
  return (
    <div role="status" className={`${card} gap-2 border-border p-3 text-sm text-text-muted`} data-testid="assistant-notice">
      <p className="flex items-center gap-2 font-semibold text-text">
        <Icon className="size-icon shrink-0 text-accent" aria-hidden />
        {title}
      </p>
      {/* Details from a program can be a long path or a stack: they wrap anywhere, lose terminal colour
          codes and stop after four lines; the whole text is in the tooltip and the log file. */}
      <p className="line-clamp-4 [overflow-wrap:anywhere]" title={plain}>
        {plain}
      </p>
      {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
    </div>
  );
}

/** The assistant thinks or works between visible output (chat polish): its name with a passing light. */
function Working({ label }: { label: string }) {
  return (
    <ProgressBar isIndeterminate aria-label={label} className="flex items-center gap-2 px-1 text-sm" data-testid="assistant-working">
      <IconSparkles className="size-icon-sm shrink-0 text-accent" aria-hidden />
      <span className="cs-shimmer">{label}</span>
    </ProgressBar>
  );
}

/** Sign-in, install or wait notice of the chosen route; nothing once it is ready. Also on the first start (usability U-01). */
export function AssistantSetup() {
  const { t } = useTranslation();
  const status = selectedStatus(useAssistant((s) => s.state));
  const api = platform().agent;
  const [checking, setChecking] = useState(false);
  const refresh = (
    <Button
      isPending={checking}
      onPress={() => {
        setChecking(true);
        void api.refresh().finally(() => {
          setChecking(false);
        });
      }}
    >
      {t('assistant.refresh')}
    </Button>
  );
  if (status.agent === 'opencode') {
    if (status.state === 'checking') return <Busy label={t('assistant.state.opencode.checking')} />;
    if (status.state === 'notInstalled' || status.state === 'unavailable') {
      return (
        <Notice icon={IconDownload} title={t(`assistant.opencode.${status.state}Title`)} body={status.detail ?? t('assistant.opencode.notInstalledBody')}>
          {refresh}
        </Notice>
      );
    }
    return null;
  }
  if (status.agent === 'local') {
    if (status.state === 'checking') return <Busy label={t('assistant.state.local.checking')} />;
    if (status.state === 'unavailable') {
      return (
        <Notice icon={IconServerOff} title={t('assistant.local.unavailableTitle')} body={status.detail ?? t('assistant.state.local.unavailable')}>
          {refresh}
        </Notice>
      );
    }
    return null;
  }
  if (status.agent === 'chatgpt') {
    // A sign-in that never comes back from the browser can be started afresh (issue #445).
    if (status.state === 'checking') {
      return (
        <Notice icon={IconLogin} title={t('assistant.chatgpt.waiting')} body={t('assistant.chatgpt.waitingBody')}>
          <Button
            onPress={() => {
              void api.signIn();
            }}
          >
            {t('assistant.chatgpt.restart')}
          </Button>
        </Notice>
      );
    }
    if (status.state === 'signedOut' || status.state === 'unavailable') {
      return (
        <Notice
          icon={status.state === 'signedOut' ? IconLogin : IconLock}
          title={t(status.state === 'signedOut' ? 'assistant.chatgpt.signedOutTitle' : 'assistant.chatgpt.planDisabledTitle')}
          body={status.detail ?? t('assistant.chatgpt.signedOutBody')}
        >
          <Button
            variant="primary"
            onPress={() => {
              void api.signIn();
            }}
          >
            {t('assistant.chatgpt.continue')}
          </Button>
        </Notice>
      );
    }
    return null;
  }
  if (status.state === 'checking') return <Busy label={t('assistant.state.claude-code.checking')} />;
  if (status.state === 'notInstalled') {
    return (
      <Notice icon={IconDownload} title={t('assistant.notInstalledTitle')} body={t('assistant.notInstalledBody')}>
        {refresh}
      </Notice>
    );
  }
  if (status.state === 'signedOut') {
    return (
      <Notice icon={IconLogin} title={t('assistant.signedOutTitle')} body={t('assistant.signedOutBody')}>
        <Button
          variant="primary"
          onPress={() => {
            void api.signIn();
          }}
        >
          {t('assistant.signIn')}
        </Button>
        {refresh}
      </Notice>
    );
  }
  if (status.state === 'needsSubscription') {
    return (
      <Notice icon={IconLock} title={t('assistant.needsSubscriptionTitle')} body={t('assistant.needsSubscriptionBody')}>
        <Button
          variant="primary"
          onPress={() => {
            void api.signIn();
          }}
        >
          {t('assistant.signIn')}
        </Button>
        {refresh}
        <Button
          onPress={() => {
            void api.allowApiBilling(true);
          }}
        >
          {t('assistant.allowApiBilling')}
        </Button>
      </Notice>
    );
  }
  if (status.state === 'unavailable') {
    return (
      <Notice icon={IconAlertTriangle} title={t('assistant.unavailableTitle')} body={t('assistant.unavailableBody', { detail: status.detail ?? '–' })}>
        {refresh}
      </Notice>
    );
  }
  return null;
}

/** "8 faces · Base plate", "2 faces, 1 edge · Base plate, Lid". */
function selectionSummary(t: TFunction, selected: { faces: number; edges: number; vertices: number; bodies: string[] }): string {
  const parts = [
    selected.faces > 0 ? t('assistant.selected.faces', { count: selected.faces }) : null,
    selected.edges > 0 ? t('assistant.selected.edges', { count: selected.edges }) : null,
    selected.vertices > 0 ? t('assistant.selected.vertices', { count: selected.vertices }) : null,
  ].filter(Boolean);
  return t('assistant.selected.line', { what: parts.join(', '), bodies: selected.bodies.join(', ') });
}

/** How a turn can end without an answer, as Claude Code and PartBuddy's own loop report it. */
const FAILURE_REASONS = new Set(['failed', 'error_during_execution', 'error_max_turns', ROUNDS, 'signedOut', 'offline']);

/** Requests an empty chat offers as a start: a holder, a housing, a part after a photo. */
const EXAMPLES = ['holder', 'housing', 'photo'] as const;

function Item({
  item,
  quiet,
  retry = null,
  open,
  resend = null,
  show,
}: {
  item: ConversationItem;
  quiet: boolean;
  retry?: (() => void) | null;
  open?: (attachment: Attachment) => void;
  /** Sends a message of the user once more; null while the assistant cannot take one. */
  resend?: ((text: string) => void) | null;
  /** Shows a picture large (the review's views). */
  show?: (src: string, label: string) => void;
}) {
  const { t } = useTranslation();
  switch (item.kind) {
    case 'user':
      return (
        // A new request starts a new round: 24 px above it, 8 px between the parts of one (audit C-17).
        <div className="group/message ml-6 flex max-w-[85%] min-w-0 flex-col items-end gap-1 self-end not-first:mt-4">
          {item.selection ? (
            // The count and the body; the exact names, which mean little to most people, on hover.
            <TextTip label={item.selection}>
              <span className={`flex items-center gap-1 text-xs text-text-muted ${tipTextClass}`} data-testid="message-selection">
                <IconPointer className="size-icon-sm shrink-0" aria-hidden />
                {item.selected ? selectionSummary(t, item.selected) : t('assistant.withSelection', { face: item.selection })}
              </span>
            </TextTip>
          ) : null}
          {item.sketch ? (
            <span className="flex items-center gap-1 text-xs text-text-muted" data-testid="message-sketch">
              <IconPencil className="size-icon-sm shrink-0" aria-hidden />
              {t('assistant.sketch.sent')}
            </span>
          ) : null}
          {item.drawing ? (
            <span className="flex items-center gap-1 text-xs text-text-muted" data-testid="message-drawing">
              <IconVectorBezier2 className="size-icon-sm shrink-0" aria-hidden />
              {t('assistant.drawing.sent')}
            </span>
          ) : null}
          {item.photo ? (
            <span className="flex items-center gap-1 text-xs text-text-muted" data-testid="message-photo">
              <IconPhoto className="size-icon-sm shrink-0" aria-hidden />
              {t('assistant.photo.sent', { count: item.attachments?.length ?? 1 })}
            </span>
          ) : null}
          {item.attachments && open ? (
            // The pictures that went along; a sketch opens again to change it, a photo shows large.
            <div className="flex flex-wrap justify-end gap-1">
              {item.attachments.map((attachment, index) => (
                <Tip key={index} label={t(attachment.sketch ? 'assistant.sketch.reopen' : 'assistant.photo.show')}>
                  <AriaButton
                    onPress={() => {
                      open(attachment);
                    }}
                    aria-label={t(attachment.sketch ? 'assistant.sketch.reopen' : 'assistant.photo.show')}
                    className={`overflow-hidden rounded-md border border-border hover:border-border-strong pressed:border-accent ${pressable}`}
                    data-testid="message-attachment"
                  >
                    <img src={attachment.thumbnail} alt="" className="block h-[5rem] w-auto" draggable={false} />
                  </AriaButton>
                </Tip>
              ))}
            </div>
          ) : null}
          {/* The actions sit beside the bubble, so a calm chat keeps no empty row under each message. */}
          <div className="flex min-w-0 items-center gap-1">
            <MessageActions
              text={item.text}
              resend={
                resend
                  ? () => {
                      resend(item.text);
                    }
                  : null
              }
            />
            <p className="min-w-0 rounded-lg bg-accent-subtle px-3 py-2 text-md break-words whitespace-pre-wrap text-text">{item.text}</p>
          </div>
        </div>
      );
    case 'assistant':
      return (
        <Answer text={nextOf(item.text).text} streaming={item.open} quiet={quiet} />
      );
    case 'tool':
      return <ToolCall item={item} framed />;
    case 'step':
    case 'question':
      return null;
    case 'stopped':
      // Stopped by the user stays quiet; anything else failed and says why (polish round 1).
      if (item.detail === 'stopped' || item.detail === null) {
        return (
          <p className="flex items-center gap-1 px-1 text-sm text-text-muted">
            <IconPlayerStopFilled className="size-icon-sm shrink-0" aria-hidden />
            {t('assistant.stopped')}
          </p>
        );
      }
      return <FailureCard item={item} retry={retry} />;
    case 'session':
      return (
        <div className="flex items-center gap-2 py-1 text-xs text-text-subtle" role="separator" data-testid="earlier-session">
          <span aria-hidden className="h-hairline flex-1 bg-border" />
          {t('assistant.earlierSession', { date: new Date(item.savedAt) })}
          <span aria-hidden className="h-hairline flex-1 bg-border" />
        </div>
      );
    case 'error':
      return (
        <p role="alert" className="flex items-start gap-2 rounded-md bg-danger-subtle px-3 py-2 text-sm text-text [overflow-wrap:anywhere]">
          <IconAlertTriangle className="mt-hairline size-icon-sm shrink-0 text-danger" aria-hidden />
          {item.message}
        </p>
      );
    case 'source':
      return <SourceCard source={item.source} />;
    case 'review':
      return <ReviewLine item={item} show={show} />;
  }
}


/** Whether the computer has a network; the assistants need one (local models aside). */
function useOnline(): boolean {
  return useSyncExternalStore(
    (changed) => {
      window.addEventListener('online', changed);
      window.addEventListener('offline', changed);
      return () => {
        window.removeEventListener('online', changed);
        window.removeEventListener('offline', changed);
      };
    },
    () => navigator.onLine,
  );
}

/*
 * Every token of a streaming answer rebuilds the rows; these keep every row whose items did not
 * change from rendering again, so only the open answer does (chat polish).
 */
const StepRow = memo(StepCard, (a, b) => a.item === b.item && a.disabled === b.disabled && sameList(a.tools, b.tools));
const QueriesRow = memo(Queries, (a, b) => sameList(a.tools, b.tools));
const WorkRow = memo(WorkGroup, (a, b) => a.live === b.live && a.disabled === b.disabled && sameEntries(a.entries, b.entries));
const QuestionRow = memo(QuestionCard);
const ItemRow = memo(Item);

/** When the plan's fullest window is free again, as the route last reported it (usability U-04). */
function limitResetsAt(status: ReturnType<typeof selectedStatus>): number | null {
  const times = (status.usage ?? []).filter((entry) => entry.used >= 0.99 && entry.resetsAt !== null).map((entry) => (entry.resetsAt ?? 0) * 1000);
  return times.length > 0 ? Math.max(...times) : null;
}

/** A turn that failed: why, in words, and the way on (polish round 1, usability U-04, U-05, U-13). */
function FailureCard({ item, retry }: { item: Extract<ConversationItem, { kind: 'stopped' }>; retry: (() => void) | null }) {
  const { t, i18n } = useTranslation();
  const state = useAssistant((s) => s.state);
  const status = selectedStatus(state);
  const [copied, setCopied] = useState(false);
  const detail = item.detail ?? 'other';
  const resetsAt = detail === 'limit' ? limitResetsAt(status) : null;
  // Sending again before the limit is free fails the same way; "Send again" comes back at the time.
  const [free, setFree] = useState(() => resetsAt === null || resetsAt <= Date.now());
  useEffect(() => {
    if (free || resetsAt === null) return;
    const timer = setTimeout(() => setFree(true), Math.min(Math.max(0, resetsAt - Date.now()), 2_147_000_000));
    return () => clearTimeout(timer);
  }, [free, resetsAt]);
  const waiting = !free;
  const chatgpt = state.agents.find((agent) => agent.agent === 'chatgpt');
  const otherRoute = detail === 'limit' && state.selected !== 'chatgpt' && (chatgpt?.state === 'ready' || chatgpt?.state === 'busy');
  const time = resetsAt === null ? null : new Intl.DateTimeFormat(i18n.language, { hour: '2-digit', minute: '2-digit' }).format(new Date(resetsAt));
  const reasonText =
    // On OpenCode the limit, the sign-in and the plan are a provider's, not Claude Code's (issue 489).
    state.selected === 'opencode' && ['limit', 'signedOut', 'model'].includes(detail)
      ? t(`assistant.opencode.${detail}`)
      : detail === 'limit'
        ? t(time ? 'assistant.failed.reason.limit' : 'assistant.failed.reason.limitLater', { time })
        : t(`assistant.failed.reason.${FAILURE_REASONS.has(detail) ? detail : 'other'}`);
  // The words of the program itself, for what has no plain text of its own.
  const raw = item.reason && !['signedOut', 'limit', 'offline', ROUNDS].includes(detail) ? item.reason : null;
  return (
    <div role="alert" className={`${card} items-start gap-1 border-danger px-3 py-2`} data-testid="turn-failed" data-detail={detail}>
      <p className="flex items-center gap-2 text-sm font-medium text-danger">
        <IconAlertTriangle className="size-icon-sm shrink-0" aria-hidden />
        {t('assistant.failed.title')}
      </p>
      <p className="text-sm text-text-muted">{reasonText}</p>
      {raw ? (
        <p className="max-h-[4rem] overflow-hidden text-xs break-words text-text-subtle" data-testid="turn-reason">
          {raw}
        </p>
      ) : null}
      {/* Signed out mid-chat: the way back sits in the card; the sign-in notice is far up the chat. */}
      {item.detail === 'signedOut' ? (
        <Button
          variant="primary"
          onPress={() => {
            void platform().agent.signIn();
          }}
          data-testid="turn-sign-in"
        >
          <IconLogin className="size-icon-sm" aria-hidden />
          {t(state.selected === 'opencode' ? 'assistant.opencode.connect' : 'assistant.signIn')}
        </Button>
      ) : null}
      {otherRoute ? (
        <Button
          variant="primary"
          onPress={() => {
            void platform().agent.select('chatgpt');
          }}
          data-testid="turn-other-route"
        >
          {t('assistant.failed.useChatgpt')}
        </Button>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {retry && !waiting ? (
          <Button onPress={retry} data-testid="turn-retry">
            <IconRefresh className="size-icon-sm" aria-hidden />
            {t(item.detail === ROUNDS ? 'assistant.failed.continue' : 'assistant.failed.retry')}
          </Button>
        ) : null}
        {raw ? (
          <Button
            variant="quiet"
            onPress={() => {
              void navigator.clipboard.writeText(raw).then(() => {
                setCopied(true);
              });
            }}
            data-testid="turn-copy"
          >
            <IconCopy className="size-icon-sm" aria-hidden />
            {t(copied ? 'assistant.message.copied' : 'assistant.failed.copy')}
          </Button>
        ) : null}
        {/* The details are one click away, not a path to look up (audit C-04). */}
        <Button
          variant="quiet"
          onPress={() => {
            void platform().settings.revealLog();
          }}
          data-testid="turn-log"
        >
          <IconFileText className="size-icon-sm" aria-hidden />
          {t('assistant.failed.openLog')}
        </Button>
      </div>
    </div>
  );
}

/** What goes along with the next message, as chips in the composer. */
const chip = 'inline-flex max-w-full min-w-0 items-center gap-2 rounded-md border border-border bg-surface text-xs text-text tabular-nums';
/** Tooltip of an attached picture: what pressing it does, then that it goes along with the message. */
function Attached({ action, goes }: { action: string; goes: string }) {
  return (
    <>
      {action}
      <span className="block text-text-muted">{goes}</span>
    </>
  );
}

const chipPicture = `shrink-0 overflow-hidden rounded-sm border border-border hover:border-border-strong pressed:border-accent ${pressable}`;
/** Send and Stop: a round button at the composer's end. */
const round = `inline-flex size-control-md shrink-0 items-center justify-center rounded-full ${pressable}`;

/** The first picture among pasted or dropped files; other files are left to the window's import. */
/** A message as it goes to the assistant, kept while it waits for a run to end. */
interface Outgoing {
  text: string;
  selections: Selection[];
  attachments: Attachment[] | null;
  sketch: { picture: SketchPicture; state: SketchState } | undefined;
  photos: Uint8Array[] | undefined;
  drawing: OutgoingDrawingMessage | undefined;
}

/** A further message while one waits: its words follow, and its pictures take the place of the earlier ones. */
function joinQueued(waiting: Outgoing, next: Outgoing): Outgoing {
  const pictures = next.attachments !== null;
  return { ...(pictures ? next : waiting), text: `${waiting.text}\n\n${next.text}`, selections: next.selections.length > 0 ? next.selections : waiting.selections };
}

function picturesIn(data: DataTransfer | null): File[] {
  return [...(data?.files ?? [])].filter((file) => file.type.startsWith('image/'));
}

/** Whether a drag carries a picture; while dragging, only the items' types can be read. */
function dragsPicture(data: DataTransfer | null): boolean {
  return [...(data?.items ?? [])].some((item) => item.kind === 'file' && item.type.startsWith('image/'));
}

/** From this share of a plan window on, the composer warns (as the chip's menu colours it). */
const USAGE_HIGH = 0.8;

export function AssistantPanel() {
  const { t, i18n } = useTranslation();
  const status = selectedStatus(useAssistant((s) => s.state));
  // The plan window closest to its limit, as the route last reported it (issue #446).
  const fullest = (status.usage ?? []).reduce<NonNullable<typeof status.usage>[number] | null>((top, entry) => (entry.used > (top?.used ?? -1) ? entry : top), null);
  const items = useAssistant((s) => s.items);
  const connected = useStudio((s) => s.connection.state === 'connected');
  const model = useStudio((s) => s.model);
  const picks = useStudio((s) => s.selections);
  const deselect = useStudio((s) => s.deselect);
  const selections = selectionsOf(model, picks);
  const [selection] = selections;
  const [draft, setDraft] = useState('');
  const composer = useRef<HTMLTextAreaElement>(null);
  const busy = status.state === 'busy';
  const ready = status.state === 'ready' && connected;
  // The composer takes text while it can send or while the assistant works on the last message.
  const writable = ready || (busy && connected);
  // Why sketch, photo and send wait (UI 2027 principle 3).
  const waitReason = !connected ? t('reasons.notConnected') : busy ? t('reasons.assistantWorking') : ready ? null : t('reasons.assistantNotReady');
  const [width, setWidth, maxWidth] = useChatWidth();
  const documentId = useStudio((s) => (s.model.status === 'ready' ? s.model.documentId : null));
  const { list, content, atEnd, toEnd, handlers } = useChatScroll(documentId);
  // An empty chat on a part (a template, an import) shows how to change it, with sizes of its own (usability U-09).
  const shaped = model.status === 'ready' && model.bodies.length > 0;
  const [sizes, setSizes] = useState<string[]>([]);
  useEffect(() => {
    if (!shaped || items.length > 0) return;
    let current = true;
    void platform()
      .design.parameters()
      .then((parameters) => {
        if (!current) return;
        const editable = parameters.filter((parameter) => parameter.editable && parameter.unit === 'mm' && parameter.value > 0 && labelOf(parameter.comment));
        setSizes(editable.slice(0, 2).map((parameter) => t('assistant.examples.size', { name: labelOf(parameter.comment), value: Math.round(parameter.value * 1.2) })));
      })
      .catch(() => {
        if (current) setSizes([]);
      });
    return () => {
      current = false;
    };
  }, [shaped, items.length, documentId, t]);
  const examples = shaped ? [...sizes, t('assistant.examples.round')] : EXAMPLES.map((example) => t(`assistant.examples.${example}`));
  // A sketch for the next message (F4, F9); its elements stay while it is not sent, to draw on.
  const [sketching, setSketching] = useState(false);
  const [sketch, setSketch] = useState<{ state: SketchState; picture: SketchPicture } | null>(null);
  // The structure tree's empty states: "Ask the assistant" drafts a message, "Draw a sketch" opens the pad.
  const request = useStudio((s) => s.assistantRequest);
  const [handled, setHandled] = useState(() => request?.serial ?? 0);
  if (request && request.serial !== handled) {
    setHandled(request.serial);
    if (request.what === 'sketch') setSketching(true);
    else if (request.what === 'parameters') setDraft((current) => current || t('parameters.askDraft'));
  }
  // Once per request, as soon as the composer takes text: a new project's composer opens locked until its design is ready.
  // The start page gives the focus back to its own button as it closes: only after that.
  const homeOpen = useStudio((s) => s.homeOpen);
  // A new project locks the composer once more while it loads, which drops the focus: within a few seconds of the
  // request the focus comes back each time the composer takes text again.
  const focusedFor = useRef<{ serial: number; at: number }>({ serial: 0, at: 0 });
  useEffect(() => {
    if (!request || (request.what !== 'parameters' && request.what !== 'describe') || !writable || homeOpen) return;
    const now = Date.now();
    if (focusedFor.current.serial === request.serial && now - focusedFor.current.at > 8000) return;
    if (focusedFor.current.serial !== request.serial) focusedFor.current = { serial: request.serial, at: now };
    composer.current?.focus();
  }, [request, writable, homeOpen]);
  // Offers outside the chat (status bar, command search) fill the input as the chat's own buttons do (UI 2027, A9).
  useEffect(() => {
    const onAsk = (event: Event) => {
      setDraft((event as CustomEvent<string>).detail);
      composer.current?.focus();
    };
    window.addEventListener(ASK_EVENT, onAsk);
    return () => {
      window.removeEventListener(ASK_EVENT, onAsk);
    };
  }, []);
  useCommand(
    'assistant.describe',
    () => {
      useStudio.getState().requestAssistant('describe');
    },
    { enabled: writable || 'reasons.assistantNotReady' },
  );
  useCommand('assistant.sketch', () => {
    setSketching(true);
  });
  // Photos of a real object for the next message (F6), up to four; a sketch or a drawing goes alone.
  // Each keeps the file's own name and size for its chip, so two pictures can be told apart (audit C-12).
  const [photos, setPhotos] = useState<{ picture: SketchPicture; name: string }[]>([]);
  const [photoFailed, setPhotoFailed] = useState<'failed' | 'tooMany' | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  // A picture dragged over the chat; pasted and dropped pictures go along like a chosen photo.
  const [dropping, setDropping] = useState(false);
  // An SVG drawing (logo, outline) whose shapes go along exactly; it takes the photo's place.
  const [drawing, setDrawing] = useState<OutgoingDrawing | null>(null);
  const empty = draft.trim() === '' && !sketch && photos.length === 0 && !drawing;
  const sendReason = waitReason ?? (empty ? t('reasons.writeFirst') : null);
  const [drawingProblem, setDrawingProblem] = useState<DrawingProblem | 'unreadable' | null>(null);
  const takeDrawing = (next: OutgoingDrawing | { problem: DrawingProblem | 'unreadable' }) => {
    if ('problem' in next) {
      setDrawingProblem(next.problem);
      return;
    }
    setDrawing(next);
    setPhotos([]);
    setSketch(null);
    composer.current?.focus();
  };
  const attachPhotos = (files: File[]) => {
    setPhotoFailed(null);
    setDrawingProblem(null);
    // An SVG file is a drawing and goes alone.
    const svg = files.find(isSvg);
    if (svg) {
      void drawingFile(svg).then(takeDrawing);
      return;
    }
    const size = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 });
    // All read before any is added, so they keep the order the user chose them in.
    void Promise.allSettled(files.map((file) => photoPicture(file))).then((results) => {
      const added = results.flatMap((result, i) =>
        result.status === 'fulfilled' ? [{ picture: result.value, name: `${files[i]?.name || t('assistant.photo.pasted')} · ${size.format((files[i]?.size ?? 0) / 1024 / 1024)} MB` }] : [],
      );
      if (added.length < results.length) {
        console.warn('PartBuddy: a picture could not be read', results.filter((result) => result.status === 'rejected'));
        setPhotoFailed('failed');
      }
      if (added.length === 0) return;
      if (photos.length + added.length > MAX_PHOTOS) setPhotoFailed('tooMany');
      setPhotos((current) => [...current, ...added].slice(0, MAX_PHOTOS));
      setSketch(null);
      setDrawing(null);
      composer.current?.focus();
    });
  };

  const deliver = (message: Outgoing) => {
    // The user's own message always brings the chat back to its end.
    toEnd();
    useAssistant.getState().attachNext(message.attachments);
    void sendToAssistant(message.text, message.selections, undefined, message.sketch, message.photos, message.drawing);
  };
  // A message sent while the assistant works waits and goes once the run ends (decided 2026-11-10);
  // "Send now" stops the run first. One waits at a time; a further one adds its words to it.
  const [queued, setQueued] = useState<Outgoing | null>(null);
  const [sendNow, setSendNow] = useState(false);
  // The message last handed over, so a repeated effect (development's double run) never sends it twice.
  const delivered = useRef<Outgoing | null>(null);
  useEffect(() => {
    if (!queued || !ready) return;
    const message = queued;
    void Promise.resolve().then(() => {
      if (delivered.current === message) return;
      delivered.current = message;
      setQueued(null);
      setSendNow(false);
      deliver(message);
    });
    // deliver only reads stable store actions and the scroll helper.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queued, ready]);
  const send = () => {
    // A short undo, view or export command runs at once, without a model turn (issue #446).
    const command = !sketch && photos.length === 0 && !drawing ? localCommand(draft) : null;
    if (command) {
      setDraft('');
      // The design actions and the view tools carry it out, as their buttons and keys do.
      window.dispatchEvent(new CustomEvent<LocalCommand>(LOCAL_COMMAND_EVENT, { detail: command }));
      return;
    }
    // A sketch, a photo or a drawing alone is a message too: build a part from it.
    const text = draft.trim() || (drawing ? t('assistant.drawing.defaultText') : photos.length > 0 ? t('assistant.photo.defaultText') : sketch ? t('assistant.sketch.defaultText') : '');
    if (!text || !(ready || (busy && connected))) return;
    const message: Outgoing = {
      text,
      selections,
      attachments: drawing
        ? [{ thumbnail: drawing.thumbnail, photo: drawing.png }]
        : photos.length > 0
          ? photos.map(({ picture }) => ({ thumbnail: picture.thumbnail, photo: picture.png }))
          : sketch
            ? [{ thumbnail: sketch.picture.thumbnail, sketch: sketch.state }]
            : null,
      sketch: photos.length > 0 || drawing ? undefined : (sketch ?? undefined),
      photos: photos.length > 0 ? photos.map(({ picture }) => picture.png) : undefined,
      drawing: drawing ? { svg: drawing.svg, width: drawing.width, name: drawing.name, png: drawing.png } : undefined,
    };
    setDraft('');
    setSketch(null);
    setPhotos([]);
    setPhotoFailed(null);
    setDrawing(null);
    if (ready) {
      deliver(message);
      return;
    }
    setQueued((waiting) => (waiting ? joinQueued(waiting, message) : message));
    toEnd();
  };
  // A sent sketch opens again as the start of a new one; a sent photo shows large.
  const [padStart, setPadStart] = useState<SketchState | null>(null);
  const [shownPhoto, setShownPhoto] = useState<{ src: string; label: string } | null>(null);
  const openAttachment = useCallback((attachment: Attachment) => {
    if (attachment.sketch) {
      setPadStart(attachment.sketch);
      setSketching(true);
    } else if (attachment.photo) {
      setShownPhoto({ src: URL.createObjectURL(new Blob([new Uint8Array(attachment.photo)], { type: 'image/png' })), label: t('assistant.photo.title') });
    }
  }, [setPadStart, setSketching, setShownPhoto, t]);
  const showPicture = useCallback((src: string, label: string) => {
    setShownPhoto({ src, label });
  }, [setShownPhoto]);
  // After a failed turn: the last message once more, as text (shortcut: a sketch or photo that went with it does not go again).
  const lastUser = items.findLast((item) => item.kind === 'user');
  const retryLast = ready && lastUser?.kind === 'user' ? () => void sendToAssistant(retryMessage(items.at(-1), lastUser.text, t('assistant.failed.continue'))) : null;
  // The newest finished answer of this session (not of a restored chat), for screen readers.
  const sessionStart = items.findLastIndex((item) => item.kind === 'session');
  const lastAnswer = items.findLast((item, i) => i > sessionStart && item.kind === 'assistant' && !item.open);
  const online = useOnline();
  const newest = items.at(-1);
  const streamingNow = newest?.kind === 'assistant' && newest.open;
  const resend = useMemo(() => (ready ? (text: string) => void sendToAssistant(text) : null), [ready]);
  const answer = useCallback(
    (text: string, choice: MessageAnswer) => {
      toEnd();
      void platform().agent.send(text, [], choice);
    },
    [toEnd],
  );
  const change = useCallback(() => {
    setDraft(t('assistant.planCard.changeDraft'));
    composer.current?.focus();
  }, [t, setDraft]);

  return (
    <aside
      aria-labelledby="assistant-title"
      className="relative flex shrink-0 flex-col border-l border-border bg-surface"
      style={{ width }}
      data-testid="assistant-panel"
      // A picture dropped anywhere on the chat goes with the next message; the window's own drop
      // (FileDrop) sees the handled event and leaves it, other files still import there.
      onDragOver={(event) => {
        if (!ready || !dragsPicture(event.dataTransfer)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        setDropping(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropping(false);
      }}
      onDrop={(event) => {
        setDropping(false);
        const files = ready ? picturesIn(event.dataTransfer) : [];
        if (files.length === 0) return;
        event.preventDefault();
        attachPhotos(files);
      }}
    >
      {dropping ? (
        <div className="pointer-events-none absolute inset-2 z-20 flex items-center justify-center rounded-lg border-2 border-dashed border-accent bg-surface-raised p-4 text-center" data-testid="chat-drop">
          <p className="flex items-center gap-2 text-md font-semibold text-text">
            <IconPhoto className="size-icon shrink-0 text-accent" aria-hidden />
            {t('assistant.photo.drop')}
          </p>
        </div>
      ) : null}
      <ChatResizer width={width} max={maxWidth} onChange={setWidth} />
      {/* Screen readers hear that an answer is there, once, not every streamed word; the answer
          itself stays the one place its text is (a copy here would read twice). */}
      <p className="sr-only" aria-live="polite" data-testid="chat-announcer">
        {lastAnswer ? <span key={lastAnswer.key}>{t('assistant.announce')}</span> : null}
      </p>
      {/* The route and its status live in the chip beside the composer; the heading stays for screen readers. */}
      <h2 id="assistant-title" className="sr-only">
        {t('assistant.title')}
      </h2>
      <div className="relative flex min-h-0 flex-1 flex-col">
      {/* Above the list, not in it: a sign-in stays in reach however long the chat (issue #499). */}
      <div className="flex shrink-0 flex-col px-3 pt-3 empty:hidden" data-testid="chat-setup">
        <AssistantSetup />
      </div>
      <div ref={list} {...handlers} className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto" data-testid="chat-list">
      <div ref={content} className="cs-chat-list flex flex-col gap-2 p-3 pb-7">
        {items.length === 0 && (status.state === 'ready' || busy) ? (
          // A way in for an empty chat (polish round 1): examples fill the input, they do not send.
          <div className="flex flex-col gap-2 pt-4" data-testid="chat-start">
            <p className="flex items-center gap-2 text-lg font-semibold text-text">
              <IconSparkles className="size-icon shrink-0 text-accent" aria-hidden />
              {t(shaped ? 'assistant.start.titleShaped' : 'assistant.start.title')}
            </p>
            <p className="text-sm text-text-muted">{t(shaped ? 'assistant.emptyShaped' : 'assistant.empty')}</p>
            {examples.map((example) => (
              <AriaButton
                key={example}
                onPress={() => {
                  setDraft(example);
                  composer.current?.focus();
                }}
                className={`${card} flex-row items-start gap-2 border-border px-3 py-2 text-left text-sm text-text hover:border-border-strong hover:bg-surface-hover pressed:bg-surface-pressed ${pressable}`}
                data-testid="chat-example"
              >
                <IconArrowUpRight className="mt-hairline size-icon-sm shrink-0 text-text-subtle" aria-hidden />
                {example}
              </AriaButton>
            ))}
            <p className="text-xs text-text-muted">{t('assistant.examples.hint')}</p>
          </div>
        ) : null}
        {rowsOf(items, busy).map((row) =>
          row.kind === 'item' && row.item.kind === 'question' ? (
            <QuestionRow key={row.item.key} item={row.item} ready={ready} reason={waitReason ?? undefined} answer={answer} change={change} />
          ) : row.kind === 'step' ? (
            <StepRow key={row.item.key} item={row.item} tools={row.tools} disabled={busy || !connected} />
          ) : row.kind === 'queries' ? (
            <QueriesRow key={row.tools[0]?.key} tools={row.tools} />
          ) : row.kind === 'work' ? (
            <WorkRow key={row.key} entries={row.entries} live={row.live} disabled={busy || !connected} />
          ) : (
            <ItemRow key={row.item.key} item={row.item} quiet={row.quiet} retry={row.item === items.at(-1) ? retryLast : null} open={openAttachment} resend={resend} show={showPicture} />
          ),
        )}
        {queued ? (
          <div className={`${card} ml-6 gap-2 self-end border-dashed border-border-strong px-3 py-2`} data-testid="chat-queued">
            <p className="flex items-center gap-1 text-xs text-text-muted">
              <IconClockHour4 className="size-icon-sm shrink-0" aria-hidden />
              {sendNow ? t('assistant.queued.stopping') : t('assistant.queued.title')}
            </p>
            <p className="text-md break-words whitespace-pre-wrap text-text">{queued.text}</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                size="sm"
                onPress={() => {
                  setQueued(null);
                  setSendNow(false);
                }}
                data-testid="chat-queued-drop"
              >
                {t('assistant.queued.drop')}
              </Button>
              <Button
                size="sm"
                variant="primary"
                isDisabled={sendNow}
                onPress={() => {
                  setSendNow(true);
                  void platform().agent.stop();
                }}
                data-testid="chat-queued-now"
              >
                {t('assistant.queued.now')}
              </Button>
            </div>
          </div>
        ) : null}
        {/* While words stream in, the answer itself shows the work; otherwise a quiet "working" line. */}
        {busy && !streamingNow ? (
          <Working label={t(`assistant.working.${status.agent}`)} />
        ) : null}
      </div>
      </div>
      {!atEnd && items.length > 0 ? (
        // A round arrow, its words in the tooltip: it covers no button of the last card (audit C-01, C-20).
        <Tip label={t('assistant.scroll.toLatest')}>
          <AriaButton
            aria-label={t('assistant.scroll.toLatest')}
            onPress={() => {
              toEnd(true);
            }}
            className={`absolute bottom-2 left-1/2 inline-flex size-control-md -translate-x-1/2 animate-fade-in items-center justify-center rounded-full border border-border bg-surface-raised text-text shadow-2 hover:bg-surface-hover pressed:bg-surface-pressed ${pressable}`}
            data-testid="chat-to-latest"
          >
            <IconArrowDown className="size-icon-sm" aria-hidden />
          </AriaButton>
        </Tip>
      ) : null}
      </div>
      <Form
        className="flex flex-col gap-1 px-3 pt-1 pb-3"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        {!online ? (
          <p className="flex items-center gap-1 px-1 text-xs text-warning" role="status" data-testid="composer-offline">
            <IconWifiOff className="size-icon-sm shrink-0" aria-hidden />
            {t('assistant.offline')}
          </p>
        ) : null}
        {!connected && (status.state === 'ready' || busy) ? (
          <p className="flex items-center gap-1 px-1 text-xs text-text-muted" data-testid="composer-locked">
            <IconPlugConnectedX className="size-icon-sm shrink-0" aria-hidden />
            {t('assistant.needsSolidCraft')}
          </p>
        ) : null}
        {fullest && fullest.used >= USAGE_HIGH ? (
          // The plan's limit is near (issue #446): say so where the next message is written, not only in the chip's menu.
          <p className="flex items-center gap-1 px-1 text-xs text-warning" role="status" data-testid="composer-usage">
            <IconAlertTriangle className="size-icon-sm shrink-0" aria-hidden />
            {t('assistant.usage.high', { window: t(`assistant.usage.windows.${fullest.window}`, { defaultValue: fullest.window }), used: fullest.used })}
          </p>
        ) : null}
        <ContextButtons
          hidden={busy || !ready}
          suggestion={newest?.kind === 'assistant' && !newest.open ? nextOf(newest.text).next : null}
          ask={(text) => {
            setDraft(text);
            composer.current?.focus();
          }}
        />
        {/* One floating card (chat polish): what goes along, the text, then tools, route and Send. */}
        <div
          className={`flex min-w-0 flex-col gap-1 rounded-lg border bg-surface-raised p-2 shadow-2 transition-colors has-[textarea:focus-visible]:border-accent ${writable ? 'border-border-strong' : 'border-border'}`}
          data-testid="composer"
          data-state={busy ? 'working' : ready ? 'ready' : 'locked'}
        >
          {selections.length > 1 ? (
            <div className="flex flex-wrap items-center gap-1" data-testid="composer-selections" aria-label={t('assistant.selectionsGoWith', { count: selections.length })}>
              <span className="text-xs text-text-muted">{t('assistant.selectionsGoWith', { count: selections.length })}</span>
              {selections.map((entry, i) => (
                <span key={`${entry.kind}-${i}`} className={`${chip} pr-1 pl-2`}>
                  <span className="truncate" title={selectionName(entry)}>
                    {selectionLabel(t, entry)}
                  </span>
                  <IconButton
                    label={t('assistant.removeSelection', { name: selectionLabel(t, entry) })}
                    onPress={() => {
                      const pick = picks[i];
                      if (pick) deselect(pick);
                    }}
                  >
                    <IconX className="size-icon-sm" aria-hidden />
                  </IconButton>
                </span>
              ))}
            </div>
          ) : null}
          {selection && selections.length === 1 ? (
            <span className={`${chip} self-start px-2`} data-testid="composer-selection">
              <IconPointer className="size-icon-sm shrink-0 text-text-subtle" aria-hidden />
              <span className="truncate" title={`${selectionName(selection)} · ${selection.body}`}>
                {t('assistant.selectionGoesWith', { kind: selection.kind, name: `${selectionLabel(t, selection)} · ${selection.body}` })}
              </span>
            </span>
          ) : null}
          {sketch || photos.length > 0 || drawing ? (
            <div className="flex flex-wrap gap-1">
              {sketch ? (
                <span className={`${chip} p-1 pr-1`} data-testid="composer-sketch">
                  <Tip label={<Attached action={t('assistant.sketch.edit')} goes={t('assistant.sketch.goesWith')} />}>
                    <AriaButton
                      aria-label={t('assistant.sketch.edit')}
                      onPress={() => {
                        setSketching(true);
                      }}
                      className={chipPicture}
                    >
                      <img src={sketch.picture.thumbnail} alt="" className="block h-control-lg w-auto" draggable={false} />
                    </AriaButton>
                  </Tip>
                  <span className="truncate">{t('assistant.sketch.button')}</span>
                  <IconButton
                    label={t('assistant.sketch.remove')}
                    onPress={() => {
                      setSketch(null);
                    }}
                    data-testid="composer-sketch-remove"
                  >
                    <IconX className="size-icon-sm" aria-hidden />
                  </IconButton>
                </span>
              ) : null}
              {photos.map(({ picture, name }, index) => (
                <span key={picture.thumbnail} className={`${chip} p-1 pr-1`} data-testid="composer-photo">
                  <Tip label={<Attached action={t('assistant.photo.show')} goes={t('assistant.photo.goesWith')} />}>
                    <AriaButton
                      aria-label={t('assistant.photo.show')}
                      onPress={() => {
                        openAttachment({ thumbnail: picture.thumbnail, photo: picture.png });
                      }}
                      className={chipPicture}
                    >
                      <img src={picture.thumbnail} alt="" className="block h-control-lg w-auto" draggable={false} />
                    </AriaButton>
                  </Tip>
                  {/* A long file name is cut; the whole of it on hover. */}
                  <span className="truncate" title={name}>
                    {name}
                  </span>
                  <IconButton
                    label={t('assistant.photo.remove')}
                    onPress={() => {
                      setPhotos((current) => current.filter((_, i) => i !== index));
                      setPhotoFailed(null);
                    }}
                    data-testid="composer-photo-remove"
                  >
                    <IconX className="size-icon-sm" aria-hidden />
                  </IconButton>
                </span>
              ))}
              {drawing ? (
                <span className={`${chip} p-1 pr-1`} data-testid="composer-drawing">
                  <Tip label={<Attached action={t('assistant.drawing.show')} goes={t('assistant.drawing.goesWith')} />}>
                    <AriaButton
                      aria-label={t('assistant.drawing.show')}
                      onPress={() => {
                        openAttachment({ thumbnail: drawing.thumbnail, photo: drawing.png });
                      }}
                      className={chipPicture}
                    >
                      <img src={drawing.thumbnail} alt="" className="block h-control-lg w-auto" draggable={false} />
                    </AriaButton>
                  </Tip>
                  <span className="min-w-0 truncate" title={drawing.name} data-testid="composer-drawing-name">
                    {drawing.name}
                  </span>
                  {/* The size it is built at; the height follows, aspect kept. */}
                  <NumberField
                    value={drawing.width}
                    minValue={1}
                    maxValue={1000}
                    formatOptions={{ maximumFractionDigits: 2 }}
                    aria-label={t('assistant.drawing.width')}
                    onChange={(width) => {
                      if (Number.isFinite(width) && width > 0) setDrawing({ ...drawing, width });
                    }}
                    unit={t('units.mmShort')}
                    size="sm"
                    stepper={false}
                    className="w-field-number shrink-0"
                    testId="composer-drawing-width"
                  />
                  <span className="shrink-0 text-text-muted" data-testid="composer-drawing-height">
                    × {t('assistant.drawing.height', { height: drawingFacts(drawing.drawing, drawing.width).height })}
                  </span>
                  <IconButton
                    label={t('assistant.drawing.remove')}
                    onPress={() => {
                      setDrawing(null);
                    }}
                    data-testid="composer-drawing-remove"
                  >
                    <IconX className="size-icon-sm" aria-hidden />
                  </IconButton>
                </span>
              ) : null}
            </div>
          ) : null}
          {drawing && drawing.drawing.skipped.backgrounds > 0 ? (
            <p className="px-1 text-xs text-text-muted" data-testid="composer-drawing-backdrop">
              {t('drawingDetail.backdrop')}
            </p>
          ) : null}
          {drawing && (['colours', 'clips', 'dashes', 'views'] as const).some((kind) => drawing.drawing.skipped[kind] > 0) ? (
            <p className="px-1 text-xs text-warning" data-testid="composer-drawing-otherwise">
              {/* Built, but not as drawn (audit T51): said before it goes along. */}
              {(['colours', 'clips', 'dashes', 'views'] as const)
                .filter((kind) => drawing.drawing.skipped[kind] > 0)
                .map((kind) => t(`drawingDetail.otherwise.${kind}`, { count: drawing.drawing.skipped[kind] }))
                .join(' ')}
            </p>
          ) : null}
          {drawing ? (
            <DrawingDetailNote
              drawing={drawing.drawing}
              width={drawing.width}
              onWiden={(width) => {
                setDrawing({ ...drawing, width });
              }}
              onShow={(png) => {
                openAttachment({ thumbnail: drawing.thumbnail, photo: png });
              }}
            />
          ) : null}
          {/* Typing goes on while the assistant works; only sending waits (chat polish). */}
          <TextField value={draft} onChange={setDraft} aria-label={t('assistant.composer')} isDisabled={!writable}>
            <TextArea
              ref={composer}
              rows={2}
              placeholder={t('assistant.placeholder')}
              className="max-h-[40vh] w-full resize-none bg-transparent px-1 py-1 text-md text-text outline-none [field-sizing:content] placeholder:text-text-subtle disabled:cursor-not-allowed disabled:opacity-disabled"
              onPaste={(event) => {
                // A picture from the clipboard (a screenshot, a copied photo, an SVG file) goes along; text pastes as usual.
                const files = picturesIn(event.clipboardData);
                if (files.length > 0) {
                  event.preventDefault();
                  attachPhotos(files);
                  return;
                }
                // SVG markup copied from a drawing program is a drawing, not words for the message.
                const text = event.clipboardData.getData('text/plain');
                if (!isSvgText(text)) return;
                event.preventDefault();
                setDrawingProblem(null);
                drawingFrom(t('assistant.drawing.pasted'), text).then(takeDrawing, () => {
                  setDrawingProblem('unreadable');
                });
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  send();
                } else if (event.key === 'Escape' && busy) {
                  // Like Send's place: Esc stops the assistant while it works.
                  event.preventDefault();
                  void platform().agent.stop();
                }
              }}
            />
          </TextField>
          {photoFailed ? (
            <p role="alert" className="px-1 text-xs text-danger" data-testid="composer-photo-problem">
              {photoFailed === 'tooMany' ? t('assistant.photo.tooMany', { count: MAX_PHOTOS }) : t('assistant.photo.failed')}
            </p>
          ) : null}
          {drawingProblem ? (
            <p role="alert" className="px-1 text-xs text-danger" data-testid="composer-drawing-problem">
              {t(`blocks.logoProblems.${drawingProblem}`)}
            </p>
          ) : null}
          <input
            ref={photoInput}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg"
            multiple
            className="hidden"
            tabIndex={-1}
            aria-hidden
            data-testid="composer-photo-input"
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              event.target.value = '';
              if (files.length > 0) attachPhotos(files);
            }}
          />
          <div className="flex min-w-0 items-center gap-1">
            {/* Icons only, so the route chip keeps its room; the name comes as a tooltip. */}
            <IconButton
              size="md"
              onPress={() => {
                setSketching(true);
              }}
              isDisabled={waitReason !== null}
              disabledReason={waitReason ?? undefined}
              label={t('assistant.sketch.open')}
              tooltip={t('assistant.sketch.button')}
              tooltipPlacement="top"
              data-testid="composer-sketch-open"
            >
              <IconPencil className="size-icon-sm" aria-hidden />
            </IconButton>
            <IconButton
              size="md"
              onPress={() => {
                photoInput.current?.click();
              }}
              isDisabled={waitReason !== null}
              disabledReason={waitReason ?? undefined}
              label={t('assistant.photo.open')}
              tooltip={t('assistant.photo.button')}
              tooltipPlacement="top"
              data-testid="composer-photo-open"
            >
              <IconPhoto className="size-icon-sm" aria-hidden />
            </IconButton>
            <span className="flex min-w-0 flex-1">
              <AgentChip />
            </span>
            {/* Stop takes Send's place while the assistant works, so the chip keeps its room (Manuel, 2026-11-06). */}
            <TooltipTrigger delay={500} closeDelay={0}>
              {busy && (draft.trim() !== '' || sketch || photos.length > 0 || drawing) ? (
                <AriaButton
                  type="submit"
                  aria-label={t('assistant.queued.send')}
                  className={`${round} bg-accent text-on-accent hover:bg-accent-hover pressed:bg-accent-pressed`}
                  data-testid="composer-queue"
                >
                  <IconArrowUp className="size-icon-sm" aria-hidden />
                </AriaButton>
              ) : busy ? (
                <AriaButton
                  onPress={() => {
                    void platform().agent.stop();
                  }}
                  aria-label={t('assistant.stop')}
                  className={`${round} border border-border-strong bg-surface text-text hover:bg-surface-hover pressed:bg-surface-pressed`}
                  data-testid="composer-stop"
                >
                  <IconPlayerStopFilled className="size-icon-sm" aria-hidden />
                </AriaButton>
              ) : (
                <AriaButton
                  type="submit"
                  {...lockedProps(sendReason ?? undefined, sendReason !== null)}
                  aria-label={t('assistant.send')}
                  className={`${round} ${sendReason === null ? 'bg-accent text-on-accent hover:bg-accent-hover pressed:bg-accent-pressed' : 'cursor-not-allowed bg-surface-sunken text-text-disabled'}`}
                  data-testid="composer-send"
                >
                  <IconArrowUp className="size-icon-sm" aria-hidden />
                </AriaButton>
              )}
              <Tooltip placement="top" offset={6} className={tooltipClass}>
                {busy && !empty ? (
                  <TipContent label={t('assistant.queued.sendHint')} />
                ) : busy ? (
                  <TipContent label={t('assistant.stopHint')} command="composer.stop" />
                ) : (
                  <TipContent label={t('assistant.sendHint')} command="composer.send" reason={sendReason ?? undefined} />
                )}
              </Tooltip>
            </TooltipTrigger>
          </div>
        </div>
      </Form>
      {sketching ? (
        <SketchPad
        initial={sketch?.state ?? padStart ?? emptySketch()}
        onClose={() => {
          setSketching(false);
          setPadStart(null);
        }}
        onAttach={(state, picture) => {
          setSketch({ state, picture });
          setPhotos([]);
          setDrawing(null);
          setSketching(false);
          setPadStart(null);
          composer.current?.focus();
        }}
        />
      ) : null}
      {shownPhoto ? (
        <Dialog
          onClose={() => {
            // A data URL (a review picture) has nothing to revoke.
            if (shownPhoto.src.startsWith('blob:')) URL.revokeObjectURL(shownPhoto.src);
            setShownPhoto(null);
          }}
          size="xl"
          centered
          className=""
          title={shownPhoto.label}
          testId="photo-large"
          bodyClassName="flex justify-center bg-surface-sunken"
        >
          <img src={shownPhoto.src} alt="" className="block max-h-[80vh] min-h-[min(60vh,30rem)] max-w-full object-contain" />
        </Dialog>
      ) : null}
    </aside>
  );
}
