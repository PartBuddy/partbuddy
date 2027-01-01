import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import type { ScanMesh } from './scan';
import { alignByPoints, alignScans, fitOf, moving, ScanSide } from './scanAlign';
import { movedScan } from './scanEdit';
import { alignAll, joinScans, mergeScans } from './scanMerge';
import { ScanSurfaceTree } from './scanSurface';
import { norm, sub, type Vec3 } from './scanVec';
import { block, bracket, solidMesh, pin, plate, scannedFrom, wavySheet, type Shape } from './testShapes';

const POSE = new Matrix4().makeRotationAxis(new Vector3(0.3, -0.8, 0.5).normalize(), 2.1).setPosition(40, -25, 60);
const HOME = POSE.clone().invert();
function halves(shape: Shape, half: Vec3, step?: number) {
  const whole = solidMesh(shape, half, step);
  return { whole, top: new ScanSide(scannedFrom(whole, [0.1, 0.15, 0.98], 5)), under: new ScanSide(movedScan(scannedFrom(whole, [-0.1, 0.1, -0.98], 9), POSE)) };
}
/** How far (mm) a pose brings the second scan from where it belongs, at the worst of its places. */
const astray = (motion: Matrix4, { places }: ScanSide) => Math.max(...places.map(({ p }) => norm(sub(moving(motion).to(p), moving(HOME).to(p)))));
const openEdges = ({ index }: ScanMesh) => {
  const open = new Set<string>();
  index.forEach((a, i) => {
    const b = index[i % 3 === 2 ? i - 2 : i + 1] ?? 0;
    const key = `${Math.min(a, b)} ${Math.max(a, b)}`;
    if (!open.delete(key)) open.add(key);
  });
  return open.size;
};

