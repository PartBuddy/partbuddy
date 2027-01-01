import { describe, expect, it } from 'vitest';

import { parseScan, type ScanMesh } from './scan';
import { writePly } from './scanEdit';
import { surfaceOf } from './scanHull';
import { isPutBack, putBackBoxes, putBackOf, RESTORED } from './scanPutBack';
import { restorations, volumeOf } from './scanRestore';
import { random, ScanSurfaceTree } from './scanSurface';
import type { Vec3 } from './scanVec';

type Shape = (p: Vec3) => number;
const box = (middle: Vec3, half: Vec3): Shape => (p) => {
  const d = p.map((value, k) => Math.abs(value - (middle[k] ?? 0)) - (half[k] ?? 0));
  return Math.hypot(...d.map((value) => Math.max(value, 0))) + Math.min(0, Math.max(...d));
};
const pin = (radius: number, low: number, high: number): Shape => ([x, y, z]) => Math.max(Math.hypot(x, y) - radius, low - z, z - high);
/** What of a shape lies on this side of a rough break through `at`. */
const broken = (shape: Shape, at: Vec3, out: Vec3, side: 1 | -1): Shape => (p) => {
  const beyond = p.reduce((sum, value, k) => sum + (value - (at[k] ?? 0)) * (out[k] ?? 0), 0) / Math.hypot(...out) - 0.4 * Math.sin(p[0] * 0.9) * Math.cos(p[1] * 0.7);
  return Math.max(shape(p), side * beyond);
};
function scanned(shape: Shape, half: Vec3, noise = 0.03): ScanMesh {
  const step = 0.7;
  const origin = half.map((value) => -value - 0.037) as Vec3;
  const counts = half.map((value) => Math.ceil((2 * value) / step) + 1) as Vec3;
  const layer = counts[0] * counts[1];
  const inside = Float32Array.from({ length: layer * counts[2] }, (_, i) => shape([origin[0] + (i % counts[0]) * step, origin[1] + (Math.floor(i / counts[0]) % counts[1]) * step, origin[2] + Math.floor(i / layer) * step]));
  const mesh = surfaceOf({ origin, counts, layer, step, inside }, 0);
  return { ...mesh, positions: mesh.positions.map((value, i) => value + noise * Math.sin(i * 12.9)) };
}
/** The share of the lost surface the piece has within 0.25 mm, the strip along the break left out. */
function back(lost: ScanMesh, rest: ScanMesh, piece: ScanMesh): number {
  const [left, made] = [new ScanSurfaceTree(rest), new ScanSurfaceTree(piece)];
  const places = new ScanSurfaceTree(lost).sample(2000, 1).filter(({ p }) => (left.near(p)?.distance ?? 0) > 0.6);
  return places.filter(({ p }) => (made.near(p)?.distance ?? Infinity) < 0.25).length / places.length;
}

