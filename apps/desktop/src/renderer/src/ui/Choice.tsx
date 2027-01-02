import { IconCheck, IconChevronDown, IconMinus, type Icon } from '@tabler/icons-react';
import { useId, type ReactNode } from 'react';
import {
  Button as AriaButton,
  CheckboxButton,
  CheckboxField,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  RadioButton,
  RadioField,
  RadioGroup as AriaRadioGroup,
  Select as AriaSelect,
  SelectValue,
  Slider as AriaSlider,
  SliderOutput,
  SliderThumb,
  SliderTrack,
  SwitchButton,
  SwitchField,
  ToggleButton as AriaToggleButton,
  ToggleButtonGroup,
  type CheckboxFieldProps,
  type Key,
  type ListBoxItemProps,
  type RadioGroupProps as AriaRadioGroupProps,
  type SliderProps as AriaSliderProps,
  type SwitchFieldProps,
} from 'react-aria-components';

import type { CommandId } from '../commands/registry';
import { pressable } from './Button';
import { FieldMessage, FieldShell, fieldLabelClass, type FieldChromeProps, type FieldSize } from './Field';
import { popoverClass, POPOVER_OFFSET } from './Overlay';
import { Tip } from './Tooltip';

/**
 * A row that holds a radio or checkbox mark and its text (Fluent 2 option, Linear menu-like
 * choice): the whole row is the target, at least 24 px high. Chosen, it keeps no fill: only its mark says it (the click
 * dummy, UI 2027 A19a).
 */
export const choiceRowClass =
  'group relative flex min-h-control-sm cursor-default items-start gap-2 rounded-md px-2 py-1 text-sm text-text outline-none transition-colors ' +
  'hover:bg-surface-hover pressed:bg-surface-pressed focus-visible:focus-ring ' +
  'disabled:cursor-not-allowed disabled:bg-transparent disabled:text-text-disabled';

/** A mark and its label without a row fill (settings, profile options); the mark carries the focus ring. */
export const choiceInlineClass =
  'group relative inline-flex min-h-control-sm cursor-default items-center gap-2 text-sm text-text outline-none disabled:cursor-not-allowed disabled:text-text-disabled';

/** Disabled marks keep their shape on a sunken fill, a chosen one turns the disabled text step (concept section 8: no fading). */
const markBase =
  'inline-flex size-icon shrink-0 items-center justify-center border border-border-strong bg-surface transition-colors ' +
  'group-hover:border-text-subtle group-pressed:bg-surface-pressed group-focus-visible:focus-ring group-invalid:border-danger ' +
  'group-disabled:border-border group-disabled:bg-surface-sunken';

/** The radio's circle; the dot grows in when it is chosen. */
export function RadioMark({ className = '' }: { className?: string }) {
  return (
    <span aria-hidden className={`${markBase} rounded-full group-selected:border-accent group-selected:group-disabled:border-text-disabled ${className}`}>
      {/* Contrast themes reset fills: the dot takes the text colour there, the only sign of the choice in a row. */}
      <span className="size-dot scale-0 rounded-full bg-accent transition-transform group-selected:scale-100 group-disabled:bg-text-disabled forced-colors:forced-color-adjust-none forced-colors:bg-[CanvasText]" />
    </span>
  );
}

/** The checkbox's box with a check (Tabler, not a filled square), or a dash when only some are chosen. */
export function CheckMark({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={
        `${markBase} rounded-sm text-on-accent group-selected:border-accent group-selected:bg-accent group-indeterminate:border-accent group-indeterminate:bg-accent ` +
        `group-selected:group-disabled:border-text-disabled group-selected:group-disabled:bg-text-disabled group-selected:group-invalid:border-danger group-selected:group-invalid:bg-danger-solid ${className}`
      }
    >
      <IconCheck className="hidden size-3 group-selected:block group-indeterminate:hidden" stroke={3} />
      <IconMinus className="hidden size-3 group-indeterminate:block" stroke={3} />
    </span>
  );
}

