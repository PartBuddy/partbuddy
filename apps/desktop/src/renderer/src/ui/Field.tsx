import { IconAlertCircle, IconSearch, IconSelector, IconX } from '@tabler/icons-react';
import { useState, type CSSProperties, type ReactNode, type Ref, type SyntheticEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button as AriaButton,
  Focusable,
  Group,
  Input,
  Label,
  NumberField as AriaNumberField,
  SearchField as AriaSearchField,
  Text,
  TextArea as AriaTextArea,
  TextField as AriaTextField,
  useLocale,
  type NumberFieldProps as AriaNumberFieldProps,
  type SearchFieldProps as AriaSearchFieldProps,
  type TextFieldProps as AriaTextFieldProps,
} from 'react-aria-components';

import type { CommandId } from '../commands/registry';
import { IconButton } from './Button';
import { Tip } from './Tooltip';

export type FieldSize = 'sm' | 'md';

/** Label above or beside a field: one tone everywhere (was muted in some places, subtle in others). */
export const fieldLabelClass = 'text-xs font-medium text-text-muted';

const boxSizes: Record<FieldSize, string> = { sm: 'h-control-sm text-sm', md: 'h-control-md text-md' };

/**
 * The frame of a text field (Fluent 2, Linear): the border darkens on hover, focus draws the
 * focus ring over the border (no jump), invalid turns it red, read-only sinks, disabled takes the
 * disabled text step on a sunken fill (UI 2027 concept, section 8: no faded control).
 * The state attributes come from React Aria (`data-focused`, `data-invalid`, …) on the input,
 * or on a `Group` that holds the input and its unit.
 */
export const fieldBox =
  'rounded-md border border-border-strong bg-surface text-text outline-none transition-colors ' +
  'hover:border-text-subtle hover:bg-surface-hover focus:border-focus focus:bg-surface focus-within:bg-surface focus:focus-ring-inset focus-within:border-focus focus-within:focus-ring-inset ' +
  'invalid:border-danger invalid:hover:border-danger invalid:focus:outline-danger invalid:focus-within:outline-danger ' +
  '[&[readonly]]:border-border [&[readonly]]:bg-surface-sunken ' +
  'disabled:cursor-not-allowed disabled:border-border disabled:bg-surface-sunken disabled:text-text-disabled disabled:placeholder:text-text-disabled';

/**
 * Even digits in a field, except while its value is negative: Inter's tabular hyphen is as wide as a digit and stood
 * apart from the number ("- 5"), and React Aria's parser takes only "-" in de/en, so the true minus (U+2212, no gap)
 * cannot go into a field (A6 review).
 */
function figures(negative: boolean): string {
  return negative ? '' : 'tabular-nums';
}

/** Class of a single-line input. */
export function inputClass(size: FieldSize = 'md', width = 'w-full'): string {
  return `${width} min-w-0 px-2 placeholder:text-text-subtle ${boxSizes[size]} ${fieldBox}`;
}

/** Class of a multi-line input. */
export const textAreaClass = `w-full min-w-0 resize-none px-2 py-1 text-sm placeholder:text-text-subtle ${fieldBox}`;

/**
 * Lets a key go on to the window from a field's `onKeyDown`. React Aria's wrapped keyboard events stop there unless
 * told; the plain events some fields hand over (a text area, a number field) go on anyway and have no such method.
 */
export function passKey(event: object): void {
  (event as { continuePropagation?: () => void }).continuePropagation?.();
}

/** A hint under a field, or its error once there is one; both are tied to the input (aria-describedby). */
export function FieldMessage({ error, hint, testId, id, className = '' }: { error?: ReactNode; hint?: ReactNode; testId?: string | undefined; id?: string; className?: string }) {
  if (error) {
    return (
      <Text slot="errorMessage" role="alert" id={id} className={`flex basis-full items-start gap-1 text-xs text-danger ${className}`} data-testid={testId}>
        <IconAlertCircle className="mt-hairline size-icon-sm shrink-0" aria-hidden />
        <span>{error}</span>
      </Text>
    );
  }
  return hint ? (
    <Text slot="description" id={id} className={`basis-full text-xs text-text-subtle ${className}`}>
      {hint}
    </Text>
  ) : null;
}

/** What every field takes besides its value: the label above, a hint or error below, and why it is locked. */
export interface FieldChromeProps {
  /** The visible label; without it pass `aria-label`. */
  label?: ReactNode;
  /** A hint below the field, tied to it (aria-describedby). */
  hint?: ReactNode;
  /** The error below the field, tied to it; marks the field invalid. */
  error?: ReactNode;
  /** Why the field is disabled (translated, short); with `isDisabled` the field's tooltip says why, as on a locked button. */
  disabledReason?: string | undefined;
  /** `sm` 24 px in docks and rows, `md` 28 px in dialogs. */
  size?: FieldSize;
  /** The label beside the field instead of above it ("1 square = [ 5 mm ]"); hint and error still go below. */
  inline?: boolean;
  /** Layout only (width, grid cell, margin). */
  className?: string;
  style?: CSSProperties;
  /** Test id of the field's box. */
  testId?: string;
  /** Test id of the input itself, where a test types into it. */
  inputTestId?: string;
  /** Test id of the error text. */
  errorTestId?: string;
}

