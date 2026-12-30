import { describe, expect, it } from 'vitest';

import type { ScanOutline } from './scanSection';
import { arcCircle, curvePoints, sketchOf } from './scanSketch';

type Point = [number, number];
/** Places every 0.2 mm along a way of corners, a little noisy; `cut` drops those inside a circle: an unscanned spot. */
function scanned(way: Point[], cut?: { at: Point; radius: number }): ScanOutline[] {
  const points: Point[] = [];
  way.slice(1).forEach((to, i) => {
    const from = way[i] ?? to;
    const steps = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.2));
    for (let k = 0; k < steps; k += 1) points.push([from[0] + ((to[0] - from[0]) * k) / steps + 0.03 * Math.sin(points.length * 1.7), from[1] + ((to[1] - from[1]) * k) / steps + 0.03 * Math.cos(points.length * 2.3)]);
  });
  const outline = (part: Point[], closed: boolean) => ({ points: closed && part[0] ? [...part, part[0]] : part, closed, length: part.length * 0.2 });
  if (!cut) return [outline(points, true)];
  const pieces: Point[][] = [[]];
  for (const p of points) {
    if (Math.hypot(p[0] - cut.at[0], p[1] - cut.at[1]) > cut.radius) pieces.at(-1)?.push(p);
    else if (pieces.at(-1)?.length) pieces.push([]);
  }
  return pieces.filter((piece) => piece.length > 1).map((piece) => outline(piece, false));
}
const ring = (centre: Point, radius: number, from = 0, to = 360): Point[] =>
  Array.from({ length: 73 }, (_, i) => [centre[0] + radius * Math.cos(((from + ((to - from) * i) / 72) * Math.PI) / 180), centre[1] + radius * Math.sin(((from + ((to - from) * i) / 72) * Math.PI) / 180)]);
const plate: Point[] = [[5, 0], [40, 0], [40, 20], [5, 20], ...ring([5, 15], 5, 90, 180), [0, 5], ...ring([5, 5], 5, 180, 270)];

