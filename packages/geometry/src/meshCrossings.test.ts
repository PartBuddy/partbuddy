import { describe, expect, it } from 'vitest';

import { crossingCorners } from './meshCrossings';

/** Two triangles, the second standing on `x` and as high as `z`. */
const pair = (x: number, z: number) => ({ positions: Float32Array.from([0, 0, 0, 10, 0, 0, 0, 10, 0, x, 2, -1, x, 3, -1, x, 2.5, z]), index: Uint32Array.from([0, 1, 2, 3, 4, 5]) });

describe('crossingCorners', () => {
  it('finds a triangle that runs through another one, and none that stands beside or below it', () => {
    expect([...crossingCorners(pair(2, 4))].sort()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(crossingCorners(pair(9, 4)).size).toBe(0);
    expect(crossingCorners(pair(2, -0.5)).size).toBe(0);
  });

  it('finds neighbours at a corner that run through one another, and lets those that only meet there be', () => {
    const positions = Float32Array.from([0, 0, 0, 10, 0, 0, 0, 10, 0, 4, 4, -2, 4, 4, 2, -4, -4, 2, -4, -5, -2]);
    expect(crossingCorners({ positions, index: Uint32Array.from([0, 1, 2, 0, 3, 4]) }).size).toBe(5);
    expect(crossingCorners({ positions, index: Uint32Array.from([0, 1, 2, 0, 5, 6]) }).size).toBe(0);
  });

  it('finds an edge the surface has twice', () => {
    const { positions } = pair(2, -0.5);
    expect([...crossingCorners({ positions, index: Uint32Array.from([0, 1, 2, 0, 1, 3]) })].sort()).toEqual([0, 1]);
    expect(crossingCorners({ positions, index: Uint32Array.from([0, 1, 2, 1, 0, 3]) }).size).toBe(0);
  });
});
