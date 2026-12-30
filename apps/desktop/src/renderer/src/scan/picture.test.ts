import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';

import { gridStep, SIDES } from './picture';

describe('scan pictures', () => {
  it('names each side by where it is seen from: Z up, front -Y', () => {
    const from = Object.fromEntries(
      Object.entries(SIDES).map(([side, { right, up }]) => [side, new Vector3().setComponent(...right).cross(new Vector3().setComponent(...up)).toArray().map((value) => value + 0)]),
    );
    expect(from).toEqual({ front: [0, -1, 0], right: [1, 0, 0], back: [0, 1, 0], left: [-1, 0, 0], top: [0, 0, 1], bottom: [0, 0, -1] });
  });

  it('draws a line every 1, 2 or 5 mm times a power of ten', () => {
    expect([8, 30, 45, 170, 0.7].map(gridStep)).toEqual([1, 5, 10, 50, 0.1]);
  });
});
