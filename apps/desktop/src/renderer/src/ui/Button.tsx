import { IconLoader2 } from '@tabler/icons-react';
import { useEffect, useId, type ComponentPropsWithRef, type ReactNode, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button as AriaButton,
  ToggleButton as AriaToggleButton,
  composeRenderProps,
  type ButtonProps as AriaButtonProps,
  type ToggleButtonProps as AriaToggleButtonProps,
} from 'react-aria-components';

import { ariaKeys, commandKeys, type CommandId } from '../commands/registry';
import { Tip } from './Tooltip';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger' | 'text';
export type ButtonSize = 'sm' | 'md';

/**
 * Shared by every pressable control (Fluent 2, Linear): hover, pressed, focus ring, disabled and
 * busy look the same everywhere. Disabled and busy controls get no hover (React Aria sets no
 * `data-hovered` on them). Disabled is the disabled text step, not a faded control (UI 2027 concept, section 8).
 */
export const pressable =
  'outline-none transition-colors focus-visible:focus-ring disabled:cursor-not-allowed disabled:text-text-disabled pending:cursor-wait';

/** Press handlers go, focus, blur and hover stay: the set React Aria keeps for a pending button. */
const KEPT_EVENTS = /^on(Focus|Blur|Hover|Pointer(Enter|Leave|Over|Out)|Mouse(Enter|Leave|Over|Out))/;

/**
 * A locked control (disabled with a reason): a button that stays focusable and hoverable, so its tooltip can say
 * why, but does nothing when pressed (WAI-ARIA `aria-disabled`). React Aria shows no tooltip on a `disabled`
 * button: it neither hovers nor focuses (audit SH-080, UI-012, VW-036).
 */
function renderLocked(props: ComponentPropsWithRef<'button'>) {
  const kept = Object.fromEntries(Object.entries(props).filter(([key]) => !key.startsWith('on') || KEPT_EVENTS.test(key)));
  return <button {...kept} type="button" aria-disabled="true" />;
}

/**
 * What a locked control passes to React Aria: enabled, so it focuses and hovers, and rendered without press handlers.
 * For the few buttons styled on their own (the round send button); they drop their hover look while locked.
 */
export function lockedProps(reason: string | undefined, isDisabled: boolean | undefined) {
  return isDisabled && reason ? { isDisabled: false, render: renderLocked } : { isDisabled: isDisabled ?? false };
}

/**
 * The same for an icon button, which also names its keys: React Aria passes no `aria-keyshortcuts` through to the
 * element, so it goes on in the render function.
 */
function iconProps(reason: string | undefined, isDisabled: boolean | undefined, keys: string | undefined) {
  const locked = Boolean(isDisabled && reason);
  return {
    isDisabled: locked ? false : (isDisabled ?? false),
    render: (props: ComponentPropsWithRef<'button'>) => (locked ? renderLocked({ ...props, 'aria-keyshortcuts': keys }) : <button {...props} aria-keyshortcuts={keys} />),
  };
}

const sizes: Record<ButtonSize, string> = {
  sm: 'h-control-sm gap-1 px-2 text-sm',
  md: 'h-control-md gap-1 px-3 text-md',
};

export const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-on-accent hover:bg-accent-hover pressed:bg-accent-pressed disabled:bg-surface-sunken',
  secondary: 'border border-border-strong bg-surface text-text hover:bg-surface-hover pressed:bg-surface-pressed disabled:border-border',
  quiet: 'text-text hover:bg-surface-hover pressed:bg-surface-pressed',
  danger: 'bg-danger-solid text-on-accent hover:bg-danger-solid-hover pressed:bg-danger-solid-pressed disabled:bg-surface-sunken',
  // A text action beside a note (the chip menu's "Check again"): in accent like `textActionClass` (Manuel 06.12.2026, target
  // picture toast-status), underlined on hover, in the body weight so it does not read as a heading.
  text: 'text-accent-text underline-offset-2 hover:underline pressed:underline pressed:decoration-2',
};

/** The same variants locked: no hover or pressed look (a locked button still reports hover for its tooltip). */
const lockedVariants: Record<ButtonVariant, string> = {
  primary: 'cursor-not-allowed bg-surface-sunken text-text-disabled',
  secondary: 'cursor-not-allowed border border-border bg-surface text-text-disabled',
  quiet: 'cursor-not-allowed text-text-disabled',
  danger: 'cursor-not-allowed bg-surface-sunken text-text-disabled',
  text: 'cursor-not-allowed text-text-disabled',
};

