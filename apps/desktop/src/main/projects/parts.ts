import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { partNoteSchema, type PartNote, type PartsState } from '../../shared/contract';
import { logoFill } from '../../shared/drawingPlacement';
import { filamentOf, partOf } from '../../shared/partNotes';

/**
 * The parts list of a project (plan step P6, decided 2026-11-07: in the structure tree): per body
 * how many copies are needed and printed, the filament and a note, in `parts.json` next to the
 * design. None of the CAD tools compared tracks this; it is what a print-first app adds. Entries of
 * bodies that are gone stay (undo or a restore brings them back); `bodies` is the list of printed
 * bodies as the structure tree last showed it, so the start page can count without SolidCraft.
 */

export const PARTS_FILE = 'parts.json';
export const MAX_PARTS = 500;

function readRaw(folder: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(readFileSync(join(folder, PARTS_FILE), 'utf8'));
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** The parts list; a project without the file, or with a broken one, has none. Bad entries are left out. */
export function readParts(folder: string): PartsState {
  const raw = readRaw(folder);
  const parts: Record<string, PartNote> = {};
  if (typeof raw.parts === 'object' && raw.parts !== null) {
    for (const [body, note] of Object.entries(raw.parts as Record<string, unknown>).slice(0, MAX_PARTS)) {
      const parsed = partNoteSchema.safeParse(note);
      if (parsed.success && body.length <= 200) parts[body] = { ...parsed.data, printed: Math.min(parsed.data.printed, parsed.data.quantity) };
    }
  }
  const bodies = Array.isArray(raw.bodies) ? raw.bodies.filter((body): body is string => typeof body === 'string' && body.length <= 200).slice(0, MAX_PARTS) : [];
  return { parts, bodies };
}

/** Keeps one body's note, its filament for every copy of the part, and the printed bodies as they are now; the file is replaced in one step. */
export function writePart(folder: string, body: string, note: PartNote, bodies: string[]): PartsState {
  const raw = readRaw(folder);
  const current = readParts(folder);
  const part = partOf(body);
  const parts = Object.fromEntries(Object.entries(current.parts).map(([name, entry]) => [name, partOf(name) === part ? { ...entry, filament: note.filament } : entry]));
  // At the first copy even without an entry of its own: there it is found for copies made later.
  if (note.filament) parts[part] ??= { quantity: 1, printed: 0, filament: note.filament, note: '' };
  const next = { ...raw, schema: typeof raw.schema === 'number' ? raw.schema : 1, parts: { ...parts, [body]: { ...note, printed: Math.min(note.printed, note.quantity) } }, bodies: bodies.slice(0, MAX_PARTS) };
  const file = join(folder, PARTS_FILE);
  writeFileSync(`${file}.tmp`, `${JSON.stringify(next, null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
  return readParts(folder);
}

/** What one filament slot of the slicer has to hold: the colour (null without one), the filament as noted ('' without) and the bodies printed in it. */
export interface SlotNeed {
  colour: string | null;
  filament: string;
  bodies: string[];
}

/**
 * The slicer's filament slot of each body, 1 to n in the order they first appear, and what each slot needs: bodies of the
 * same colour and the same filament (case and spacing aside) share one. A body's colour is its own in the design
 * (`colours`), a colour piece of a logo (`sketches`: the design's sketch names) without one goes by its fill, so an inlay
 * prints in its own colour unasked. Empty when all share one and none has a colour, which leaves the slicer's own choice; a
 * colour always gets a slot, as Bambu Studio asks about colours that come without (`joinPieces`). A new file makes the
 * slicer add the slots; in a project with fewer, a higher one falls back to the default there without a word.
 */
export function filamentSlots(bodies: readonly string[], parts: Readonly<Record<string, PartNote>>, sketches: readonly string[] = [], colours: Readonly<Record<string, string>> = {}): { slots: Record<string, number>; needs: SlotNeed[] } {
  const needs = new Map<string, SlotNeed>();
  const keys = bodies.map((body) => {
    const filament = filamentOf(parts, body).trim().replace(/\s+/g, ' ');
    const colour = (colours[body] ?? logoFill(body, sketches))?.toLowerCase() ?? null;
    const key = `${colour ?? ''} ${filament.toLowerCase()}`;
    const need = needs.get(key) ?? { colour, filament, bodies: [] };
    need.bodies.push(body);
    needs.set(key, need);
    return key;
  });
  if (needs.size < 2 && ![...needs.values()].some((need) => need.colour)) return { slots: {}, needs: [] };
  const order = [...needs.keys()];
  return { slots: Object.fromEntries(bodies.map((body, i) => [body, order.indexOf(keys[i] ?? '') + 1])), needs: [...needs.values()] };
}

/** Printed copies of all printed bodies, for the start page tile; null without a parts list. */
export function partsProgress(folder: string): { printed: number; total: number } | null {
  const { parts, bodies } = readParts(folder);
  if (bodies.length === 0) return null;
  let printed = 0;
  let total = 0;
  for (const body of bodies) {
    const note = parts[body];
    total += note?.quantity ?? 1;
    printed += note?.printed ?? 0;
  }
  return { printed, total };
}
