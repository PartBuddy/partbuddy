import { readFileSync } from 'node:fs';

import { Color } from 'three';
import { describe, expect, it } from 'vitest';

import { beforeTone, WALL_FADE, WALL_NEAR, wallTint } from '../src/renderer/src/viewer/wallTint';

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

  it('sets the violet back by the tone curve, so a face lit as the body is meant to be seen shows the token', () => {
    // three's ACES filmic as PostEffects runs it (GLSL mat3 takes columns).
    const columns = (m: number[], v: number[]) => [0, 1, 2].map((r) => (m[r] ?? 0) * (v[0] ?? 0) + (m[3 + r] ?? 0) * (v[1] ?? 0) + (m[6 + r] ?? 0) * (v[2] ?? 0));
    const fit = (x: number) => (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081);
    const aces = (c: Color) =>
      columns([1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602], columns([0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777], [c.r, c.g, c.b].map((x) => x / 0.6)).map(fit));
    // --cs-viewer-thin-wall, light theme (the first in the file): straight through the curve it comes out redder and paler.
    const css = readFileSync(new URL('../../../packages/design-tokens/src/tokens.css', import.meta.url), 'utf8');
    const token = new Color(/--cs-viewer-thin-wall:\s*(#[0-9a-f]{6})/i.exec(css)?.[1]);
    const plain = aces(token);
    expect(plain[0] ?? 0).toBeGreaterThan(token.r + 0.03);
    const set = aces(beforeTone(token));
    [token.r, token.g, token.b].forEach((value, k) => expect(set[k] ?? 0).toBeCloseTo(value, 3));
  });
});