/**
 * The box a field sits in. A locked field (disabled with a reason) becomes a tab stop whose tooltip says why, so the
 * keyboard and the mouse both learn it (WAI-ARIA has no tooltip on a disabled input). The tooltip trigger only wraps a
 * locked field: on an editable one it would swallow every key the input lets through.
 */
export function FieldShell({ disabledReason, isDisabled, inline, className = '', style, testId, children }: { disabledReason?: string | undefined; isDisabled?: boolean | undefined; inline?: boolean | undefined; className?: string | undefined; style?: CSSProperties | undefined; testId?: string | undefined; children: ReactNode }) {
  const box = `flex min-w-0 ${inline ? 'flex-wrap items-center gap-x-2 gap-y-1' : 'flex-col gap-1'} ${className}`;
  if (!isDisabled || !disabledReason) {
    return (
      <div className={box} style={style} data-testid={testId}>
        {children}
      </div>
    );
  }
  return (
    <Tip reason={disabledReason}>
      <Focusable>
        <div tabIndex={0} className={`rounded-md outline-none focus-visible:focus-ring ${box}`} style={style} data-testid={testId} data-locked>
          {children}
        </div>
      </Focusable>
    </Tip>
  );
}

/** The label of a field; the unit is read with it, since the unit beside the value is hidden from screen readers. */
function FieldLabel({ label, unit }: { label: ReactNode; unit?: string | undefined }) {
  if (!label) return null;
  return (
    <Label className={fieldLabelClass}>
      {label}
      {unit ? <span className="sr-only"> ({unit})</span> : null}
    </Label>
  );
}

export interface TextFieldProps extends Omit<AriaTextFieldProps, 'className' | 'children' | 'style'>, FieldChromeProps {
  /** With a unit: no frame of its own, where what it stands in draws one and shows the focus. */
  bare?: boolean;
  placeholder?: string;
  /** Shown inside the frame on the right (a unit, a suffix); hidden from screen readers, so say it in the label. */
  unit?: string;
  /** Right-aligned with even digits, for a number typed as text (a dimension with a formula). */
  numeric?: boolean;
  /** Extra classes of the input (an inline editor that fits its cell). */
  inputClassName?: string;
  /** The input, for a caller that moves the focus into it itself. */
  inputRef?: Ref<HTMLInputElement>;
  /** Keys the field answers to beyond typing ("ArrowUp ArrowDown"). */
  'aria-keyshortcuts'?: string;
}

/** A one-line text field with its label, hint and error (UI 2027 concept, section 10). */
export function TextField({ label, hint, error, disabledReason, size = 'md', inline, className, style, testId, inputTestId, errorTestId, inputRef, placeholder, unit, numeric, bare, inputClassName = '', 'aria-keyshortcuts': keys, ...props }: TextFieldProps) {
  const align = numeric || unit ? `text-right ${figures(typeof props.value === 'string' && props.value.trimStart().startsWith('-'))}` : '';
  return (
    <FieldShell disabledReason={disabledReason} isDisabled={props.isDisabled} inline={inline} className={className} style={style} testId={testId}>
      <AriaTextField {...props} isInvalid={Boolean(error) || props.isInvalid === true} className="contents">
        <FieldLabel label={label} unit={unit} />
        {unit ? (
          <Group className={`flex items-center gap-1 pr-2 ${inline ? 'min-w-0 flex-1' : ''} ${boxSizes[size]} ${bare ? 'text-text' : fieldBox}`}>
            <Input ref={inputRef} aria-keyshortcuts={keys} placeholder={placeholder ?? ''} className={`h-full w-full min-w-0 bg-transparent pl-2 outline-none placeholder:text-text-subtle ${align} ${inputClassName}`} data-testid={inputTestId} />
            <span aria-hidden className="shrink-0 text-xs text-text-subtle">
              {unit}
            </span>
          </Group>
        ) : (
          <Input ref={inputRef} aria-keyshortcuts={keys} placeholder={placeholder ?? ''} className={`${inputClass(size, inline ? 'flex-1' : 'w-full')} ${align} ${inputClassName}`} data-testid={inputTestId} />
        )}
        <FieldMessage error={error} hint={hint} testId={errorTestId} />
      </AriaTextField>
    </FieldShell>
  );
}

