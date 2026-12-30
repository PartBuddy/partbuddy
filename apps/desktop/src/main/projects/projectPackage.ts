import { createReadStream, createWriteStream, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { basename, dirname, join, relative, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createInflateRaw } from 'node:zlib';

import { Zip, ZipDeflate } from 'fflate';

import { isInside, safeDesignFileName } from '../solidcraft/headless';
import { ProjectStore, SLICER_FOLDER } from './projectStore';

/**
 * A project as one file (plan step P3): `<name>.partbuddy` is a zip of the project folder with a
 * manifest, like Fusion's .f3z or Shapr3D's .shapr. Exports and the slicer's file are left out (they
 * are made again from the design); versions, sketches and the parts list travel with it. Importing always makes a
 * new project and checks every entry first, because the file may come from anyone.
 *
 * The conversations and photos stay home (Manuel, 2026-12-12): they tell the receiver what the sender
 * said and showed, and a received conversation would reach the receiver's assistant as its own memory.
 * An import drops them too, so an older or a made-up package brings none.
 */

export const PACKAGE_EXTENSION = 'partbuddy';
const MANIFEST = 'partbuddy-package.json';
/** Left out of a package: files PartBuddy makes again, the earlier conversations and the photos. */
const SKIPPED_FOLDERS = new Set(['exports', 'chats', 'photos', SLICER_FOLDER]);
/** Whether a file of the project, by its path in it with `/`, stays out of a package: see above, and half-written ones. */
const leftOut = (path: string) => SKIPPED_FOLDERS.has(path.split('/')[0] ?? '') || path.endsWith('.chat.json') || path.endsWith('.tmp');
const MAX_ENTRIES = 20_000;
/**
 * The files of a package together, checked alike on export and import, so what goes out comes in again. A zip without its
 * 64-bit extension ends at 4 GiB; with scans of up to 512 MB each a project gets that far. Both ways go through the files
 * in pieces, so none of this is held in memory.
 */
const MAX_BYTES = 4_000_000_000;
const TOO_LARGE = `a project package is larger than ${String(MAX_BYTES / 1e6)} MB or holds more than ${String(MAX_ENTRIES)} files`;
/** The list of a package's files at most: `MAX_ENTRIES` with long paths stay far below. */
const MAX_LIST_BYTES = 64 * 1024 * 1024;
const PIECE = 1024 * 1024;
/** One path segment: no separators, no `..`, no drive letters or other characters Windows refuses. */
const SEGMENT = /^(?!\.{1,2}$)[^<>:"/\\|?*]{1,255}$/;
const safeSegment = (segment: string) => SEGMENT.test(segment) && !/\p{Cc}/u.test(segment);

interface Packed {
  /** Its path in the project with `/`. */
  path: string;
  file: string;
  size: number;
}

function collect(folder: string, root: string): Packed[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const file = join(folder, entry.name);
    if (entry.isDirectory()) return folder === root && SKIPPED_FOLDERS.has(entry.name) ? [] : collect(file, root);
    const path = relative(root, file).split(sep).join('/');
    return entry.isFile() && !leftOut(path) ? [{ path, file, size: statSync(file).size }] : [];
  });
}

/** Writes the project of `design` as one package file to `target`; a project no import would take is refused before. */
export async function exportPackage(design: string, target: string, appVersion: string): Promise<void> {
  const folder = ProjectStore.folderOf(design);
  const name = basename(folder);
  const files = collect(folder, folder);
  if (files.length >= MAX_ENTRIES || files.reduce((sum, { size }) => sum + size, 0) > MAX_BYTES) throw new Error(TOO_LARGE);
  const temporary = `${target}.${String(process.pid)}.tmp`;
  const out = await open(temporary, 'w');
  try {
    const ready: Uint8Array[] = [];
    const zip = new Zip((error, piece) => {
      if (error) throw error;
      ready.push(piece);
    });
    const add = async (path: string, pieces: AsyncIterable<Uint8Array> | Iterable<Uint8Array>) => {
      const entry = new ZipDeflate(path, { level: 6 });
      zip.add(entry);
      for await (const piece of pieces) {
        entry.push(piece);
        await out.writeFile(Buffer.concat(ready.splice(0)));
      }
      entry.push(new Uint8Array(0), true);
    };
    await add(MANIFEST, [Buffer.from(JSON.stringify({ schema: 1, name, app: appVersion }))]);
    for (const { path, file } of files) await add(`${name}/${path}`, createReadStream(file, { highWaterMark: PIECE }));
    zip.end();
    await out.writeFile(Buffer.concat(ready));
    await out.close();
    renameSync(temporary, target);
  } catch (error) {
    await out.close().catch(() => undefined);
    rmSync(temporary, { force: true });
    throw error;
  }
}

/** A file in a package, as the zip's list at its end gives it. */
interface Entry {
  method: number;
  packed: number;
  size: number;
  /** Where its own header starts. */
  offset: number;
}

