import { BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';

import { createFaceTint, faceTintUniforms, setFaceTint, stepFaceTint } from '../src/renderer/src/viewer/faceTint';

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