/** The switch's track and thumb (Apple HIG, Fluent 2): the thumb slides to the end and the track fills. */
export function SwitchMark() {
  return (
    <span
      aria-hidden
      className={
        'inline-flex h-thumb w-6 shrink-0 items-center rounded-full border border-border-strong bg-surface p-hairline transition-colors ' +
        'group-hover:border-text-subtle group-selected:border-accent group-selected:bg-accent group-selected:group-hover:bg-accent-hover group-focus-visible:focus-ring ' +
        // Invalid as the checkbox: a red frame, on it fills red.
        'group-invalid:border-danger group-invalid:group-hover:border-danger group-selected:group-invalid:bg-danger-solid group-selected:group-invalid:group-hover:bg-danger-solid-hover ' +
        'group-disabled:border-border group-disabled:bg-surface-sunken group-selected:group-disabled:border-text-disabled group-selected:group-disabled:bg-text-disabled'
      }
    >
      <span className="size-icon rounded-full bg-text-subtle shadow-1 transition-transform group-selected:translate-x-3 group-selected:bg-on-accent group-disabled:bg-text-disabled group-selected:group-disabled:bg-surface" />
    </span>
  );
}

/**
 * A choice as a small framed chip that stays on (filters, part kinds): chosen, it stays pressed in with an accent
 * contour, its word in the text colour; no light-blue fill (quiet selection, A19a; concept section 8).
 */
export const chipToggleClass =
  'inline-flex h-control-sm shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-border bg-surface px-2 text-xs text-text ' +
  'hover:bg-surface-hover pressed:bg-surface-pressed selected:border-accent selected:bg-surface-pressed selected:font-medium disabled:border-border ' +
  pressable;

/** The track of a segmented control: one of a few, side by side, sunken and as high as a field (the click dummy's `Segment`). */
export function segmentGroupClass(size: FieldSize = 'sm'): string {
  return `inline-flex ${size === 'sm' ? 'h-control-sm' : 'h-control-md'} shrink-0 items-stretch gap-hairline rounded-md border border-border bg-surface-sunken p-hairline data-invalid:border-danger`;
}

/**
 * One segment: quiet until chosen, then raised out of the track in the text colour, not the accent (click dummy,
 * UI 2027 A19a). The strong contour keeps the chosen one apart at 3:1 (target picture review `einstellungen`).
 */
export function segmentClass(size: FieldSize = 'sm'): string {
  return (
    `inline-flex ${size === 'sm' ? 'text-sm' : 'text-md'} min-w-control-sm items-center justify-center gap-1 whitespace-nowrap rounded-sm px-2 text-text-muted ` +
    'hover:bg-surface-hover hover:text-text pressed:bg-surface-pressed ' +
    'selected:bg-surface-raised selected:font-medium selected:text-text selected:shadow-1 selected:ring-1 selected:ring-border-strong selected:hover:bg-surface-raised selected:pressed:bg-surface-pressed ' +
    'selected:disabled:ring-border selected:disabled:shadow-none ' +
    // Contrast themes: the system's selection colours, without the text backplate that hid the word on Highlight.
    'forced-colors:selected:forced-color-adjust-none forced-colors:selected:bg-[Highlight] forced-colors:selected:text-[color:HighlightText] ' +
    pressable
  );
}

export interface SegmentOption<T extends string> {
  id: T;
  label: string;
  /** With an icon and `iconOnly`, the label is the tooltip and the accessible name. */
  icon?: Icon;
  iconOnly?: boolean;
  /** A longer name than the short label ("Cut across X" for "X"): the tooltip and the accessible name. */
  tooltip?: string;
  /** The command of the register whose keys the tooltip shows. */
  command?: CommandId | undefined;
  testId?: string;
}

export interface SegmentedControlProps<T extends string> {
  'aria-label'?: string;
  'aria-labelledby'?: string;
  /** The chosen segment; `null` when none applies (the section follows a face instead of an axis). */
  value: T | null;
  options: readonly SegmentOption<T>[];
  onChange: (id: T) => void;
  size?: FieldSize;
  isDisabled?: boolean;
  disabledReason?: string | undefined;
  /** The error below the track, tied to the group; frames the track red. */
  error?: ReactNode;
  className?: string;
  testId?: string;
}

