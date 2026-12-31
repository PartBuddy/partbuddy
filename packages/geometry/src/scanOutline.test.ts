import { expect, it } from 'vitest';

import type { ScanMesh } from './scan';
import { insertPlan, insertRoom, toolOutline } from './scanOutline';
import { curvePoints, type ScanCurve } from './scanSketch';
import { boxAt, pin, solidMesh, type Shape } from './testShapes';

/** A hammer standing on a thin foot: its head, 30 mm wide, is wider than what lies below it. */
const hammer: Shape = (p) => Math.min(boxAt([0, 0, -4], [40, 5, 2])(p), boxAt([30, 0, 2], [6, 15, 4])(p), pin([-40, 0], 7, -6, 0)(p));
const scan = () => solidMesh(hammer, [50, 18, 9], 0.7);
const box = (curves: ScanCurve[], k: 0 | 1) => {
  const at = curves.flatMap((curve) => curvePoints(curve)).map((p) => p[k]);
  return [Math.min(...at), Math.max(...at)] as const;
};
/** Walls round the curves as a body, 40 mm tall, inside a wide rim. */
function walls(loops: [number, number][][]): Pick<ScanMesh, 'positions' | 'index'> {
  const [positions, index]: [number[], number[]] = [[], []];
  for (const loop of loops)
    loop.forEach((from, i) => {
      const to = loop[(i + 1) % loop.length] ?? from;
      const n = positions.length / 3;
      positions.push(...from, -20, ...to, -20, ...to, 20, ...from, 20);
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    });
  return { positions: Float32Array.from(positions), index: Uint32Array.from(index) };
}

it('goes round all of the tool from above, undercuts too, with the room asked for', () => {
  const made = toolOutline(scan(), 0.5);
  if (!made) throw new Error('no outline');
  // The head is wider than the handle below it.
  expect(box(made.curves, 1)[0]).toBeCloseTo(-15.5, 0);
  expect(box(made.curves, 0)[0]).toBeCloseTo(-47.5, 0);
  expect(box(made.curves, 0)[1]).toBeCloseTo(40.5, 0);
  expect(made.least).toBeGreaterThan(0.45);
  expect(made.curves.length).toBeLessThan(22);
  expect(made.apart).toBe(0);
});

it('takes in what the tool encloses, and names what lies apart', () => {
  const ring: Shape = (p) => Math.max(pin([0, 0], 12, -3, 3)(p), -pin([0, 0], 8, -9, 9)(p));
  const made = toolOutline(solidMesh((p) => Math.min(ring(p), pin([25, 0], 3, -3, 3)(p)), [30, 14, 5], 0.6), 0.4);
  expect(made?.apart).toBe(1);
  expect(made?.curves).toHaveLength(1);
  expect(made?.curves[0]).toMatchObject({ kind: 'circle' });
  expect(box(made?.curves ?? [], 0)[1]).toBeCloseTo(12.4, 0);
});

it('lays tools side by side, with a rim as wide as asked and a trough across each', () => {
  const curves = toolOutline(scan(), 0.5)?.curves ?? [];
  const plan = insertPlan([curves, curves], { size: null, grip: 0.5 });
  expect(plan.wall).toBeGreaterThanOrEqual(5);
  expect(plan.grips).toHaveLength(2);
  // The second lies beyond the first and its trough.
  const [first, second] = plan.pockets.map((pocket) => box(pocket, 1));
  expect((second?.[0] ?? 0) - (first?.[1] ?? 0)).toBeGreaterThan(5);
  expect(plan.offsets[1]?.[0]).toBeCloseTo(0, 5);
  expect(insertPlan([curves], { size: [80, 60], grip: null }).wall).toBeLessThan(0);
});

it('measures the room the tool has beside the walls, also where it runs into them', () => {
  const tool = scan();
  const made = toolOutline(tool, 0.5)?.curves ?? [];
  const pocket = made.flatMap((curve) => curvePoints(curve).slice(1));
  const body = walls([[[-80, -50], [80, -50], [80, 50], [-80, 50]], pocket]);
  const room = insertRoom(tool, body, 0, [0, 0], 0.5);
  expect(room?.least).toBeGreaterThan(0.43);
  expect(room?.least).toBeLessThan(0.55);
  expect(room?.tight).toHaveLength(0);
  const shifted = insertRoom(tool, body, 0, [2, 0], 0.5);
  expect(shifted?.least).toBeLessThan(-1.2);
  expect(shifted?.tight.length).toBeGreaterThan(0);
});
