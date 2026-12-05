import { IconArrowBackUp, IconHistoryToggle, IconUser } from '@tabler/icons-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';

import { MAX_STEP_PHRASES } from '../../../shared/stepPhrases';
import { platform } from '../platform';
import { useStudio } from '../state/store';
import type { ConversationItem } from './store';
import { Chevron, Collapse, endSlot, rowButton, workBox, workRow } from './Fold';
import { Duration, StatusIcon, statusOfAll, ToolCall, type ToolItem } from './ToolCall';
import { IconButton } from '../ui/Button';
import { failureText } from '../ui/failure';
import { badgeClass } from '../ui/Feedback';

export type StepItem = Extract<ConversationItem, { kind: 'step' }>;

/** The plain words of a step, as many as a card shows. */
export function useStepLines(item: StepItem): { lines: string[]; more: number } {
  const { t } = useTranslation();
  const lines = item.step.phrases.slice(0, MAX_STEP_PHRASES).map((phrase) => t(`steps.${phrase.key}`, phrase.values));
  return { lines, more: item.step.phrases.length - lines.length };
}

/**
 * One step of the work log (M2a), as one line of the log (UI 2027 A15): its sign, what it did and how long it took.
 * The faces it changed light up while the pointer or focus is on it; "go back to this state" shows on hover and focus.
 * The line opens to the picture of the view after the step, every phrase and the tool calls. `framed` when it stands
 * alone in the chat (a step the user made, or the only step of a request).
 */
export function StepCard({ item, tools, disabled, framed = false }: { item: StepItem; tools: ToolItem[]; disabled: boolean; framed?: boolean }) {
  const { t } = useTranslation();
  const setStepHighlight = useStudio((s) => s.setStepHighlight);
  const setNotice = useStudio((s) => s.setNotice);
  const [going, setGoing] = useState(false);
  const connected = useStudio((s) => s.connection.state === 'connected');
  const [open, setOpen] = useState(false);
  const body = useId();
  const { step, state, current } = item;
  const { lines, more } = useStepLines(item);
  const highlight = () => {
    if (!item.archived && item.changed && item.changed.length > 0 && state === 'applied') setStepHighlight(item.changed);
  };
  const unhighlight = () => {
    setStepHighlight(null);
  };
  const goTo = () => {
    setGoing(true);
    platform()
      .design.goToStep(step.id)
      .catch((error: unknown) => {
        // What went wrong and what to do (AS-113), the raw message for the log.
        console.warn('PartBuddy: going back to a step failed', error);
        setNotice({ tone: 'danger', text: failureText(error, t, t('assistant.step.goToFailed')), detail: String(error) });
      })
      .finally(() => {
        setGoing(false);
      });
  };
  const summary = `${lines.join(' · ')}${more > 0 ? ` · ${t('assistant.step.more', { count: more })}` : ''}`;
  // A step stands applied once made; its call's sign says whether it still runs or failed.
  const status = tools.length > 0 ? statusOfAll(tools) : 'done';

  const article = (
    <article
      aria-label={t('assistant.step.label', { text: lines[0] ?? '' })}
      data-testid="step-card"
      data-state={state}
      data-current={current}
      onPointerEnter={highlight}
      onPointerLeave={unhighlight}
      onFocus={highlight}
      onBlur={unhighlight}
      className={`group/step flex min-w-0 flex-col ${state === 'applied' ? '' : 'text-text-muted'}`}
    >
      <div className={`${workRow} hover:bg-surface-hover`}>
        <AriaButton
          aria-expanded={open}
          aria-controls={body}
          onPress={() => {
            setOpen(!open);
          }}
          className={rowButton}
        >
          {state === 'applied' ? (
            <StatusIcon status={status} />
          ) : (
            <IconHistoryToggle className="size-icon-sm shrink-0 text-text-subtle" role="img" aria-label={t(`assistant.step.state.${state}`)} />
          )}
          {/* A step the user made says so; the assistant's are the rule and need no sign (AS-106). */}
          {step.source === 'user' ? <IconUser className="size-icon-sm shrink-0 text-text-subtle" role="img" aria-label={t('assistant.step.byYou')} /> : null}
          <span className={`line-clamp-2 min-w-0 flex-1 py-1 break-words ${state === 'applied' ? 'text-text' : ''}`} data-testid="step-text">
            {summary}
          </span>
          {current ? (
            <span className={badgeClass('neutral')} data-testid="step-current">
              {t('assistant.step.current')}
            </span>
          ) : null}
          {state !== 'applied' ? (
            <span className="shrink-0 text-xs text-text-muted" data-testid="step-state">
              {t(`assistant.step.state.${state}`)}
            </span>
          ) : null}
          <Duration tools={tools} />
          <Chevron open={open} />
        </AriaButton>
        {!current && state !== 'discarded' && !item.archived ? (
          // Shown while the pointer or the focus is on the step; a locked one says why in its tooltip.
          <span className={`${endSlot} opacity-0 transition-opacity focus-within:opacity-100 group-hover/step:opacity-100`}>
            <IconButton
              label={state === 'undone' ? t('assistant.step.restore') : t('assistant.step.goTo')}
              onPress={goTo}
              isDisabled={disabled}
              disabledReason={connected ? t('reasons.assistantWorking') : t('reasons.notConnected')}
              isPending={going}
            >
              <IconArrowBackUp className="size-icon-sm" aria-hidden />
            </IconButton>
          </span>
        ) : (
          <span aria-hidden className={endSlot} />
        )}
      </div>
      <Collapse id={body} open={open} lazy>
        <div className="flex flex-col gap-2 px-3 pt-1 pb-3 pl-7">
          {item.preview ? (
            <img
              src={item.preview}
              alt=""
              data-testid="step-preview"
              className={`aspect-[16/10] w-full rounded-md border border-border object-cover ${state === 'applied' ? '' : 'opacity-50 grayscale'}`}
            />
          ) : null}
          {lines.length > 1 || more > 0 ? (
            <ul className="flex list-disc flex-col pl-4 text-text">
              {lines.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          ) : null}
          {tools.length > 0 ? (
            <div className="flex flex-col" aria-label={t('assistant.step.details', { count: tools.length })} role="group">
              {tools.map((tool) => (
                <ToolCall key={tool.key} item={tool} label={t('assistant.tool.details')} />
              ))}
            </div>
          ) : null}
        </div>
      </Collapse>
    </article>
  );
  return framed ? <div className={workBox}>{article}</div> : article;
}