// Only a guard against a hang: laying several scans in turn took 65 to 96 s in green CI runs and ran past 120 s beside another one.
describe('two scans of one part', { timeout: 300_000 }, () => {
  it('finds the place of the second on the first and joins them without a double wall', () => {
    const { whole, top, under } = halves(bracket, [20, 11, 10]);
    const found = alignScans(top, under);
    expect(found).toHaveLength(1);
    const motion = found[0]?.motion ?? new Matrix4();
    expect(found[0]?.fit.problem).toBeNull();
    expect(astray(motion, under)).toBeLessThan(0.05);

    const { mesh } = mergeScans(top, under, motion);
    if (!mesh) throw new Error('nothing joined');
    const [original, joined] = [new ScanSurfaceTree(whole), new ScanSurfaceTree(mesh)];
    // A second wall would be further off, a hole would leave the original alone; an edge is cut by up to the grid.
    expect(Math.max(...joined.sample(3000, 1).map(({ p }) => original.near(p)?.distance ?? Infinity))).toBeLessThan(0.3);
    expect(Math.max(...original.sample(3000, 2).map(({ p }) => joined.near(p)?.distance ?? Infinity))).toBeLessThan(0.3);
    expect(openEdges(mesh)).toBeLessThan(20);
    const area = (tree: ScanSurfaceTree) => Array.from({ length: tree.index.length / 3 }, (_, t) => tree.corners(t)).reduce((sum, [a, b, c]) => sum + new Vector3(...sub(b, a)).cross(new Vector3(...sub(c, a))).length() / 2, 0);
    expect(area(joined) / area(original)).toBeCloseTo(1, 1);
  });

  it('keeps the place of scans that already lie on each other', () => {
    const { top, under } = halves(bracket, [20, 11, 10]);
    const [only, ...others] = alignScans(top, new ScanSide(movedScan(under.scan, new Matrix4().makeTranslation(0.4, -0.2, 0.3).multiply(HOME))));
    expect(others).toEqual([]);
    expect(only && norm([(only.motion.elements[12]) + 0.4, only.motion.elements[13] - 0.2, only.motion.elements[14] + 0.3])).toBeLessThan(0.05);
  });

  it('lays several scans on each other in turn, leaves out one of another part, and joins the rest', () => {
    const { whole, top, under } = halves(bracket, [20, 11, 10]);
    // The end alone, seen from there, has little in common with the top: the others have to lie first.
    const away = new Matrix4().makeRotationZ(1.3).setPosition(-60, 10, 5);
    const end = new ScanSide(movedScan(scannedFrom(whole, [0.98, 0.1, -0.15], 13), away));
    const [first, second, other] = alignAll([top, under, end, new ScanSide(scannedFrom(solidMesh(pin([0, 0], 5, -5, 5), [7, 7, 7], 1.5), [0.1, 0.2, 0.97], 3))]);
    if (!first || !second) throw new Error('not all laid');
    expect(other).toBeNull();
    expect(astray(first.motion, under)).toBeLessThan(0.05);
    const back = away.clone().invert();
    expect(Math.max(...end.places.map(({ p }) => norm(sub(moving(second.motion).to(p), moving(back).to(p)))))).toBeLessThan(0.05);

    const { mesh } = joinScans([top.scan, movedScan(under.scan, first.motion), movedScan(end.scan, second.motion)]);
    const [original, joined] = [new ScanSurfaceTree(whole), new ScanSurfaceTree(mesh)];
    expect(Math.max(...joined.sample(3000, 1).map(({ p }) => original.near(p)?.distance ?? Infinity))).toBeLessThan(0.55);
    expect(Math.max(...original.sample(3000, 2).map(({ p }) => joined.near(p)?.distance ?? Infinity))).toBeLessThan(0.55);
    expect(openEdges(mesh)).toBeLessThan(20);
  });

  it('draws a wide part as finely as its scan is', () => {
    // 400 × 240 mm in squares of 2 mm, both sides 12 mm apart: some 24 million grid points at a time were the most before.
    const side = (up: 1 | -1) => wavySheet(200, 120, (u, v) => [u * 400, v * 240, up * 6 + 3 * Math.sin(u * 9) * Math.sin(v * 7)], up < 0);
    const { mesh } = joinScans([side(1), side(-1)]);
    const triangles = mesh.index.length / 3;
    expect(triangles).toBeGreaterThan(2 * 2 * 200 * 120 * 0.8);
    expect(triangles).toBeLessThan(2 * 2 * 200 * 120 * 1.3);
    const surface = new ScanSurfaceTree(mesh);
    const off = Array.from({ length: 500 }, (_, i) => [((i * 37) % 97) / 100 + 0.01, ((i * 53) % 89) / 100 + 0.05] as const).map(([u, v]) => surface.near([u * 400, v * 240, 6 + 3 * Math.sin(u * 9) * Math.sin(v * 7)])?.distance ?? Infinity);
    expect(Math.max(...off)).toBeLessThan(0.1);
  });

  it('ends a blade at its edge, where each scan runs on past it', () => {
    // Both sides of a wedge with its edge at x = 10, each drawn on for 1.2 mm.
    const side = (up: 1 | -1) => new ScanSide(wavySheet(40, 60, (u, v) => [up > 0 ? u * 11.2 : 11.2 - u * 11.2, v * 20, up * 0.35 * (10 - (up > 0 ? u * 11.2 : 11.2 - u * 11.2))], false));
    const { mesh } = mergeScans(side(1), side(-1), new Matrix4(), true);
    const far = [...new Set(mesh?.index)].map((v) => mesh?.positions[v * 3] ?? 0);
    // Where the blade is thinner than the grid is wide, it is not drawn.
    expect(Math.max(...far)).toBeGreaterThan(9);
    expect(Math.max(...far)).toBeLessThan(10.4);
  });

  // Only the straight walls of the block are in both scans: along them it stays loose, which is said.
  it.each([['a block', block, [17, 12, 8], 'slides'], ['a flat plate', plate, [22, 14, 7], null]] as [string, Shape, Vec3, string | null][])('gives several places for %s, and three pairs of points say which', (_name, shape, half, problem) => {
    const { top, under } = halves(shape, half, 0.6);
    expect(alignScans(top, under).length).toBeGreaterThan(1);
    // Clicked up to a millimetre beside.
    const corners: Vec3[] = [[half[0] - 2, half[1] - 2, 0], [2 - half[0], half[1] - 2, 0], [half[0] - 2, 2 - half[1], 0]];
    const pairs = corners.map((at, i): [Vec3, Vec3] => [[at[0] + (i - 1) * 0.6, at[1], at[2] + 0.7 * (i % 2)], moving(POSE).to([at[0], at[1] + 0.5, at[2]])]);
    const said = alignByPoints(top, under, pairs);
    expect(said?.fit.problem).toBe(problem);
    expect(said && astray(said.motion, under)).toBeLessThan(0.1);
  });

  it('takes no three points on a line', () => {
    const { top, under } = halves(block, [17, 12, 8]);
    expect(alignByPoints(top, under, [[[0, 0, 0], [0, 0, 0]], [[1, 0, 0], [1, 0, 0]], [[2, 0, 0], [2, 0, 0]]])).toBeNull();
  });

  it('warns instead of joining scans that do not fit, unless told to', () => {
    const { top, under } = halves(bracket, [20, 11, 10]);
    const bent = new ScanSide(movedScan(movedScan(under.scan, HOME), new Matrix4().makeScale(1.06, 1.06, 1.06)));
    const best = alignScans(top, bent)[0]?.motion ?? new Matrix4();
    const refused = mergeScans(top, bent, best);
    expect(refused.fit.problem).not.toBeNull();
    expect(refused.mesh).toBeNull();
    expect(mergeScans(top, bent, best, true).mesh).not.toBeNull();
  });

  it('says when the scans slide on each other, and when they show the same side', () => {
    const round = halves(pin([0, 0], 9, -8, 8), [11, 11, 10]);
    expect(fitOf(round.top, round.under, HOME).problem).toBe('slides');
    const { top, whole } = halves(bracket, [20, 11, 10]);
    expect(fitOf(top, new ScanSide(scannedFrom(whole, [0.1, 0.15, 0.98], 21)), new Matrix4()).problem).toBe('same-side');
  });
});
