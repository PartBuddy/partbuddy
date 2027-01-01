import { randomBytes } from 'node:crypto';
import { copyFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';

import { MAX_SCANS, scanEntrySchema, scanFollowsSchema, type MeshUnit, type ScanControl, type ScanEntry, type ScanFollows } from '../../shared/scan';

/**
 * The scans of a project: a copy of each file as the scanner wrote it in the project's `scans` folder, with `scans.json`
 * beside them for names and units. They stay out of SolidCraft: it refuses open meshes for nearly everything, and the live
 * view exports every body anew with each change (3.6 s for one scan of 471,000 triangles, measured 2026-12-30).
 */

export const SCANS_FOLDER = 'scans';
const LIST = 'scans.json';

export const scanFile = (folder: string, scan: ScanEntry) => join(folder, SCANS_FOLDER, `${scan.id}.${scan.format}`);
/** The scan as the user cleaned and turned it; the scanner's file stays for a fresh start. */
const editedFile = (folder: string, id: string) => join(folder, SCANS_FOLDER, `${id}.edited.ply`);

/** The scans whose file is there; a project without any, or with a broken list, has none. */
export function readScans(folder: string): ScanEntry[] {
  try {
    const raw = JSON.parse(readFileSync(join(folder, SCANS_FOLDER, LIST), 'utf8')) as { scans?: unknown; hidden?: unknown; follows?: Record<string, unknown>; was?: Record<string, unknown> } | null;
    const hidden: unknown[] = Array.isArray(raw?.hidden) ? raw.hidden : [];
    return (Array.isArray(raw?.scans) ? (raw.scans as unknown[]) : [])
      .flatMap((entry) => {
        const parsed = scanEntrySchema.safeParse(entry);
        if (!parsed.success || !existsSync(scanFile(folder, parsed.data))) return [];
        const follows = scanFollowsSchema.safeParse(raw?.follows?.[parsed.data.id]);
        const was = raw?.was?.[parsed.data.id];
        return [{ ...parsed.data, ...(typeof was === 'string' ? { was } : {}), ...(hidden.includes(parsed.data.id) ? { hidden: true as const } : {}), ...(follows.success ? { follows: follows.data } : {}) }];
      })
      .slice(0, MAX_SCANS);
  } catch {
    return [];
  }
}

/** The hidden ones, what the scans go along with and their earlier names stand beside the list: an entry with a key it does not know is no scan to an older PartBuddy, which would drop it. */
function writeScans(folder: string, scans: ScanEntry[]): void {
  const file = join(folder, SCANS_FOLDER, LIST);
  const beside = (key: 'follows' | 'was') => {
    const list = scans.flatMap((scan) => (scan[key] === undefined ? [] : [[scan.id, scan[key]] as const]));
    return list.length > 0 ? { [key]: Object.fromEntries(list) } : {};
  };
  writeFileSync(`${file}.tmp`, `${JSON.stringify({ schema: 1, scans: scans.map((scan) => ({ ...scan, hidden: undefined, follows: undefined, was: undefined })), hidden: scans.flatMap(({ id, hidden }) => (hidden ? [id] : [])), ...beside('follows'), ...beside('was') }, null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
}

/** Copies a scan into the project; the original stays where it is. */
export async function addScan(folder: string, source: string): Promise<ScanEntry> {
  if (readScans(folder).length >= MAX_SCANS) throw new Error(`a project holds at most ${String(MAX_SCANS)} scans`);
  const extension = extname(source);
  const scan = without(scanEntrySchema.parse({
    id: `scan-${randomBytes(6).toString('hex')}`,
    name: basename(source, extension).trim().slice(0, 200) || 'Scan',
    format: extension.slice(1).toLowerCase(),
    unit: null,
  }));
  await mkdir(join(folder, SCANS_FOLDER), { recursive: true });
  await copyFile(source, scanFile(folder, scan));
  writeScans(folder, [...readScans(folder), scan]);
  return scan;
}

export function findScan(folder: string, id: string): ScanEntry {
  const scan = readScans(folder).find((entry) => entry.id === id);
  if (!scan) throw new Error('the project has no such scan');
  return scan;
}

/** An entry as it is written: what is not set is left out; a 3MF states its unit, so its scale is never open. */
function without({ control, edited, hidden, follows, was, ...scan }: Omit<ScanEntry, 'control' | 'edited' | 'hidden' | 'follows' | 'was'> & { was?: string | undefined; follows?: ScanFollows | undefined; hidden?: boolean | undefined; control?: ScanControl | null | undefined; edited?: boolean | undefined }): ScanEntry {
  const scale = control ?? (scan.format === '3mf' ? 'stated' : null);
  return { ...scan, ...(edited ? { edited: true as const } : {}), ...(hidden ? { hidden: true as const } : {}), ...(scale ? { control: scale } : {}), ...(follows ? { follows } : {}), ...(was === undefined ? {} : { was }) };
}

export function changeScan(folder: string, id: string, change: { name?: string; unit?: MeshUnit; part?: number | 'all'; control?: ScanControl | null; hidden?: boolean; follows?: ScanFollows | undefined }): ScanEntry[] {
  findScan(folder, id);
  writeScans(folder, readScans(folder).map((entry) => (entry.id === id ? without({ ...entry, ...change }) : entry)));
  return readScans(folder);
}

/** Names a scan; `whole`: others were merged into it, so its own name comes back when they are taken apart (`part`). Without, the user does. */
export function renameScan(folder: string, id: string, name: string, as?: 'whole' | 'part'): void {
  const before = findScan(folder, id);
  const was = as === 'whole' ? before.name : as === 'part' || before.was === undefined ? undefined : '';
  writeScans(folder, readScans(folder).map((entry) => (entry.id === id ? without({ ...entry, name, was }) : entry)));
}

/**
 * Takes a scan out of the project; `discard` moves its file to the system's recycle bin. Where there is none (a network
 * drive, a service account) the file is set aside in `scans/removed`, so the scan goes and its data is not lost.
 */
export async function removeScan(folder: string, id: string, discard: (file: string) => Promise<void>): Promise<ScanEntry[]> {
  const file = scanFile(folder, findScan(folder, id));
  await discard(file).catch(async () => {
    await mkdir(join(folder, SCANS_FOLDER, 'removed'), { recursive: true });
    await rename(file, join(folder, SCANS_FOLDER, 'removed', basename(file)));
  });
  await rm(editedFile(folder, id), { force: true });
  writeScans(folder, readScans(folder).filter((entry) => entry.id !== id));
  return readScans(folder);
}

export async function readScanFile(folder: string, id: string): Promise<Uint8Array<ArrayBuffer>> {
  const scan = findScan(folder, id);
  return new Uint8Array(await readFile(scan.edited ? editedFile(folder, id) : scanFile(folder, scan)));
}

/** Keeps the scan as it was cleaned and turned (a PLY in millimetres); null goes back to the scanner's file. */
export async function keepEdited(folder: string, id: string, ply: Uint8Array | null): Promise<ScanEntry[]> {
  findScan(folder, id);
  const file = editedFile(folder, id);
  if (ply) {
    await writeFile(`${file}.tmp`, ply);
    await rename(`${file}.tmp`, file);
  }
  writeScans(
    folder,
    readScans(folder).map((scan) => {
      if (scan.id !== id) return scan;
      // Brought to a measure and back again: the scale is as unknown as before.
      const scaled = typeof scan.control === 'object' && scan.control.scaled === true;
      // Nor does the body fitted to it as it was turned tell where the scanner's own places lie, and it is one side again.
      return without({ ...scan, ...(ply === null ? { follows: undefined, was: undefined, name: scan.was || scan.name } : {}), edited: ply !== null, control: ply === null && scaled ? null : scan.control });
    }),
  );
  if (!ply) await rm(file, { force: true });
  return readScans(folder);
}
