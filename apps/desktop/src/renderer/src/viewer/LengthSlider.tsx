import { useId, type KeyboardEventHandler, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Slider } from '../ui/Choice';
import { TextField } from '../ui/Field';
import { parseAngle, parseLength } from './lengthInput';

/** What a field says of the value typed in it. */
export interface FieldWord {
  error?: string | undefined;
  hint?: ReactNode;
}

/** A length in mm, or an angle in degrees (`angle`), on a slider with its field beside it; `typed` writes a number as the field shows it. */
export function LengthSlider({ label, text, onChange, typed, track: [min, max, step], word = {}, isDisabled = false, disabledReason, angle = false, autoFocus = false, onKeyDown, testId, inputTestId, errorTestId }: { label: string; text: string; onChange: (text: string) => void; typed: (value: number) => string; track: readonly [min: number, max: number, step: number]; word?: FieldWord; isDisabled?: boolean; disabledReason?: string | undefined; angle?: boolean; autoFocus?: boolean; onKeyDown?: KeyboardEventHandler<HTMLInputElement>; testId: string; inputTestId?: string; errorTestId?: string }) {
  const { t } = useTranslation();
  const message = useId();
  const value = (angle ? parseAngle : parseLength)(text);
  const unit = angle ? '°' : t('units.mmShort');
  const off = { isDisabled, disabledReason };
  return (
    <Slider
      label={label}
      minValue={min}
      maxValue={max}
      step={step}
      // A length typed beyond the track stays as typed: the thumb stands at the track's end.
      value={Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : angle ? 0 : min}
      onChange={(next) => onChange(typed(next))}
      {...word}
      {...(word.error && errorTestId ? { errorTestId } : {})}
      messageId={message}
      {...off}
      testId={testId}
      // The unit beside the value is hidden from screen readers, so the label says it.
      field={<TextField aria-label={`${label} (${unit})`} {...(word.error !== undefined || word.hint ? { 'aria-describedby': message } : {})} value={text} onChange={onChange} isInvalid={word.error !== undefined} inputMode="decimal" unit={unit} size="sm" {...(onKeyDown ? { onKeyDown } : {})} {...off} autoFocus={autoFocus} className="w-field-number" {...(inputTestId ? { inputTestId } : {})} />}
    />
  );
}