// Some take 10 s, three times that on a loaded runner.
describe('restorations', { timeout: 120_000 }, () => {
  it('puts back the ear of a bracket from its other side', async () => {
    const ears = [box([0, 0, -6], [18, 9, 2]), box([14, 0, 0], [2.5, 9, 8]), box([-14, 0, 0], [2.5, 9, 8])];
    const bracket: Shape = (p) => Math.min(...ears.map((ear) => ear(p)));
    const [at, out]: [Vec3, Vec3] = [[14, 0, 3], [0.2, 0.1, 1]];
    // The cut goes through both ears at that height: only the one is off.
    const rest = scanned((p) => (p[0] > 5 ? broken(bracket, at, out, 1)(p) : bracket(p)), [20, 11, 10]);
    const lost = scanned((p) => (p[0] > 5 ? broken(bracket, at, out, -1)(p) : 5), [20, 11, 10]);
    const [best] = await restorations(rest, at, 0.1);
    expect(best?.source).toEqual({ kind: 'mirror' });
    expect(best?.join.share).toBeGreaterThan(0.95);
    expect(back(lost, rest, best?.piece ?? lost)).toBeGreaterThan(0.95);
    expect((best?.volume ?? 0) / volumeOf(lost)).toBeGreaterThan(0.9);
    expect((best?.volume ?? 0) / volumeOf(lost)).toBeLessThan(1.02);
    // Put back in its place: the whole bracket again, what is new in its own colour and nothing left of the break.
    const complete = best?.complete() ?? lost;
    const [made, original] = [new ScanSurfaceTree(complete), new ScanSurfaceTree(scanned(bracket, [20, 11, 10]))];
    expect(original.sample(2000, 1).filter(({ p }) => (made.near(p)?.distance ?? Infinity) > 0.3)).toEqual([]);
    expect(made.sample(4000, 1).filter(({ p }) => (original.near(p)?.distance ?? Infinity) > 0.5)).toEqual([]);
    expect(complete.colors?.slice(-3)).toEqual(Float32Array.from(RESTORED));
    // It stays told apart once the project was closed: only the ear, from the break up.
    const kept = parseScan(writePly(complete), 'ply');
    expect(putBackOf(kept)?.index.length).toBe(putBackOf(complete)?.index.length);
    expect(isPutBack(kept, 0)).toBe(false);
    const [ear, second] = putBackBoxes(kept);
    expect(second).toBeUndefined();
    expect(ear?.min[0]).toBeGreaterThan(11);
    expect(ear?.min[2]).toBeGreaterThan(0);
    expect(ear?.max[2]).toBeCloseTo(8, 0);
    expect(putBackBoxes(rest)).toEqual([]);
  });

  it('still tells what was put back in the lighter green of older projects', () => {
    const before: ScanMesh = { positions: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]), index: Uint32Array.from([0, 1, 2]), colors: Float32Array.from([0, 1, 2].flatMap(() => [0.05, 0.45, 0.15])) };
    expect(isPutBack(parseScan(writePly(before), 'ply'), 0)).toBe(true);
  });

  it('leaves no splinters on the piece of a noisy scan, and loses nothing of it', async () => {
    const ear = box([14, 0, 10], [2.5, 9, 9]);
    const off: Shape = (p) => (p[2] - 11 + 0.2 * (p[0] - 14)) / 1.02 + 0.3 * Math.sin(p[1] * 0.9);
    const rest: Shape = (p) => Math.min(box([0, 0, 3], [18, 9, 2])(p), box([-14, 0, 10], [2.5, 9, 9])(p), Math.max(ear(p), off(p)));
    const [step, origin, counts]: [number, Vec3, Vec3] = [0.5, [-20.04, -11.04, -0.54], [83, 46, 44]];
    const layer = counts[0] * counts[1];
    const inside = Float32Array.from({ length: layer * counts[2] }, (_, i) => rest([origin[0] + (i % counts[0]) * step, origin[1] + (Math.floor(i / counts[0]) % counts[1]) * step, origin[2] + Math.floor(i / layer) * step]));
    const mesh = surfaceOf({ origin, counts, layer, step, inside }, 0);
    // Without a pattern, so that neighbours fold over: ±0.04 mm on triangles of 0.5 mm.
    const next = random(11);
    const [best] = await restorations({ ...mesh, positions: mesh.positions.map((value) => value + (next() - 0.5) * 0.08) }, [14, 1, 11], 0.2);
    const piece = best?.piece ?? mesh;
    const corners = [...new Set(piece.index)].map((v) => [0, 1, 2].map((k) => piece.positions[v * 3 + k] ?? 0) as Vec3);
    // Before (30.12.2026) 439 corners stood out, by up to 0.9 mm.
    expect(corners.filter((p) => ear(p) > 0.3)).toEqual([]);
    // 5 × 18 mm, from the break at 11 mm up to 19 mm, less the gap for the glue.
    expect((best?.volume ?? 0) / (5 * 18 * (19 - 11 - 0.2))).toBeCloseTo(1, 1);
  });

  it('puts back the rim of a round knob, and nothing where nothing broke off', async () => {
    const knob: Shape = (p) => Math.min(pin(12, 1, 8)(p), pin(6, -8, 2)(p));
    const [at, out]: [Vec3, Vec3] = [[8, 1, 5], [1, 0.2, 0.3]];
    const rest = scanned(broken(knob, at, out, 1), [14, 14, 10]);
    const lost = scanned(broken(knob, at, out, -1), [14, 14, 10]);
    const [best] = await restorations(rest, at, 0.1);
    expect(best?.source).toEqual({ kind: 'turn', count: null });
    expect(back(lost, rest, best?.piece ?? lost)).toBeGreaterThan(0.95);
    expect(await restorations(rest, [-6, 0, -4], 0.1)).toEqual([]);
  });
});
