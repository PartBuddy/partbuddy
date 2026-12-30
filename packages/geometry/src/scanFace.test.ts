import { Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';

import type { ScanMesh } from './scan';
import { facetsOf, movedScan } from './scanEdit';
import { betweenFaces, faceAt } from './scanFace';
import { boxOnTable, wavySheet } from './testShapes';

const tilt = new Matrix4().makeRotationX(0.6).multiply(new Matrix4().makeRotationY(0.8)).setPosition(12, 3, -40);
const placed = (p: [number, number, number]) => {
  const e = tilt.elements;
  return [0, 1, 2].map((r) => (e[r] ?? 0) * p[0] + (e[r + 4] ?? 0) * p[1] + (e[r + 8] ?? 0) * p[2] + (e[r + 12] ?? 0)) as [number, number, number];
};
const at = (mesh: ScanMesh, p: [number, number, number]) => {
  const turned = movedScan(mesh, tilt);
  return faceAt(turned, facetsOf(turned), placed(p));
};
const TURN = Math.PI * 2;

describe('faceAt', () => {
  it('measures the sides of a box and the distance between them', () => {
    const box = boxOnTable();
    const [left, right, top] = [at(box, [-20, 0, 15]), at(box, [20, 1, 14]), at(box, [0, 0, 30])];
    if (!left || !right || !top) throw new Error('a face is missing');
    expect([left, right, top].map((face) => face.surface.kind)).toEqual(['plane', 'plane', 'plane']);
    expect(betweenFaces(left, right)).toEqual({ distance: expect.closeTo(40, 1) as number });
    expect(betweenFaces(left, top)).toEqual({ angle: expect.closeTo(90, 0) as number });
    expect(left.spread).toBeLessThan(0.05);
  });

  it('gives the width between leaning walls where they were clicked', () => {
    const wall = (side: number) => wavySheet(60, 60, (u, v) => [side * (20 - v * 3), (u - 0.5) * 40 * side, v * 30], false);
    const [a, b] = [wall(1), wall(-1)];
    const both: ScanMesh = { positions: Float32Array.from([...a.positions, ...b.positions]), index: Uint32Array.from([...a.index, ...Array.from(b.index, (v) => v + a.positions.length / 3)]), colors: null };
    // Ten up: each wall has come in by 1 mm.
    const [first, second] = [at(both, [19, 0, 10]), at(both, [-19, 0, 10])];
    if (!first || !second) throw new Error('a wall is missing');
    expect(betweenFaces(first, second)).toEqual({ distance: expect.closeTo(38, 1) as number, angle: expect.closeTo(2 * ((Math.atan(0.1) * 180) / Math.PI), 0) as number });
  });

  it.each([
    ['a pin', 8, false],
    ['a hole', 3, true],
    ['a wide pin', 40, false],
  ])('measures %s', (_, radius, hollow) => {
    const n = Math.min(300, Math.round((TURN * radius) / 0.4));
    const pin = wavySheet(n, 50, (u, v) => [radius * Math.cos(u * TURN), radius * Math.sin(u * TURN), v * 20], hollow);
    const face = at(pin, [radius * Math.cos(1), radius * Math.sin(1), 9]);
    expect(face?.surface.kind).toBe('cylinder');
    if (face?.surface.kind !== 'cylinder') return;
    expect(face.surface.radius).toBeCloseTo(radius, 1);
    expect(face.hollow).toBe(hollow);
    expect(face.round).toBe(360);
    expect(face.triangles.length).toBeGreaterThan(n * 2 * 45);
  });

  it('measures a ball and a cone', () => {
    const ball = wavySheet(120, 60, (u, v) => [15 * Math.cos(u * TURN) * Math.sin(v * 2 + 0.05), 15 * Math.sin(u * TURN) * Math.sin(v * 2 + 0.05), 15 * Math.cos(v * 2 + 0.05)], true);
    const round = at(ball, [15 * Math.sin(1), 0, 15 * Math.cos(1)]);
    expect(round?.surface).toMatchObject({ kind: 'sphere', radius: expect.closeTo(15, 1) as number });
    expect(round?.hollow).toBe(false);
    const cone = wavySheet(150, 60, (u, v) => [(5 + v * 10) * Math.cos(u * TURN), (5 + v * 10) * Math.sin(u * TURN), v * 20], false);
    const slope = at(cone, [10, 0, 10]);
    expect(slope?.surface.kind).toBe('cone');
    if (slope?.surface.kind === 'cone') expect((slope.surface.half * 180) / Math.PI).toBeCloseTo((Math.atan(0.5) * 180) / Math.PI, 0);
  });

  it('gives the distance of two holes', () => {
    const hole = (x: number) => wavySheet(60, 25, (u, v) => [x + 4 * Math.cos(u * TURN), 4 * Math.sin(u * TURN), v * 10], true);
    const [a, b] = [hole(0), hole(30)];
    const both: ScanMesh = { positions: Float32Array.from([...a.positions, ...b.positions]), index: Uint32Array.from([...a.index, ...Array.from(b.index, (v) => v + a.positions.length / 3)]), colors: null };
    const [first, second] = [at(both, [4, 0, 5]), at(both, [34, 0, 5])];
    if (!first || !second) throw new Error('a hole is missing');
    expect(betweenFaces(first, second)).toEqual({ distance: expect.closeTo(30, 1) as number });
  });
});
