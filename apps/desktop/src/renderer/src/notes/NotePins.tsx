import { Html } from '@react-three/drei';
import { IconPencil, IconTrash, IconX } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';

import type { NoteView } from '../../../shared/contract';
import { useCommand } from '../commands/useCommand';
import { platform } from '../platform';
import { useStudio, type BodyModel } from '../state/store';
import { Button, IconButton } from '../ui/Button';
import { Tip } from '../ui/Tooltip';
import { NoteForm, NoteNumber, NoteStatus, useDeleteNote, useNoteCommand, useWhere } from './NoteParts';

/** Pins sit a little in front of the face, so they do not sink into it. */
const LIFT_MM = 0.4;

function lifted(note: NoteView): [number, number, number] {
  const [x, y, z] = note.world;
  const [nx, ny, nz] = note.normal ?? [0, 0, 0];
  return [x + nx * LIFT_MM, y + ny * LIFT_MM, z + nz * LIFT_MM];
}

/**
 * The card at an open pin (UI 2027, A18): the note's number and name, edit, delete and close as icons in the head,
 * where the note stands, its text, and "Accept" for a note from the file. Deleting is undone from the notice.
 */
function NoteCard({ note, number, busy, focusOnOpen }: { note: NoteView; number: number; busy: boolean; focusOnOpen: boolean }) {
  const { t } = useTranslation();
  const setOpenNote = useStudio((s) => s.setOpenNote);
  const run = useNoteCommand();
  const remove = useDeleteNote();
  const where = useWhere();
  const [editing, setEditing] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  // Opened from its pin, the focus moves into the card (audit NO-002); from the list it stays in the list.
  useEffect(() => {
    if (focusOnOpen) card.current?.focus();
  }, [focusOnOpen]);
  // Escape closes the card also when the focus is still on the pin that opened it, and keeps the selection.
  useCommand(
    'note.close',
    () => {
      setOpenNote(null);
    },
    { enabled: !editing },
  );
  const wait = t('reasons.assistantWorking');
  return (
    <div
      ref={card}
      tabIndex={-1}
      role="dialog"
      aria-label={t('notes.card', { number })}
      className="pointer-events-auto absolute left-4 top-0 flex w-menu-wide origin-left -translate-y-1/2 animate-pop-in flex-col gap-2 rounded-lg border border-border bg-surface-raised p-3 pt-2 shadow-2 outline-none [--cs-pop-x:calc(var(--cs-motion-offset)*-1)] [--cs-pop-y:0]"
      data-testid="note-card"
      onPointerDown={(event) => {
        event.stopPropagation();
      }}
    >
      <div className="-mr-1 flex items-center gap-2">
        <NoteNumber number={number} own={note.own} />
        <span className="min-w-0 flex-1 truncate text-md font-semibold text-text">{t('notes.card', { number })}</span>
        {note.own && !editing ? (
          <IconButton label={t('notes.edit')} isDisabled={busy} disabledReason={wait} onPress={() => setEditing(true)} data-testid="note-edit-start">
            <IconPencil className="size-icon-sm" aria-hidden />
          </IconButton>
        ) : null}
        <IconButton label={t('notes.delete')} isDisabled={busy} disabledReason={wait} onPress={() => void remove(note)} data-testid="note-delete">
          <IconTrash className="size-icon-sm" aria-hidden />
        </IconButton>
        <IconButton
          label={t('notes.close')}
          command="note.close"
          onPress={() => {
            setOpenNote(null);
          }}
        >
          <IconX className="size-icon-sm" aria-hidden />
        </IconButton>
      </div>
      <NoteStatus note={note} where={where(note.kind, note.body, note.target)} />
      {editing ? (
        <NoteForm
          initial={note.text}
          label={t('notes.editLabel')}
          disabled={busy}
          testId="note-edit"
          onCancel={() => {
            setEditing(false);
            card.current?.focus();
          }}
          onSave={async (text) => {
            const ok = await run(() => platform().notes.edit(note.id, text));
            if (ok) setEditing(false);
            return ok;
          }}
        />
      ) : (
        <p className="max-h-textarea-max overflow-y-auto whitespace-pre-wrap break-words text-md text-text" data-testid="note-text">
          {note.text}
        </p>
      )}
      {note.own || editing ? null : (
        <div className="flex justify-end">
          <Button size="sm" variant="primary" isDisabled={busy} disabledReason={wait} onPress={() => void run(() => platform().notes.accept(note.id))} data-testid="note-accept">
            {t('notes.accept')}
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * The notes on the model (M2b, ADR 0020): a numbered pin where each note sits, in the note
 * colour; foreign notes in the warning colour until the user accepts them. A click opens the card.
 */
export function NotePins({ bodies, busy }: { bodies: BodyModel[]; busy: boolean }) {
  const { t } = useTranslation();
  const notes = useStudio((s) => s.notes.notes);
  const openNote = useStudio((s) => s.openNote);
  const setOpenNote = useStudio((s) => s.setOpenNote);
  const pinsShown = useStudio((s) => s.notePins);
  // The card a pin opened takes the focus; one opened from the list leaves it there.
  const [fromPin, setFromPin] = useState<string | null>(null);
  const shown = new Set(bodies.map((body) => body.name));
  // drei's Html attaches to the canvas's parent element once, when it mounts; in the scene's very
  // first render the canvas is not in the page yet, so pins join one frame later.
  const [attached, setAttached] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setAttached(true);
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, []);
  if (!attached || !pinsShown) return null;
  return (
    <>
      {notes.map((note, i) => {
        // An orphaned note has no place on the model; it waits in the notes list.
        if (note.status === 'orphaned' || !shown.has(note.body)) return null;
        const open = openNote === note.id;
        const number = i + 1;
        return (
          <Html key={note.id} position={lifted(note)} zIndexRange={open ? [30, 25] : [18, 12]} style={{ pointerEvents: 'none' }}>
            {/* Zero-size anchor: the pin is centred on the note's point, the card opens to its right. */}
            <div className="relative">
              <Tip label={note.text.slice(0, 80)} isDisabled={open}>
                <AriaButton
                  aria-label={t('notes.pin', { number, text: note.text.slice(0, 80) })}
                  aria-expanded={open}
                  onPress={() => {
                    setFromPin(open ? null : note.id);
                    setOpenNote(open ? null : note.id);
                  }}
                  className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 inline-flex size-control-sm items-center justify-center rounded-full border-2 text-xs font-semibold shadow-2 outline-none focus-visible:focus-ring ${
                    note.own ? 'border-surface bg-note text-on-note' : 'border-warning bg-surface-raised text-warning'
                  } ${note.status === 'attached' ? '' : 'ring-2 ring-warning'}`}
                  data-testid="note-pin"
                  data-note={note.id}
                >
                  {number}
                </AriaButton>
              </Tip>
              {open ? <NoteCard note={note} number={number} busy={busy} focusOnOpen={fromPin === note.id} /> : null}
            </div>
          </Html>
        );
      })}
    </>
  );
}
