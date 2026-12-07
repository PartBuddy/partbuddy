import { readFileSync } from 'node:fs';

import { BufferAttribute, Color } from 'three';
import { describe, expect, it } from 'vitest';

import { createFaceTint, faceTintUniforms, selectionFill, setFaceTint, stepFaceTint } from '../src/renderer/src/viewer/faceTint';

// Six vertices over three faces, face 1 not in one run: 0 0 1 2 1 2.
const vertexFaces = Uint32Array.from([0, 0, 1, 2, 1, 2]);
const bytesOf = (attribute: BufferAttribute, v: number) => Array.from((attribute.array as Uint8Array).subarray(v * 4, v * 4 + 4));

describe('hover and selection tint per face', () => {
  it('shows the first state at once, then fades from where the faces stand', () => {
    const attribute = new BufferAttribute(new Uint8Array(24), 4, true);
    const tint = createFaceTint(vertexFaces, 3, attribute, faceTintUniforms());
    setFaceTint(tint, 1, new Set([2]), 1000, 0);
    expect(tint.uniforms.faceFade.value).toBe(1);
    expect([bytesOf(attribute, 2), bytesOf(attribute, 4)]).toEqual([
      [255, 0, 255, 0],
      [255, 0, 255, 0],
    ]);
    expect(bytesOf(attribute, 3)).toEqual([0, 255, 0, 255]);
    expect(bytesOf(attribute, 0)).toEqual([0, 0, 0, 0]);
    expect(attribute.updateRanges).toEqual([{ start: 8, count: 16 }]);
    // Drawn (three uploads the ranges and clears them); then hover moves to face 0 and fades over 120 ms.
    attribute.clearUpdateRanges();
    setFaceTint(tint, 0, new Set([2]), 2000, 120);
    expect(tint.uniforms.faceFade.value).toBe(0);
    expect(bytesOf(attribute, 1)).toEqual([0, 0, 255, 0]);
    expect(bytesOf(attribute, 4)).toEqual([255, 0, 0, 0]);
    // Face 2 did not change: the upload ends before its last vertex.
    expect(attribute.updateRanges).toEqual([{ start: 0, count: 20 }]);
    expect(stepFaceTint(tint, 2060, 120)).toBe(0.5);
    // Cut short half way: face 0 starts back from half hovered, face 2 fades out its selection.
    setFaceTint(tint, -1, new Set(), 2060, 120);
    expect(bytesOf(attribute, 0)).toEqual([128, 0, 0, 0]);
    expect(bytesOf(attribute, 2)).toEqual([128, 0, 0, 0]);
    expect(bytesOf(attribute, 3)).toEqual([0, 255, 0, 0]);
  });

  it('groups the vertices by face and takes over the state a buffer shows', () => {
    const attribute = new BufferAttribute(new Uint8Array(24), 4, true);
    setFaceTint(createFaceTint(vertexFaces, 3, attribute, faceTintUniforms()), 2, new Set([2]), 1000, 0);
    const again = createFaceTint(vertexFaces, 3, attribute, faceTintUniforms());
    expect(Array.from(again.offsets.subarray(0, 4))).toEqual([0, 2, 4, 6]);
    expect(Array.from(again.vertices)).toEqual([0, 1, 2, 4, 3, 5]);
    expect(Array.from(again.state)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1]);
  });
});

describe('the fill of a selected face (review of the B3 outline)', () => {
  // three's ACES filmic as PostEffects runs it (as in wallTint.test.ts), back to sRGB.
  const columns = (m: number[], v: number[]) => [0, 1, 2].map((r) => (m[r] ?? 0) * (v[0] ?? 0) + (m[3 + r] ?? 0) * (v[1] ?? 0) + (m[6 + r] ?? 0) * (v[2] ?? 0));
  const fit = (x: number) => (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081);
  const shown = (c: Color) => {
    const [r, g, b] = columns([1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602], columns([0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777], [c.r, c.g, c.b].map((x) => x / 0.6)).map(fit));
    return new Color(r ?? 0, g ?? 0, b ?? 0).convertLinearToSRGB();
  };
  const hue = (c: Color) => c.getHSL({ h: 0, s: 0, l: 0 }).h * 360;
  const luminance = (c: Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  const css = readFileSync(new URL('../../../packages/design-tokens/src/tokens.css', import.meta.url), 'utf8');
  const token = (pattern: RegExp) => [...css.matchAll(pattern)].map((match) => new Color(match[1]));

  it('shows the hue of the selection colour in both themes, not the grey-lavender of a linear mix', () => {
    const [bodies, selections] = [token(/--cs-viewer-body:\s*(#[0-9a-f]{6})/gi), token(/--cs-viewer-selection:\s*(#[0-9a-f]{6})/gi)];
    for (const theme of [0, 1]) {
      const [body, selection] = [bodies[theme] ?? new Color(), selections[theme] ?? new Color()];
      const fill = shown(selectionFill(body, selection, 0.4));
      expect(Math.abs(hue(fill) - hue(selection.clone().convertLinearToSRGB()))).toBeLessThan(2);
      // Light blue: green clearly over red (the lavender had them almost alike), and light: the blue tints the face, it does
      // not darken it (the body passes the tone curve almost unchanged, so its own luminance is the measure).
      expect(fill.g - fill.r).toBeGreaterThan(0.08);
      // Light theme: as light as the tone curve lets a lit face be (about 70 %), dark: as light as the body.
      expect(luminance(fill.clone().convertSRGBToLinear())).toBeGreaterThan((theme === 0 ? 0.65 : 0.95) * luminance(body));
      const linear = shown(body.clone().lerp(selection, 0.4));
      expect(linear.g - linear.r).toBeLessThan(fill.g - fill.r - 0.02);
    }
  });
});
