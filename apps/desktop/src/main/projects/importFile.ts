import { existsSync, statSync } from 'node:fs';
import { basename, extname, isAbsolute } from 'node:path';

import type { MeshUnit } from '../../shared/scan';
import { designChanged, type DesignHistory } from '../agents/workLog';

/**
 * Files PartBuddy imports (plan step B4): SolidCraft designs as they are, STEP and IGES as bodies
 * with faces (`file.insert_step`), STL, 3MF and OBJ as mesh bodies (`file.insert_mesh`), and
 * PartBuddy's own project packages (P3). A circuit board (a KiCad board or a zip of its Gerber and drill files) comes in
 * with `file.insert_gerber` as the board and its copper and print, a bought part to build a case round (2026-12-12).
 * A PLY is a 3D scan: a file of the project beside the design (scans.ts), never a body.
 */
export type ImportKind = 'design' | 'step' | 'mesh' | 'board' | 'package' | 'scan';
/** The kinds SolidCraft inserts into a design. */
export type InsertKind = Exclude<ImportKind, 'design' | 'package' | 'scan'>;

const KINDS: Record<string, ImportKind> = {
  '.sc': 'design',
  '.step': 'step',
  '.stp': 'step',
  // Packed STEP, which SolidCraft unpacks itself (read by 0.77.0; the gzip double ending is taken whole, see extensionOf).
  '.stpz': 'step',
  '.step.gz': 'step',
  '.iges': 'step',
  '.igs': 'step',
  '.stl': 'mesh',
  '.3mf': 'mesh',
  '.obj': 'mesh',
  '.kicad_pcb': 'board',
  // shortcut: every zip is taken for a board's Gerber files; SolidCraft names what it misses in one that is not.
  '.zip': 'board',
  '.partbuddy': 'package',
  '.ply': 'scan',
};

/** The extensions of the open dialog, without the dot. */
export const IMPORT_EXTENSIONS = {
  design: ['sc'],
  step: ['step', 'stp', 'stpz', 'step.gz', 'iges', 'igs'],
  mesh: ['stl', '3mf', 'obj'],
  board: ['kicad_pcb', 'zip'],
  package: ['partbuddy'],
  scan: ['ply'],
} as const;

/** Larger files are not parts for a 3D printer; SolidCraft would take minutes to read them. */
export const MAX_IMPORT_BYTES = 512 * 1024 * 1024;

/** The ending of a file as KINDS knows it: `.step.gz` whole, any other as Node names it. */
const extensionOf = (file: string) => /\.step\.gz$/i.exec(file)?.[0] ?? extname(file);

export function importKindOf(file: string): ImportKind | null {
  return KINDS[extensionOf(file).toLowerCase()] ?? null;
}

/** The name of a file without its extension, as the project or the component is called. */
export function importName(file: string): string {
  return basename(file, extensionOf(file));
}

/** What SolidCraft says it left out or put right while reading a file, from the answer of an insert or of `doc.open`; a word on a `hidden` body is left out. */
export function warningsOf(result: unknown, hidden: readonly string[] = []): string[] {
  const list = (result as { warnings?: unknown } | null | undefined)?.warnings;
  return (Array.isArray(list) ? list : [])
    .filter((entry): entry is string => typeof entry === 'string' && !hidden.some((name) => entry.includes(`'${name}'`)))
    .slice(0, 50)
    .map((entry) => entry.slice(0, 500));
}

/**
 * Checks a file the user picked or dropped before SolidCraft reads it: an absolute path to an
 * existing file of a known kind and not too large. Throws with a short reason otherwise.
 */
export function checkImportFile(file: string): ImportKind {
  if (!isAbsolute(file)) throw new Error('not an absolute path');
  const kind = importKindOf(file);
  if (!kind) throw new Error('PartBuddy cannot import this kind of file');
  if (!existsSync(file) || !statSync(file).isFile()) throw new Error('the file does not exist');
  // A package is unpacked in pieces and has a limit of its own (projectPackage.ts).
  if (kind !== 'package' && statSync(file).size > MAX_IMPORT_BYTES) throw new Error('the file is larger than 512 MB');
  return kind;
}

/** The SolidCraft command that inserts a file of this kind into the open design; `units` for an STL or OBJ not in millimetres. */
export function insertCommand(kind: InsertKind, path: string, units?: MeshUnit): { command: string; params: Record<string, unknown> } {
  // Gerber files keep their CAD coordinates, often far out: the board's corner goes to the origin. A KiCad board refuses
  // `origin` and comes in at its own corner (measured on SolidCraft 0.62.0).
  if (kind === 'board') return { command: 'file.insert_gerber', params: { set: path, ...(/\.zip$/i.test(path) ? { origin: 'corner' } : {}) } };
  return { command: kind === 'step' ? 'file.insert_step' : 'file.insert_mesh', params: { path, ...(units && units !== 'mm' ? { units } : {}) } };
}