export interface TextAreaProps extends Omit<AriaTextFieldProps, 'className' | 'children' | 'style'>, Omit<FieldChromeProps, 'size'> {
  placeholder?: string;
  rows?: number;
  /** Grows with its text up to this many lines, then scrolls. */
  autoGrow?: boolean;
}

/** A multi-line text field with its label, hint and error. */
export function TextArea({ label, hint, error, disabledReason, inline, className, style, testId, inputTestId, placeholder, rows = 3, autoGrow, ...props }: TextAreaProps) {
  return (
    <FieldShell disabledReason={disabledReason} isDisabled={props.isDisabled} inline={inline} className={className} style={style} testId={testId}>
      <AriaTextField {...props} isInvalid={Boolean(error) || props.isInvalid === true} className="contents">
        <FieldLabel label={label} />
        <AriaTextArea rows={rows} placeholder={placeholder ?? ''} className={`${textAreaClass} ${autoGrow ? 'max-h-textarea-max min-h-control-sm [field-sizing:content]' : ''}`} data-testid={inputTestId} />
        <FieldMessage error={error} hint={hint} />
      </AriaTextField>
    </FieldShell>
  );
}

/** A value on the field's step, counted from its lower end (React Aria snaps the same way). */
export function snapToStep(value: number, step: number | undefined, base = 0): number {
  if (!step) return value;
  return Number((Math.round((value - base) / step) * step + base).toFixed(10));
}

/**
 * A number typed or pasted with the other language's decimal sign, in the field's own: "20.5" in a German field was read as 205, the
 * dot taken for a thousands sign. Null where it stands as it is; three digits after the sign may be thousands ("1.000"), but
 * not behind a 0, nothing or more than three digits ("0.125").
 */
export function ownDecimal(text: string, locale: string): string | null {
  const own = new Intl.NumberFormat(locale).formatToParts(0.5).find(({ type }) => type === 'decimal')?.value ?? '.';
  const other = own === '.' ? ',' : '.';
  return text === other || (/^\s*[-+]?\d*[.,]\d+\s*$/.test(text) && text.includes(other) && !/^\s*[-+]?[1-9]\d{0,2}[.,]\d{3}\s*$/.test(text)) ? text.trim().replace(other, own) : null;
}

/** The same for a pressed key; with Ctrl, Alt or Meta it is a shortcut (Ctrl+, opens the settings), not text. */
export function ownDecimalKey({ key, ctrlKey, altKey, metaKey }: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'altKey' | 'metaKey'>, locale: string): string | null {
  return ctrlKey || altKey || metaKey ? null : ownDecimal(key, locale);
}

/** Whether a typed value lies outside the field's range (an empty field is not; the caller decides about it). */
export function outsideRange(value: number, minValue: number | undefined, maxValue: number | undefined): boolean {
  return Number.isFinite(value) && ((minValue !== undefined && value < minValue) || (maxValue !== undefined && value > maxValue));
}

export interface NumberFieldProps extends Omit<AriaNumberFieldProps, 'className' | 'children' | 'style' | 'commitBehavior'>, FieldChromeProps {
  /** The unit inside the frame ("mm", "°"); read with the label. */
  unit?: string;
  placeholder?: string;
  /** Up and down at the right edge; off where the field is a cell in a dense row. */
  stepper?: boolean;
}

const stepClass = 'min-h-0 flex-1 outline-none transition-colors hover:bg-surface-hover pressed:bg-surface-pressed';

/**
 * A number with its unit inside the frame (Onshape, Fusion: "12 mm"), a stepper and its range. A value outside the
 * range is not clamped in silence and not taken: the field keeps it, turns red and says the range (target picture
 * `formular.webp`); the last good value stays in force until a valid one is typed.
 */
