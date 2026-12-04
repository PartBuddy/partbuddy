import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { pullOf } from '../src/renderer/src/viewer/movePull';

describe('the move handle (plan "design it yourself", step 3b)', () => {
  it('snaps a pull to whole millimetres, tenths with Alt, and nothing to nothing', () => {
    expect(pullOf(new Matrix4().makeTranslation(4.6, -0.2, 0.04), false)).toEqual({ translate: [5, 0, 0] });
    expect(pullOf(new Matrix4().makeTranslation(4.64, -0.26, 0), true)).toEqual({ translate: [4.6, -0.3, 0] });
    expect(pullOf(new Matrix4().makeTranslation(0.3, 0.2, -0.4), false)).toBeNull();
  });

  it('snaps a turn about the middle of the handle to 15° about the nearest world axis', () => {
    // A turn of 50° about Z through (10, 5, 0), as the handle's delta from where it started.
    const middle = new Vector3(10, 5, 0);
    const turn = new Matrix4().makeTranslation(middle.x, middle.y, middle.z).multiply(new Matrix4().makeRotationZ((50 * Math.PI) / 180)).multiply(new Matrix4().makeTranslation(-middle.x, -middle.y, -middle.z));
    expect(pullOf(turn, false)).toEqual({ translate: [0, 0, 0], axis: [0, 0, 1], angle: 45 });
    expect(pullOf(new Matrix4().makeRotationX((-92 * Math.PI) / 180), false)).toEqual({ translate: [0, 0, 0], axis: [-1, 0, 0], angle: 90 });
    expect(pullOf(new Matrix4().makeRotationY((5 * Math.PI) / 180), false)).toBeNull();
  });
});
