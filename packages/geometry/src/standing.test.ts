import { describe, expect, it } from 'vitest';

import { standingOf, tippingOf } from './standing';

/** A closed box from its corners, outward triangles. */
function box([x, y, z]: number[], [X, Y, Z]: number[]) {
  const positions = [x, y, z, X, y, z, X, Y, z, x, Y, z, x, y, Z, X, y, Z, X, Y, Z, x, Y, Z].map(Number);
  return { positions, index: [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7] };
}

describe('how a part stands', () => {
  it('tips a box over its short side at atan(half the depth / half the height)', () => {
    const standing = standingOf([box([10, 0, 5], [50, 20, 65])]);
    expect(standing.base).toHaveLength(4);
    expect(standing.bottom).toBe(5);
    const [body] = standing.bodies;
    expect(body?.volume).toBeCloseTo(48000);
    expect(body?.surface).toBeCloseTo(8800);
    [30, 10, 35].forEach((value, axis) => { expect(body?.centre[axis]).toBeCloseTo(value); });
    const { angle, room, way } = tippingOf(standing, body!.centre);
    expect(room).toBeCloseTo(10);
    expect(Math.abs(way[1])).toBeCloseTo(1);
    expect(angle).toBeCloseTo((Math.atan(10 / 30) * 180) / Math.PI);
  });

  it('stands on the outline round separate feet, not on the feet alone', () => {
    const standing = standingOf([box([0, 0, 0], [5, 5, 10]), box([95, 0, 0], [100, 5, 10]), box([0, 45, 0], [5, 50, 10]), box([95, 45, 0], [100, 50, 10]), box([0, 0, 10], [100, 50, 20])]);
    expect(standing.base).toHaveLength(4);
    expect(tippingOf(standing, [50, 25, 25]).angle).toBeCloseTo(45);
  });

  it('falls over on level ground when the centre lies past the edge, the way it leans', () => {
    const standing = standingOf([box([0, 0, 0], [10, 10, 5])]);
    const { angle, room, way } = tippingOf(standing, [14, 5, 4]);
    expect(room).toBeCloseTo(-4);
    expect(angle).toBeCloseTo(-45);
    expect(way[0]).toBeCloseTo(1);
  });

  it('gives no hold on an edge or a tip', () => {
    const wedge = { positions: [0, 0, 0, 0, 40, 0, -10, 0, 10, -10, 40, 10, 10, 0, 10, 10, 40, 10], index: [0, 4, 2, 1, 3, 5, 0, 2, 3, 0, 3, 1, 0, 1, 5, 0, 5, 4, 2, 4, 5, 2, 5, 3] };
    const standing = standingOf([wedge]);
    expect(standing.base).toHaveLength(2);
    expect(tippingOf(standing, standing.bodies[0]!.centre).angle).toBeCloseTo(0);
    expect(tippingOf(standing, [3, 20, 3])).toMatchObject({ room: -3 });
    expect(tippingOf(standing, [3, 20, 3]).way[0]).toBeCloseTo(1);
    expect(tippingOf(standing, [-3, 20, 3]).way[0]).toBeCloseTo(-1);
  });
});
