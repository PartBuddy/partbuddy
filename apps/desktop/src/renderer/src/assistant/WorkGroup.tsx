import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';

import { Chevron, Collapse, endSlot, rowButton, workBox, workRow } from './Fold';
import type { WorkEntry } from './rows';
import { StepCard } from './StepCard';
import { Duration, StatusIcon, statusOfAll, ToolCall, type ToolItem } from './ToolCall';
import { badgeClass } from '../ui/Feedback';

/** Tool calls that only read, as one line of the log that opens to each call (`framed` when it stands alone). */
export function Queries({ tools, framed = false }: { tools: ToolItem[]; framed?: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const body = useId();
  const status = statusOfAll(tools);
  // A failed call shows on the closed line already, not only after opening it (audit C-03).
  const failed = tools.filter((tool) => tool.ok === false).length;
  const section = (
    <section className="flex min-w-0 flex-col" data-testid="tool-queries" data-open={open}>
      <div className={`${workRow} hover:bg-surface-hover`}>
        <AriaButton
          aria-expanded={open}
          aria-controls={body}
          onPress={() => {
            setOpen(!open);
          }}
          className={rowButton}
        >
          {/* Reading calls that failed do not stop the run: a warning, not an error (audit C-03). */}
          <StatusIcon status={status === 'failed' ? 'partly' : status} />
          <span className="line-clamp-2 min-w-0 flex-1 py-1 break-words text-text">{t('assistant.queries', { count: tools.length })}</span>
          {failed > 0 ? (
            <span className={badgeClass('warning')} data-testid="tool-queries-failed">
              {t('assistant.queriesFailed', { count: failed })}
            </span>
          ) : null}
          <Duration tools={tools} />
          <Chevron open={open} />
        </AriaButton>
        <span aria-hidden className={endSlot} />
      </div>
      <Collapse id={body} open={open}>
        <div className="flex flex-col px-2 pb-2 pl-6">
          {tools.map((tool) => (
            <ToolCall key={tool.key} item={tool} />
          ))}
          {failed > 0 ? <p className="px-1 pt-1 text-xs text-text-muted">{t('assistant.queriesFailedNote')}</p> : null}
        </div>
      </Collapse>
    </section>
  );
  return framed ? <div className={workBox}>{section}</div> : section;
}

/**
 * Every step of one request as one block of the log (UI 2027 A15, target picture): while the assistant works, "Working"
 * with the time so far over the lines of its steps; once done, one line – how many steps, how long, "current state"
 * when the design stands at one of them – that opens to the steps. Opening or closing by hand wins over both.
 */
export function WorkGroup({ entries, live, disabled }: { entries: WorkEntry[]; live: boolean; disabled: boolean }) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? live;
  const body = useId();
  const steps = entries.flatMap((entry) => (entry.kind === 'step' ? [entry.item] : []));
  const tools = entries.flatMap((entry) => entry.tools);
  const queries = entries.reduce((sum, entry) => sum + (entry.kind === 'queries' ? entry.tools.length : 0), 0);
  const current = steps.some((step) => step.current);
  // What failed inside shows on the closed line too, as its sign (audit C-03); the count is on the line that failed.
  const failed = tools.filter((tool) => tool.ok === false || tool.decision === 'denied').length;
  return (
    <section className={workBox} data-testid="work-group" data-open={open} data-live={live}>
      <div className={`${workRow} hover:bg-surface-hover`}>
        <AriaButton
          aria-expanded={open}
          aria-controls={body}
          onPress={() => {
            setChosen(!open);
          }}
          className={rowButton}
          data-testid="work-summary"
        >
          <StatusIcon status={live ? 'running' : failed > 0 ? 'partly' : 'done'} />
          <span className="line-clamp-2 min-w-0 flex-1 py-1 break-words">
            <span className="font-semibold text-text">{live ? t('assistant.work.working') : t('assistant.work.steps', { count: steps.length })}</span>
            {!live && queries > 0 ? <span className="whitespace-nowrap text-text-muted"> · {t('assistant.work.queries', { count: queries })}</span> : null}
          </span>
          {current && !live ? <span className={badgeClass('neutral')}>{t('assistant.step.current')}</span> : null}
          <Duration tools={tools} />
          <Chevron open={open} />
        </AriaButton>
        <span aria-hidden className={endSlot} />
      </div>
      <Collapse id={body} open={open}>
        <div className="flex flex-col divide-y divide-border border-t border-border">
          {entries.map((entry) =>
            entry.kind === 'step' ? (
              <StepCard key={entry.item.key} item={entry.item} tools={entry.tools} disabled={disabled} />
            ) : (
              <Queries key={entry.tools[0]?.key} tools={entry.tools} />
            ),
          )}
        </div>
      </Collapse>
    </section>
  );
}
