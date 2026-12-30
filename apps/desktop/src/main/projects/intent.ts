import { copyFileSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { LAYER_LOADS, type ClearanceResult } from '../../shared/contract';
import { UNDONE_LIMIT, builtEntries, followDesign, intentEntrySchema, type Intent, type IntentBody, type IntentEntry, type IntentFace, type PlannedEntry } from '../../shared/intent';

/**
 * `intent.json` next to the design (shared/intent.ts): what each feature PartBuddy built is for. A project without
 * the file has none; an entry that does not pass the schema is left out, the rest is read.
 */
export const INTENT_FILE = 'intent.json';

const none = (): Intent => ({ entries: [], undone: [] });

/** The file as far as it reads; `damaged` when writing over it would lose something. Throws when it is there but cannot be read. */
function loadIntent(folder: string, log: (message: string) => void): { intent: Intent; damaged: boolean } {
  let text: string;
  try {
    text = readFileSync(join(folder, INTENT_FILE), 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { intent: none(), damaged: false };
    throw error;
  }
  let file: { entries?: unknown; undone?: unknown } | null = null;
  try {
    file = JSON.parse(text) as { entries?: unknown; undone?: unknown } | null;
  } catch (error) {
    log(`intent not read: ${(error as Error).message}`);
  }
  let damaged = typeof file !== 'object' || file === null || Array.isArray(file);
  const list = (value: unknown): IntentEntry[] => {
    if (value !== undefined && !Array.isArray(value)) damaged = true;
    return (Array.isArray(value) ? (value as unknown[]) : []).flatMap((entry) => {
      const parsed = intentEntrySchema.safeParse(entry);
      if (!parsed.success) damaged = true;
      return parsed.success ? [parsed.data] : [];
    });
  };
  return { intent: { entries: list(file?.entries), undone: list(file?.undone) }, damaged };
}

export function readIntent(folder: string, log: (message: string) => void = () => undefined): Intent {
  try {
    return loadIntent(folder, log).intent;
  } catch (error) {
    log(`intent not read: ${(error as Error).message}`);
    return none();
  }
}

/** A damaged file is copied aside before it is written over. */
export function writeIntent(folder: string, intent: Intent, log: (message: string) => void = () => undefined): void {
  const file = join(folder, INTENT_FILE);
  if (loadIntent(folder, log).damaged) {
    // Named after the file's time, so a write that fails and is tried again makes no second copy.
    const backup = `intent.damaged-${String(Math.floor(statSync(file).mtimeMs))}.json`;
    copyFileSync(file, join(folder, backup));
    log(`intent.json is damaged, the old file is kept as ${backup}`);
  }
  writeFileSync(`${file}.tmp`, `${JSON.stringify(intent, null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
}

/** `newer` over `older`: a restored version may number a new feature like an old one, then the new entry stands for those faces. */
function over(newer: Intent, older: Intent): Intent {
  const taken = new Set(newer.entries.flatMap((entry) => entry.faces));
  const free = (entry: IntentEntry) => !entry.faces.some((tag) => taken.has(tag));
  return { entries: [...older.entries.filter(free), ...newer.entries], undone: [...older.undone.filter(free), ...newer.undone] };
}

/**
 * The intent of the open design: in its project folder, or, while it has none, here for that design (as print faces).
 * A file a virus scanner or sync holds is never written over unread and never stops the save of the design: the
 * failure is logged and the next step tries again.
 */
export class IntentKeeper {
  // What is not in a file yet, by design: built before it had a folder, or while the file could not be written.
  // shortcut: in memory only, lost if PartBuddy closes before the file is free again.
  private readonly held = new Map<string | null, Intent>();

  constructor(
    private readonly options: {
      folder: () => string | null;
      documentId: () => string | null;
      log?: (message: string) => void;
    },
  ) {}

  now(): Intent {
    const folder = this.options.folder();
    return folder ? over(this.unwritten(), readIntent(folder, this.options.log)) : this.unwritten();
  }

  add(entries: readonly IntentEntry[]): void {
    if (entries.length === 0) return;
    this.held.set(this.options.documentId(), over({ entries: [...entries], undone: [] }, this.unwritten()));
    this.keep((now) => now);
  }

  /** After each mirrored revision: entries of undone or deleted features step aside, redone ones come back. */
  follow(bodies: readonly IntentBody[]): void {
    this.keep((now) => {
      if (now.entries.length + now.undone.length === 0) return null;
      const next = followDesign(now, bodies, (cut) => {
        const names = [...new Set(cut.map((entry) => JSON.stringify(entry.body)))];
        const more = names.length > 8 ? ` and ${String(names.length - 8)} more` : '';
        this.options.log?.(`intent: ${String(cut.length)} set aside entries over the limit of ${String(UNDONE_LIMIT)} dropped, of bodies ${names.slice(0, 8).join(', ')}${more}`);
      });
      const waiting = this.options.folder() !== null && this.held.has(this.options.documentId());
      return waiting || JSON.stringify(next) !== JSON.stringify(now) ? next : null;
    });
  }

  private unwritten(): Intent {
    return this.held.get(this.options.documentId()) ?? none();
  }

  /** Writes what `change` makes of the intent as it is; null writes nothing. */
  private keep(change: (now: Intent) => Intent | null): void {
    const log = this.options.log ?? (() => undefined);
    try {
      const folder = this.options.folder();
      const next = change(folder ? over(this.unwritten(), loadIntent(folder, log).intent) : this.unwritten());
      if (!next) return;
      if (folder) {
        writeIntent(folder, next, log);
        this.held.delete(this.options.documentId());
      } else {
        this.held.set(this.options.documentId(), next);
      }
    } catch (error) {
      log(`intent not written, tried again with the next step: ${(error as Error).message.slice(0, 200)}`);
    }
  }
}

/**
 * The entries of these bodies whose load the print check holds against the layers (`withLayerLoads` of the geometry
 * package), as it takes them; the first 200.
 */
export function layerLoadsOf(entries: readonly IntentEntry[], bodies: readonly string[]): NonNullable<ClearanceResult['loads']> {
  const loaded = (LAYER_LOADS as readonly string[]).includes.bind(LAYER_LOADS);
  return entries
    .filter((entry) => loaded(entry.role.load) && bodies.includes(entry.body))
    .slice(0, 200)
    .map((entry) => ({ kind: entry.kind, body: entry.body, load: entry.role.load as (typeof LAYER_LOADS)[number], at: entry.at, axis: entry.axis, ...(entry.role.direction ? { direction: entry.role.direction } : {}), faces: entry.faces }));
}

/** The pockets for bought parts on these bodies, as the print check takes them (`pocketsAsPrinted`); the first 200. */
export function insertPocketsOf(entries: readonly IntentEntry[], bodies: readonly string[]): NonNullable<ClearanceResult['inserts']> {
  return entries
    .flatMap((entry) => (entry.role.load === 'insert' && entry.role.pocketTop && bodies.includes(entry.body) ? [{ kind: entry.kind, body: entry.body, sizes: entry.sizes, top: entry.role.pocketTop, axis: entry.axis, faces: entry.faces }] : []))
    .slice(0, 200);
}

type Run = (commands: { command: string; params: Record<string, unknown> }[]) => Promise<unknown[]>;
export type KeepIntent = (entries: IntentEntry[]) => void;

/**
 * Call before a build; what it gives back records the build's entries once it succeeded. Never fails the build:
 * what cannot be read is logged and not recorded.
 */
export async function watchBuild(run: Run, keep: KeepIntent | undefined, log: (line: string) => void): Promise<(planned: readonly PlannedEntry[]) => Promise<void>> {
  if (!keep) return () => Promise.resolve();
  const failed = (cause: unknown) => log(`intent not recorded: ${(cause as Error).message.slice(0, 200)}`);
  const features = async () => {
    const [design] = (await run([{ command: 'document.inspect', params: { timeline: 'summary', bodies: 'names' } }])) as [{ timeline?: { id?: unknown }[] }];
    return (design.timeline ?? []).flatMap((feature) => (typeof feature.id === 'number' ? [feature.id] : []));
  };
  let before: number;
  try {
    before = Math.max(0, ...(await features()));
  } catch (cause) {
    failed(cause);
    return () => Promise.resolve();
  }
  return async (planned) => {
    if (planned.length === 0) return;
    try {
      const built = new Set((await features()).filter((id) => id > before));
      const names = [...new Set(planned.map((entry) => entry.body))];
      const tables = (await run(names.map((body) => ({ command: 'model.faces', params: { body } })))) as { faces?: (IntentFace & { plane_normal?: IntentFace['planeNormal'] | null })[] }[];
      const bodies = names.map((name, i) => ({ name, faces: (tables[i]?.faces ?? []).map((face) => ({ ...face, planeNormal: face.plane_normal ?? undefined })) }));
      const entries = builtEntries(planned, bodies, built);
      if (entries.length < planned.length) log(`intent: ${String(planned.length - entries.length)} of ${String(planned.length)} entries have no face of their own and were not recorded`);
      keep(entries);
    } catch (cause) {
      failed(cause);
    }
  };
}
