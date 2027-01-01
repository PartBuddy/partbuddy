import { IconCheck, IconHelpCircle, IconListCheck, IconPencil, IconPlayerPlay, IconX } from '@tabler/icons-react';
import { useId, useState } from 'react';
import { Button as AriaButton } from 'react-aria-components';
import { useTranslation } from 'react-i18next';

import type { MessageAnswer } from '../../../shared/contract';
import { Button } from '../ui/Button';
import { card } from './Fold';
import { measuredSizes, roundAnswers, roundMessage, wrongSize, type ChoiceQuestion, type MeasureQuestion, type Round } from './round';
import { selectedStatus, useAssistant, type ConversationItem } from './store';
import { TextField } from '../ui/Field';
import { MeasureNumber } from '../ui/MeasureNumber';
import { measureKey, useMeasureLines, useMeasureSheet, useOwnSize } from './measureLines';
import { Checkbox, Radio, RadioGroup } from '../ui/Choice';

export type QuestionItem = Extract<ConversationItem, { kind: 'question' }>;

interface Props {
  item: QuestionItem;
  /** False while the assistant works or SolidCraft is not connected. */
  ready: boolean;
  /** Why not ready, shown on the locked buttons and under them. */
  reason?: string | undefined;
  answer: (text: string, answer: MessageAnswer) => void;
  /** "Change": the user writes what to change in the composer. */
  change: () => void;
}

function Answered({ text }: { text: string }) {
  return (
    <p className="flex animate-fade-in items-center gap-1 text-sm text-text-muted" data-testid="question-answered">
      <IconCheck className="size-icon-sm text-success" aria-hidden />
      {text}
    </p>
  );
}

/** The card's head: its sign and name in the size of a section title (target picture). */
function Head({ id, icon: Icon, children }: { id: string; icon: typeof IconHelpCircle; children: React.ReactNode }) {
  return (
    <h3 id={id} className="flex items-center gap-2 text-lg font-semibold text-text">
      <Icon className="size-icon shrink-0 text-text-muted" aria-hidden />
      {children}
    </h3>
  );
}

/** Why the buttons wait, said under them (AS-123, AS-139): nothing is grey without a reason. */
function Waiting({ reason }: { reason: string | undefined }) {
  return reason ? (
    <p className="text-xs text-text-muted" data-testid="question-waiting">
      {reason}
    </p>
  ) : null;
}

/**
 * A question or plan of the assistant (M2a, UI 2027 A15): a calm card with its head, the content and the answer
 * buttons. The answer is the next message; typing one works as well. PartBuddy refuses changes to the design until then.
 */
export function QuestionCard({ item, ready, reason, answer, change }: Props) {
  const { t } = useTranslation();
  const headingId = useId();
  const { question } = item;
  const open = !item.answered;
  const busy = selectedStatus(useAssistant((s) => s.state)).state === 'busy';

  if (question.kind === 'ask') return <RoundCard round={question} open={open} ready={ready} reason={reason} answer={answer} />;

  // "Builds" only while the assistant still works; afterwards the card says it is built (audit C-02).
  const outcome = item.choice === 'go' ? (busy ? 'go' : 'built') : item.choice === 'cancel' ? 'cancel' : 'change';
  return (
    <section aria-labelledby={headingId} data-testid="question-card" data-kind="plan" className={`${card} gap-3 p-4`}>
      <Head id={headingId} icon={IconListCheck}>
        {t('assistant.planCard.title')}
      </Head>
      <p className="text-md text-text">{question.summary}</p>
      <ol className="flex list-decimal flex-col gap-1 pl-5 text-md text-text" data-testid="plan-steps">
        {question.steps.map((step, i) => (
          <li key={i}>{step}</li>
        ))}
      </ol>
      {open ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              isDisabled={!ready}
              disabledReason={reason}
              onPress={() => {
                answer(t('assistant.planCard.goMessage'), { question: question.id, choice: 'go' });
              }}
            >
              <IconPlayerPlay className="size-icon-sm" aria-hidden />
              {t('assistant.planCard.go')}
            </Button>
            <Button isDisabled={!ready} disabledReason={reason} onPress={change}>
              <IconPencil className="size-icon-sm" aria-hidden />
              {t('assistant.planCard.change')}
            </Button>
            {/* Build leads, Change follows, "Discard plan" is the quiet way out (audit C-15, AS-125: not "Cancel", which reads as closing). */}
            <Button
              variant="quiet"
              isDisabled={!ready}
              disabledReason={reason}
              onPress={() => {
                answer(t('assistant.planCard.cancelMessage'), { question: question.id, choice: 'cancel' });
              }}
            >
              <IconX className="size-icon-sm" aria-hidden />
              {t('assistant.planCard.cancel')}
            </Button>
          </div>
          {ready ? null : <Waiting reason={reason} />}
        </div>
      ) : (
        <Answered text={t(`assistant.planCard.outcome.${outcome}`)} />
      )}
    </section>
  );
}

type Option = ChoiceQuestion['options'][number];

