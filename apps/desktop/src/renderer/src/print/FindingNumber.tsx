import type { FindingSeverity } from '@partbuddy/geometry';

/**
 * The number of a finding (W6, after the click dummy's `CheckFinding`): before the finding in the check's popover and
 * as its mark on the model, in the finding's tone, so the two are found together. `pin` is the larger mark on the model,
 * set off from the part like a note's pin.
 */
export function FindingNumber({ number, severity, pin = false }: { number: number; severity: FindingSeverity; pin?: boolean }) {
  const tone = severity === 'block' ? `bg-danger-solid text-on-accent ${pin ? 'border-2 border-surface' : ''}` : `bg-surface-raised text-warning ${pin ? 'border-2' : 'border'} border-warning`;
  return (
    <span aria-hidden className={`inline-flex shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${pin ? 'size-control-sm shadow-2' : 'size-icon'} ${tone}`}>
      {number}
    </span>
  );
}