/** The bodies an insert made, from its answer: `created_bodies`, or `bodies` where it has none (a Gerber set, SolidCraft 0.62.0). */
export function createdBodies(result: unknown): string[] {
  const answer = result as { created_bodies?: unknown; bodies?: unknown } | null | undefined;
  const created = answer?.created_bodies ?? answer?.bodies;
  return Array.isArray(created) ? created.filter((name): name is string => typeof name === 'string') : [];
}

/** The size of the box around `bodies` (all of them when omitted) in a result of `inspect.measure`; null where none reads. */
export function boxSize(measured: unknown, bodies?: readonly string[]): [number, number, number] | null {
  const list = (measured as { bodies?: unknown } | null | undefined)?.bodies;
  const ok = (value: unknown): value is number[] => Array.isArray(value) && value.length === 3 && value.every((item) => typeof item === 'number' && Number.isFinite(item));
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const entry of Array.isArray(list) ? (list as { name?: unknown; bbox?: { min?: unknown; max?: unknown } }[]) : []) {
    if (bodies && !bodies.includes(entry.name as string)) continue;
    const [low, high] = [entry.bbox?.min, entry.bbox?.max];
    if (!ok(low) || !ok(high)) continue;
    for (const i of [0, 1, 2]) {
      min[i] = Math.min(min[i] ?? Infinity, low[i] ?? Infinity);
      max[i] = Math.max(max[i] ?? -Infinity, high[i] ?? -Infinity);
    }
  }
  if (!Number.isFinite(min[0])) return null;
  return [0, 1, 2].map((i) => Math.round(((max[i] ?? 0) - (min[i] ?? 0)) * 1000) / 1000) as [number, number, number];
}

/**
 * The open bodies of an imported file that also brings a closed part, from `inspect.measure`: a CAD program's
 * construction surfaces sent along (CATIA's fills, reference planes and extracts in 11 of 32 NIST test parts, 01.12.2026).
 * They are hidden on import, so the print check does not block the part for them. A file of surfaces alone keeps them:
 * that is an open part, for Repair.
 */
export function surfacesBesideSolids(measured: unknown, bodies?: readonly string[]): string[] {
  const list = (measured as { bodies?: unknown } | null | undefined)?.bodies;
  const entries = (Array.isArray(list) ? (list as { name?: unknown; closed?: unknown; faces?: unknown }[]) : []).filter(
    (entry) => typeof entry.name === 'string' && (!bodies || bodies.includes(entry.name)),
  );
  if (!entries.some((entry) => entry.closed === true)) return [];
  // shortcut: a sheet of at most two faces reads as construction, a larger open body as a broken part to repair; widen if real files disagree.
  return entries.filter((entry) => entry.closed === false && typeof entry.faces === 'number' && entry.faces <= 2).map((entry) => entry.name as string);
}

/** Whether the file is an STL, OBJ or PLY, which state no unit (a 3MF, STEP or IGES file does). */
export function statesNoUnit(file: string): boolean {
  return ['.stl', '.obj', '.ply'].includes(extname(file).toLowerCase());
}

/**
 * From this size on (some 100,000 triangles) an STL or OBJ may be a 3D scan rather than a part, so the user is asked.
 */
const SCAN_BYTES = 5 * 1024 * 1024;
export function maybeScan(file: string): boolean {
  return statesNoUnit(file) && statSync(file).size >= SCAN_BYTES;
}

/** Scanned things are larger than what a printer makes: only above this (mm) is another unit more likely. */
export const SCAN_REACH = [2000, 2000, 2000] as const;

/**
 * Below this, the largest side of an STL or OBJ read in millimetres is more likely inches or metres: a part designed
 * at 1 to 5 in reads as 1 to 5 mm (audit D44). A part this small in millimetres is asked about once and kept.
 */
const SMALL_MM = 5;

/**
 * Whether to ask in which unit an inserted STL or OBJ is (they state none; SolidCraft reads millimetres and asks
 * nothing): when its largest side is under SMALL_MM or larger than the largest side of the printer's bed.
 */
export function asksForUnit(file: string, size: readonly [number, number, number] | null, bed: readonly [number, number, number]): boolean {
  if (!size || !statesNoUnit(file)) return false;
  const largest = Math.max(...size);
  return largest < SMALL_MM || largest > Math.max(...bed);
}

/**
 * Whether the insert is still the last step of the design, so one Undo takes back the insert and nothing else: nothing
 * changed since (`designChanged`, which at SolidCraft's undo cap of 200 goes by the marker and the revision) and
 * nothing waits to be redone (review of BC-04, S2).
 */
export function insertIsLast(after: DesignHistory, now: DesignHistory): boolean {
  return !designChanged(after, now) && now.redo === 0;
}
