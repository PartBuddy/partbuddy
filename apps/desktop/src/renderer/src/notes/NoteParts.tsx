import { IconAlertTriangle, IconArrowsMove, IconLink, IconLinkOff, IconUserQuestion } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { NoteView } from '../../../shared/contract';
import { Button } from '../ui/Button';
import { surfaceKind } from '@partbuddy/geometry';

import { commandKeysText } from '../commands/registry';
import { platform } from '../platform';
import { useStudio } from '../state/store';
import { passKey, TextArea } from '../ui/Field';
import { badgeClass } from '../ui/Feedback';
import { TextTip, tipTextClass } from '../ui/Tooltip';
import { failureNotice } from '../ui/failure';

/** Same limit as the main process (ADR 0020). */
export const MAX_NOTE_TEXT = 1000;

/** Runs a note command and shows its error as a notice; returns whether it worked. */
export function useNoteCommand(): (command: () => Promise<void>) => Promise<boolean> {
  const { t } = useTranslation();
  const setNotice = useStudio((s) => s.setNotice);
  return async (command) => {
    try {
      await command();
      return true;
    } catch (error) {
      setNotice(failureNotice(error, t));
      return false;
    }
  };
}

/** Deletes a note at once; the notice offers to put it back (UI 2027, A18; audit NO-014). */
export function useDeleteNote(): (note: NoteView) => Promise<void> {
  const { t } = useTranslation();
  const run = useNoteCommand();
  const setNotice = useStudio((s) => s.setNotice);
  return async (note) => {
    if (!(await run(() => platform().notes.delete(note.id)))) return;
    setNotice({ tone: 'success', text: t('notes.deleted', { text: note.text.length > 40 ? `${note.text.slice(0, 40).replace(/\s+\S*$/, '')} …` : note.text }), action: { label: t('dialog.undo'), testId: 'notice-undo', run: () => void run(() => platform().notes.restore(note.id)) } });
  };
}

/** Opens a note's card at its pin and turns the view to it (audit NO-027); a note without a place has no pin. */
export function useShowNote(): (note: NoteView) => void {
  const setOpenNote = useStudio((s) => s.setOpenNote);
  const setNotePins = useStudio((s) => s.setNotePins);
  const requestFocus = useStudio((s) => s.requestFocus);
  return (note) => {
    if (note.status === 'orphaned') return;
    setNotePins(true);
    setOpenNote(note.id);
    requestFocus({ min: note.world, max: note.world });
  };
}

/**
 * Where a note sits or a new one would, readable like the status bar ("Ebene · Gehäuse"): the kind of face from the
 * model, else edge or corner, and the body.
 */
export function useWhere(): (kind: 'face' | 'edge' | 'point', body: string, target: string | null) => string {
  const { t } = useTranslation();
  const model = useStudio((s) => s.model);
  return (kind, body, target) => {
    const face = kind === 'face' && model.status === 'ready' ? model.bodies.find((entry) => entry.name === body)?.model.table.faces.find((entry) => entry.name === target) : undefined;
    return `${face ? t(`viewer.surface.${surfaceKind(face)}`) : t(`viewer.kind.${kind === 'point' ? 'vertex' : kind}`)} · ${body}`;
  };
}

/** The note's number in the pin's colour, in the list and on the card; a foreign note's outlined until accepted. */
export function NoteNumber({ number, own }: { number: number; own: boolean }) {
  return (
    <span aria-hidden className={`inline-flex size-icon shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${own ? 'bg-note text-on-note' : 'border border-warning text-warning'}`}>
      {number}
    </span>
  );
}

/** Text field for a new or changed note: Ctrl+Enter saves, Escape cancels. */
export function NoteForm({
  initial = '',
  label,
  onSave,
  onCancel,
  disabled = false,
  testId,
}: {
  initial?: string;
  label: string;
  onSave: (text: string) => Promise<boolean> | boolean;
  onCancel: () => void;
  disabled?: boolean;
  testId: string;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(initial);
  const [saving, setSaving] = useState(false);
  const empty = text.trim() === '';
  const save = async () => {
    if (empty || saving || disabled) return;
    setSaving(true);
    const ok = await onSave(text);
    setSaving(false);
    if (ok) setText('');
  };
  return (
    <div className="flex flex-col gap-1" data-testid={testId}>
      <TextArea
        label={label}
        value={text}
        onChange={setText}
        maxLength={MAX_NOTE_TEXT}
        isDisabled={disabled || saving}
        autoFocus
        rows={3}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            void save();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            onCancel();
          } else passKey(event);
        }}
        hint={t('notes.saveHint', { keys: commandKeysText('field.keepNote', (key, options) => t(key, options)) })}
        inputTestId={`${testId}-text`}
      />
      <div className="flex items-center justify-end gap-2">
        <div className="flex gap-1">
          <Button onPress={onCancel}>{t('notes.cancel')}</Button>
          <Button
            variant="primary"
            isDisabled={empty || disabled}
            disabledReason={empty && !disabled ? t('reasons.writeFirst') : undefined}
            isPending={saving}
            onPress={() => void save()}
            data-testid={`${testId}-save`}
          >
            {t('notes.save')}
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Where the note stands: on its face, moved, ambiguous, lost; and whether it comes from someone else. */
export function NoteStatus({ note, inRow = false, where }: { note: NoteView; inRow?: boolean; where?: string }) {
  const { t } = useTranslation();
  const foreign = (
    <span className={`${badgeClass('warning')} ${inRow ? '' : tipTextClass}`}>
      <IconUserQuestion className="size-icon-sm" aria-hidden />
      {t('notes.foreign')}
    </span>
  );
  const icon =
    note.status === 'attached' ? (
      <IconLink className="size-icon-sm" aria-hidden />
    ) : note.status === 'moved' ? (
      <IconArrowsMove className="size-icon-sm" aria-hidden />
    ) : note.status === 'ambiguous' ? (
      <IconAlertTriangle className="size-icon-sm text-warning" aria-hidden />
    ) : (
      <IconLinkOff className="size-icon-sm text-danger" aria-hidden />
    );
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-hairline text-xs text-text-subtle" data-testid="note-status" data-status={note.status} data-own={String(note.own)}>
      <span className="inline-flex items-center gap-1">
        {icon}
        {t(`notes.status.${note.status}`)}
        {where ? <span className="text-text-subtle">· {where}</span> : null}
      </span>
      {note.own ? null : (
        // In a tree row the badge is no tab stop of its own (the row is one); the hint is in the note's card.
        inRow ? (
          foreign
        ) : (
          <TextTip label={t('notes.foreignHint')}>{foreign}</TextTip>
        )
      )}
    </span>
  );
}