/** One of two to five choices side by side (Apple HIG, Linear); arrows move between them, each a radio for screen readers. */
export function SegmentedControl<T extends string>({ value, options, onChange, size = 'sm', isDisabled, disabledReason, error, className = '', testId, ...props }: SegmentedControlProps<T>) {
  const errorId = useId();
  return (
    <FieldShell disabledReason={disabledReason} isDisabled={isDisabled} className={`items-start ${className}`}>
      <ToggleButtonGroup
        {...props}
        // React Aria's group knows no invalid state and drops aria-invalid and aria-describedby: set by hand.
        {...(error ? { 'data-invalid': true, render: (group: object) => <div {...group} aria-invalid aria-describedby={errorId} /> } : {})}
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={value === null ? [] : [value]}
        onSelectionChange={(keys) => {
          const next = options.find((option) => keys.has(option.id));
          if (next) onChange(next.id);
        }}
        isDisabled={isDisabled ?? false}
        className={segmentGroupClass(size)}
        data-testid={testId}
      >
        {options.map(({ id, label, icon: Glyph, iconOnly, tooltip, command, testId: optionId }) => {
          const name = tooltip ?? (iconOnly ? label : undefined);
          const segment = (
            <AriaToggleButton key={id} id={id} {...(name ? { 'aria-label': name } : {})} className={segmentClass(size)} data-testid={optionId}>
              {Glyph ? <Glyph className="size-icon-sm shrink-0" aria-hidden /> : null}
              {iconOnly ? null : label}
            </AriaToggleButton>
          );
          return name ? (
            <Tip key={id} label={name} command={command}>
              {segment}
            </Tip>
          ) : (
            segment
          );
        })}
      </ToggleButtonGroup>
      <FieldMessage error={error} id={errorId} />
    </FieldShell>
  );
}

export interface CheckboxProps extends Omit<CheckboxFieldProps, 'className' | 'children' | 'style'> {
  /** The label beside the box. */
  children?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  disabledReason?: string | undefined;
  /** A row with a fill on hover (lists of options), instead of the box and its text alone. */
  row?: boolean;
  className?: string;
  testId?: string;
}

/** A checkbox with its label, a hint or error below the text, tied to it. */
export function Checkbox({ children, hint, error, disabledReason, row, className = '', testId, ...props }: CheckboxProps) {
  return (
    <FieldShell disabledReason={disabledReason} isDisabled={props.isDisabled} className={`gap-hairline ${className}`} testId={testId}>
      <CheckboxField {...props} isInvalid={Boolean(error) || props.isInvalid === true} className="contents">
        <CheckboxButton className={row ? choiceRowClass : choiceInlineClass}>
          <CheckMark />
          {children}
        </CheckboxButton>
        <FieldMessage error={error} hint={hint} className={row ? 'pl-6' : 'pl-5'} />
      </CheckboxField>
    </FieldShell>
  );
}

export interface SwitchProps extends Omit<SwitchFieldProps, 'className' | 'children' | 'style'> {
  /** The label beside the switch; without it name the switch with `aria-label` or `aria-labelledby`. */
  children?: ReactNode;
  hint?: ReactNode;
  /** The error below the switch, tied to it; marks it invalid. */
  error?: ReactNode;
  disabledReason?: string | undefined;
  className?: string;
  testId?: string;
}

/** An on/off option that acts at once (settings, follow the camera). */
export function Switch({ children, hint, error, disabledReason, className = '', testId, ...props }: SwitchProps) {
  return (
    <FieldShell disabledReason={disabledReason} isDisabled={props.isDisabled} className={`gap-hairline ${className}`} testId={testId}>
      <SwitchField {...props} isInvalid={Boolean(error) || props.isInvalid === true} className="contents">
        <SwitchButton className={choiceInlineClass}>
          <SwitchMark />
          {children}
        </SwitchButton>
        {/* Under the words when there are some; flush with the switch when its label stands elsewhere (A6). */}
        <FieldMessage error={error} hint={hint} className={children ? 'pl-6' : ''} />
      </SwitchField>
    </FieldShell>
  );
}

export interface RadioGroupProps extends Omit<AriaRadioGroupProps, 'className' | 'children' | 'style'>, Omit<FieldChromeProps, 'size' | 'style'> {
  children: ReactNode;
  /** Classes of the box that holds the radios (a row, a scrolling list). */
  listClassName?: string;
}

/** One of several, each with a circle; label above, hint or error below, tied to the group. */
export function RadioGroup({ label, hint, error, disabledReason, className = '', testId, children, listClassName = 'flex flex-col gap-hairline', ...props }: RadioGroupProps) {
  return (
    <FieldShell disabledReason={disabledReason} isDisabled={props.isDisabled} className={className}>
      <AriaRadioGroup {...props} isInvalid={Boolean(error) || props.isInvalid === true} className="flex flex-col gap-1" data-testid={testId}>
        {label ? <Label className={fieldLabelClass}>{label}</Label> : null}
        <div className={listClassName}>{children}</div>
        <FieldMessage error={error} hint={hint} />
      </AriaRadioGroup>
    </FieldShell>
  );
}