/** Class of a text button, for the few places that style a React Aria trigger themselves. */
export function buttonClass(variant: ButtonVariant = 'secondary', size: ButtonSize = 'md', locked = false): string {
  return `relative inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-md ${variant === 'text' ? '' : 'font-medium'} ${sizes[size]} ${pressable} ${locked ? lockedVariants[variant] : buttonVariants[variant]}`;
}

/** Spinner of a busy button: the label stays (and keeps the width), the spinner covers it. */
function Busy({ isPending, children }: { isPending: boolean; children: ReactNode }) {
  if (!isPending) return children;
  return (
    <>
      {/* Hidden by colour only: the label stays the button's accessible name while it works. */}
      <span className="contents text-transparent">{children}</span>
      <span aria-hidden className="absolute inset-0 inline-flex items-center justify-center">
        <IconLoader2 className="size-icon animate-spin" />
      </span>
    </>
  );
}

export interface ButtonProps extends Omit<AriaButtonProps, 'className' | 'render'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /**
   * Why the button is disabled (translated, short: "Erst eine Fläche wählen"). With `isDisabled` the button stays
   * focusable and shows this as its tooltip; nothing is grey without a reason (UI 2027 concept, principle 3).
   */
  disabledReason?: string | undefined;
  /** A tooltip shown always, for a button whose words give way to its icon on a narrow bar (title bar, A11). */
  tooltip?: string | undefined;
  /** The command of the register whose keys the tooltip shows as caps (Stop: Esc). */
  command?: CommandId | undefined;
  /** Where the reason shows; `bottom` for a button in a horizontal bar, so it covers none of its neighbours. */
  tooltipPlacement?: 'top' | 'bottom' | 'left' | 'right';
  /** Extra layout classes (width, margin); never colours or states. */
  className?: string;
}

/** A text button: primary for the one main action of a view, secondary, quiet or danger. */
export function Button({ variant = 'secondary', size = 'md', className, children, disabledReason, tooltip, command, tooltipPlacement, isDisabled, onKeyDown, id: givenId, ...props }: ButtonProps) {
  const locked = Boolean(isDisabled && disabledReason);
  const ownId = useId();
  const id = givenId ?? ownId;
  // React Aria announces a busy button by a live-region entry that points at the button's id and stays 7 s
  // (react-aria-components 1.22.1). Gone with its dialog, the button leaves the entry nameless and mute (axe role-img-alt).
  useEffect(
    () => () => {
      const drop = () => {
        for (const entry of document.querySelectorAll(`[role="log"] > [role="img"][aria-labelledby~="${CSS.escape(id)}"]`)) entry.remove();
      };
      drop();
      // The very first announcement comes 100 ms late, once React Aria's live region is in the page.
      setTimeout(drop, 150);
    },
    [id],
  );
  // Always inside the tooltip trigger, so the button is not mounted anew (and loses the focus) when it unlocks.
  return (
    <Tip label={tooltip} command={command} reason={locked ? disabledReason : undefined} isDisabled={!locked && !tooltip && !command} placement={tooltipPlacement}>
      <AriaButton
        {...props}
        id={id}
        {...lockedProps(disabledReason, isDisabled)}
        // The tooltip trigger would keep every key from the window (React Aria's keyboard default); a text button lets them through, as before.
        onKeyDown={(event) => {
          onKeyDown?.(event);
          event.continuePropagation();
        }}
        className={`${buttonClass(variant, size, locked)} ${className ?? ''}`}
      >
        {composeRenderProps(children, (content, { isPending }) => (
          <Busy isPending={isPending}>{content}</Busy>
        ))}
      </AriaButton>
    </Tip>
  );
}

/**
 * A link or a button that reads like one (show more, keep as default, a source). Always underlined,
 * so colour is not the only sign (WCAG 1.4.1).
 */
export const linkClass = `rounded-sm text-accent-text underline underline-offset-2 hover:text-text pressed:text-text ${pressable}`;

/**
 * An action beside a message ("Undo", "Details" in a notice, the status bar's offer): a text button in the accent,
 * underlined on hover, as the target picture `toast-status` shows it (Manuel 06.12.2026).
 */
export const textActionClass = `inline-flex min-h-control-sm items-center rounded-sm text-accent-text underline-offset-2 hover:underline pressed:underline pressed:decoration-2 ${pressable}`;

const iconSizes: Record<ButtonSize, string> = { sm: 'size-control-sm', md: 'size-control-md' };

