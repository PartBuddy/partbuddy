import { IconAlertTriangleFilled, IconCircleCheckFilled, IconCircleXFilled, IconLoader2, IconShieldX } from '@tabler/icons-react';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Button as AriaButton } from 'react-aria-components';

import { describeToolCall } from '../../../shared/stepPhrases';
import { Chevron, Collapse, workBox } from './Fold';
import type { ConversationItem } from './store';
import { pressable } from '../ui/Button';

export type ToolItem = Extract<ConversationItem, { kind: 'tool' }>;

/** `partly`: some reading calls failed and the assistant went on without them. */
export type WorkStatus = 'running' | 'done' | 'failed' | 'denied' | 'partly';

/** The sign in front of every line of the work log (target picture: a filled check, a turning ring, a cross). */
export function StatusIcon({ status }: { status: WorkStatus }) {
  const { t } = useTranslation();
  const label = t(`assistant.tool.${status}`);
  if (status === 'running') return <IconLoader2 className="size-icon-sm shrink-0 animate-spin text-accent" role="img" aria-label={label} />;
  if (status === 'done') return <IconCircleCheckFilled className="size-icon-sm shrink-0 text-success" role="img" aria-label={label} />;
  if (status === 'partly') return <IconAlertTriangleFilled className="size-icon-sm shrink-0 text-warning" role="img" aria-label={label} />;
  if (status === 'denied') return <IconShieldX className="size-icon-sm shrink-0 text-warning" role="img" aria-label={label} />;
  return <IconCircleXFilled className="size-icon-sm shrink-0 text-danger" role="img" aria-label={label} />;
}

export function statusOf(tool: ToolItem): WorkStatus {
  return tool.decision === 'denied' ? 'denied' : tool.ok === undefined ? 'running' : tool.ok ? 'done' : 'failed';
}

/** The status of several calls: running while one runs, failed when one failed or was refused, done otherwise. */
export function statusOfAll(tools: readonly ToolItem[]): WorkStatus {
  const all = tools.map(statusOf);
  return all.includes('running') ? 'running' : all.includes('failed') || all.includes('denied') ? 'failed' : 'done';
}

/** The current time, every second while `ticking`. */
export function useNow(ticking: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!ticking) return;
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [ticking]);
  return now;
}

/** "< 1 s", "7 s", "1 min 5 s": one format for the head and every line (target picture review). */
export function formatDuration(t: TFunction, ms: number): string {
  if (ms < 1000) return t('assistant.work.underSecond');
  const seconds = Math.round(ms / 1000);
  return seconds < 60 ? t('assistant.work.seconds', { seconds }) : t('assistant.work.minutes', { minutes: Math.floor(seconds / 60), seconds: seconds % 60 });
}

/**
 * How long these calls took, from the first start to the last end, counting on while one still runs. Calls of an
 * earlier session have no times: then nothing shows.
 */
export function Duration({ tools }: { tools: readonly ToolItem[] }) {
  const { t } = useTranslation();
  const starts = tools.flatMap((tool) => (tool.startedAt === undefined ? [] : [tool.startedAt]));
  const running = tools.some((tool) => statusOf(tool) === 'running');
  const now = useNow(running && starts.length > 0);
  if (starts.length === 0) return null;
  const end = running ? now : Math.max(...tools.map((tool) => tool.endedAt ?? tool.startedAt ?? 0));
  return (
    <span className="shrink-0 text-text-muted tabular-nums" data-testid="work-duration">
      {formatDuration(t, Math.max(0, end - Math.min(...starts)))}
    </span>
  );
}

/** The call's arguments, when they are the JSON PartBuddy keeps as its summary. */
function argsOf(summary: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(summary);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/**
 * A tool's name in words (AS-116): PartBuddy's and SolidCraft's reading tools by name, a change by what it does
 * ("Box 20 × 20 × 10 mm"), anything else as "Command …".
 */
export function toolName(t: TFunction, exists: (key: string) => boolean, tool: Pick<ToolItem, 'name' | 'summary'>): string {
  const key = `assistant.tool.name.${tool.name}`;
  if (exists(key)) return t(key);
  const [phrase] = describeToolCall(tool.name, argsOf(tool.summary));
  return phrase ? t(`steps.${phrase.key}`, phrase.values) : tool.name;
}

/**
 * One tool call (UI 2027 A15): its sign, its name in words and how long it took; the call's raw data and PartBuddy's
 * reason for a refusal fold open under it. `framed` when it stands alone in the chat (a refused call).
 */
export function ToolCall({ item, framed = false, label }: { item: ToolItem; framed?: boolean; /** Instead of the tool's name: inside a step, whose line already says what the call did. */ label?: string }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const body = useId();
  const status = statusOf(item);
  const name = label ?? toolName(t, (key) => i18n.exists(key), item);
  const raw = item.summary.trim();
  const details = raw !== '' && raw !== '{}';
  // Inside a step its line has said what the call did, with its sign and time: only the way to the raw data.
  const line =
    label === undefined ? (
      <>
        <StatusIcon status={status} />
        <span className="min-w-0 flex-1 truncate text-text">{name}</span>
        {status === 'denied' ? <span className="shrink-0 text-xs text-warning">{t('assistant.tool.denied')}</span> : null}
        <Duration tools={[item]} />
      </>
    ) : (
      <span className="min-w-0 flex-1 truncate text-text-muted">{name}</span>
    );
  const content = (
    <div className="flex min-w-0 flex-col" data-testid="tool-call" data-status={status}>
      {details ? (
        <AriaButton
          aria-expanded={open}
          aria-controls={body}
          aria-label={`${name}: ${t('assistant.tool.details')}`}
          onPress={() => {
            setOpen(!open);
          }}
          className={`flex min-h-control-sm min-w-0 items-center gap-2 rounded-md px-1 text-left hover:bg-surface-hover ${pressable}`}
        >
          {line}
          <Chevron open={open} />
        </AriaButton>
      ) : (
        <span className="flex min-h-control-sm min-w-0 items-center gap-2 px-1">{line}</span>
      )}
      {/* PartBuddy's reason for a refusal is words of its own and always shows. */}
      {item.reason ? <span className="pl-6 text-text-muted">{item.reason}</span> : null}
      {details ? (
        <Collapse id={body} open={open} lazy>
          <p className="mt-1 ml-6 max-h-toast-detail select-text overflow-y-auto rounded-md bg-surface-sunken px-2 py-1 text-xs break-all whitespace-pre-wrap text-text-muted">{raw}</p>
        </Collapse>
      ) : null}
    </div>
  );
  return framed ? <div className={`${workBox} px-2 py-1`}>{content}</div> : content;
}
