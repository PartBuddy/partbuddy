import { describe, expect, it } from 'vitest';

import { WALL_FADE, WALL_NEAR, wallTint } from '../src/renderer/src/viewer/wallTint';

describe('the thickness map of the printability colours (UI 2027 B12)', () => {
  const minimum = 0.9;

  it('gives the full thin-wall colour under the minimum, not at it', () => {
    expect(wallTint(0.2, minimum)).toBe(1);
    expect(wallTint(0.89, minimum)).toBe(1);
    expect(wallTint(minimum, minimum)).toBeLessThan(1);
  });

  it('fades from a step just over the minimum to nothing at its end, and leaves thicker walls alone', () => {
    expect(wallTint(minimum, minimum)).toBeCloseTo(WALL_NEAR, 6);
    expect(wallTint(minimum * 1.5, minimum)).toBeCloseTo(WALL_NEAR / 2, 6);
    expect(wallTint(minimum * WALL_FADE, minimum)).toBe(0);
    expect(wallTint(5, minimum)).toBe(0);
    expect(wallTint(Number.POSITIVE_INFINITY, minimum)).toBe(0);
    // Thinner always shows at least as strongly.
    const steps = Array.from({ length: 40 }, (_, k) => wallTint(k * 0.05, minimum));
    for (let k = 1; k < steps.length; k += 1) expect(steps[k]).toBeLessThanOrEqual(steps[k - 1] ?? 0);
  });
});
