import { describe, expect, it } from 'vitest';

import { parseScan, type ScanMesh } from './scan';
import { writePly } from './scanEdit';
import { filledHoles, holesOf } from './scanHoles';
import { isPutBack, putBackBoxes, RESTORED } from './scanPutBack';
import { ScanSurfaceTree } from './scanSurface';
import { norm, sub, type Vec3 } from './scanVec';
import { block, solidMesh } from './testShapes';

const without = (mesh: ScanMesh, at: Vec3, radius: number): ScanMesh => {
  const tree = new ScanSurfaceTree(mesh);
  return { ...mesh, index: tree.index.filter((_, i) => norm(sub(tree.middle(Math.floor(i / 3)), at)) > radius) };
};
const ball = solidMesh((p) => Math.hypot(...p) - 15, [17, 17, 17]);

describe('holes of a scan', () => {
  it('are found with their width, a side that was not scanned apart from them', () => {
    expect(holesOf(ball)).toEqual({ holes: [], open: 0 });
    const { holes, open } = holesOf(without(without(ball, [0, 0, 15], 4), [15, 0, 0], 2));
    expect(open).toBe(0);
    expect(holes).toHaveLength(2);
    expect(holes[0]?.width).toBeCloseTo(8, 0);
    const half = { ...ball, index: ball.index.filter((_, i) => [0, 1, 2].every((k) => (ball.positions[(ball.index[Math.floor(i / 3) * 3 + k] ?? 0) * 3 + 2] ?? 0) > 0)) };
    expect(holesOf(half).open).toBe(1);
  });

  it('are filled as the surface round them bends, marked as not scanned', () => {
    const open = without(ball, [0, 0, 15], 6);
    const filled = filledHoles(open, holesOf(open).holes);
    expect(holesOf(filled)).toEqual({ holes: [], open: 0 });
    // Flat, the middle would lie 1.2 mm too deep.
    const patch = [...filled.positions.slice(open.positions.length)];
    const off = Array.from({ length: patch.length / 3 }, (_, v) => Math.abs(Math.hypot(patch[v * 3] ?? 0, patch[v * 3 + 1] ?? 0, patch[v * 3 + 2] ?? 0) - 15));
    expect(Math.max(...off)).toBeLessThan(0.2);
    const tree = new ScanSurfaceTree(filled);
    const marked = Array.from({ length: filled.index.length / 3 }, (_, t) => t).filter((t) => isPutBack({ ...filled, index: tree.index }, t));
    expect(marked.length).toBeGreaterThan(200);
    // The patch faces out as the ball does.
    expect(marked.filter((t) => tree.normal(t)[2] > 0.5).length).toBeGreaterThan(marked.length * 0.995);
  });

  it('count as many places put back as holes were filled, the smallest too, also read from the project again', () => {
    // A large one, and two of a few triangles that lie together.
    const open = without(without(without(ball, [0, 0, 15], 6), [15, 0, 0], 0.9), [0, -15, 0], 0.9);
    const { holes } = holesOf(open);
    expect(holes).toHaveLength(3);
    const filled = filledHoles(open, holes);
    expect(putBackBoxes(filled)).toHaveLength(3);
    expect(putBackBoxes(parseScan(writePly(filled), 'ply'))).toHaveLength(3);
    // Filled up to 0.3.19, in the lighter green of then.
    const before = filled.colors?.map((value, i) => (i < open.positions.length ? value : ([0.05, 0.45, 0.15][i % 3] ?? 0))) ?? null;
    expect(putBackBoxes({ ...filled, colors: before })).toHaveLength(3);
    // A photographed green part has that colour here and there by chance.
    const near = RESTORED.flatMap((value) => value + 0.01);
    const colors = Float32Array.from(ball.positions, (_, i) => (Math.floor(i / 3) % 50 === 0 ? RESTORED : near)[i % 3] ?? 0);
    expect(putBackBoxes({ ...ball, colors })).toEqual([]);
  });

  it('go on without a kink where the surface round them is no simple bend', () => {
    const ring = solidMesh((p) => Math.hypot(Math.hypot(p[0], p[1]) - 12, p[2]) - 5, [19, 19, 7]);
    const open = without(ring, [17, 0, 0], 4.5);
    const filled = filledHoles(open, holesOf(open).holes);
    const patch = [...filled.positions.slice(open.positions.length)];
    const off = Array.from({ length: patch.length / 3 }, (_, v) => Math.abs(Math.hypot(Math.hypot(patch[v * 3] ?? 0, patch[v * 3 + 1] ?? 0) - 12, patch[v * 3 + 2] ?? 0) - 5));
    // Only held by its rim, the patch cut 1.3 mm into the ring.
    expect(Math.max(...off)).toBeLessThan(0.8);
  });

  it('on a flat face and over an edge stay closed and near the part', () => {
    const mesh = solidMesh(block, [17, 12, 8]);
    const whole = new ScanSurfaceTree(mesh);
    for (const [at, most] of [[[0, 0, 6], 0.05], [[15, 0, 6], 2]] as [Vec3, number][]) {
      const open = without(mesh, at, 3);
      const filled = filledHoles(open, holesOf(open).holes);
      expect(holesOf(filled).holes).toHaveLength(0);
      const patch = filled.positions.slice(open.positions.length);
      for (let v = 0; v < patch.length; v += 3) expect(whole.near([patch[v] ?? 0, patch[v + 1] ?? 0, patch[v + 2] ?? 0])?.distance).toBeLessThan(most);
    }
  });
});
