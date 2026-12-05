import { describe, expect, it } from 'vitest';

import { createFaceTint, faceTintUniforms, setFaceTint, stepFaceTint } from '../src/renderer/src/viewer/faceTint';

const state = (data: Float32Array, face: number) => Array.from(data.subarray(face * 4, face * 4 + 4));

describe('hover and selection tint per face', () => {
  it('shows the first state at once, then fades from where the faces stand', () => {
    const tint = createFaceTint(3, faceTintUniforms());
    const data = tint.texture.image.data as Float32Array;
    expect(tint.uniforms.faceTintOn.value).toBe(0);
    setFaceTint(tint, 1, new Set([2]), 1000, 0);
    expect(tint.uniforms.faceFade.value).toBe(1);
    expect(state(data, 1)).toEqual([1, 0, 1, 0]);
    expect(state(data, 2)).toEqual([0, 1, 0, 1]);
    // Hover moves to face 0 and fades over 120 ms.
    setFaceTint(tint, 0, new Set([2]), 2000, 120);
    expect(tint.uniforms.faceFade.value).toBe(0);
    expect(state(data, 0)).toEqual([0, 0, 1, 0]);
    expect(state(data, 1)).toEqual([1, 0, 0, 0]);
    // Cut short half way: face 0 starts back from half hovered.
    setFaceTint(tint, -1, new Set(), 2060, 120);
    expect(state(data, 0)).toEqual([0.5, 0, 0, 0]);
    expect(state(data, 1)).toEqual([0.5, 0, 0, 0]);
    expect(state(data, 2)).toEqual([0, 1, 0, 0]);
    // The shader reads the texture until the fade to nothing ends.
    expect(tint.uniforms.faceTintOn.value).toBe(1);
    expect(stepFaceTint(tint, 2120, 120)).toBe(0.5);
    expect(tint.uniforms.faceTintOn.value).toBe(1);
    expect(stepFaceTint(tint, 2200, 120)).toBe(1);
    expect(tint.uniforms.faceTintOn.value).toBe(0);
  });

  it('lays more faces than one row holds over several rows', () => {
    const tint = createFaceTint(2500, faceTintUniforms());
    expect([tint.texture.image.width, tint.texture.image.height]).toEqual([1024, 3]);
    expect(tint.uniforms.faceState.value).toBe(tint.texture);
  });
});
