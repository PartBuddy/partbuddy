import { IconChevronDown } from '@tabler/icons-react';

/** The surface of every card in the chat (plan, questions, notices, failures): a contour, no shadow (concept §2.5, §8). */
export const card = 'flex min-w-0 flex-col rounded-lg border border-border bg-surface';

/** The frame of the work log (UI 2027 A15): one contour; its rows split by hairlines of their own. */
export const workBox = 'flex min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-surface text-sm tabular-nums';

/** A line of the work log: status icon, words, duration; 32 px like every row of a list (concept §8). */
export const workRow = 'flex min-h-control-lg min-w-0 items-center gap-2 px-3';

/** The button over a whole row that opens its details; it carries the focus ring inside the row. */
export const rowButton = 'flex min-h-control-lg min-w-0 flex-1 items-center gap-2 self-stretch rounded-md text-left outline-none focus-visible:focus-ring-inset';

/** The last column of every row of the log, as wide as "go back to this state": durations and chevrons line up. */
export const endSlot = 'inline-flex size-control-sm shrink-0 items-center justify-center';

/** The chevron at the end of a row that opens: down while closed, up while open. */
export function Chevron({ open }: { open: boolean }) {
  return <IconChevronDown className={`size-icon-sm shrink-0 text-text-subtle transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />;
}

/**
 * The body of a row that opens (chat polish): it slides open and is inert while closed, the same for every piece of the
 * assistant's work – groups, steps, queries, tool details, the review.
 */
export function Collapse({ id, open, lazy = false, children }: { id: string; open: boolean; lazy?: boolean; children: React.ReactNode }) {
  return (
    // Hidden (not only clipped) once closed: visibility switches at the end of the slide.
    <div id={id} inert={!open} className={`grid transition-[grid-template-rows,visibility] ${open ? 'visible grid-rows-[1fr]' : 'invisible grid-rows-[0fr]'}`}>
      <div className="min-h-0 overflow-hidden">{lazy && !open ? null : children}</div>
    </div>
  );
}
