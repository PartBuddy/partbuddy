import { useContext, useEffect, useState, type DOMAttributes, type ReactElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Tooltip as AriaTooltip, Focusable, OverlayArrow, TooltipTrigger, TooltipTriggerStateContext, type FocusableElement, type TooltipProps } from 'react-aria-components';

import type { CommandId } from '../commands/registry';
import { KeyHint } from './KeyHint';
import { POPOVER_OFFSET } from './Overlay';

/**
 * Hover delay of every tooltip. After one closes, the next opens at once for a short while: React Aria's own
 * warm window, fixed at 500 ms in react-stately (a 300 ms window would need a patch of the library).
 */
export const TOOLTIP_DELAY = 500;

/**
 * The tooltip surface (Linear, Fluent 2): small, raised, framed so it reads on white panels too; it rises out of
 * its trigger; text in 13 px like the target picture (12 px read small, A3 review); under reduced motion the global rule in styles.css shows it at once. It holds nothing to click and lets
 * the pointer through, so one over a neighbour never swallows that neighbour's click (CI flake on the start page, A15b).
 */
export const tooltipClass =
  'pointer-events-none max-w-text-max rounded-md border border-border bg-surface-raised px-2 py-1 text-md text-text shadow-2 ' +
  'entering:animate-pop-in exiting:animate-pop-out ' +
  'placement-bottom:[--cs-pop-y:calc(var(--cs-motion-offset)*-1)] ' +
  'placement-top:[--cs-pop-y:var(--cs-motion-offset)] placement-left:[--cs-pop-x:var(--cs-motion-offset)] placement-left:[--cs-pop-y:0] ' +
  'placement-right:[--cs-pop-x:calc(var(--cs-motion-offset)*-1)] placement-right:[--cs-pop-y:0]';

/** Gap between a tooltip and its control: room for the spike (`TipArrow`), which reaches about 6 px out. */
export const TOOLTIP_OFFSET = 2 * POPOVER_OFFSET;

/**
 * The spike of a tooltip pointing at its control (target picture `menue-tooltip.webp`, A3 review): a small square of the
 * tooltip's surface turned by 45°, framed on its two outer sides, its middle on the tooltip's edge. Put it first inside
 * the tooltip; React Aria places it across from the control.
 */
export function TipArrow() {
  return (
    <OverlayArrow className="group">
      <span
        className={
          'block size-2 rotate-45 border-border bg-surface-raised ' +
          'group-data-[placement=top]:-translate-y-1 group-data-[placement=top]:border-r group-data-[placement=top]:border-b ' +
          'group-data-[placement=bottom]:translate-y-1 group-data-[placement=bottom]:border-t group-data-[placement=bottom]:border-l ' +
          'group-data-[placement=left]:-translate-x-1 group-data-[placement=left]:border-t group-data-[placement=left]:border-r ' +
          'group-data-[placement=right]:translate-x-1 group-data-[placement=right]:border-b group-data-[placement=right]:border-l'
        }
      />
    </OverlayArrow>
  );
}

/**
 * A shortcut such as "Ctrl+N" as the reader's keyboard names it ("Strg+N" in German), in the interface
 * font with even digits: one look in menus (audit X-01, A-11). Tooltips show key caps (`KeyHint`).
 */
export function Shortcut({ keys, className }: { keys: string; className?: string }) {
  const { t } = useTranslation();
  const label = keys
    .split('+')
    .map((key) => (key.length > 1 ? t(`settings.keys.token.${key.toLowerCase()}`, { defaultValue: key }) : key))
    .join('+');
  return <kbd className={`font-sans text-text-subtle tabular-nums ${className ?? ''}`}>{label}</kbd>;
}

export interface TipContentProps {
  label?: ReactNode;
  /** The command whose keys are shown as caps. */
  command?: CommandId | undefined;
  /** Why the control is locked; the second line. */
  reason?: string | undefined;
}

/** Name with its key caps on the right in one line, why it is locked below in a quieter tone (target picture `menue-tooltip.webp`). */
export function TipContent({ label, command, reason }: TipContentProps) {
  return (
    <span className="flex flex-col gap-hairline">
      {label || command ? (
        <span className="flex items-center justify-between gap-3">
          {label ? <span>{label}</span> : null}
          <KeyHint command={command} />
        </span>
      ) : null}
      {reason ? (
        <span className="text-text-muted" data-testid="tooltip-reason">
          {reason}
        </span>
      ) : null}
    </span>
  );
}

export interface TipProps extends Omit<TooltipProps, 'children' | 'className' | 'placement'>, TipContentProps {
  placement?: TooltipProps['placement'] | undefined;
  /**
   * The element that shows the tooltip; it must be focusable (a React Aria button or link). A locked control
   * stays focusable (`Button`/`IconButton` with `disabledReason`), so its tooltip opens on hover and focus.
   */
  children: ReactElement;
  delay?: number;
  isDisabled?: boolean;
}

/** Longer than a tooltip takes to fade out (ms). */
const FADED_MS = 300;

/**
 * The tooltip's surface, taken out of the page once it has faded. React Aria (react-aria-components 1.22.1) loses the end
 * of the fade when the focus passes two controls at once, as Shift+Tab does leaving a toolbar: the tooltip then stayed in
 * the page for good, unseen but still there for a screen reader.
 */
export function TipSurface(props: TooltipProps) {
  const open = useContext(TooltipTriggerStateContext)?.isOpen === true;
  const [there, setThere] = useState(open);
  if (open && !there) setThere(true);
  useEffect(() => {
    if (open) return;
    const timer = setTimeout(() => setThere(false), FADED_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [open]);
  return there ? <AriaTooltip {...props} /> : null;
}

/** A tooltip for one control, shown on hover after a short delay and on keyboard focus at once. */
export function Tip({ children, label, command, reason, delay = TOOLTIP_DELAY, isDisabled, offset = TOOLTIP_OFFSET, placement, ...props }: TipProps) {
  return (
    <TooltipTrigger delay={delay} closeDelay={0} isDisabled={isDisabled ?? false}>
      {children}
      <TipSurface offset={offset} placement={placement ?? 'top'} {...props} className={tooltipClass}>
        <TipArrow />
        <TipContent label={label} command={command} reason={reason} />
      </TipSurface>
    </TooltipTrigger>
  );
}

/** Focus look of text that carries a tooltip (`TextTip`): the one ring, no outline otherwise. */
export const tipTextClass = 'rounded-sm outline-none focus-visible:focus-ring';

/**
 * A tooltip on text that is no control (the save state, the unit, a hint): the text becomes a tab stop, so the
 * keyboard reaches what the mouse sees (WCAG 1.4.13, UI 2027 concept section 12 replaces native `title`). The child
 * gets `tabIndex`; give it `tipTextClass` for the focus ring.
 * shortcut: React Aria warns in development that such a child has no interactive role; a toggletip with an info
 * button would satisfy it, worth it once a hint needs links or more than a line.
 */
export function TextTip({ children, ...props }: Omit<TipProps, 'children'> & { children: ReactElement<DOMAttributes<FocusableElement>, string> }) {
  return (
    <Tip {...props}>
      <Focusable>{children}</Focusable>
    </Tip>
  );
}
