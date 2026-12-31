import { Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';

import { parseScan, type ScanMesh } from './scan';
import { facetsOf, findTable, insideLoop, loosePieces, movedScan, planeAt, standing, tableAndRests, withoutTriangles, writePly } from './scanEdit';
import type { Vec3 } from './scanVec';
import { boxOnTable } from './testShapes';

const size = (mesh: ScanMesh) =>
  [0, 1, 2].map((axis) => {
    const values = Array.from(mesh.index, (v) => mesh.positions[v * 3 + axis] ?? 0);
    return [values.reduce((a, b) => Math.min(a, b)), values.reduce((a, b) => Math.max(a, b))];
  });

describe('cleaning a scan', () => {
  // Tilted, as scanners write them: nothing may rest on the axes.
  const tilt = new Matrix4().makeRotationX(0.7).multiply(new Matrix4().makeRotationY(-0.4)).setPosition(5, -30, 12);
  const scan = movedScan(boxOnTable(), tilt);

  it('takes a turntable away whose clamps and rim were scanned from below too, and leaves two things standing on it', () => {
    const [positions, index]: [number[], number[]] = [[], []];
    // The sides of a cube hang together at its edges.
    const known = new Map<string, number>();
    const corner = (p: number[]) => {
      const key = p.map((value) => value.toFixed(3)).join();
      const at = known.get(key) ?? positions.push(...p) / 3 - 1;
      known.set(key, at);
      return at;
    };
    const sheet = (at: Vec3, u: Vec3, v: Vec3) => {
      const corners: number[] = [];
      for (let j = 0; j <= 40; j += 1) for (let i = 0; i <= 40; i += 1) corners.push(corner(at.map((value, k) => value + ((u[k] ?? 0) * i + (v[k] ?? 0) * j) / 40)));
      for (let j = 0; j < 40; j += 1)
        for (let i = 0; i < 40; i += 1) {
          const a = j * 41 + i;
          index.push(...[a, a + 1, a + 42, a, a + 42, a + 41].map((k) => corners[k] ?? 0));
        }
    };
    const cube = ([x, y]: [number, number], size: number) => {
      sheet([x, y, size + 3], [size, 0, 0], [0, size, 0]);
      sheet([x, y, 3], [size, 0, 0], [0, 0, size]);
      sheet([x + size, y + size, 3], [-size, 0, 0], [0, 0, size]);
      sheet([x + size, y, 3], [0, size, 0], [0, 0, size]);
      sheet([x, y + size, 3], [0, -size, 0], [0, 0, size]);
    };
    cube([-30, -30], 60);
    cube([45, 0], 16);
    const things = index.length / 3;
    sheet([-100, -100, 0], [200, 0, 0], [0, 200, 0]);
    // The rim seen from below, a twentieth of all, and clamps larger than any splinter.
    for (const y of [-100, 88]) sheet([-100, y, -14], [0, 12, 0], [200, 0, 0]);
    for (const x of [-101, 101]) sheet([x, -10, -10], [0, 20, 0], [0, 0, 70]);
    const mesh = movedScan({ positions: Float32Array.from(positions), index: Uint32Array.from(index), colors: null }, tilt);
    const taken = tableAndRests(mesh, facetsOf(mesh), 300);
    expect(taken && [...taken].sort((a, b) => a - b)).toEqual(Array.from({ length: index.length / 3 - things }, (_, i) => things + i));
  });

  it('takes the table away and leaves the box', () => {
    const facets = facetsOf(scan);
    const table = findTable(facets, 145);
    expect(table).not.toBeNull();
    const rest = withoutTriangles(scan, table?.triangles ?? new Uint32Array());
    const back = movedScan(rest, tilt.clone().invert());
    // Table 19,200 triangles; of the box's 11,600 with the crumb nearly all stay.
    expect(table?.triangles.length).toBeGreaterThan(18_300);
    expect(rest.index.length / 3).toBeGreaterThan(6_900);
    expect(size(back)[2]?.[1]).toBeCloseTo(30, 0);
    expect(findTable({ centre: new Float32Array(), normal: new Float32Array(), area: new Float32Array() }, 1)).toBeNull();
  });

  it('finds the crumb', () => {
    const table = findTable(facetsOf(scan), 145);
    const rest = withoutTriangles(scan, table?.triangles ?? new Uint32Array());
    const box = { ...rest, index: rest.index };
    const { triangles, pieces } = loosePieces(box, facetsOf(box));
    expect(pieces).toBeGreaterThanOrEqual(1);
    expect(triangles.length).toBeGreaterThanOrEqual(18);
    expect(triangles.length).toBeLessThan(700);
  });

  it('takes what a loop on screen encloses', () => {
    const flat = boxOnTable();
    // Looked at from above, 100 mm across the view.
    const view = new Matrix4().makeOrthographic(-50, 50, 50, -50, -100, 100);
    const inside = insideLoop(facetsOf(flat), view.elements, [[0.5, -0.1], [0.7, -0.1], [0.7, 0.1], [0.5, 0.1]]);
    expect(size(withoutTriangles({ ...flat, index: flat.index.filter((_, i) => inside.includes(Math.floor(i / 3))) }, new Uint32Array()))[0]?.[0]).toBeGreaterThan(24);
  });
});

describe('standing a scan up', () => {
  it('measures a face and lays it on the bed, the front to the front', () => {
    const turned = movedScan(boxOnTable(), new Matrix4().makeRotationX(2.2).multiply(new Matrix4().makeRotationZ(0.5)));
    const spot = (p: [number, number, number]) => {
      const m = new Matrix4().makeRotationX(2.2).multiply(new Matrix4().makeRotationZ(0.5));
      const [x, y, z] = p;
      const e = m.elements;
      return [0, 1, 2].map((r) => (e[r] ?? 0) * x + (e[r + 4] ?? 0) * y + (e[r + 8] ?? 0) * z) as [number, number, number];
    };
    const top = planeAt(facetsOf(turned), spot([3, 2, 30]));
    expect(top?.spread).toBeLessThan(0.05);
    // The whole face of 40 × 20 squares and none of the walls'.
    expect(top?.triangles.length).toBeGreaterThan(1500);
    expect(top?.triangles.length).toBeLessThan(1620);
    const down = standing(turned, top ?? { origin: [0, 0, 0], normal: [0, 0, 1] }, 'down');
    const lying = movedScan(turned, down ?? new Matrix4());
    const [, , z] = size(lying);
    expect(z?.[0]).toBeCloseTo(0, 5);
    expect(z?.[1]).toBeCloseTo(30, 0);
    const at = spot([0, 10, 15]);
    const e = (down ?? new Matrix4()).elements;
    const side = [0, 1, 2].map((r) => (e[r] ?? 0) * at[0] + (e[r + 4] ?? 0) * at[1] + (e[r + 8] ?? 0) * at[2] + (e[r + 12] ?? 0)) as [number, number, number];
    const front = planeAt(facetsOf(lying), side);
    const turn = standing(lying, front ?? { origin: [0, 0, 0], normal: [0, 0, 1] }, 'front');
    const placed = planeAt(facetsOf(movedScan(lying, turn ?? new Matrix4())), [0, -10, 15]);
    expect(placed?.normal[1]).toBeCloseTo(-1, 3);
    // A face that looks up is no front.
    expect(standing(lying, { origin: [0, 0, 0], normal: [0, 0, 1] }, 'front')).toBeNull();
  });
});

it('writes what it reads', () => {
  const mesh: ScanMesh = { positions: Float32Array.from([9, 9, 9, 0, 0, 0, 1, 0, 0, 0, 1.5, 0]), index: Uint32Array.from([1, 2, 3]), colors: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 0.2158605, 0, 0, 0, 1]) };
  const back = parseScan(writePly(mesh), 'ply');
  expect([...back.positions]).toEqual([0, 0, 0, 1, 0, 0, 0, 1.5, 0]);
  expect([...back.index]).toEqual([0, 1, 2]);
  expect(back.colors?.[4]).toBeCloseTo(0.2158605, 2);
});
