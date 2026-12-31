import type { AgentQuestion, MessageAnswer } from '../../../shared/contract';
import { parseLength } from '../viewer/lengthInput';

export type Round = Extract<AgentQuestion, { kind: 'ask' }>;

export type ChoiceQuestion = Extract<Round['questions'][number], { options: unknown }>;
export type MeasureQuestion = Extract<Round['questions'][number], { measures: unknown }>;

/** Whether a typed size is no number above zero; an empty field is not wrong, it is not measured yet. */
export function wrongSize(text: string): boolean {
  return text.trim() !== '' && !(parseLength(text) > 0);
}

/** A measuring sheet as text, sizes left empty named as `blank`; empty while none is filled in or one is no number. */
function sheetAnswer(entry: MeasureQuestion, sizes: string[], blank: string): string {
  if (sizes.some(wrongSize) || sizes.every((size) => size.trim() === '')) return '';
  return entry.measures
    .map((measure, n) => {
      const size = (sizes[n] ?? '').trim().replace(/\s*mm$/i, '');
      return `${measure.label} ${size ? `${size} ${measure.unit}` : blank}`;
    })
    .join('; ');
}

/** The answer to each question as text: the picked labels, then what the user typed; `sizes` are the measured ones. */
export function roundAnswers(round: Round, picks: number[][], other: string[], sizes: string[][] = [], blank = ''): string[] {
  return round.questions.map((entry, i) =>
    'measures' in entry
      ? sheetAnswer(entry, sizes[i] ?? [], blank)
      : [...(picks[i] ?? []).map((n) => entry.options[n]?.label ?? ''), other[i]?.trim() ?? ''].filter(Boolean).join(', '),
  );
}

/** The measured sizes that belong to a parameter of the design, for PartBuddy to set. */
export function measuredSizes(round: Round, sizes: string[][]): NonNullable<MessageAnswer['sizes']> {
  return round.questions.flatMap((entry, question) =>
    'measures' in entry
      ? entry.measures.flatMap(({ parameter }, measure) => {
          const value = parseLength(sizes[question]?.[measure] ?? '');
          return parameter && value > 0 ? [{ question, measure, value }] : [];
        })
      : [],
  );
}

/** The message a sent round becomes: the answer alone, or one line per question. */
export function roundMessage(round: Round, answers: string[]): string {
  if (round.questions.length === 1) return answers[0] ?? '';
  return round.questions.map((entry, i) => `${entry.header ?? entry.question}: ${answers[i] ?? ''}`).join('\n');
}
