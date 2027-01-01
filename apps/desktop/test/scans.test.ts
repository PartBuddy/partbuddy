import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it } from 'vitest';

import { addScan, changeScan, keepEdited, readScanFile, readScans, removeScan, renameScan, scanFile } from '../src/main/projects/scans';

let folder: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'partbuddy-scans-'));
});
afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

it('keeps a copy of a scan with its name and unit', async () => {
  const source = join(folder, 'Stecker roh.PLY');
  writeFileSync(source, 'ply');
  const scan = await addScan(folder, source);
  expect(scan).toMatchObject({ name: 'Stecker roh', format: 'ply', unit: null });
  expect(changeScan(folder, scan.id, { unit: 'in' })).toEqual([{ ...scan, unit: 'in' }]);
  expect(Buffer.from(await readScanFile(folder, scan.id)).toString()).toBe('ply');
  expect(existsSync(source)).toBe(true);
});

it('takes a scan out and hands its file to the recycle bin', async () => {
  const source = join(folder, 'a.stl');
  writeFileSync(source, 'solid');
  const scan = await addScan(folder, source);
  const gone: string[] = [];
  expect(await removeScan(folder, scan.id, (file) => Promise.resolve(void gone.push(file)))).toEqual([]);
  expect(gone).toEqual([scanFile(folder, scan)]);
  await expect(readScanFile(folder, scan.id)).rejects.toThrow('no such scan');
  // Without a recycle bin the file is set aside, not lost.
  const other = await addScan(folder, source);
  expect(await removeScan(folder, other.id, () => Promise.reject(new Error('Failed to perform delete operation')))).toEqual([]);
  expect(existsSync(scanFile(folder, other))).toBe(false);
  expect(readFileSync(join(folder, 'scans', 'removed', `${other.id}.stl`), 'utf8')).toBe('solid');
});

it('keeps an edited scan beside the file of the scanner and goes back to it', async () => {
  const source = join(folder, 'a.stl');
  writeFileSync(source, 'solid');
  const scan = await addScan(folder, source);
  const read = async () => Buffer.from(await readScanFile(folder, scan.id)).toString();
  expect(await keepEdited(folder, scan.id, Buffer.from('ply'))).toEqual([{ ...scan, edited: true }]);
  expect(await read()).toBe('ply');
  expect(await keepEdited(folder, scan.id, null)).toEqual([scan]);
  expect(await read()).toBe('solid');
});

it('keeps which scans are hidden, beside the list so an older version still reads every entry', async () => {
  const source = join(folder, 'a.ply');
  writeFileSync(source, 'ply');
  const [scan, other] = [await addScan(folder, source), await addScan(folder, source)];
  expect(changeScan(folder, scan.id, { hidden: true })).toEqual([{ ...scan, hidden: true }, other]);
  expect(await keepEdited(folder, scan.id, Buffer.from('ply'))).toEqual([{ ...scan, edited: true, hidden: true }, other]);
  const list = JSON.parse(readFileSync(join(folder, 'scans', 'scans.json'), 'utf8')) as unknown;
  expect(list).toEqual({ schema: 1, scans: [{ ...scan, edited: true }, other], hidden: [scan.id] });
  expect(changeScan(folder, scan.id, { hidden: false })).toEqual([{ ...scan, edited: true }, other]);
});

it('keeps the body a scan goes along with, until the scan is back as it was scanned', async () => {
  const source = join(folder, 'a.ply');
  writeFileSync(source, 'ply');
  const scan = await addScan(folder, source);
  const follows = { faces: [{ name: 'F1:+x', area: 12, centroid: [1, 2, 3] as [number, number, number] }] };
  expect(changeScan(folder, scan.id, { follows })).toEqual([{ ...scan, follows }]);
  expect(await keepEdited(folder, scan.id, Buffer.from('ply'))).toEqual([{ ...scan, edited: true, follows }]);
  // An older PartBuddy drops an entry with a key it does not know.
  expect(JSON.parse(readFileSync(join(folder, 'scans', 'scans.json'), 'utf8'))).toMatchObject({ scans: [{ ...scan, edited: true }], follows: { [scan.id]: follows } });
  expect(await keepEdited(folder, scan.id, null)).toEqual([scan]);
});

it('gives a scan its own name back when what was merged into it is gone', async () => {
  const source = join(folder, 'Seite 1.ply');
  writeFileSync(source, 'ply');
  const scan = await addScan(folder, source);
  renameScan(folder, scan.id, 'Merged scan', 'whole');
  expect(readScans(folder)).toEqual([{ ...scan, name: 'Merged scan', was: 'Seite 1' }]);
  await keepEdited(folder, scan.id, Buffer.from('ply'));
  expect(await keepEdited(folder, scan.id, null)).toEqual([scan]);
  // A name the user gives stays.
  renameScan(folder, scan.id, 'Merged scan', 'whole');
  renameScan(folder, scan.id, 'Controller');
  // It is still the whole: another scan merged into it does not name it anew.
  expect(readScans(folder)).toEqual([{ ...scan, name: 'Controller', was: '' }]);
  renameScan(folder, scan.id, 'Controller', 'part');
  expect(readScans(folder)).toEqual([{ ...scan, name: 'Controller' }]);
  expect(await keepEdited(folder, scan.id, null)).toEqual([{ ...scan, name: 'Controller' }]);
});

it('never asks for the scale of a 3MF, which states its unit', async () => {
  const source = join(folder, 'a.3mf');
  writeFileSync(source, 'zip');
  const scan = await addScan(folder, source);
  expect(scan).toMatchObject({ format: '3mf', control: 'stated' });
  // Brought to a measured size and back again: what the file states holds once more.
  await keepEdited(folder, scan.id, Buffer.from('ply'));
  changeScan(folder, scan.id, { control: { scan: 20, real: 21, scaled: true } });
  expect(await keepEdited(folder, scan.id, null)).toEqual([scan]);
});

it('leaves out entries of a list from elsewhere that name no scan of the project', () => {
  mkdirSync(join(folder, 'scans'));
  writeFileSync(join(folder, 'scans', 'scan-1.ply'), '');
  const entry = { id: 'scan-1', name: 'a', format: 'ply', unit: 'mm' };
  writeFileSync(join(folder, 'scans', 'scans.json'), JSON.stringify({ scans: [entry, { ...entry, id: '../../secret' }, { ...entry, id: 'scan-2' }, 7] }));
  expect(readScans(folder)).toEqual([entry]);
  writeFileSync(join(folder, 'scans', 'scans.json'), 'null');
  expect(readScans(folder)).toEqual([]);
});
