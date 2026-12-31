import { Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';

import { parseScan, type ScanMesh } from './scan';
import { checkScan, halvesOf } from './scanCheck';
import { facetsOf, movedScan } from './scanEdit';
import { ScanSurfaceTree } from './scanSurface';
import { boxOnTable, bracket, scannedFrom, solidMesh } from './testShapes';

const whole = solidMesh(bracket, [20, 11, 10]);
const check = (mesh: ScanMesh) => checkScan(mesh, facetsOf(mesh));

describe('the check of a scan', { timeout: 120_000 }, () => {
  it('finds nothing at a closed part', () => {
    expect(check(whole)).toEqual({ table: false, loose: 0, holes: 0, widest: 0, open: false, walls: null, heavy: false });
  });

  it('counts the crumbs and sees the side that is missing', () => {
    expect(check(scannedFrom(whole, [0.1, 0.15, 0.98], 5)).open).toBe(true);
    expect(check(boxOnTable())).toMatchObject({ loose: 1, table: true });
  });

  it('sees the wall twice where a file holds two scans that do not lie on each other, and takes them apart', () => {
    // As scanner software writes two scans: the points of the one after those of the other.
    const sides = [scannedFrom(whole, [0.1, 0.15, 0.98], 5), movedScan(scannedFrom(whole, [-0.1, 0.1, -0.98], 9), new Matrix4().makeTranslation(0.5, -0.5, 0.2))].map((mesh) => new ScanSurfaceTree(mesh));
    const lines = sides.flatMap((side) => side.sample(120_000, 3).map(({ p, n }) => [...p, ...n].join(' ')));
    const head = ['ply', 'format ascii 1.0', `element vertex ${lines.length}`, ...['x', 'y', 'z', 'nx', 'ny', 'nz'].map((name) => `property float ${name}`), 'end_header'];
    const mesh = parseScan(new TextEncoder().encode([...head, ...lines, ''].join('\n')), 'ply');
    const { walls } = check(mesh);
    expect(walls?.halves).toBe(true);
    expect(walls?.apart).toBeGreaterThan(0.15);
    expect(walls?.apart).toBeLessThan(0.7);
    // Each half is one of the two scans.
    const halves = halvesOf(mesh, facetsOf(mesh))?.map((half) => new ScanSurfaceTree(half).sample(1000, 5)) ?? [];
    const near = (half: number, side: number) => (halves[half] ?? []).filter(({ p }) => (sides[side]?.near(p)?.distance ?? 1) < 0.2).length;
    expect([near(0, 0) + near(1, 1), near(0, 1) + near(1, 0)].some((all) => all > 1850)).toBe(true);
  });
});
