import { expect, it } from 'vitest';

import type { ScanMesh } from './scan';
import { scanDeviation } from './scanDeviation';
import { freeformAt } from './scanFreeform';
import { random, ScanSurfaceTree } from './scanSurface';
import type { Vec3 } from './scanVec';

type Course = (t: number) => { o: Vec3; x: Vec3; y: Vec3; a: number; b: number };
/** A closed tube as a scanner sees it: ellipses along a course, their corners off by up to `noise` mm. */
function tube(course: Course, noise: number, [rows, columns] = [240, 120]): ScanMesh {
  const next = random(7);
  const positions: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= rows; i += 1) {
    const { o, x, y, a, b } = course(i / rows);
    for (let k = 0; k < columns; k += 1) {
      const angle = (k / columns) * Math.PI * 2;
      const [u, v] = [a * Math.cos(angle) + (next() * 2 - 1) * noise, b * Math.sin(angle) + (next() * 2 - 1) * noise];
      positions.push(o[0] + x[0] * u + y[0] * v, o[1] + x[1] * u + y[1] * v, o[2] + x[2] * u + y[2] * v);
      const [here, beside] = [i * columns + k, i * columns + ((k + 1) % columns)];
      if (i < rows) index.push(here, beside, beside + columns, here, beside + columns, here + columns);
    }
  }
  for (const [ring, flip] of [[0, true], [rows, false]] as const) {
    const middle = positions.length / 3;
    positions.push(...course(ring / rows).o);
    for (let k = 0; k < columns; k += 1) {
      const [here, beside] = [ring * columns + k, ring * columns + ((k + 1) % columns)];
      index.push(middle, ...(flip ? [beside, here] : [here, beside]));
    }
  }
  return { positions: Float32Array.from(positions), index: Uint32Array.from(index), colors: null };
}
/** A grip bent by 70 degrees over 100 mm, thicker and thinner along it. */
const grip: Course = (t) => {
  const bend = (t * 100) / 80;
  return { o: [80 - 80 * Math.cos(bend), 0, 80 * Math.sin(bend)], x: [Math.cos(bend), 0, -Math.sin(bend)], y: [0, 1, 0], a: 10 + 2 * Math.sin(t * 9), b: 7 + 1.5 * Math.cos(t * 6) };
};
const joined = (...meshes: ScanMesh[]): ScanMesh => {
  const index: number[] = [];
  let before = 0;
  for (const mesh of meshes) {
    for (const v of mesh.index) index.push(v + before);
    before += mesh.positions.length / 3;
  }
  return { positions: Float32Array.from(meshes.flatMap(({ positions }) => [...positions])), index: Uint32Array.from(index), colors: null };
};
function followed(mesh: ScanMesh, point: Vec3, options = {}) {
  const tree = new ScanSurfaceTree(mesh);
  const near = tree.near(point);
  if (!near) throw new Error('no surface');
  return freeformAt(tree, near.at, tree.normal(near.triangle), options);
}

it('follows a bent grip from one click to both ends, and its surface lies on the true one', () => {
  const form = followed(tube(grip, 0.05), [30, 8, 55]);
  expect(form?.ends).toEqual(['ends', 'ends']);
  expect(form?.length).toBeGreaterThan(97);
  expect(form?.rings.length).toBeLessThanOrEqual(20);
  expect(form?.off?.usual).toBeLessThan(0.12);
  if (!form) return;
  // Against the grip without the noise: the rings smooth it.
  const truth = scanDeviation(tube(grip, 0), form.mesh);
  expect(truth?.usual).toBeLessThan(0.1);
});

it('takes a stretch of it, and cuts across an axis on wish', () => {
  const form = followed(tube(grip, 0.02), [30, 8, 55], { axis: 2, from: 20, to: 60 });
  expect(form?.ends).toEqual(['cut', 'cut']);
  expect(form?.from).toBeGreaterThanOrEqual(20);
  expect(form?.to).toBeLessThanOrEqual(60);
  for (const { x, y } of form?.rings ?? []) expect([x[2], y[2]]).toEqual([0, 0]);
  expect(followed(tube(grip, 0.02), [30, 8, 55], { from: 30, to: 30.2 })).toBeNull();
});

