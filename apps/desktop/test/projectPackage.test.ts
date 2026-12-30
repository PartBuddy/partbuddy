import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { strToU8, unzipSync, zipSync } from 'fflate';
import { afterEach, describe, expect, it } from 'vitest';

import { exportPackage, importPackage, readPackage } from '../src/main/projects/projectPackage';
import { ProjectStore } from '../src/main/projects/projectStore';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function setup() {
  const root = mkdtempSync(join(tmpdir(), 'partbuddy-package-'));
  const state = mkdtempSync(join(tmpdir(), 'partbuddy-state-'));
  const out = mkdtempSync(join(tmpdir(), 'partbuddy-out-'));
  dirs.push(root, state, out);
  return { root, out, store: new ProjectStore(root, state) };
}

function project(root: string, name: string): string {
  const folder = join(root, name);
  mkdirSync(join(folder, 'versions', 'v-1'), { recursive: true });
  mkdirSync(join(folder, 'exports'), { recursive: true });
  const design = join(folder, `${name}.sc`);
  writeFileSync(design, 'design');
  writeFileSync(join(folder, `${name}.chat.json`), '[]');
  writeFileSync(join(folder, 'versions', 'v-1', 'design.sc'), 'old');
  writeFileSync(join(folder, 'exports', 'part.3mf'), 'export');
  mkdirSync(join(folder, 'slicer'));
  writeFileSync(join(folder, 'slicer', 'part.3mf'), 'slicer project');
  writeFileSync(join(folder, 'preview.png.123.tmp'), 'half');
  mkdirSync(join(folder, 'chats'));
  writeFileSync(join(folder, 'chats', 'chat-1765500000000.json'), '[]');
  mkdirSync(join(folder, 'photos'));
  writeFileSync(join(folder, 'photos', 'photo-1.png'), 'photo');
  mkdirSync(join(folder, 'sketches'));
  writeFileSync(join(folder, 'sketches', 's1.json'), '{}');
  return design;
}

function written(bytes: Uint8Array): string {
  const { out } = setup();
  const file = join(out, 'made.partbuddy');
  writeFileSync(file, bytes);
  return file;
}
const packed = (files: Record<string, Uint8Array>) => written(zipSync(files));

const manifest = { 'partbuddy-package.json': strToU8('{"schema":1}') };