/** The zip's list of its files; throws when `file` is no zip. */
async function entriesOf(file: string): Promise<Map<string, Entry>> {
  const handle = await open(file);
  try {
    const { size: length } = await handle.stat();
    const read = async (start: number, size: number) => {
      const { buffer, bytesRead } = await handle.read(Buffer.alloc(size), 0, size, start);
      if (bytesRead < size) throw new Error('not a PartBuddy project package');
      return buffer;
    };
    // The end record is 22 bytes and a comment of at most 65535.
    const tail = await read(Math.max(0, length - 65_557), Math.min(length, 65_557));
    const end = tail.lastIndexOf('PK\u0005\u0006');
    if (end < 0 || end + 22 > tail.length) throw new Error('not a PartBuddy project package');
    const [count, listSize, listStart] = [tail.readUInt16LE(end + 10), tail.readUInt32LE(end + 12), tail.readUInt32LE(end + 16)];
    if (count > MAX_ENTRIES || listSize > MAX_LIST_BYTES) throw new Error(TOO_LARGE);
    const list = await read(listStart, listSize);
    const entries = new Map<string, Entry>();
    let total = 0;
    for (let at = 0, n = 0; n < count; n += 1) {
      if (at + 46 > list.length || list.readUInt32LE(at) !== 0x02014b50) throw new Error('not a PartBuddy project package');
      const names = at + 46 + list.readUInt16LE(at + 28);
      const entry = { method: list.readUInt16LE(at + 10), packed: list.readUInt32LE(at + 20), size: list.readUInt32LE(at + 24), offset: list.readUInt32LE(at + 42) };
      total += entry.size;
      if (total > MAX_BYTES) throw new Error(TOO_LARGE);
      entries.set(list.toString('utf8', at + 46, names), entry);
      at = names + list.readUInt16LE(at + 30) + list.readUInt16LE(at + 32);
    }
    return entries;
  } finally {
    await handle.close();
  }
}

/** Unpacks one file of a package to `target`, never more than the size the package was checked with. */
async function unpack(file: string, { method, packed, size, offset }: Entry, target: string): Promise<void> {
  const damaged = 'the package is damaged';
  if (method !== 0 && method !== 8) throw new Error(damaged);
  const handle = await open(file);
  let start: number;
  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(30), 0, 30, offset);
    if (bytesRead < 30 || buffer.readUInt32LE(0) !== 0x04034b50) throw new Error(damaged);
    start = offset + 30 + buffer.readUInt16LE(26) + buffer.readUInt16LE(28);
  } finally {
    await handle.close();
  }
  const held = async function* (pieces: AsyncIterable<Uint8Array>) {
    let seen = 0;
    for await (const piece of pieces) {
      seen += piece.length;
      if (seen > size) throw new Error(damaged);
      yield piece;
    }
    if (seen !== size) throw new Error(damaged);
  };
  const source = packed === 0 ? [] : createReadStream(file, { start, end: start + packed - 1, highWaterMark: PIECE });
  if (method === 8) await pipeline(source, createInflateRaw(), held, createWriteStream(target));
  else await pipeline(source, held, createWriteStream(target));
}

/** The project folder name and its entries of a package file, after every check; throws with the reason. */
export async function readPackage(file: string): Promise<{ name: string; files: Map<string, Entry> }> {
  const entries = await entriesOf(file);
  if (!entries.has(MANIFEST)) throw new Error('not a PartBuddy project package');
  const files = new Map<string, Entry>();
  let name: string | null = null;
  for (const [path, content] of entries) {
    if (path === MANIFEST || path.endsWith('/')) continue;
    const segments = path.split('/');
    if (segments.length < 2 || !segments.every(safeSegment)) throw new Error(`the package holds an unsafe path: ${path.slice(0, 200)}`);
    const [top, ...rest] = segments as [string, ...string[]];
    if (name !== null && top !== name) throw new Error('the package holds more than one project');
    name = top;
    if (!leftOut(rest.join('/'))) files.set(rest.join('/'), content);
  }
  if (name === null || safeDesignFileName(name) !== name || !files.has(`${name}.sc`)) throw new Error('the package holds no design');
  return { name, files };
}

/**
 * Makes a new project from a package file and returns its design file. The files are written to a
 * folder of their own first and move into the project folder in one step, under the package's name
 * or the next free one.
 */
export async function importPackage(file: string, store: ProjectStore): Promise<string> {
  const { name, files } = await readPackage(file);
  const staging = join(store.folder, `.import-${String(process.pid)}-${Date.now().toString(36)}`);
  const project = join(staging, name);
  try {
    for (const [path, entry] of files) {
      const target = join(project, ...path.split('/'));
      if (!isInside(project, target)) throw new Error('the package holds an unsafe path');
      mkdirSync(dirname(target), { recursive: true });
      await unpack(file, entry, target);
    }
    return await store.rename(ProjectStore.designIn(project), basename(store.freeFolder(name)));
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}
