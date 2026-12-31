import { describe, expect, it } from 'vitest';

import { bevels, cellDirection, FACE_ORDER, faceFacing, faceOn, faceTransform, neighbour, viewRotation, type Mat3 } from '../src/renderer/src/viewer/navCube';

const I: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

describe('view cube cells', () => {
  it('looks at each face from outside: Z up, front -Y', () => {
    expect(cellDirection('front', 0, 0)).toEqual([0, -1, 0]);
    expect(cellDirection('back', 0, 0)).toEqual([0, 1, 0]);
    expect(cellDirection('right', 0, 0)).toEqual([1, 0, 0]);
    expect(cellDirection('left', 0, 0)).toEqual([-1, 0, 0]);
    expect(cellDirection('top', 0, 0)).toEqual([0, 0, 1]);
    expect(cellDirection('bottom', 0, 0)).toEqual([0, 0, -1]);
  });

  it('puts the edges and corners of the front face where they are seen', () => {
    // Top edge of the front face: between front and top; its right end: front, top and right.
    expect(cellDirection('front', 0, -1)).toEqual([0, -1, 1]);
    expect(cellDirection('front', 1, -1)).toEqual([1, -1, 1]);
    expect(cellDirection('front', -1, 0)).toEqual([-1, -1, 0]);
    // Seen from the front, the top face's lower edge meets the front face.
    expect(cellDirection('top', 0, 1)).toEqual([0, -1, 1]);
  });

  it('reaches all 26 directions, each from every face it touches', () => {
    const all = new Set<string>();
    for (const face of FACE_ORDER) for (const column of [-1, 0, 1] as const) for (const row of [-1, 0, 1] as const) all.add(cellDirection(face, column, row).join(','));
    expect(all.size).toBe(26);
  });
});

describe('view cube bevels', () => {
  it('cuts twelve edges and eight corners that end on the faces', () => {
    const parts = bevels(80, 5);
    expect(parts.filter((part) => part.direction.includes(0))).toHaveLength(12);
    expect(parts.filter((part) => !part.direction.includes(0))).toHaveLength(8);
    for (const { centre, normal, right, height, direction } of parts) {
      // Down the part, square to its normal and its right: its lower rim lies in a face, 40 px from the middle.
      const down = [right[1] * normal[2] - right[2] * normal[1], right[2] * normal[0] - right[0] * normal[2], right[0] * normal[1] - right[1] * normal[0]];
      const rim = centre.map((value, i) => Math.abs(value + ((down[i] ?? 0) * height) / 2));
      expect(Math.max(...rim)).toBeCloseTo(direction.includes(0) ? 40 : 37.5, 5);
    }
  });
});

describe('view cube transform', () => {
  it('lays the faces out as a cube for a view from the top', () => {
    expect(faceTransform(I, 'top', 32)).toBe('matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)');
    expect(faceTransform(I, 'front', 32)).toContain('matrix3d(');
  });

  it('lets only the faces towards the viewer take the focus', () => {
    expect(FACE_ORDER.filter((face) => faceFacing(I, face))).toEqual(['top']);
    // From the front (camera at -Y, Z up): the front face only.
    const front = viewRotation([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, -5, 0, 1]);
    expect(FACE_ORDER.filter((face) => faceFacing(front, face))).toEqual(['front']);
  });

  it('offers the neighbouring faces only when it looks straight at a face', () => {
    // From the front (camera at -Y, Z up): top above, left on the left.
    const front = viewRotation([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, -5, 0, 1]);
    expect(faceOn(front)).toBe(true);
    expect(neighbour(front, 'up')).toEqual([0, 0, 1]);
    expect(neighbour(front, 'down')).toEqual([0, 0, -1]);
    expect(neighbour(front, 'left')).toEqual([-1, 0, 0]);
    expect(neighbour(front, 'right')).toEqual([1, 0, 0]);
    // The start view looks at a corner.
    const s = Math.SQRT1_2;
    expect(faceOn([s, s, 0, -0.5, 0.5, s, 0.5, -0.5, s])).toBe(false);
  });

  it('reads the view rotation from a camera world matrix', () => {
    expect(viewRotation([1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 5, 5, 5, 1])).toEqual([1, 0, 0, 0, 0, -1, 0, 1, 0]);
  });
});
