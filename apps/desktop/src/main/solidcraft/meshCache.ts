import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, stat, utimes } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * The view's mesh of each body, kept on disk while the body stays as it is. SolidCraft meshes every body anew for each
 * mirror: 9.5 s of the 10 s a 14-part trolley took to show after a project switch, and again after a change to one of its
 * parts (0.77.0, 2026-12-31). What it tells of a body for nearly nothing (its measures and its table of faces, to the last
 * digit: 20 ms for all 14) is the key, with the chord it is meshed to and the version that meshes.
 */
const MAX_BYTES = 200 * 1024 * 1024;

const folderOf = (cacheDir: string) => join(cacheDir, 'meshes');
const fileOf = (cacheDir: string, key: string) => join(folderOf(cacheDir), `${key}.3mf`);

export function meshKey(version: string, chord: number, measured: unknown, faces: unknown): string {
  return createHash('sha256').update(JSON.stringify([version, chord, measured, faces])).digest('hex');
}

export async function readMesh(cacheDir: string, key: string): Promise<Uint8Array<ArrayBuffer> | null> {
  const file = fileOf(cacheDir, key);
  const bytes = await readFile(file).catch(() => null);
  if (!bytes) return null;
  // Used just now: the last to go when room is needed.
  const now = new Date();
  await utimes(file, now, now).catch(() => undefined);
  return new Uint8Array(bytes);
}

/** Takes over exported files under their keys (moved, so none is ever half written), then drops the longest unused over the limit. */
export async function keepMeshes(cacheDir: string, exported: readonly { key: string; file: string }[], maxBytes = MAX_BYTES): Promise<void> {
  if (exported.length === 0) return;
  const folder = folderOf(cacheDir);
  await mkdir(folder, { recursive: true });
  for (const { key, file } of exported) await rename(file, fileOf(cacheDir, key));
  const kept = await Promise.all((await readdir(folder)).map(async (name) => ({ path: join(folder, name), ...(await stat(join(folder, name)).then(({ size, mtimeMs }) => ({ size, mtimeMs }))) })));
  let bytes = 0;
  for (const { path, size } of kept.sort((a, b) => b.mtimeMs - a.mtimeMs)) {
    bytes += size;
    if (bytes > maxBytes) await rm(path, { force: true });
  }
}
