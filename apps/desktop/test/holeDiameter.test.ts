import { describe, expect, it } from 'vitest';
import { BufferAttribute, BufferGeometry } from 'three';

import type { BodyModel, Pick } from '../src/renderer/src/state/store';
import { hasScrewHole, holeDiameter } from '../src/renderer/src/viewer/holeWall';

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

describe('hasScrewHole', () => {
  const body = (normalX: number, radius: number) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([radius, 0, 5]), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array([normalX, 0, 0]), 3));
    return { geometry, vertexFaces: new Uint32Array([0]), table: { faces: [{ index: 0, cylinder: { origin: [0, 0, 0], axis: [0, 0, 1], radius } }] } } as unknown as BodyModel['model'];
  };
  it('finds a hole along the way a screw comes, from either end', () => {
    expect(hasScrewHole(body(-1, 2), [0, 0, 1])).toBe(true);
    expect(hasScrewHole(body(-1, 2), [0, 0, -1])).toBe(true);
  });
  it('leaves out a hole across that way, a pin and a wide bore', () => {
    expect(hasScrewHole(body(-1, 2), [1, 0, 0])).toBe(false);
    expect(hasScrewHole(body(1, 2), [0, 0, 1])).toBe(false);
    expect(hasScrewHole(body(-1, 20), [0, 0, 1])).toBe(false);
  });
});
