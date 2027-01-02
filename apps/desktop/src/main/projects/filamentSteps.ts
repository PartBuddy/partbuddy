import { randomBytes } from 'node:crypto';

import type { PartsState } from '../../shared/contract';
import { filamentOf } from '../../shared/partNotes';
import { METADATA_PREFIX } from '../notes/noteRecord';
import { readParts, writePart } from './parts';

/** The design's metadata key that names the last filament choice; Undo and Redo move it like any change of the design. */
export const FILAMENT_KEY = `${METADATA_PREFIX}.filament`;

/** What the design holds under the key: SolidCraft takes only an object there. */
type Mark = Record<typeof FILAMENT_KEY, { choice: string }>;

interface Choice {
  /** The choice the design named before this one; null for none. */
  previous: string | null;
  filaments: { body: string; before: string; after: string }[];
  printed: string[];
}

/**
 * Filament choices as steps of the design. The filaments are in the parts list beside the design, which Undo does not
 * reach, so each choice leaves a mark in the design's metadata, and the parts list follows the mark: back when it goes back,
 * on when it comes back, whoever moved it.
 * shortcut: what a mark stands for is known only while PartBuddy runs; write it into the mark when Undo has to reach past a restart.
 */
export class FilamentSteps {
  private documentId: string | null = null;
  private current: string | null = null;
  private readonly choices = new Map<string, Choice>();

  constructor(
    private readonly options: {
      /** The open project's folder. */
      folder(): string | null;
      read(): Promise<{ documentId: string; metadata: unknown }>;
      changed(state: PartsState): void;
    },
  ) {}

  /** Gives `bodies` the filament ('' for none); `apply` changes the design and writes the mark with it. */
  async choose(bodies: readonly string[], filament: string, printed: string[], apply: (mark?: Mark) => Promise<void>): Promise<void> {
    const folder = this.options.folder();
    if (!folder) throw new Error('the design has no project yet');
    const { documentId, metadata } = await this.options.read();
    this.follow(documentId, metadata);
    const { parts } = readParts(folder);
    const id = randomBytes(6).toString('hex');
    const filaments = bodies.map((body) => ({ body, before: filamentOf(parts, body), after: filament })).filter(({ before, after }) => before !== after);
    // Nothing to follow: a mark of its own would be an Undo that changes nothing.
    if (filaments.length === 0) return apply();
    // Known before the design has it: the mirror may read the mark first.
    this.choices.set(id, { previous: this.current, filaments, printed });
    try {
      await apply({ [FILAMENT_KEY]: { choice: id } });
    } catch (error) {
      this.choices.delete(id);
      throw error;
    }
    this.follow(documentId, { [FILAMENT_KEY]: { choice: id } });
  }

  /** The design's metadata as it is now: takes the parts list to the choice it names. */
  follow(documentId: string, metadata: unknown): void {
    const value = (metadata as Record<string, unknown> | null)?.[FILAMENT_KEY];
    const choice = (value as { choice?: unknown } | null | undefined)?.choice;
    const mark = typeof choice === 'string' ? choice : null;
    if (documentId !== this.documentId) {
      this.documentId = documentId;
      this.choices.clear();
      this.current = mark;
      return;
    }
    if (mark === this.current) return;
    const back = this.between(this.current, mark);
    const on = back ? null : this.between(mark, this.current);
    if (back) this.write(back, 'after', 'before');
    else if (on) this.write(on.reverse(), 'before', 'after');
    // Only once written: a list that could not be is tried again with the next revision.
    this.current = mark;
  }

  /** The choices from `mark` back to, not including, `earlier`; null when it does not lie behind. */
  private between(mark: string | null, earlier: string | null): Choice[] | null {
    const passed: Choice[] = [];
    for (let at = mark; at !== earlier; ) {
      const choice = at === null ? undefined : this.choices.get(at);
      if (!choice) return null;
      passed.push(choice);
      at = choice.previous;
    }
    return passed;
  }

  private write(choices: Choice[], from: 'before' | 'after', to: 'before' | 'after'): void {
    const folder = this.options.folder();
    if (!folder) return;
    let state = readParts(folder);
    for (const { filaments, printed } of choices) {
      for (const entry of filaments) {
        const note = { ...(state.parts[entry.body] ?? { quantity: 1, printed: 0, note: '' }), filament: filamentOf(state.parts, entry.body) };
        // Typed in the part's details since: that stays.
        if (note.filament !== entry[from]) continue;
        state = writePart(folder, entry.body, { ...note, filament: entry[to] }, state.bodies.length > 0 ? state.bodies : printed);
      }
    }
    this.options.changed(state);
  }
}
