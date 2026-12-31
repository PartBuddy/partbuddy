import { expect, it } from 'vitest';

import { crossingCorners } from './meshCrossings';
import type { ScanMesh } from './scan';
import { facetsOf, loosePieces } from './scanEdit';
import { holesOf } from './scanHoles';
import { isPutBack } from './scanPutBack';
import { scanShell } from './scanShell';
import { ScanSurfaceTree } from './scanSurface';
import { solidMesh, wavySheet } from './testShapes';

/** A sheet over 40 × 30 mm, looking up, with a scanner's noise. */
const sheet = (height: (x: number) => number) => wavySheet(80, 60, (u, v) => [u * 40 - 20, v * 30 - 15, height(u * 40 - 20)], false);
function sound(mesh: ScanMesh) {
  const { holes, open } = holesOf(mesh);
  expect([holes.length, open, crossingCorners(mesh).size, loosePieces(mesh, facetsOf(mesh)).pieces]).toEqual([0, 0, 0, 0]);
}
/** The furthest a corner of the scan lies from the surface of the wall, those at its rim aside: the grid rounds that off. */
const off = (scan: ScanMesh, mesh: ScanMesh) => {
  const wall = new ScanSurfaceTree(mesh, true);
  const within = (v: number) => Math.abs(scan.positions[v * 3] ?? 0) < 19 && Math.abs(scan.positions[v * 3 + 1] ?? 0) < 14;
  return Math.max(...Array.from({ length: scan.positions.length / 3 }, (_, v) => v).filter(within).map((v) => wall.near([scan.positions[v * 3] ?? 0, scan.positions[v * 3 + 1] ?? 0, scan.positions[v * 3 + 2] ?? 0])?.distance ?? Infinity));
};
const box = (mesh: ScanMesh, k: number) => {
  const all = mesh.positions.filter((_, i) => i % 3 === k);
  return [all.reduce((a, b) => Math.min(a, b)), all.reduce((a, b) => Math.max(a, b))] as const;
};

it('gives a flat sheet the thickness asked for, on the side asked for', () => {
  const scan = sheet(() => 0);
  const behind = scanShell(scan, { thickness: 2, side: 'in' });
  const before = scanShell(scan, { thickness: 2, side: 'out' });
  if (!behind || !before) throw new Error('no wall');
  for (const { mesh, least } of [behind, before]) {
    sound(mesh);
    expect(least.thickness).toBeGreaterThan(1.85);
    expect(least.thickness).toBeLessThan(2.05);
    expect(off(scan, mesh)).toBeLessThan(0.06);
    // No wider than the scan.
    expect(box(mesh, 0)[1]).toBeCloseTo(20, 0);
  }
  expect(box(behind.mesh, 2)[0]).toBeCloseTo(-2, 0);
  expect(box(before.mesh, 2)[1]).toBeCloseTo(2, 0);
  // The back and the sides are named as not scanned, the front is not.
  const put = Array.from({ length: behind.mesh.index.length / 3 }, (_, t) => isPutBack(behind.mesh, t)).filter(Boolean).length / (behind.mesh.index.length / 3);
  expect(put).toBeGreaterThan(0.45);
  expect(put).toBeLessThan(0.65);
});

it('does not run through itself in folds tighter than the wall is thick', () => {
  // Waves with a radius of about 1.3 mm at their crests, a wall of 3 mm.
  const scan = sheet((x) => 2 * Math.sin(x * 0.6));
  for (const side of ['in', 'out'] as const) {
    const made = scanShell(scan, { thickness: 3, side });
    if (!made) throw new Error('no wall');
    sound(made.mesh);
    expect(off(scan, made.mesh)).toBeLessThan(0.1);
    expect(made.least.thickness).toBeGreaterThan(2.6);
  }
});

it('names the place where the wall has no room', () => {
  // A step down of 6 mm that turns back under itself is as near as 1 mm behind the upper sheet.
  const at = (u: number): [number, number] => (u < 0.4 ? [u * 50, 0] : u < 0.6 ? [20 + 2 * Math.sin((u - 0.4) * 5 * Math.PI), -1 + Math.cos((u - 0.4) * 5 * Math.PI)] : [20 - (u - 0.6) * 50, -2]);
  const scan = wavySheet(120, 30, (u, v) => [at(u)[0], v * 15, at(u)[1]], false);
  const made = (['in', 'out'] as const).map((side) => scanShell(scan, { thickness: 3, side })?.least.thickness ?? 0).sort((a, b) => a - b);
  // Between the two leaves there are 2 mm; outside of them all 3.
  expect(made[0]).toBeLessThan(2.1);
  expect(made[1]).toBeGreaterThan(2.7);
});

it('leaves a scan without a rim alone', () => {
  expect(scanShell(solidMesh((p) => Math.hypot(...p) - 5, [6, 6, 6], 0.8), { thickness: 2, side: 'in' })).toBeNull();
});

it('ends straight below the rim, however noisy that is', () => {
  const made = scanShell(sheet(() => 0), { thickness: 4, side: 'in' });
  if (!made) throw new Error('no wall');
  const side: number[] = [];
  const { positions } = made.mesh;
  // The side at x 20, low down but above its lower edge.
  for (let v = 0; v < positions.length; v += 3) if ((positions[v] ?? 0) > 18 && Math.abs(positions[v + 1] ?? 0) < 13 && (positions[v + 2] ?? 0) < -2 && (positions[v + 2] ?? 0) > -3.4) side.push(positions[v] ?? 0);
  expect(side.length).toBeGreaterThan(100);
  expect(Math.max(...side) - Math.min(...side)).toBeLessThan(0.3);
});
