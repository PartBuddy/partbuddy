import { describe, expect, it } from 'vitest';

import type { BodyModel, Pick } from '../src/renderer/src/state/store';
import { holeDiameter } from '../src/renderer/src/viewer/holeWall';

// One body whose face 0 is a cylinder round the z axis, radius 2 (UI 2027, A0c).
const bodies = [{ name: 'Clip', model: { table: { faces: [{ cylinder: { origin: [0, 0, 0], axis: [0, 0, 1], radius: 2 } }] } } }] as unknown as BodyModel[];
const pick = (normal: [number, number, number]): Pick[] => [{ kind: 'face', body: 0, face: 0, point: [2, 0, 5], normal }];

describe('holeDiameter', () => {
  it('takes a cylinder whose face looks towards its axis as a hole', () => {
    expect(holeDiameter(bodies, pick([-1, 0, 0]))).toBe(4);
  });
  it('leaves out a rounded rim or a pin, whose face looks away from the axis', () => {
    expect(holeDiameter(bodies, pick([1, 0, 0]))).toBeNull();
  });
});
