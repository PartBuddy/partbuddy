import { IconArrowBackUp, IconCheck, IconFocusCentered, IconNote, IconPencil, IconPin, IconPlus, IconTrash } from '@tabler/icons-react';
import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button, IconToggle } from '../ui/Button';
import { AlertDialog } from '../ui/Dialog';

import type { NoteView } from '../../../shared/contract';
import { selectedStatus, useAssistant } from '../assistant/store';
import { platform } from '../platform';
import { useStudio } from '../state/store';

import { TreeEmpty, TreeExtra, TreeItem, TreeSection, type TreeAction } from '../shell/Tree';
import { selectionOf } from '../viewer/viewState';
import { NoteForm, NoteNumber, NoteStatus, useDeleteNote, useNoteCommand, useShowNote, useWhere } from './NoteParts';

/**
 * Notes in the project panel (M2b, ADR 0020; UI 2027, A18): one 28 px row per note with its number in the pin's
 * colour, a second line only for a note that needs something (from the file, lost its place, unclear), a new note
 * on the selection, the pins shown or hidden, and the notes undo or "go back" removed, to put back. A click opens
 * the note's card and turns the view to its pin; F2 and the context menu change, move and delete it, also a note
 * without a place (audit NO-032).
 */
/** `bare`: the notes fill a tab of the project panel (UI 2027, A10). */
export function NotesSection({ bare = false }: { bare?: boolean }) {
  const { t } = useTranslation();
  const state = useStudio((s) => s.notes);
  const model = useStudio((s) => s.model);
  const selection = useStudio((s) => s.selection);
  const selections = useStudio((s) => s.selections);
  const openNote = useStudio((s) => s.openNote);
  const pinsShown = useStudio((s) => s.notePins);
  const setNotePins = useStudio((s) => s.setNotePins);
  const busy = selectedStatus(useAssistant((s) => s.state)).state === 'busy';
  const run = useNoteCommand();
  const show = useShowNote();
  const remove = useDeleteNote();
  const target = selections.length === 1 ? selectionOf(model, selection) : null;
  const [adding, setAdding] = useState(false);
  const [editing, setEditingNote] = useState<string | null>(null);
  const setOpenNote = useStudio((s) => s.setOpenNote);
  const setEditing = (id: string | null) => {
    if (id !== null && openNote !== id) setOpenNote(null);
    setEditingNote(id);
  };
  // Dismissing takes a removed note out of the restore list for good: ask first (UI 2027 A5).
  const [dismissing, setDismissing] = useState<{ id: string; text: string } | null>(null);
  const wait = t('reasons.assistantWorking');
  const pickFirst = t('reasons.pickPlace');
  const place = useWhere();
  const where = (note: NoteView): string => place(note.kind, note.body, note.target);
  // Where a new note would go: the picked face, edge or corner.
  const targetWhere = target ? place(target.kind === 'vertex' ? 'point' : target.kind, target.body, target.kind === 'face' ? target.face : target.kind === 'edge' ? target.edge : null) : '';
  const accept = (note: NoteView) => void run(() => platform().notes.accept(note.id));
  const reattach = (note: NoteView) => {
    if (target) void run(() => platform().notes.reattach(note.id, target));
  };
  const empty = state.notes.length === 0;
  // Leaving the form in a row, the focus goes back to that row, so the arrow keys and F2 go on from there.
  const doneEditing = (id: string) => {
    setEditing(null);
    requestAnimationFrame(() => {
      document.querySelector<HTMLElement>(`[data-tree-id="${CSS.escape(`note:${id}`)}"]`)?.focus();
    });
  };

  const newNote = adding ? (
    <TreeExtra className="mx-3 mt-1 mb-2" testId="note-new-form">
      <NoteForm
        label={target ? t('notes.newAt', { where: targetWhere }) : t('notes.newLabel')}
        disabled={busy || !target}
        testId="note-new"
        onCancel={() => setAdding(false)}
        onSave={async (text) => {
          if (!target) return false;
          const ok = await run(() => platform().notes.add(target, text));
          if (ok) setAdding(false);
          return ok;
        }}
      />
    </TreeExtra>
  ) : null;

  return (
    <>
      <TreeSection id="section:notes" icon={<IconNote className="size-icon-sm" aria-hidden />} title={t('notes.titleShort')} label={t('notes.title', { count: state.notes.length })} count={state.notes.length} empty={empty && state.restorable.length === 0} bare={bare} testId="notes">
        {empty ? null : (
          // The tab's own tools: a note on the selection, and the pins in the view on or off.
          <TreeExtra className="flex shrink-0 items-center gap-1 px-2 pt-1 pb-1" testId="notes-tools">
            <Button size="sm" variant="quiet" isDisabled={busy || !target || adding} disabledReason={busy ? wait : adding ? undefined : pickFirst} onPress={() => setAdding(true)} data-testid="note-new-start">
              <IconPlus className="size-icon-sm" aria-hidden />
              {t('notes.new')}
            </Button>
            <span className="flex-1" />
            <IconToggle label={t('notes.pinsShow')} isSelected={pinsShown} onChange={setNotePins} data-testid="note-pins-toggle">
              <IconPin className="size-icon-sm" aria-hidden />
            </IconToggle>
          </TreeExtra>
        )}
        {newNote}
        {empty && !adding ? (
          <TreeEmpty
            icon={<IconNote className="size-icon" aria-hidden />}
            text={t(target ? 'notes.emptyReady' : 'notes.empty')}
            {...(target && !busy ? { action: { label: t('notes.new'), icon: <IconPlus className="size-icon-sm" aria-hidden />, onPress: () => setAdding(true), testId: 'note-empty-new' } } : {})}
          />
        ) : null}
        {state.notes.map((note, i) => {
          const number = i + 1;
          const placed = note.status !== 'orphaned';
          // A note that sits where it was pinned and is the user's own needs one line; the rest says what is up.
          const plain = note.own && note.status === 'attached';
          const actions: TreeAction[] = [
            { id: 'show', group: 'view', label: t('notes.show'), icon: <IconFocusCentered className="size-icon-sm" aria-hidden />, reason: placed ? undefined : t('notes.reason.noPlace'), onAction: () => show(note) },
            {
              id: 'edit',
              group: 'edit',
              tool: true,
              label: t('notes.edit'),
              icon: <IconPencil className="size-icon-sm" aria-hidden />,
              command: 'tree.rename',
              reason: note.own ? (busy ? wait : undefined) : t('notes.reason.acceptFirst'),
              onAction: () => setEditing(note.id),
            },
            ...(note.own ? [] : [{ id: 'accept', group: 'edit', label: t('notes.accept'), icon: <IconCheck className="size-icon-sm" aria-hidden />, reason: busy ? wait : undefined, onAction: () => accept(note) } satisfies TreeAction]),
            { id: 'reattach', group: 'structure', label: t('notes.reattach'), icon: <IconPin className="size-icon-sm" aria-hidden />, reason: busy ? wait : target ? undefined : pickFirst, onAction: () => reattach(note) },
            // Dangerous last under its heading, not in the symbol row (concept section 7), which the list no longer repeats.
            { id: 'delete', group: 'danger', label: t('notes.delete'), icon: <IconTrash className="size-icon-sm" aria-hidden />, command: 'tree.delete', reason: busy ? wait : undefined, onAction: () => void remove(note) },
          ];
          return (
            <Fragment key={note.id}>
              <TreeItem
                id={`note:${note.id}`}
                selected={editing === null ? openNote === note.id : editing === note.id}
                onSelect={() => show(note)}
                onOpen={() => show(note)}
                {...(note.own && !busy ? { onRename: () => setEditing(note.id) } : {})}
                actions={actions}
                menuHead={t('notes.card', { number })}
                testId="note-row"
                data={{ note: note.id, status: note.status }}
              >
                <NoteNumber number={number} own={note.own} />
                <span className="min-w-0 flex-1 truncate" title={`${note.text}\n${where(note)}`}>
                  {note.text}
                </span>
                <span className="sr-only">{where(note)}</span>
              </TreeItem>
              {editing === note.id ? (
                <TreeExtra level={3} indent className="mr-3 mt-1 mb-2">
                  <NoteForm
                    initial={note.text}
                    label={t('notes.editLabel')}
                    disabled={busy}
                    testId="note-row-edit"
                    onCancel={() => doneEditing(note.id)}
                    onSave={async (text) => {
                      const ok = await run(() => platform().notes.edit(note.id, text));
                      if (ok) doneEditing(note.id);
                      return ok;
                    }}
                  />
                </TreeExtra>
              ) : plain ? null : (
                <TreeExtra level={3} indent className="mr-3 flex flex-wrap items-center gap-x-2 gap-y-1 pb-1">
                  <NoteStatus note={note} inRow where={where(note)} />
                  {note.own ? null : (
                    <Button size="sm" variant="quiet" isDisabled={busy} disabledReason={wait} onPress={() => accept(note)} data-testid="note-row-accept">
                      {t('notes.accept')}
                    </Button>
                  )}
                  {note.status === 'orphaned' || note.status === 'ambiguous' ? (
                    <Button size="sm" variant="quiet" isDisabled={busy || !target} disabledReason={busy ? wait : pickFirst} onPress={() => reattach(note)} data-testid="note-reattach">
                      <IconPin className="size-icon-sm" aria-hidden />
                      {t('notes.reattach')}
                    </Button>
                  ) : null}
                </TreeExtra>
              )}
            </Fragment>
          );
        })}
        {state.restorable.length > 0 ? (
          <TreeExtra className="mx-3 mt-2 mb-2 flex flex-col gap-1 rounded-md border border-border bg-surface-sunken p-2" testId="notes-restorable">
            <p className="flex items-center gap-1 text-sm text-text-muted">
              <IconArrowBackUp className="size-icon-sm shrink-0" aria-hidden />
              {t('notes.removed', { count: state.restorable.length })}
            </p>
            <ul className="flex flex-col">
              {state.restorable.map((entry) => (
                <li key={entry.id} className="flex flex-wrap items-center justify-end gap-x-1 text-sm">
                  <span className="min-w-0 basis-full truncate pt-1 text-text" title={entry.text}>
                    {entry.text}
                  </span>
                  <Button size="sm" variant="quiet" isDisabled={busy} disabledReason={wait} onPress={() => void run(() => platform().notes.restore(entry.id))} data-testid="note-restore">
                    {t('notes.restore')}
                  </Button>
                  <Button size="sm" variant="quiet" onPress={() => setDismissing(entry)} aria-label={t('notes.dismiss', { text: entry.text.slice(0, 60) })} data-testid="note-dismiss">
                    {t('notes.dismissShort')}
                  </Button>
                </li>
              ))}
            </ul>
          </TreeExtra>
        ) : null}
        {state.unreadable > 0 ? (
          <TreeExtra className="flex items-center gap-1 px-3 pt-1 text-sm text-text-subtle">
            <IconNote className="size-icon-sm" aria-hidden />
            {t('notes.unreadable', { count: state.unreadable })}
          </TreeExtra>
        ) : null}
      </TreeSection>
      <AlertDialog
        isOpen={dismissing !== null}
        onClose={() => setDismissing(null)}
        title={t('notes.dismissTitle')}
        body={<p>{t('notes.dismissBody', { text: dismissing?.text.slice(0, 80) ?? '' })}</p>}
        confirmLabel={t('notes.dismissShort')}
        onConfirm={() => {
          if (dismissing) void run(() => platform().notes.dismiss(dismissing.id));
        }}
        testId="note-dismiss-dialog"
        confirmTestId="note-dismiss-confirm"
      />
    </>
  );
}