export function NumberField({ label, hint, error, disabledReason, size = 'md', inline, className, style, testId, inputTestId, errorTestId, unit, placeholder, stepper = true, value, defaultValue, onChange, minValue, maxValue, step, ...props }: NumberFieldProps) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const [own, setOwn] = useState(defaultValue ?? Number.NaN);
  const [rejected, setRejected] = useState<number | null>(null);
  // A new value from outside replaces a rejected one (the stored value changed, or the field was reset).
  const [seen, setSeen] = useState(value);
  if (!Object.is(seen, value)) {
    setSeen(value);
    setRejected(null);
  }
  // The field's own locale ("0,4" in German), the unit kept on the number's line.
  const format = (n: number) => `${new Intl.NumberFormat(locale, props.formatOptions).format(n)}${unit ? `\u00a0${unit}` : ''}`;
  const rangeError =
    rejected === null
      ? null
      : minValue !== undefined && maxValue !== undefined
        ? t('field.range', { min: format(minValue), max: format(maxValue) })
        : minValue !== undefined
          ? t('field.min', { min: format(minValue) })
          : t('field.max', { max: format(maxValue ?? 0) });
  const shown = error ?? rangeError;
  const takeOwn = (event: SyntheticEvent, own: string | null) => {
    if (own === null) return;
    event.preventDefault();
    // Before React Aria: into an empty or wholly selected field it reads the pasted text itself, "20.5" in German as 205.
    if (event.type === 'paste') event.stopPropagation();
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- the one way in that keeps the browser's undo and is heard as typing; nothing replaces it
    document.execCommand('insertText', false, own);
  };
  const current = rejected ?? value ?? own;
  return (
    <FieldShell disabledReason={disabledReason} isDisabled={props.isDisabled} inline={inline} className={className} style={style} testId={testId}>
      <AriaNumberField
        {...props}
        value={current}
        {...(minValue === undefined ? {} : { minValue })}
        {...(maxValue === undefined ? {} : { maxValue })}
        {...(step === undefined ? {} : { step })}
        commitBehavior="validate"
        validationBehavior="aria"
        isInvalid={Boolean(shown) || props.isInvalid === true}
        onChange={(next) => {
          if (outsideRange(next, minValue, maxValue)) {
            setRejected(next);
            return;
          }
          const snapped = Number.isFinite(next) ? snapToStep(next, step, minValue ?? 0) : next;
          setRejected(null);
          setOwn(snapped);
          onChange?.(snapped);
        }}
        className="contents"
      >
        <FieldLabel label={label} unit={unit} />
        <Group className={`group/number flex shrink-0 items-center overflow-hidden ${inline ? 'min-w-0 flex-1' : ''} ${boxSizes[size]} ${fieldBox}`}>
          <Input onKeyDown={(event) => takeOwn(event, ownDecimalKey(event, locale))} onPasteCapture={(event) => takeOwn(event, ownDecimal(event.clipboardData.getData('text'), locale))} placeholder={placeholder ?? ''} className={`h-full w-full min-w-0 bg-transparent pl-2 text-right outline-none placeholder:text-text-subtle ${figures(current < 0)}`} data-testid={inputTestId} />
          <span aria-hidden className={`shrink-0 text-xs text-text-subtle ${unit ? 'pl-1' : ''} ${stepper ? 'pr-1' : 'pr-2'}`}>
            {unit}
          </span>
          {stepper ? (
            // One up-down mark over two halves, as in the target picture (a 24 px icon, its mark 14 px high and 8 wide):
            // two 12 px chevrons did not fit a 24 px field (A6 review). The column is 24 px wide and as high as the field;
            // typing and the arrow keys do the same in the field itself (WCAG 2.5.8, equivalent).
            <span className="relative flex h-full w-control-sm shrink-0 flex-col">
              <AriaButton slot="increment" className={stepClass} />
              <AriaButton slot="decrement" className={stepClass} />
              <IconSelector className="pointer-events-none absolute inset-0 m-auto size-5 text-text-subtle group-disabled/number:text-text-disabled" aria-hidden />
            </span>
          ) : null}
        </Group>
        <FieldMessage error={shown} hint={hint} testId={errorTestId ?? (testId ? `${testId}-error` : undefined)} />
      </AriaNumberField>
    </FieldShell>
  );
}

export interface SearchFieldProps extends Omit<AriaSearchFieldProps, 'className' | 'children' | 'style'>, Omit<FieldChromeProps, 'label'> {
  placeholder?: string;
  /** Name of the clear button. */
  clearLabel: string;
  /** The command the clear button runs, for its key caps. */
  clearCommand?: CommandId;
  /** The input, for a caller that moves the focus into it itself. */
  inputRef?: Ref<HTMLInputElement>;
}

/** A search field: the magnifier in front, a clear button with its tooltip once there is text (Esc clears too); an error turns it red like a text field. */
export function SearchField({ hint, error, disabledReason, size = 'md', className, style, testId, errorTestId, placeholder, clearLabel, clearCommand, inputTestId, inputRef, ...props }: SearchFieldProps) {
  return (
    <FieldShell disabledReason={disabledReason} isDisabled={props.isDisabled} className={className} style={style} testId={testId}>
      <AriaSearchField {...props} isInvalid={Boolean(error) || props.isInvalid === true} className="group contents">
        <div className="relative flex items-center">
          <IconSearch className="pointer-events-none absolute left-2 size-icon-sm text-text-subtle group-disabled:text-text-disabled" aria-hidden />
          <Input ref={inputRef} placeholder={placeholder ?? ''} className={`${inputClass(size)} pr-control-md pl-control-md [&::-webkit-search-cancel-button]:hidden`} data-testid={inputTestId} />
          <IconButton command={clearCommand} label={clearLabel} className="absolute right-hairline group-empty:hidden">
            <IconX className="size-icon-sm" aria-hidden />
          </IconButton>
        </div>
        <FieldMessage error={error} hint={hint} testId={errorTestId} />
      </AriaSearchField>
    </FieldShell>
  );
}
