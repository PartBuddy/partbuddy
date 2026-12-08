// A clipping column as `menuPopoverClass`: React Aria caps the popover at the room in the window, the content shrinks to
// it and scrolls inside. Lists with their own `max-h-menu-max` ran past the bottom (catalog 173 px, PR #775; select 11 px).
const popoverFrame = 'flex flex-col overflow-hidden';

/**
 * The surface of every popover and list that opens from a trigger (Linear, Figma): raised,
 * framed, it rises in from its trigger and closes at once (an exit fade let the next click land on
 * the closing overlay; Raycast and Linear close menus instantly too).
 */
export const popoverClass =
  `${popoverFrame} min-w-menu rounded-md border border-border bg-surface-raised p-1 shadow-2 outline-none ` +
  'entering:animate-pop-in placement-top:[--cs-pop-y:var(--cs-motion-offset)]';

/** A popover that holds a small dialog (status, model choice) rather than a list. */
export const popoverPanelClass =
  `${popoverFrame} w-dialog-sm max-w-full rounded-lg border border-border bg-surface-raised shadow-2 outline-none ` +
  'entering:animate-pop-in placement-top:[--cs-pop-y:var(--cs-motion-offset)]';

/** The same distance between every trigger and what it opens. */
export const POPOVER_OFFSET = 4;