/** An option's words, "(recommended)" after the one the assistant suggests, its detail below. */
function OptionText({ option }: { option: Option }) {
  const { t } = useTranslation();
  return (
    <span className="flex min-w-0 flex-col">
      <span className="text-sm text-text">
        {option.label}
        {option.recommended ? (
          <span className="text-text-muted" data-testid="option-recommended">
            {' '}
            {t('assistant.question.recommended')}
          </span>
        ) : null}
      </span>
      {option.detail ? <span className="text-xs text-text-muted">{option.detail}</span> : null}
    </span>
  );
}

/**
 * The sizes to measure, each with where to take it and an empty field: never a value to nod through. One drawn on the model
 * bears the number of its line there; its field or number turns the view to it.
 */
function MeasureFields({ round, question, entry }: { round: Round; question: number; entry: MeasureQuestion }) {
  const { t } = useTranslation();
  const sizes = useMeasureSheet((s) => s.sizes.get(round)?.[question]);
  const { setSize, setActive, show } = useMeasureSheet.getState();
  const active = useMeasureSheet((s) => s.active);
  const lines = useMeasureLines();
  const ownSize = useOwnSize();
  return (
    <div className="flex flex-col gap-3">
      {entry.measures.map((measure, n) => {
        const key = measureKey(question, n);
        const text = sizes?.[n] ?? '';
        const line = lines.find((one) => one.round === round && one.key === key);
        const own = ownSize(line, text);
        return (
          <div
            key={key}
            className="flex items-start gap-2"
            onPointerDown={() => {
              // Clicked again after the view was turned away; the first click comes with the focus.
              if (line && useMeasureSheet.getState().active === key) show(key);
            }}
            onFocus={(event) => {
              // Once on the way in, from outside or from the line on the model.
              if (line && !event.currentTarget.contains(event.relatedTarget)) show(key);
            }}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget) && useMeasureSheet.getState().active === key) setActive(null);
            }}
          >
            {line ? (
              <AriaButton
                aria-label={t('assistant.question.showPlace', { number: line.number, label: measure.label })}
                onPress={() => {
                  show(key);
                }}
                className="flex size-control-sm shrink-0 items-center justify-center rounded-full outline-none hover:bg-surface-hover focus-visible:focus-ring"
                data-testid="measure-number"
              >
                <MeasureNumber number={line.number} active={active === key} />
              </AriaButton>
            ) : null}
            <TextField
              label={measure.label}
              hint={own ? `${measure.how} · ${own}` : measure.how}
              unit={measure.unit}
              value={text}
              onChange={(next) => {
                setSize(round, question, n, next);
              }}
              error={wrongSize(text) ? t('assistant.question.wrongSize') : undefined}
              size="sm"
              className="flex-1"
              testId="measure-field"
            />
          </div>
        );
      })}
      <span className="text-xs text-text-muted">{t('assistant.question.measureHint')}</span>
    </div>
  );
}

const NO_SIZES: string[][] = [];
/** The radio of a value of one's own. */
const OWN = 'own';

/**
 * A round of up to four questions (decided 2026-11-06, UI 2027 A15): the recommended answers come preselected and say
 * so, a question with multiSelect takes several, and each has a value of one's own beside its options. A question with
 * measures is a sheet of empty fields (2026-12-30). One button sends
 * all answers as the next message; what was chosen stays under each question afterwards.
 */