it('stops where the section jumps or runs into something wider, and says so', () => {
  const straight = (from: number, to: number, radius: number): Course => (t) => ({ o: [0, 0, from + (to - from) * t], x: [1, 0, 0], y: [0, 1, 0], a: radius, b: radius });
  // One surface: a shaft of 5 mm on a head of 12 mm.
  const stepped = tube((t) => ({ ...straight(0, 60, 1)(t), a: t < 0.5 ? 5 : 12, b: t < 0.5 ? 5 : 12 }), 0);
  const up = followed(stepped, [5, 0, 15]);
  expect(up?.ends.toSorted()).toEqual(['ends', 'parts']);
  expect(up?.length).toBeLessThan(31);
  const down = followed(stepped, [12, 0, 45]);
  expect(down?.ends.toSorted()).toEqual(['ends', 'step']);
});

it('says when the scan is open there, and gives nothing where no outline closes', () => {
  const whole = tube(grip, 0);
  // Without a strip of a third of the way round between two places of the course.
  const open = { ...whole, index: whole.index.filter((_, i) => { const t = Math.floor(i / 6); return !(Math.floor(t / 120) > 160 && Math.floor(t / 120) < 200 && t % 120 < 40); }) };
  expect(followed(open, [30, -8, 55])?.ends).toContain('hole');
  const sheet = { ...whole, index: whole.index.filter((_, i) => Math.floor(i / 6) % 120 < 50) };
  expect(followed(sheet, [30, 8, 55])).toBeNull();
});

it('turns its planes evenly to the very end, also at an open rim', () => {
  const whole = tube(grip, 0.04);
  // Without its two caps, the last triangles.
  const form = followed({ ...whole, index: whole.index.slice(0, 240 * 120 * 6) }, [30, 8, 55]);
  const ways = (form?.rings ?? []).map(({ x, y }): Vec3 => [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]);
  const turns = ways.slice(1).map((way, i) => Math.acos(Math.min(1, way.reduce((sum, value, axis) => sum + value * (ways[i]?.[axis] ?? 0), 0))) / Math.hypot(...([0, 1, 2] as const).map((axis) => (form?.rings[i + 1]?.origin[axis] ?? 0) - (form?.rings[i]?.origin[axis] ?? 0))));
  // The course bends by 1/80 a millimetre.
  expect(Math.max(...turns)).toBeLessThan(0.03);
});

it('keeps to its own grip beside another', () => {
  const other = tube((t) => { const at = grip(t); return { ...at, o: [at.o[0], 22, at.o[2]] }; }, 0);
  const form = followed(joined(tube(grip, 0), other), [30, 8, 55]);
  expect(form?.length).toBeGreaterThan(97);
  for (const { origin } of form?.rings ?? []) expect(Math.abs(origin[1])).toBeLessThan(0.5);
});

it('passes over a bore through the form from either side, and leaves its walls out of the measure', () => {
  // A straight oval bar of 80 mm with a bore of 7 mm through its flat sides at 40 mm.
  const bored = (): ScanMesh => {
    const bar = tube((t) => ({ o: [0, 0, 80 * t], x: [1, 0, 0], y: [0, 1, 0], a: 11, b: 6 }), 0.02, [320, 160]);
    const at = (v: number) => [bar.positions[v * 3] ?? 0, bar.positions[v * 3 + 1] ?? 0, bar.positions[v * 3 + 2] ?? 0] as const;
    const index: number[] = [];
    for (let i = 0; i < bar.index.length; i += 3) {
      const corners = [0, 1, 2].map((k) => bar.index[i + k] ?? 0);
      if (!corners.some((v) => Math.hypot(at(v)[0], at(v)[2] - 40) < 3.5)) index.push(...corners);
    }
    // Its wall, a tube across from one side to the other; the rims of the skin are pulled onto it.
    const wall = tube((t) => ({ o: [0, -5.6 + 11.2 * t, 40], x: [1, 0, 0], y: [0, 0, 1], a: 3.7, b: 3.7 }), 0, [20, 60]);
    return joined({ ...bar, index: Uint32Array.from(index) }, { ...wall, index: wall.index.filter((_, i) => i < 20 * 60 * 6) });
  };
  const mesh = bored();
  for (const z of [15, 65]) {
    const form = followed(mesh, [11, 0, z]);
    expect(form?.ends).toEqual(['ends', 'ends']);
    expect(form?.length).toBeGreaterThan(78);
    expect(form?.bridged).toHaveLength(1);
    expect(form?.bridged[0]?.from).toBeLessThan(37);
    expect(form?.bridged[0]?.to).toBeGreaterThan(43);
    // A strip of the wall under the rim still counts.
    expect(form?.off?.usual).toBeLessThan(0.15);
  }
});