describe('sketchOf', () => {
  it('finds the lines, the rounded corners and the hole of a noisy plate', () => {
    const { loops, usual } = sketchOf([...scanned(plate), ...scanned(ring([20, 10], 4))]);
    expect(loops).toHaveLength(2);
    const [outside, hole] = loops;
    expect(outside?.curves.map((curve) => curve.kind).sort()).toEqual(['arc', 'arc', 'line', 'line', 'line', 'line']);
    for (const curve of outside?.curves ?? []) if (curve.kind === 'arc') expect(arcCircle(curve)?.radius).toBeCloseTo(5, 0);
    expect(hole?.curves).toHaveLength(1);
    const [circle] = hole?.curves ?? [];
    expect(circle?.kind === 'circle' && circle.radius).toBeCloseTo(4, 1);
    expect(usual).toBeLessThan(0.06);
  });

  it('closes every loop: each curve begins where the last one ended', () => {
    const [loop] = sketchOf(scanned(plate, { at: [40, 20], radius: 3 })).loops;
    const ends = (loop?.curves ?? []).flatMap((curve) => (curve.kind === 'circle' ? [] : [curve]));
    for (const [i, curve] of ends.entries()) expect(curve.from).toEqual(ends.at(i - 1)?.to);
  });

  it('runs both walls on to the corner that was not scanned, and says so', () => {
    const [loop] = sketchOf(scanned(plate, { at: [40, 20], radius: 3 })).loops;
    expect(loop?.gaps).toHaveLength(1);
    expect(loop?.gaps[0]?.length).toBeCloseTo(Math.hypot(3, 3), 0);
    expect(loop?.curves).toHaveLength(6);
    const corner = loop?.curves.flatMap((curve) => (curve.kind === 'circle' ? [] : [curve.to])).find(([x, y]) => x > 35 && y > 15);
    expect(corner?.[0]).toBeCloseTo(40, 1);
    expect(corner?.[1]).toBeCloseTo(20, 1);
  });

  it('does not run a short arc on into the open', () => {
    // An angle whose back was not scanned: of its left end only a rounded edge.
    const way: Point[] = [...ring([3, 21], 3, 180, 270), [20, 18], [20, 0], [24, 0], [24, 24]];
    const [open] = scanned(way);
    const [loop] = sketchOf(open ? [{ ...open, points: open.points.slice(0, -1), closed: false }] : []).loops;
    const all = (loop?.curves ?? []).flatMap((curve) => curvePoints(curve, 12));
    expect(Math.max(...all.map(([, y]) => y))).toBeLessThan(25);
    expect(loop?.curves.some((curve) => curve.guess)).toBe(true);
  });

  it('closes the open foot of a wall with a line', () => {
    const [loop] = sketchOf(scanned([[0, 0], [0, 30], [20, 30], [20, 0]].map(([x = 0, y = 0]): Point => [x, y])).map((outline) => ({ ...outline, points: outline.points.slice(0, -1), closed: false }))).loops;
    expect(loop?.curves.map((curve) => curve.kind)).toEqual(['line', 'line', 'line', 'line']);
    expect(loop?.gaps[0]?.length).toBeCloseTo(20, 0);
  });

  it('keeps an arc over a small gap, and does not round a wide one off', () => {
    const [hole] = sketchOf(scanned(ring([0, 0], 10), { at: [10, 0], radius: 2 })).loops;
    expect(hole?.curves.map((curve) => curve.kind)).toEqual(['circle']);
    expect(hole?.gaps).toHaveLength(1);
    // Two short walls 12 mm apart, their ends the only thing scanned there.
    const { loops, stray } = sketchOf(scanned([[0, 0], [30, 0], [30, 14], [0, 14], [0, 0]], { at: [30, 7], radius: 8 }));
    for (const curve of loops[0]?.curves ?? []) for (const [x, y] of curvePoints(curve)) expect(x > -0.2 && x < 30.2 && y > -0.2 && y < 14.2).toBe(true);
    expect(stray).toBeLessThan(0.3);
  });

  it('says which curves are guessed, and makes no circle of two short walls', () => {
    const [open] = sketchOf(scanned(plate, { at: [40, 20], radius: 3 })).loops;
    expect(open?.curves.some((curve) => curve.guess)).toBe(false);
    const walls = [-12, 12].map((y) => scanned([[-6, y], [6, y]]).map((outline) => ({ ...outline, points: outline.points.slice(0, -1), closed: false }))).flat();
    const [loop] = sketchOf(walls).loops;
    expect(loop?.curves.map((curve) => [curve.kind, curve.guess ?? false])).toEqual(expect.arrayContaining([['line', false], ['line', true]]));
    expect(loop?.curves).toHaveLength(4);
  });

  it('takes a rough ring for one circle, whatever its noise', () => {
    const rough = scanned(ring([0, 0], 10)).map((outline) => ({ ...outline, points: outline.points.map(([x, y], i): Point => [x + 0.08 * Math.sin(i * 1.3), y + 0.08 * Math.cos(i * 2.1)]) }));
    expect(sketchOf(rough).loops.map((loop) => loop.curves.map((curve) => curve.kind))).toEqual([['circle']]);
  });

  it('leaves out crumbs and single walls', () => {
    expect(sketchOf([...scanned(ring([0, 0], 0.3)), ...scanned([[0, 0], [30, 0], [0, 0]])]).loops).toEqual([]);
    expect(sketchOf([])).toEqual({ loops: [], stray: 0, usual: 0 });
  });
});

it('draws an arc the way it was given', () => {
  const points = curvePoints({ kind: 'arc', from: [5, 0], through: [0, -5], to: [-5, 0] }, 8);
  expect(points[4]?.[1]).toBeCloseTo(-5);
  expect(points[8]?.[0]).toBeCloseTo(-5);
});
