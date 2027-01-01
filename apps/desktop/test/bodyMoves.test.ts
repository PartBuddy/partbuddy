import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { bodyMove } from '../src/main/solidcraft/bodyMoves';

// As timeline.inspect of SolidCraft 0.79.0 writes a solid.move.
const made = { bodies: ['Holder'], angle: '90 deg', origin: [0, 10, 0], rotate_axis: [1, 0, 0], translate: ['0', '0 mm', '5'] };

describe('how a step of the timeline moved bodies', () => {
  it('turns about the origin first, then moves', () => {
    const move = bodyMove({ definition: made });
    expect(move?.bodies).toEqual(['Holder']);
    const [x, y, z] = new Vector3(1, 20, 0).applyMatrix4(new Matrix4().fromArray(move?.motion ?? [])).toArray();
    expect([x, y, z].map((value) => Math.round(value * 1e6) / 1e6 + 0)).toEqual([1, 10, 15]);
    expect(bodyMove({ definition: { bodies: ['Holder'], translate: ['1', '2', '3'] } })?.motion.slice(12, 15)).toEqual([1, 2, 3]);
  });

  it('does not guess where a size hangs on a parameter', () => {
    expect(bodyMove({ definition: { ...made, angle: 'lean' } })).toBeNull();
    expect(bodyMove({ definition: { ...made, translate: ['0', 'height / 2', '0'] } })).toBeNull();
    expect(bodyMove({})).toBeNull();
  });

  it('moves no body where copies were made', () => {
    expect(bodyMove({ definition: { ...made, copy: true } })?.bodies).toEqual([]);
  });
});
