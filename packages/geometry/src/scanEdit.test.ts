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

  /** A box of 40 × 40 × 60 with noise, on a table that holds `share` of the surface, with `below` of it seen under the table; or alone and closed. */
  const scene = (share: number, noise = 0.05, wave = 0, below = 0) => {
    const [positions, index]: [number[], number[]] = [[], []];
    let seed = 7;
    const off = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed / 2147483647 - 0.5) * 2 * noise;
    };
    const sheet = (n: number, m: number, at: (u: number, v: number) => Vec3) => {
      const first = positions.length / 3;
      for (let j = 0; j <= m; j += 1) for (let i = 0; i <= n; i += 1) positions.push(...at(i, j).map((value) => value + off()));
      for (let j = 0; j < m; j += 1)
        for (let i = 0; i < n; i += 1) {
          const q = first + j * (n + 1) + i;
          index.push(q, q + 1, q + n + 2, q, q + n + 2, q + n + 1);
        }
    };
    sheet(40, 40, (u, v) => [u - 20, v - 20, 60]);
    sheet(40, 60, (u, v) => [u - 20, -20, v]);
    sheet(40, 60, (u, v) => [20 - u, 20, v]);
    sheet(40, 60, (u, v) => [20, u - 20, v]);
    sheet(40, 60, (u, v) => [-20, 20 - u, v]);
    if (share === 0) sheet(40, 40, (u, v) => [u - 20, 20 - v, 0]);
    const thing = index.length / 3;
    const surface = (11_200 * share) / (1 - share - below);
    const side = Math.round(Math.sqrt(surface));
    if (share > 0) sheet(side, side, (u, v) => [u - side / 2, v - side / 2, wave * Math.sin(u / 25) * Math.cos(v / 30)]);
    const table = index.length / 3 - thing;
    if (below > 0) sheet(side, Math.max(1, Math.round((surface * below) / share / side)), (u, v) => [u - side / 2, side / 2, -6 - v]);
    const mesh = movedScan({ positions: Float32Array.from(positions), index: Uint32Array.from(index), colors: null }, tilt);
    const taken = findTable(mesh, facetsOf(mesh), 100)?.triangles ?? new Uint32Array();
    return { thing: taken.filter((t) => t < thing).length / thing, table: taken.filter((t) => t >= thing && t < thing + table).length / table };
  };

  it.each([0.12, 0.3, 0.6].flatMap((share) => [[0.05, 0], [0.3, 0], [0.05, 0.2]].flatMap(([noise = 0, wave = 0]) => [0, 0.04, 0.08].map((below) => [share, noise, wave, below] as const))))(
    'finds a table of %f of the surface, noise %f mm, bent by %f mm, with %f seen below it',
    (share, noise, wave, below) => {
      const taken = scene(share, noise, wave, below);
      expect(taken.table).toBeGreaterThan(0.9);
      expect(taken.thing).toBeLessThan(0.03);
    },
  );

  it.each([0.05, 0.3])('does not take the flat underside of a part for a table, noise %f mm', (noise) => {
    expect(scene(0, noise).thing).toBe(0);
  });

  it('takes the table away and leaves the box', () => {
    const facets = facetsOf(scan);
    const table = findTable(scan, facets, 145);
    expect(table).not.toBeNull();
    const rest = withoutTriangles(scan, table?.triangles ?? new Uint32Array());
    const back = movedScan(rest, tilt.clone().invert());
    // Table 19,200 triangles; of the box's 11,600 with the crumb nearly all stay.
    expect(table?.triangles.length).toBeGreaterThan(18_300);
    expect(rest.index.length / 3).toBeGreaterThan(6_900);
    expect(size(back)[2]?.[1]).toBeCloseTo(30, 0);
    expect(findTable({ positions: new Float32Array(), index: new Uint32Array(), colors: null }, { centre: new Float32Array(), normal: new Float32Array(), area: new Float32Array() }, 1)).toBeNull();
  });

  it('finds the crumb', () => {
    const table = findTable(scan, facetsOf(scan), 145);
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

  it('follows a loop that bends in and crosses itself', () => {
    const count = 4000;
    const centre = Float32Array.from({ length: count * 3 }, (_, i) => (i % 3 === 2 ? 0 : Math.sin(i * 12.9898) * 0.99));
    const facets = { centre, normal: new Float32Array(count * 3), area: new Float32Array(count) };
    // A star drawn in one line: its middle is enclosed twice and stays out.
    const star = Array.from({ length: 5 }, (_, i) => [0.9 * Math.sin((i * 4 * Math.PI) / 5), 0.9 * Math.cos((i * 4 * Math.PI) / 5)] as const);
    const crossed = (x: number, y: number) => star.filter(([ax, ay], i) => {
      const [bx, by] = star[(i + 4) % 5] ?? [0, 0];
      return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax;
    }).length % 2 === 1;
    const wanted = Array.from({ length: count }, (_, t) => t).filter((t) => crossed(centre[t * 3] ?? 0, centre[t * 3 + 1] ?? 0));
    const found = [...insideLoop(facets, new Matrix4().elements, star)];
    expect(found).toEqual(wanted);
    expect(found.length).toBeGreaterThan(400);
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
