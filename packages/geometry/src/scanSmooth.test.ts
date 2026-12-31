import { Matrix4, PerspectiveCamera } from 'three';
import { expect, it } from 'vitest';

import type { ScanMesh } from './scan';
import { beforeEdit, facetsOf, movedScan, takenBack } from './scanEdit';
import { seenInside, smoothAll, smoothPlace, trianglesRound } from './scanSmooth';
import { type Vec3 } from './scanVec';
import { solidMesh, wavySheet } from './testShapes';

/** 30 × 24 mm in squares of 0.25 mm with a scanner's noise of ±0.04 mm. */
const sheet = (at: (s: number, y: number) => Vec3) => wavySheet(120, 96, (u, v) => at(u * 30 - 15, v * 24 - 12), false);
const bump = (d: number) => (d < 2.5 ? 0.3 * Math.cos((d / 5) * Math.PI) : 0);
/** Bent by 90° along y, the edge at x 0 and z 0; between its ends a burr of half a millimetre where asked. */
const bent = (burr: boolean) =>
  sheet((s, y) => {
    const out = burr && Math.abs(y) < 2 ? Math.max(0, 0.5 - Math.abs(s)) : 0;
    return s < 0 ? [s + out * 0.7, y, out] : [out, y, out * 0.7 - s];
  });
/** The furthest the corners of these triangles lie from a surface. */
function off(mesh: ScanMesh, triangles: Iterable<number>, from: (p: Vec3) => number): number {
  let most = 0;
  for (const t of triangles)
    for (const k of [0, 1, 2]) {
      const v = (mesh.index[t * 3 + k] ?? 0) * 3;
      most = Math.max(most, Math.abs(from([mesh.positions[v] ?? 0, mesh.positions[v + 1] ?? 0, mesh.positions[v + 2] ?? 0])));
    }
  return most;
}
const edge = (p: Vec3) => Math.max(p[0], p[2]);

it.each([
  ['the bump of a marker on a flat face', sheet((x, y) => [x, y, bump(Math.hypot(x, y))]), (p: Vec3) => p[2], [0, 0, 0.3] as Vec3],
  ['one with a sharp rim', sheet((x, y) => [x, y, Math.hypot(x, y) < 3 ? 0.15 : 0]), (p: Vec3) => p[2], [0, 0, 0.15] as Vec3],
  ['one on a round face', sheet((s, y) => { const r = 12 + bump(Math.hypot(s, y)); return [r * Math.sin(s / 12), y, r * Math.cos(s / 12)]; }), (p: Vec3) => Math.hypot(p[0], p[2]) - 12, [0, 0, 12.3] as Vec3],
  ['a burr on an edge, which stays sharp', bent(true), edge, [0.2, 0, 0.2] as Vec3],
])('takes off %s', (_, scan, surface, click) => {
  const facets = facetsOf(scan);
  const place = trianglesRound(scan, facets, click, 4);
  expect(off(scan, place, surface)).toBeGreaterThan(0.17);
  const made = smoothPlace(scan, facets, place, 4);
  if (!made) throw new Error('nothing smoothed');
  // What is left is the noise at the rim of the place, where the rest of the scan goes on.
  expect(off(made.mesh, place, surface)).toBeLessThan(0.065);
  expect(made.most).toBeLessThan(0.9);
  // Nothing outside of the place moved.
  const inside = new Set([...place].flatMap((t) => [0, 1, 2].map((k) => scan.index[t * 3 + k])));
  expect(made.mesh.positions.every((value, i) => inside.has(Math.floor(i / 3)) || value === scan.positions[i])).toBe(true);
});

it('keeps only the corners it moved to take one place after the other back, and the scan where all moved', () => {
  let scan = sheet((x, y) => [x, y, bump(Math.hypot(x - 6, y)) + bump(Math.hypot(x + 6, y))]);
  const start = scan;
  const steps = [[6, 0, 0.3], [-6, 0, 0.3], [6, 1, 0.2]].map((click) => {
    const facets = facetsOf(scan);
    const made = smoothPlace(scan, facets, trianglesRound(scan, facets, click as Vec3, 3), 3);
    if (!made) throw new Error('nothing smoothed');
    const before = beforeEdit(scan, made.mesh);
    if ('mesh' in before) throw new Error('kept the whole scan');
    expect(before.corners.length).toBeLessThan(scan.positions.length / 3 / 10);
    scan = made.mesh;
    return before;
  });
  expect(scan.positions).not.toEqual(start.positions);
  for (const before of steps.reverse()) scan = takenBack(scan, before);
  expect(scan.positions).toEqual(start.positions);
  const turned = movedScan(start, new Matrix4().makeRotationX(1));
  expect(takenBack(turned, beforeEdit(start, turned))).toBe(start);
});

it('leaves an edge where it is', () => {
  const scan = bent(false);
  const facets = facetsOf(scan);
  const place = trianglesRound(scan, facets, [0, 0, 0], 4);
  const made = smoothPlace(scan, facets, place, 4);
  expect(off(made?.mesh ?? scan, place, edge)).toBeLessThan(0.06);
});

/** How far the corners stray from the bent sheet. */
const spread = (mesh: ScanMesh) => {
  let sum = 0;
  for (let v = 0; v < mesh.positions.length; v += 3) sum += edge([mesh.positions[v] ?? 0, mesh.positions[v + 1] ?? 0, mesh.positions[v + 2] ?? 0]) ** 2;
  return Math.sqrt((sum * 3) / mesh.positions.length);
};

it('takes the noise off a whole scan, not its edges, and says how far it went', () => {
  const scan = bent(false);
  const made = smoothAll(scan, facetsOf(scan));
  expect(spread(made.mesh)).toBeLessThan(spread(scan) / 2);
  expect(off(made.mesh, facetsOf(scan).area.keys(), edge)).toBeLessThan(0.05);
  const moved = Math.max(...Array.from({ length: scan.positions.length / 3 }, (_, v) => Math.hypot(...[0, 1, 2].map((k) => (made.mesh.positions[v * 3 + k] ?? 0) - (scan.positions[v * 3 + k] ?? 0)))));
  expect(made.most).toBeCloseTo(moved, 4);
  expect(made.most).toBeLessThanOrEqual(0.1);
});

it('takes it off where the noise is so strong that single triangles face anywhere', () => {
  const calm = bent(false);
  let seed = 7;
  const scan = { ...calm, positions: calm.positions.map((value) => value + ((seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647 - 0.5) * 0.24) };
  const made = smoothAll(scan, facetsOf(scan));
  expect(spread(made.mesh)).toBeLessThan(spread(scan) / 2);
  expect(made.most).toBeLessThanOrEqual(0.1);
});

it('takes from a loop over the view only what is seen', () => {
  const ball = solidMesh((p) => Math.hypot(...p) - 8, [9, 9, 9], 0.7);
  const camera = new PerspectiveCamera(40, 1, 1, 200);
  camera.position.set(0, 0, 60);
  camera.updateMatrixWorld();
  const view = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).toArray();
  const facets = facetsOf(ball);
  const seen = seenInside(ball, facets, view, [[-0.1, -0.1], [0.1, -0.1], [0.1, 0.1], [-0.1, 0.1]]);
  expect(seen.length).toBeGreaterThan(20);
  expect([...seen].every((t) => (facets.centre[t * 3 + 2] ?? 0) > 0)).toBe(true);
});
