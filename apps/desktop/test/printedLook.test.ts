import { describe, expect, it } from 'vitest';

import { buildUp } from '../src/renderer/src/viewer/jointPose';

describe('the build direction of a body in the view', () => {
  it('is up as designed and away from the print face', () => {
    expect(buildUp(undefined, undefined)).toEqual([0, 0, 1]);
    expect(buildUp([1, 0, 0], undefined)[0]).toBe(-1);
  });

  it('turns with a body that stands elsewhere than it prints', () => {
    // A quarter turn about X takes the shown body to where it prints, and its +Y to +Z: the layers stack along its +Y.
    const quarter = Math.SQRT1_2;
    const up = buildUp(undefined, { position: [5, 0, 0], quaternion: [quarter, 0, 0, quarter] });
    [0, 1, 0].forEach((value, i) => expect(up[i]).toBeCloseTo(value));
  });
});
