import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { bestLook, bestSide, lineBeside, sidesOf } from '../src/renderer/src/viewer/measureDrawing';

const box = { min: new Vector3(-50, -20, 0), max: new Vector3(50, 20, 30) };
const across = { on: 'Body', from: [-50, 0, 10] as [number, number, number], to: [50, 0, 10] as [number, number, number], along: [1, 0, 0] as [number, number, number] };
const side = (view: Vector3, now: number | null = null) => sidesOf(new Vector3(1, 0, 0))[bestSide(across, box, view.normalize(), now)] as Vector3;

describe('a dimension line on the model', () => {
  it('stands clear of the thing, as long as the size and along it', () => {
    for (const out of sidesOf(new Vector3(1, 0, 0))) {
      const { a, b } = lineBeside(across, box, out);
      expect(a.distanceTo(b)).toBeCloseTo(100);
      expect(b.clone().sub(a).normalize().x).toBeCloseTo(1);
      // Outside the box, and beyond all of it to this side.
      expect(Math.max(Math.abs(a.y) - 20, a.z - 30, -a.z)).toBeGreaterThan(0);
      expect(a.dot(out)).toBeGreaterThan(Math.abs(out.y) * 20 + Math.max(out.z * 30, 0));
    }
  });

  it('keeps the true length where both places lie apart across it', () => {
    const { a, b } = lineBeside({ ...across, to: [50, 15, 25] }, box, new Vector3(0, 0, 1));
    expect(b.clone().sub(a).toArray().map((value) => Math.round(value))).toEqual([100, 0, 0]);
  });

  it('stands off across the view: beside the thing from above, above or below it from the front', () => {
    expect(Math.abs(side(new Vector3(0, 0.05, -1)).y)).toBeCloseTo(1);
    expect(Math.abs(side(new Vector3(0, 1, -0.05)).z)).toBeCloseTo(1);
  });

  it('does not change sides over a small turn', () => {
    const view = new Vector3(0, 1, -1).normalize();
    for (const now of [0, 1, 2, 3]) {
      const taken = bestSide(across, box, view, now);
      expect(bestSide(across, box, view.clone().add(new Vector3(0, 0.02, 0)).normalize(), taken)).toBe(taken);
    }
  });

  it('is looked at square, from where both places are seen', () => {
    // Only from below, as on the underside.
    const look = bestLook(across, new Vector3(0, -1, 0.5).normalize(), (_, eye) => eye.z < -0.5);
    expect(look.z).toBeLessThan(-0.5);
    expect(look.x).toBeCloseTo(0);
  });

  it('of a deep hole is looked at from nearly straight above', () => {
    // 5 mm wide and 30 mm deep: 10 degrees aside its wall hides the place.
    const look = bestLook(across, new Vector3(0, -1, 0.5).normalize(), (_, eye) => eye.z > 0.985);
    expect(look.z).toBeGreaterThan(0.985);
    expect(Math.hypot(look.x, look.y)).toBeGreaterThan(0.01);
  });
});