/** A radio with its text; `row` fills on hover (lists of options), inline otherwise. */
export function Radio({ value, children, row = true, isDisabled, testId }: { value: string; children: ReactNode; row?: boolean; isDisabled?: boolean; testId?: string }) {
  return (
    <RadioField value={value} isDisabled={isDisabled ?? false}>
      <RadioButton className={row ? choiceRowClass : choiceInlineClass} data-testid={testId}>
        <RadioMark />
        {children}
      </RadioButton>
    </RadioField>
  );
}

/** The trigger of a select, framed like a field; a long name wraps instead of being cut (audit: DE names in the dock). */
export function selectTriggerClass(size: FieldSize = 'sm'): string {
  return (
    `inline-flex ${size === 'sm' ? 'min-h-control-sm text-sm' : 'min-h-control-md text-md'} w-full min-w-0 items-center justify-between gap-1 rounded-md border border-border-strong bg-surface px-2 py-hairline text-left text-text ` +
    'hover:border-text-subtle hover:bg-surface-hover pressed:bg-surface-pressed open:border-focus ' +
    'invalid:border-danger disabled:border-border disabled:bg-surface-sunken ' +
    // The focus of a field (inset ring on the border), not the offset ring of a button.
    'outline-none transition-colors focus-visible:border-focus focus-visible:focus-ring-inset disabled:cursor-not-allowed disabled:text-text-disabled'
  );
}

/** An option in a list: the check marks the chosen one, not the weight alone; long names wrap. */
export const listItemClass =
  'group flex min-h-control-sm cursor-default items-center gap-2 rounded-sm px-2 py-1 text-sm text-text outline-none ' +
  'focus:bg-surface-hover pressed:bg-surface-pressed disabled:cursor-not-allowed disabled:text-text-disabled';

export function ListCheck() {
  return <IconCheck aria-hidden className="size-icon-sm shrink-0 text-accent-text opacity-0 group-selected:opacity-100" />;
}

/** An option of a list or select: the check in front, the name and an optional second line. */
export function ListOption({ children, description, className = '', ...props }: Omit<ListBoxItemProps, 'children' | 'className'> & { children: ReactNode; description?: ReactNode; className?: string }) {
  return (
    <ListBoxItem {...props} className={`${listItemClass} ${className}`}>
      <ListCheck />
      <span className="flex min-w-0 flex-col">
        <span className="break-words">{children}</span>
        {description ? <span className="text-xs text-text-muted">{description}</span> : null}
      </span>
    </ListBoxItem>
  );
}

export interface SelectItem<T extends string> {
  id: T;
  label: string;
  /** Shows the name in its own font (the font list). */
  font?: string;
  description?: string;
  isDisabled?: boolean;
}

export interface SelectProps<T extends string> extends Omit<FieldChromeProps, 'style'> {
  'aria-label'?: string;
  value: T;
  items: readonly SelectItem<T>[];
  onChange: (id: T) => void;
  isDisabled?: boolean;
  /** An icon in front of the value (the sort order on the start page). */
  icon?: Icon;
  /** A tooltip on the trigger, where the select has no visible label. */
  tooltip?: string;
  /** Test id of each option; the option's id is in `data-id`. */
  itemTestId?: string;
}

