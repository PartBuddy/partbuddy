import { IconCheck } from '@tabler/icons-react';

import { pressable } from './Button';

export type TabOrientation = 'horizontal' | 'vertical';

/** The strip of tabs: an underlined row (Fluent 2, GitHub) or a side list (macOS settings, Linear). */
export function tabListClass(orientation: TabOrientation = 'horizontal'): string {
  return orientation === 'horizontal' ? 'flex gap-1 border-b border-border' : 'flex flex-col gap-hairline';
}

/**
 * One tab. Horizontal: the chosen one carries an accent underline; vertical: a quiet fill, like a
 * selected list row. Both have hover, pressed, focus ring and disabled; the label never changes
 * weight, so nothing shifts when the choice moves. `marked: false` leaves the chosen tab unmarked while something
 * else stands in for its panel (the search results of the settings, audit N-04).
 */
export function tabClass(orientation: TabOrientation = 'horizontal', marked = true): string {
  return orientation === 'horizontal'
    ? `-mb-px inline-flex h-control-md cursor-default items-center gap-2 border-b-2 border-transparent px-3 text-sm text-text-muted hover:border-border-strong hover:text-text pressed:text-text ${marked ? 'selected:border-accent selected:text-text' : ''} ${pressable}`
    : `flex min-h-control-md cursor-default items-center gap-2 rounded-md px-2 py-1 text-sm text-text-muted hover:bg-surface-hover hover:text-text pressed:bg-surface-pressed ${marked ? 'selected:bg-surface-selected selected:text-text forced-colors:selected:forced-color-adjust-none forced-colors:selected:bg-[Highlight] forced-colors:selected:text-[color:HighlightText]' : ''} ${pressable}`;
}

/** A selectable row in a list (profiles, assembly steps, findings): hover, pressed, selected, ring inside. */
export const listRowClass =
  'flex min-h-control-sm cursor-default items-center gap-2 rounded-sm px-2 py-1 text-left text-sm text-text outline-none transition-colors ' +
  'hover:bg-surface-hover pressed:bg-surface-pressed selected:bg-surface-selected focus-visible:focus-ring-inset disabled:opacity-disabled';

/** Where a step of a stepper stands. */
export type StepState = 'done' | 'open' | 'skipped';

/** The number of a step in the stepper: a tick when done, filled while current, in the warning tone when skipped. */
export function StepMark({ n, state, current }: { n: number; state: StepState; current: boolean }) {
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
