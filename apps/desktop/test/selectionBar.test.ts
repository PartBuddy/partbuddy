import { describe, expect, it } from 'vitest';

import { BufferAttribute, BufferGeometry } from 'three';

import type { BodyModel } from '../src/renderer/src/state/store';
import { fitBoxes } from '../src/renderer/src/viewer/fitTest';
import { placeBar, rimPoints, selectionPoints } from '../src/renderer/src/viewer/selectionBar';

const view = { width: 800, height: 600 };
const bar = { width: 200, height: 36 };

describe('the bar at the selection (UI 2027, B6)', () => {
  it('sits centred above what is picked, clear of it', () => {
    expect(placeBar({ minX: 300, maxX: 500, minY: 300, maxY: 400 }, bar, view)).toEqual({ left: 300, top: 252 });
  });

  it('goes below when the tools leave no room above, and stays inside the view at the sides', () => {
    const tools = { left: 200, top: 12, width: 400, height: 36 };
    expect(placeBar({ minX: 700, maxX: 790, minY: 60, maxY: 200 }, bar, view)).toEqual({ left: 592, top: 12 });
    expect(placeBar({ minX: 400, maxX: 500, minY: 60, maxY: 200 }, bar, view, [tools])).toEqual({ left: 350, top: 212 });
    expect(placeBar({ minX: 0, maxX: 10, minY: 300, maxY: 310 }, bar, view).left).toBe(8);
  });

  it('steps below the view cube and its buttons instead of covering them', () => {
    const cube = { left: 656, top: 12, width: 132, height: 156 };
    expect(placeBar({ minX: 600, maxX: 800, minY: 150, maxY: 300 }, bar, view, [cube]).top).toBe(312);
  });

  it('keeps inside the view when the pick fills it', () => {
    const { top } = placeBar({ minX: 0, maxX: 800, minY: 20, maxY: 590 }, bar, view);
    expect(top).toBeGreaterThanOrEqual(56);
    expect(top + bar.height).toBeLessThanOrEqual(view.height - 8);
  });

  it('goes to the bottom of the view, clear of tools and cube, when a picked face fills it (W5)', () => {
    const tools = { left: 100, top: 12, width: 600, height: 60 };
    const cube = { left: 656, top: 12, width: 132, height: 156 };
    expect(placeBar({ minX: -50, maxX: 850, minY: -40, maxY: 640 }, bar, view, [tools, cube])).toEqual({ left: 300, top: 556 });
  });
});

describe('the points the bar keeps clear of (UI 2027 SL-5)', () => {
  // A bore (face 0, round z), its countersink (1, round the same axis), the plate it goes through (2), a rib beside it (3).
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([2, 0, 0, 2, 0, 4, 4, 0, 5, 30, 0, 5, 9, 9, 0]), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array([-1, 0, 0, -1, 0, 0, -0.7, 0, 0.7, 0, 0, 1, 1, 0, 0]), 3));
  const face = (index: number, area: number, centroid: [number, number, number]) => ({ index, name: `F${String(index)}`, exact: true, area, centroid, point: centroid });
  const model = {
    geometry,
    vertexFaces: new Uint32Array([0, 0, 1, 2, 3]),
    edgeFaces: new Uint32Array([0, 1, 0, 2, 0, 3]),
    table: {
      model: 'm',
      body: 'b',
      units: 'mm' as const,
      faces: [
        { ...face(0, 25, [0, 0, 2]), cylinder: { origin: [0, 0, 0] as [number, number, number], axis: [0, 0, 1] as [number, number, number], radius: 2 } },
        face(1, 40, [0, 0, 4.5]),
        face(2, 900, [0, 0, 5]),
        face(3, 30, [9, 9, 0]),
      ],
    },
  } as unknown as BodyModel['model'];
  const bodies: BodyModel[] = [{ name: 'Plate', model }];
  const pick = (f: number) => ({ kind: 'face' as const, body: 0, face: f, point: [0, 0, 0] as [number, number, number], normal: [0, 0, 1] as [number, number, number] });

  it('takes in a bore\'s countersink with its normals, but not the plate around it or a neighbour off its axis', () => {
    expect(selectionPoints(bodies, [pick(0)]).slice(1)).toEqual([[2, 0, 0], [2, 0, 4]]);
    expect(rimPoints(bodies, [pick(0)])).toEqual([{ point: [4, 0, 5], normal: [expect.closeTo(-0.7), 0, expect.closeTo(0.7)] }]);
  });

  it('boxes each picked body on its own for a fit test, round all its picked faces and with a rim', () => {
    const two = [...bodies, { ...bodies[0], name: 'Peg' } as BodyModel];
    expect(fitBoxes(two, [pick(0), pick(1), { ...pick(3), body: 1 }])).toEqual([
      { body: 'Plate', min: [-3, -5, -5], max: [9, 5, 10] },
      { body: 'Peg', min: [4, 4, -5], max: [14, 14, 5] },
    ]);
    expect(fitBoxes(two, [])).toEqual([]);
  });

  it('has no rim for any other pick', () => {
    expect(rimPoints(bodies, [pick(1)])).toEqual([]);
  });
});
