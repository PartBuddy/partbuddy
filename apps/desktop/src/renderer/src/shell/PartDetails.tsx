import { IconChevronRight, IconCircleCheckFilled, IconCircleDashed } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton, Group, Input, Label, NumberField, TextField, ToggleButton } from 'react-aria-components';

import { iconButtonClass, pressable } from '../ui/Button';
import { Tip } from '../ui/Tooltip';

import type { PartNote, PartsState } from '../../../shared/contract';
import { platform } from '../platform';
import { useStudio } from '../state/store';
import { fieldLabelClass, inputClass } from '../ui/Field';

/** A body without an entry: one copy, none printed. */
export const NEW_PART: PartNote = { quantity: 1, printed: 0, filament: '', note: '' };

/**
 * The parts list of the open project (P6), read again when another design opens. `save` keeps
 * one body's note together with the printed bodies of now, for the count on the start page.
 */
export function useParts(documentId: string | null, printable: string[]): { parts: PartsState['parts']; save: (body: string, note: PartNote, bodies?: string[]) => void } {
  const { t } = useTranslation();
  const [parts, setParts] = useState<PartsState['parts']>({});
  useEffect(() => {
    let live = true;
    void platform()
      .project.parts()
      .then((state) => {
        if (live) setParts(state.parts);
      })
      .catch(() => {
        if (live) setParts({});
      });
    return () => {
      live = false;
    };
  }, [documentId]);
  // `bodies` replaces the printed bodies of now when they just changed (a rename).
  const save = (body: string, note: PartNote, bodies = printable) => {
    setParts((current) => ({ ...current, [body]: note }));
    void platform()
      .project.setPart(body, note, bodies)
      .then((state) => {
        setParts(state.parts);
      })
      .catch((error: unknown) => {
        useStudio.getState().setNotice({ tone: 'danger', text: t('project.failed', { detail: (error as Error).message.slice(0, 200) }) });
      });
  };
  return { parts, save };
}


/** The printed switch beside a body: every copy printed, or none. */
export function PrintedToggle({ body, note, onChange }: { body: string; note: PartNote; onChange: (note: PartNote) => void }) {
  const { t } = useTranslation();
  const done = note.printed >= note.quantity;
  // The circle says what it is for on hover (usability U-19).
  return (
    <Tip label={t(done ? 'parts.markOpen' : 'parts.markPrinted', { name: body })}>
      <ToggleButton
        isSelected={done}
        onChange={(next) => onChange({ ...note, printed: next ? note.quantity : 0 })}
        aria-label={t(done ? 'parts.markOpen' : 'parts.markPrinted', { name: body })}
        excludeFromTabOrder
        className={`inline-flex size-control-sm shrink-0 items-center justify-center rounded-md hover:bg-surface-hover pressed:bg-surface-pressed ${pressable} ${done ? 'text-success' : 'text-text-subtle hover:text-text'}`}
        data-testid="part-printed"
      >
        {done ? <IconCircleCheckFilled className="size-icon-sm" aria-hidden /> : <IconCircleDashed className="size-icon-sm" aria-hidden />}
      </ToggleButton>
    </Tip>
  );
}

export function ExpandToggle({ body, open, onToggle }: { body: string; open: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  return (
    <Tip label={t('parts.details', { name: body })}>
      <AriaButton
        aria-label={t('parts.details', { name: body })}
        aria-expanded={open}
        onPress={onToggle}
        excludeFromTabOrder
        className={iconButtonClass('sm')}
        data-testid="part-expand"
      >
        <IconChevronRight className={`size-icon-sm transition-transform ${open ? 'rotate-90' : ''}`} aria-hidden />
      </AriaButton>
    </Tip>
  );
}

/** Copies, printed copies, filament and a note of one body; a standard part has the copies only. */
export function PartDetails({ body, note, standard, onChange }: { body: string; note: PartNote; standard: boolean; onChange: (note: PartNote) => void }) {
  const { t } = useTranslation();
  const [filament, setFilament] = useState(note.filament);
  const [text, setText] = useState(note.note);
  return (
    <div role="group" aria-label={body} className="flex flex-col gap-2 rounded-md bg-surface-sunken px-2 py-2" data-testid="part-details" data-body={body}>
      <div className="grid grid-cols-2 gap-2">
        <NumberField value={note.quantity} minValue={1} maxValue={999} onChange={(value) => Number.isFinite(value) && onChange({ ...note, quantity: value, printed: Math.min(note.printed, value) })} className="flex flex-col gap-1" data-testid="part-quantity">
          <Label className={fieldLabelClass}>{t('parts.quantity')}</Label>
          <Group>
            <Input className={`${inputClass('sm')} tabular-nums`} />
          </Group>
        </NumberField>
        {standard ? null : (
          <NumberField value={note.printed} minValue={0} maxValue={note.quantity} onChange={(value) => Number.isFinite(value) && onChange({ ...note, printed: value })} className="flex flex-col gap-1" data-testid="part-printed-count">
            <Label className={fieldLabelClass}>{t('parts.printed')}</Label>
            <Group>
              <Input className={`${inputClass('sm')} tabular-nums`} />
            </Group>
          </NumberField>
        )}
      </div>
      {standard ? null : (
        <TextField value={filament} onChange={setFilament} onBlur={() => filament !== note.filament && onChange({ ...note, filament })} maxLength={80} className="flex flex-col gap-1">
          <Label className={fieldLabelClass}>{t('parts.filament')}</Label>
          <Input placeholder={t('parts.filamentPlaceholder')} className={inputClass('sm')} data-testid="part-filament" />
        </TextField>
      )}
      <TextField value={text} onChange={setText} onBlur={() => text !== note.note && onChange({ ...note, note: text })} maxLength={500} className="flex flex-col gap-1">
        <Label className={fieldLabelClass}>{t('parts.note')}</Label>
        <Input className={inputClass('sm')} data-testid="part-note" />
      </TextField>
    </div>
  );
}
