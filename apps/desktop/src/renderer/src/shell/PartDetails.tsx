import { IconCircleCheckFilled, IconCircleDashed } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton, ToggleButton } from 'react-aria-components';

import { pressable } from '../ui/Button';
import { Tip } from '../ui/Tooltip';
import { Chevron, rowTool } from './Tree';

import type { PartNote, PartsState } from '../../../shared/contract';
import { platform } from '../platform';
import { useStudio } from '../state/store';
import { NumberField, TextArea, TextField } from '../ui/Field';
import { failureNotice } from '../ui/failure';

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
        console.warn('PartBuddy: saving the parts list failed', error);
        useStudio.getState().setNotice(failureNotice(error, t));
        // What was not saved does not stay on screen (audit SH-443): the list as it is on disk.
        void platform()
          .project.parts()
          .then((state) => {
            setParts(state.parts);
          })
          .catch(() => undefined);
      });
  };
  return { parts, save };
}


/**
 * The printed switch beside a body: every copy printed, or none. A printed body shows its tick at all times (a state);
 * the empty circle is a tool, shown on hover, focus and selection like the eye.
 */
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
        className={`inline-flex size-control-sm shrink-0 items-center justify-center rounded-md hover:bg-surface-hover pressed:bg-surface-pressed ${pressable} ${done ? 'text-success' : `text-text-subtle hover:text-text ${rowTool}`}`}
        data-testid="part-printed"
      >
        {done ? <IconCircleCheckFilled className="size-icon" aria-hidden /> : <IconCircleDashed className="size-icon" aria-hidden />}
      </ToggleButton>
    </Tip>
  );
}

/** The chevron at the start of a body's row (as a folder's, audit SH-407): opens its parts details below the row. */
export function ExpandToggle({ body, open, onToggle }: { body: string; open: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  return (
    <Tip label={t('parts.details', { name: body })}>
      <AriaButton
        aria-label={t('parts.details', { name: body })}
        aria-expanded={open}
        onPress={onToggle}
        excludeFromTabOrder
        // A 24 px target over the 16 px room of a chevron (WCAG 2.5.8), so the icons of all rows line up.
        // Closed, it shows on hover, focus and selection only, so the tree reads as in the target picture (no fold on every leaf).
        className={`-mx-1 inline-flex size-control-sm shrink-0 items-center justify-center rounded-md hover:bg-surface-pressed pressed:bg-surface-pressed ${pressable} ${open ? '' : rowTool}`}
        data-testid="part-expand"
      >
        <Chevron open={open} />
      </AriaButton>
    </Tip>
  );
}

/** Copies, printed copies, filament and a note of one body; a standard part has the copies only. */
export function PartDetails({ body, note, standard, onChange }: { body: string; note: PartNote; standard: boolean; onChange: (note: PartNote) => void }) {
  const { t } = useTranslation();
  const [filament, setFilament] = useState(note.filament);
  const [text, setText] = useState(note.note);
  // A stored value that changes (read back after a failed save) replaces what the field shows.
  const [seen, setSeen] = useState({ filament: note.filament, note: note.note });
  if (seen.filament !== note.filament || seen.note !== note.note) {
    setSeen({ filament: note.filament, note: note.note });
    if (seen.filament !== note.filament) setFilament(note.filament);
    if (seen.note !== note.note) setText(note.note);
  }
  const keepFilament = () => {
    if (filament !== note.filament) onChange({ ...note, filament });
  };
  return (
    <div role="group" aria-label={body} className="flex flex-col gap-2 rounded-md border border-border bg-surface-sunken p-2" data-testid="part-details" data-body={body}>
      <div className="grid grid-cols-2 gap-2">
        <NumberField label={t('parts.quantity')} size="sm" value={note.quantity} minValue={1} maxValue={999} step={1} onChange={(value) => Number.isFinite(value) && onChange({ ...note, quantity: value, printed: Math.min(note.printed, value) })} testId="part-quantity" />
        {standard ? null : (
          <NumberField label={t('parts.printedOf', { count: note.quantity })} size="sm" value={note.printed} minValue={0} maxValue={note.quantity} step={1} onChange={(value) => Number.isFinite(value) && onChange({ ...note, printed: value })} testId="part-printed-count" />
        )}
      </div>
      {standard ? null : (
        <TextField
          label={t('parts.filament')}
          size="sm"
          value={filament}
          onChange={setFilament}
          onBlur={keepFilament}
          // Enter keeps it too, as in every one-line field (audit SH-440).
          onKeyDown={(event) => {
            if (event.key === 'Enter') keepFilament();
            else event.continuePropagation();
          }}
          maxLength={80}
          placeholder={t('parts.filamentPlaceholder')}
          inputTestId="part-filament"
        />
      )}
      <TextArea label={t('parts.note')} placeholder={t('parts.notePlaceholder')} rows={1} autoGrow value={text} onChange={setText} onBlur={() => text !== note.note && onChange({ ...note, note: text })} maxLength={500} inputTestId="part-note" />
    </div>
  );
}