/** Class of an icon-only button (quiet: no frame until hovered). */
export function iconButtonClass(size: ButtonSize = 'sm', tone: 'quiet' | 'secondary' = 'quiet', locked = false): string {
  const look = locked
    ? `cursor-not-allowed text-text-disabled ${tone === 'secondary' ? 'border border-border bg-surface' : ''}`
    : tone === 'quiet'
      ? 'text-text-muted hover:bg-surface-hover hover:text-text pressed:bg-surface-pressed pressed:text-text'
      : 'border border-border-strong bg-surface text-text hover:bg-surface-hover pressed:bg-surface-pressed disabled:border-border';
  return `inline-flex shrink-0 items-center justify-center rounded-md ${iconSizes[size]} ${pressable} ${look}`;
}

/** Name and keys of an icon button: from the command register, the name overridable. */
function useCommandName(command: CommandId | undefined, label: string | undefined) {
  const { t } = useTranslation();
  const keys = command ? commandKeys(command) : undefined;
  return { name: label ?? (command ? t(`commands.${command}.label`) : ''), ariaKeys: keys ? ariaKeys(keys) : undefined };
}

interface IconCommonProps {
  /** The command of the register this button runs: gives its name (unless `label` says otherwise) and its keys. */
  command?: CommandId | undefined;
  /** Accessible name and tooltip; icon-only buttons always have both. Required without `command`. */
  label?: string | undefined;
  /** Tooltip text when it should say more than the name (a hint, the state). */
  tooltip?: ReactNode;
  /** Why it is disabled; with `isDisabled` it stays focusable and its tooltip says why. */
  disabledReason?: string | undefined;
  size?: ButtonSize;
  tooltipPlacement?: 'top' | 'bottom' | 'left' | 'right';
  className?: string;
}

export interface IconButtonProps extends Omit<AriaButtonProps, 'className' | 'aria-label' | 'render'>, IconCommonProps {
  ref?: Ref<HTMLButtonElement>;
  tone?: 'quiet' | 'secondary';
}

/** An icon-only button with its name as tooltip, the keys as caps below and, when locked, why (Figma, Linear). */
export function IconButton({ command, label, tooltip, disabledReason, size = 'sm', tone = 'quiet', tooltipPlacement, className, isDisabled, children, ...props }: IconButtonProps) {
  const { name, ariaKeys: keys } = useCommandName(command, label);
  const locked = Boolean(isDisabled && disabledReason);
  return (
    <Tip label={tooltip ?? name} command={command} reason={locked ? disabledReason : undefined} placement={tooltipPlacement}>
      <AriaButton
        aria-label={name}
        {...props}
        {...iconProps(disabledReason, isDisabled, keys)}
        className={`${iconButtonClass(size, tone, locked)} ${className ?? ''}`}
      >
        {composeRenderProps(children, (content, { isPending }) => (isPending ? <IconLoader2 className="size-icon animate-spin" aria-hidden /> : content))}
      </AriaButton>
    </Tip>
  );
}

/**
 * Selected look of a toggle: the accent's quiet fill, as Fusion and Onshape mark an active tool, framed in the accent as
 * the text toggle is: light, the fill alone is 1.12:1 to the bar, a state told by hue only (WCAG 1.4.1, #769 review).
 */
export const toggleSelected =
  'selected:bg-accent-subtle selected:text-accent-text selected:inset-ring selected:inset-ring-accent selected:hover:bg-accent-subtle selected:pressed:bg-surface-selected';

export interface ToggleButtonProps extends Omit<AriaToggleButtonProps, 'className'> {
  size?: ButtonSize;
  className?: string;
}

/** A text button that stays pressed (on/off), framed like a secondary button; on, it stays pressed in with an accent contour, without the light-blue fill (A19a). */
export function ToggleButton({ size = 'md', className, ...props }: ToggleButtonProps) {
  return (
    <AriaToggleButton
      {...props}
      className={`inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-md border border-border-strong bg-surface font-medium text-text hover:bg-surface-hover pressed:bg-surface-pressed selected:border-accent selected:bg-surface-pressed ${sizes[size]} ${pressable} ${className ?? ''}`}
    />
  );
}

export type IconToggleProps = Omit<AriaToggleButtonProps, 'className' | 'aria-label' | 'render'> & Omit<IconCommonProps, 'disabledReason'>;

/** An icon-only toggle (a view tool that stays on), with tooltip. */
export function IconToggle({ command, label, tooltip, size = 'sm', tooltipPlacement, className, ...props }: IconToggleProps) {
  const { name, ariaKeys: keys } = useCommandName(command, label);
  return (
    <Tip label={tooltip ?? name} command={command} placement={tooltipPlacement}>
      <AriaToggleButton aria-label={name} {...props} {...iconProps(undefined, props.isDisabled, keys)} className={`${iconButtonClass(size)} ${toggleSelected} ${className ?? ''}`} />
    </Tip>
  );
}
