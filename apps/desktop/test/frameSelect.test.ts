import { describe, expect, it } from 'vitest';

import { frameOf, inFrame } from '../src/renderer/src/viewer/frameSelect';

// A body whose outline on screen spans 100..200 × 100..150.
const body = [
  { x: 100, y: 100 },
  { x: 200, y: 100 },
  { x: 100, y: 150 },
  { x: 200, y: 150 },
];
const faces = [0, 1, 2, 1, 3, 2];

describe('frame selection (B14)', () => {
  it('reads the direction: to the right a window, to the left a crossing', () => {
    expect(frameOf({ x: 50, y: 50 }, { x: 300, y: 20 })).toEqual({ left: 50, top: 20, right: 300, bottom: 50, crossing: false });
    expect(frameOf({ x: 300, y: 20 }, { x: 50, y: 50 }).crossing).toBe(true);
  });

  it('takes a body wholly inside a window, not one it only touches', () => {
    expect(inFrame(frameOf({ x: 90, y: 90 }, { x: 210, y: 160 }), body, faces)).toBe(true);
    expect(inFrame(frameOf({ x: 90, y: 90 }, { x: 150, y: 160 }), body, faces)).toBe(false);
  });

  it('takes a body a crossing touches, not one beside it', () => {
    expect(inFrame(frameOf({ x: 150, y: 160 }, { x: 90, y: 90 }), body, faces)).toBe(true);
    expect(inFrame(frameOf({ x: 90, y: 90 }, { x: 50, y: 160 }), body, faces)).toBe(false);
    // Wholly within one triangle, and across it with no corner of either inside the other.
    expect(inFrame(frameOf({ x: 130, y: 120 }, { x: 120, y: 110 }), body, faces)).toBe(true);
    expect(inFrame(frameOf({ x: 300, y: 126 }, { x: 0, y: 124 }), body, faces)).toBe(true);
  });

  it('leaves an L-shaped part a crossing only reaches into its empty corner (B14)', () => {
    // An upright leg 0..20 × 0..100 and a foot 0..100 × 80..100.
    const points = [[0, 0], [20, 0], [0, 100], [20, 100], [20, 80], [100, 80], [100, 100]].map(([x, y]) => ({ x: x ?? 0, y: y ?? 0 }));
    const corner = [0, 1, 2, 1, 3, 2, 4, 5, 3, 5, 6, 3];
    expect(inFrame(frameOf({ x: 90, y: 10 }, { x: 40, y: 60 }), points, corner)).toBe(false);
    expect(inFrame(frameOf({ x: 90, y: 10 }, { x: 10, y: 60 }), points, corner)).toBe(true);
  });

  it('never has a body reaching behind the camera wholly inside, and nothing without points', () => {
    const behind = [...body, null];
    expect(inFrame(frameOf({ x: 0, y: 0 }, { x: 500, y: 500 }), behind, faces)).toBe(false);
    expect(inFrame(frameOf({ x: 500, y: 500 }, { x: 0, y: 0 }), behind, faces)).toBe(true);
    expect(inFrame(frameOf({ x: 500, y: 500 }, { x: 0, y: 0 }), [null], [0, 0, 0])).toBe(false);
    expect(inFrame(frameOf({ x: 0, y: 0 }, { x: 500, y: 500 }), [], [])).toBe(false);
  });
});