describe('project package (P3)', () => {
  it('exports without exports, conversations, photos and half-written files, and imports as a new project', async () => {
    const { root, out, store } = setup();
    const file = join(out, 'Halter.partbuddy');
    await exportPackage(project(root, 'Halter'), file, '0.1.0');
    const { name, files } = await readPackage(file);
    expect(name).toBe('Halter');
    expect([...files.keys()].sort()).toEqual(['Halter.sc', 'sketches/s1.json', 'versions/v-1/design.sc']);

    // The original is still there, so the import gets the next free name.
    const design = await importPackage(file, store);
    expect(design).toBe(join(root, 'Halter 2', 'Halter 2.sc'));
    expect(existsSync(join(root, 'Halter 2', 'Halter 2.chat.json'))).toBe(false);
    expect(readFileSync(join(root, 'Halter 2', 'versions', 'v-1', 'design.sc'), 'utf8')).toBe('old');
    expect(store.list().map((entry) => entry.name).sort()).toEqual(['Halter', 'Halter 2']);
    expect(readdirSync(root).filter((entry) => entry.startsWith('.import'))).toEqual([]);
  });

  it('drops the conversations and photos a package brings (an older or a made-up one)', async () => {
    const { files } = await readPackage(packed({ ...manifest, 'A/A.sc': strToU8('d'), 'A/A.chat.json': strToU8('[]'), 'A/chats/chat-1.json': strToU8('[]'), 'A/photos/p.png': strToU8('p') }));
    expect([...files.keys()]).toEqual(['A.sc']);
  });

  it('refuses paths that leave the project, several projects, and packages without a design', async () => {
    const pack = (files: Record<string, Uint8Array>) => packed({ ...manifest, ...files });
    const design = strToU8('design');
    await expect(readPackage(pack({ 'A/A.sc': design, 'A/../../evil.txt': design }))).rejects.toThrow(/unsafe path/);
    await expect(readPackage(pack({ 'A/A.sc': design, 'A/C:evil': design }))).rejects.toThrow(/unsafe path/);
    await expect(readPackage(pack({ 'A/A.sc': design, 'A\\..\\evil': design }))).rejects.toThrow(/unsafe path/);
    await expect(readPackage(pack({ 'A/A.sc': design, 'A/a\u0001b': design }))).rejects.toThrow(/unsafe path/);
    await expect(readPackage(pack({ 'A/A.sc': design, 'B/B.sc': design }))).rejects.toThrow(/more than one/);
    await expect(readPackage(pack({ 'A/notes.txt': design }))).rejects.toThrow(/no design/);
    await expect(readPackage(packed({ 'A/A.sc': design }))).rejects.toThrow(/not a PartBuddy/);
    await expect(readPackage(written(strToU8('not a zip')))).rejects.toThrow();
  });

  it('brings every byte back, of a file in several pieces, an empty one and one that is a zip itself', async () => {
    const { root, out, store } = setup();
    const design = project(root, 'Büste');
    const scan = randomBytes(2_500_000);
    const inner = zipSync({ 'document.json': strToU8('{}') }, { level: 0 });
    mkdirSync(join(root, 'Büste', 'scans'));
    writeFileSync(join(root, 'Büste', 'scans', 'scan-1.ply'), scan);
    writeFileSync(join(root, 'Büste', 'scans', 'empty.json'), '');
    writeFileSync(design, inner);
    const file = join(out, 'b.partbuddy');
    await exportPackage(design, file, '0.1.0');
    expect(Object.keys(unzipSync(readFileSync(file)))).toContain('Büste/scans/scan-1.ply');
    const copy = dirname(await importPackage(file, store));
    expect(readFileSync(join(copy, 'scans', 'scan-1.ply')).equals(scan)).toBe(true);
    expect(readFileSync(join(copy, 'scans', 'empty.json'))).toHaveLength(0);
    expect(readFileSync(join(copy, 'Büste 2.sc')).equals(inner)).toBe(true);
  });

  it('refuses a project no import would take before anything is written, and a package that says so', async () => {
    const { root, out } = setup();
    const design = project(root, 'Halter');
    mkdirSync(join(root, 'Halter', 'scans'));
    // Only its size is 4.1 GB: nothing is written into it.
    const scan = join(root, 'Halter', 'scans', 'scan-1.ply');
    writeFileSync(scan, '');
    truncateSync(scan, 4_100_000_000);
    await expect(exportPackage(design, join(out, 'h.partbuddy'), '0.1.0')).rejects.toThrow(/project package is larger than/);
    expect(readdirSync(out)).toEqual([]);
    const bytes = Buffer.from(zipSync({ ...manifest, 'A/A.sc': strToU8('design') }));
    bytes.writeUInt32LE(4_100_000_000, bytes.lastIndexOf('PK\u0001\u0002') + 24);
    await expect(readPackage(written(bytes))).rejects.toThrow(/project package is larger than/);
  });

  it('writes no more of a file than the package says it holds', async () => {
    const { root, store } = setup();
    const bytes = Buffer.from(zipSync({ ...manifest, 'A/A.sc': new Uint8Array(5000) }));
    bytes.writeUInt32LE(10, bytes.lastIndexOf('PK\u0001\u0002') + 24);
    await expect(importPackage(written(bytes), store)).rejects.toThrow(/damaged/);
    expect(readdirSync(root)).toEqual([]);
  });

  it('leaves nothing behind when an import fails', async () => {
    const { root, out, store } = setup();
    const file = join(out, 'broken.partbuddy');
    writeFileSync(file, zipSync({ ...manifest, 'A/notes.txt': strToU8('x') }));
    await expect(importPackage(file, store)).rejects.toThrow(/no design/);
    expect(readdirSync(root)).toEqual([]);
    expect(existsSync(join(root, 'A'))).toBe(false);
  });
});
