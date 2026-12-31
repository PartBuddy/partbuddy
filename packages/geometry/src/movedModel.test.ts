import { describe, expect, it } from 'vitest';

import { movedModel } from './movedModel';
import { boxesBody, lyingRod } from './testShapes';

describe('a model moved as one piece', () => {
  // A quarter turn about +z, then 10 mm along x: (x, y, z) goes to (10 - y, x, z).
  const half = Math.SQRT1_2;
  const move = { position: [10, 0, 0] as [number, number, number], quaternion: [0, 0, half, half] as [number, number, number, number] };
  const at = ([x = 0, y = 0, z = 0]: ArrayLike<number> & Iterable<number>) => [10 - y, x, z];
  const near = (got: Iterable<number>, want: readonly number[]) => { [...got].forEach((value, i) => { expect(value).toBeCloseTo(want[i] ?? NaN, 4); }); };

  it('carries mesh, edges, corners and face table along and leaves names and order', () => {
    const { model } = boxesBody('Box', [[[0, 0, 0], [40, 20, 5]]]);
    const before = model.geometry.getAttribute('position').array.slice(0, 3);
    const moved = movedModel(model, move);
    for (const key of ['edgeSegments', 'vertices'] as const) for (let i = 0; i < model[key].length; i += 3) near(moved[key].subarray(i, i + 3), at(model[key].subarray(i, i + 3)));
    const [was, is] = [model.geometry.getAttribute('position').array, moved.geometry.getAttribute('position').array];
    for (let i = 0; i < was.length; i += 3) near(is.slice(i, i + 3), at(was.slice(i, i + 3)));
    expect(moved.table.faces.map((face) => face.name)).toEqual(model.table.faces.map((face) => face.name));
    moved.table.faces.forEach((face, f) => {
      const [x, y, z] = model.table.faces[f]?.planeNormal ?? [0, 0, 0];
      near(face.planeNormal ?? [], [-y, x, z]);
      near(face.centroid, at(model.table.faces[f]?.centroid ?? [0, 0, 0]));
    });
    // The view keeps its own.
    expect(model.geometry.getAttribute('position').array.slice(0, 3)).toEqual(before);
  });

  it('turns the axis of a round face and keeps its radius', () => {
    const { model } = lyingRod('Rod', 4, 30);
    const [round, moved] = [model, movedModel(model, move)].map((one) => one.table.faces.find((face) => face.cylinder)?.cylinder);
    if (!round || !moved) throw new Error('no round face');
    near(moved.origin, at(round.origin));
    near(moved.axis, [-round.axis[1], round.axis[0], round.axis[2]]);
    expect(moved.radius).toBe(round.radius);
  });
});
