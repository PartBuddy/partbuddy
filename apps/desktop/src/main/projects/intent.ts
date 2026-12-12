import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { LAYER_LOADS, type ClearanceResult } from '../../shared/contract';
import { builtEntries, followDesign, intentEntrySchema, type Intent, type IntentBody, type IntentEntry, type IntentFace, type PlannedEntry } from '../../shared/intent';

/**
 * `intent.json` next to the design (shared/intent.ts): what each feature PartBuddy built is for. A project without
 * the file has none; an entry that does not pass the schema is left out, the rest is read.
 */
export const INTENT_FILE = 'intent.json';

export function readIntent(folder: string, log: (message: string) => void = () => undefined): Intent {
  let file: { entries?: unknown; undone?: unknown } | null = null;
  try {
    file = JSON.parse(readFileSync(join(folder, INTENT_FILE), 'utf8')) as { entries?: unknown; undone?: unknown } | null;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') log(`intent not read: ${(error as Error).message}`);
  }
  const list = (value: unknown): IntentEntry[] =>
    (Array.isArray(value) ? (value as unknown[]) : []).flatMap((entry) => {
      const parsed = intentEntrySchema.safeParse(entry);
      return parsed.success ? [parsed.data] : [];
    });
  return { entries: list(file?.entries), undone: list(file?.undone) };
}

export function writeIntent(folder: string, intent: Intent): void {
  const file = join(folder, INTENT_FILE);
  writeFileSync(`${file}.tmp`, `${JSON.stringify(intent, null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
}

/** The intent of the open design: in its project folder, or, while it has none, here for that design (as print faces). */
export class IntentKeeper {
  private loose: { documentId: string | null; intent: Intent } = { documentId: null, intent: { entries: [], undone: [] } };

  constructor(
    private readonly options: {
      folder: () => string | null;
      documentId: () => string | null;
      log?: (message: string) => void;
    },
  ) {}

  now(): Intent {
    const folder = this.options.folder();
    const loose = this.loose.documentId === this.options.documentId() ? this.loose.intent : { entries: [], undone: [] };
    if (!folder) return loose;
    const kept = readIntent(folder, this.options.log);
    // What was built before the design got its folder comes along with the first write.
    return { entries: [...kept.entries, ...loose.entries], undone: [...kept.undone, ...loose.undone] };
  }

  add(entries: readonly IntentEntry[]): void {
    if (entries.length === 0) return;
    const { entries: kept, undone } = this.now();
    // A restored version may number a new feature like an old one: the new entry stands for those faces.
    const taken = new Set(entries.flatMap((entry) => entry.faces));
    const free = (entry: IntentEntry) => !entry.faces.some((tag) => taken.has(tag));
    this.set({ entries: [...kept.filter(free), ...entries], undone: undone.filter(free) });
  }

  /** After each mirrored revision: entries of undone or deleted features step aside, redone ones come back. */
  follow(bodies: readonly IntentBody[]): void {
    const now = this.now();
    if (now.entries.length + now.undone.length === 0) return;
    const next = followDesign(now, bodies);
    if (JSON.stringify(next) !== JSON.stringify(now) || (this.options.folder() && this.loose.intent.entries.length + this.loose.intent.undone.length > 0)) this.set(next);
  }

  private set(intent: Intent): void {
    const folder = this.options.folder();
    if (folder) writeIntent(folder, intent);
    this.loose = { documentId: this.options.documentId(), intent: folder ? { entries: [], undone: [] } : intent };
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