/** A select with its label, a framed trigger and a list with a check at the chosen entry; the list is as wide as its longest name. */
export function Select<T extends string>({ label, hint, error, disabledReason, value, items, onChange, size = 'sm', className, testId, isDisabled, icon: Glyph, tooltip, itemTestId, ...props }: SelectProps<T>) {
  const trigger = (
    <AriaButton className={selectTriggerClass(size)}>
      {Glyph ? <Glyph className="size-icon-sm shrink-0 text-text-subtle" aria-hidden /> : null}
      <SelectValue className="min-w-0 flex-1 break-words">{({ selectedText }) => selectedText}</SelectValue>
      <IconChevronDown className="size-icon-sm shrink-0 text-text-subtle" aria-hidden />
    </AriaButton>
  );
  return (
    <FieldShell disabledReason={disabledReason} isDisabled={isDisabled} className={className}>
      <AriaSelect
        {...(props['aria-label'] ? { 'aria-label': props['aria-label'] } : {})}
        value={value}
        onChange={(key: Key | null) => {
          const next = items.find((item) => item.id === key);
          if (next) onChange(next.id);
        }}
        isDisabled={isDisabled ?? false}
        isInvalid={Boolean(error)}
        className="flex min-w-0 flex-col gap-1"
        data-testid={testId}
      >
        {label ? <Label className={fieldLabelClass}>{label}</Label> : null}
        {tooltip ? <Tip label={tooltip}>{trigger}</Tip> : trigger}
        <Popover offset={POPOVER_OFFSET} className={`${popoverClass} w-max max-w-menu-wide min-w-(--trigger-width)`}>
          <ListBox className="max-h-menu-max overflow-auto outline-none">
            {items.map((item) => (
              <ListOption key={item.id} id={item.id} textValue={item.label} description={item.description} isDisabled={item.isDisabled ?? false} data-testid={itemTestId} data-id={item.id}>
                <span style={item.font ? { fontFamily: `"${item.font}"` } : undefined}>{item.label}</span>
              </ListOption>
            ))}
          </ListBox>
        </Popover>
        <FieldMessage error={error} hint={hint} />
      </AriaSelect>
    </FieldShell>
  );
}

/**
 * Track, fill and thumb of a slider. The thumb is 20 px (was 12) on a 24 px track that takes a click anywhere.
 */
export function SliderBar() {
  return (
    <SliderTrack className="relative h-control-sm w-full">
      {({ state, isDisabled }) => (
        <>
          <span aria-hidden className="absolute top-1/2 h-1 w-full -translate-y-1/2 rounded-full bg-surface-sunken" />
          <span
            aria-hidden
            className={`absolute top-1/2 h-1 -translate-y-1/2 rounded-full ${isDisabled ? 'bg-border-strong' : 'bg-accent'}`}
            style={{ width: `${String(state.getThumbPercent(0) * 100)}%` }}
          />
          <SliderThumb
            className={
              'top-1/2 size-thumb rounded-full border-2 border-accent bg-surface shadow-1 outline-none transition-colors ' +
              'hover:bg-accent-subtle dragging:bg-accent-subtle ' +
              'focus-visible:focus-ring disabled:border-border-strong disabled:bg-surface-sunken disabled:shadow-none'
            }
          />
        </>
      )}
    </SliderTrack>
  );
}

export interface SliderProps extends Omit<AriaSliderProps<number>, 'className' | 'children' | 'style'> {
  /** The visible label above the track; without it pass `aria-label`. */
  label?: ReactNode;
  /** Show the value at the right of the label row (when no field stands beside the track). */
  output?: boolean;
  /** Words under both ends of the track ("assembled", "apart"). */
  ends?: readonly [ReactNode, ReactNode];
  /** A number field beside the track to type the value exactly (target picture `formular.webp`). */
  field?: ReactNode;
  hint?: ReactNode;
  /** An error for the whole row (the value typed beside it), below track and field. */
  error?: ReactNode;
  errorTestId?: string;
  /** The id of the hint or error, for the field's `aria-describedby`. */
  messageId?: string;
  disabledReason?: string | undefined;
  className?: string;
  testId?: string;
}

/** A slider with its label, the value or a field beside it to type it exactly, and a hint below. */
export function Slider({ label, output, ends, field, hint, error, errorTestId, messageId, disabledReason, className = '', testId, ...props }: SliderProps) {
  return (
    <FieldShell disabledReason={disabledReason} isDisabled={props.isDisabled} className={className}>
      <AriaSlider {...props} className="flex flex-col gap-hairline" data-testid={testId}>
        {label || output ? (
          <div className="flex justify-between gap-2 text-xs text-text-muted">
            {label ? <Label className={fieldLabelClass}>{label}</Label> : <span />}
            {output ? <SliderOutput className="tabular-nums" /> : null}
          </div>
        ) : null}
        {/* Top-aligned: an error under the field must not move the track. */}
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <SliderBar />
          </div>
          {field}
        </div>
        {ends ? (
          <div className="flex justify-between gap-2 text-xs text-text-muted" aria-hidden>
            <span>{ends[0]}</span>
            <span>{ends[1]}</span>
          </div>
        ) : null}
      </AriaSlider>
      <FieldMessage error={error} hint={hint} testId={errorTestId} {...(messageId ? { id: messageId } : {})} />
    </FieldShell>
  );
}