function RoundCard({ round, open, ready, reason, answer }: { round: Round; open: boolean; ready: boolean; reason: string | undefined; answer: Props['answer'] }) {
  const { t } = useTranslation();
  const baseId = useId();
  const [picks, setPicks] = useState<number[][]>(() =>
    round.questions.map((entry) => {
      if ('measures' in entry) return [];
      const recommended = entry.options.flatMap((option, n) => (option.recommended ? [n] : []));
      return entry.multiSelect ? recommended : recommended.slice(0, 1);
    }),
  );
  const [other, setOther] = useState<string[]>(() => round.questions.map(() => ''));
  // One answer only: "own value" chosen without words yet.
  const [own, setOwn] = useState<boolean[]>(() => round.questions.map(() => false));
  const sizes = useMeasureSheet((s) => s.sizes.get(round)) ?? NO_SIZES;
  const answers = roundAnswers(round, picks, other, sizes, t('assistant.question.notMeasured'));
  const complete = answers.every((text) => text.length > 0);
  const setAt = <T,>(list: T[], i: number, value: T) => list.map((entry, n) => (n === i ? value : entry));

  return (
    <section aria-labelledby={`${baseId}-title`} data-testid="question-card" data-kind="ask" className={`${card} gap-3 p-4`}>
      <Head id={`${baseId}-title`} icon={IconHelpCircle}>
        {t('assistant.question.title', { count: round.questions.length })}
      </Head>
      {round.questions.map((entry, i) => {
        const labelId = `${baseId}-q${String(i)}`;
        if ('measures' in entry) {
          return (
            <div key={i} role="group" aria-labelledby={labelId} className="flex flex-col gap-2" data-testid="round-question">
              {entry.header ? <span className="text-xs font-medium text-text-muted">{entry.header}</span> : null}
              <p id={labelId} className="text-md font-semibold text-text">
                {entry.question}
              </p>
              {open ? (
                <MeasureFields round={round} question={i} entry={entry} />
              ) : // A chat read again no longer knows the sizes, so an empty sheet says nothing.
              sizes[i]?.some((size) => size.trim()) ? (
                <p className="text-sm text-text" data-testid="question-chosen">
                  {answers[i]}
                </p>
              ) : null}
            </div>
          );
        }
        const picked = picks[i] ?? [];
        const typed = other[i] ?? '';
        const ownField = (
          <TextField
            aria-label={t('assistant.question.other', { question: entry.header ?? entry.question })}
            value={typed}
            onChange={(text) => {
              setOther(setAt(other, i, text));
              // Typing a value of one's own chooses it; with one answer only, instead of a pick.
              if (text.trim() && !entry.multiSelect) setPicks(setAt(picks, i, []));
              if (text.trim()) setOwn(setAt(own, i, true));
            }}
            placeholder={t('assistant.question.otherPlaceholder')}
            size="sm"
            className="min-w-0 flex-1"
          />
        );
        return (
          <div key={i} className="flex flex-col gap-2" data-testid="round-question">
            {entry.header ? <span className="text-xs font-medium text-text-muted">{entry.header}</span> : null}
            <p id={labelId} className="text-md font-semibold text-text">
              {entry.question}
            </p>
            {/* A line of its own, so it never breaks inside the question (audit C-16). */}
            {entry.multiSelect && open ? <span className="text-xs text-text-muted">{t('assistant.question.several')}</span> : null}
            {/* Answered: what was chosen stays under its question (audit C-11). */}
            {!open ? (
              picked.length > 0 || typed.trim() ? (
                <p className="flex items-center gap-1 text-sm text-text" data-testid="question-chosen">
                  <IconCheck className="size-icon-sm shrink-0 text-text-subtle" aria-hidden />
                  {[...picked.map((n) => entry.options[n]?.label ?? ''), typed.trim()].filter(Boolean).join(', ')}
                </p>
              ) : null
            ) : entry.multiSelect ? (
              <div role="group" aria-labelledby={labelId} className="flex flex-col gap-1">
                {entry.options.map((option, n) => (
                  <Checkbox
                    key={n}
                    isSelected={picked.includes(n)}
                    onChange={(selected) => {
                      setPicks(setAt(picks, i, selected ? [...picked, n].sort() : picked.filter((x) => x !== n)));
                    }}
                  >
                    <OptionText option={option} />
                  </Checkbox>
                ))}
                {/* Like the radio's: a box of its own beside the field; typing ticks it, unticking clears it. */}
                <div className="flex items-center gap-2">
                  <Checkbox
                    isSelected={(own[i] ?? false) || typed.trim() !== ''}
                    onChange={(selected) => {
                      setOwn(setAt(own, i, selected));
                      if (!selected) setOther(setAt(other, i, ''));
                    }}
                  >
                    <span className="text-sm text-text">{t('assistant.question.own')}</span>
                  </Checkbox>
                  {ownField}
                </div>
              </div>
            ) : (
              <RadioGroup
                aria-labelledby={labelId}
                value={picked[0] !== undefined ? String(picked[0]) : own[i] ? OWN : null}
                onChange={(value) => {
                  if (value === OWN) {
                    setPicks(setAt(picks, i, []));
                    setOwn(setAt(own, i, true));
                    return;
                  }
                  setPicks(setAt(picks, i, [Number(value)]));
                  setOwn(setAt(own, i, false));
                  // One answer only: a pick replaces a typed one.
                  setOther(setAt(other, i, ''));
                }}
                listClassName="flex flex-col gap-1"
              >
                {entry.options.map((option, n) => (
                  <Radio key={n} value={String(n)} row={false}>
                    <OptionText option={option} />
                  </Radio>
                ))}
                {/* Beside its radio, as in the target picture; a field of its own, never inside the radio's label. */}
                <div className="flex items-center gap-2">
                  <Radio value={OWN} row={false}>
                    <span className="text-sm text-text">{t('assistant.question.own')}</span>
                  </Radio>
                  {ownField}
                </div>
              </RadioGroup>
            )}
          </div>
        );
      })}
      {open ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <Button
              variant="primary"
              isDisabled={!ready || !complete}
              disabledReason={reason ?? t('assistant.question.incomplete')}
              onPress={() => {
                const measured = measuredSizes(round, sizes);
                answer(roundMessage(round, answers), { question: round.id, choice: 'answered', ...(measured.length > 0 ? { sizes: measured } : {}) });
              }}
            >
              <IconCheck className="size-icon-sm" aria-hidden />
              {t('assistant.question.send')}
            </Button>
            {ready && !complete ? <span className="text-xs text-text-muted">{t('assistant.question.incomplete')}</span> : null}
          </div>
          {ready ? null : <Waiting reason={reason} />}
        </div>
      ) : (
        <Answered text={t('assistant.question.answered')} />
      )}
    </section>
  );
}
