import { describe, expect, it } from 'vitest';

import { faceGeometry } from '../src/renderer/src/viewer/selectionOutline';

describe('faceGeometry', () => {
  it('keeps only the triangles of one face, with their vertices renumbered', () => {
    // A quad of two faces: triangles 0 and 2 belong to face 1, triangle 1 to face 0.
    const positions = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 2, 0, 0];
    const index = [0, 1, 2, 1, 4, 2, 0, 2, 3];
    const geometry = faceGeometry(positions, index, [1, 0, 1], 1);
    expect(Array.from(geometry.getIndex()?.array ?? [])).toEqual([0, 1, 2, 0, 2, 3]);
    expect(Array.from(geometry.getAttribute('position').array)).toEqual([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]);
  });
});
