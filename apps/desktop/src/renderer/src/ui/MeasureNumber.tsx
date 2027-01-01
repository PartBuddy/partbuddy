/** The number of a size to measure: before its field in the chat and at its line on the model, so the two are found together. */
export function MeasureNumber({ number, active }: { number: number; active: boolean }) {
  return (
    <span aria-hidden className={`inline-flex size-icon shrink-0 items-center justify-center rounded-full border border-dimension text-xs font-semibold tabular-nums text-text ${active ? 'bg-surface-selected' : 'bg-surface-raised'}`}>
      {number}
    </span>
  );
}
