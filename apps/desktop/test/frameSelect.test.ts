import { describe, expect, it } from 'vitest';

import { frameOf, inFrame } from '../src/renderer/src/viewer/frameSelect';

// A body whose outline on screen spans 100..200 × 100..150.
const body = [
  { x: 100, y: 100 },
  { x: 200, y: 100 },
  { x: 100, y: 150 },
  { x: 200, y: 150 },
];

describe('frame selection (B14)', () => {
  it('reads the direction: to the right a window, to the left a crossing', () => {
    expect(frameOf({ x: 50, y: 50 }, { x: 300, y: 20 })).toEqual({ left: 50, top: 20, right: 300, bottom: 50, crossing: false });
    expect(frameOf({ x: 300, y: 20 }, { x: 50, y: 50 }).crossing).toBe(true);
  });

  it('takes a body wholly inside a window, not one it only touches', () => {
    expect(inFrame(frameOf({ x: 90, y: 90 }, { x: 210, y: 160 }), body)).toBe(true);
    expect(inFrame(frameOf({ x: 90, y: 90 }, { x: 150, y: 160 }), body)).toBe(false);
  });

  it('takes a body a crossing touches, not one beside it', () => {
    expect(inFrame(frameOf({ x: 150, y: 160 }, { x: 90, y: 90 }), body)).toBe(true);
    expect(inFrame(frameOf({ x: 90, y: 90 }, { x: 50, y: 160 }), body)).toBe(false);
  });

  it('never has a body reaching behind the camera wholly inside, and nothing without corners', () => {
    const behind = [...body, null];
    expect(inFrame(frameOf({ x: 0, y: 0 }, { x: 500, y: 500 }), behind)).toBe(false);
    expect(inFrame(frameOf({ x: 500, y: 500 }, { x: 0, y: 0 }), behind)).toBe(true);
    expect(inFrame(frameOf({ x: 500, y: 500 }, { x: 0, y: 0 }), [null])).toBe(false);
  });
});
