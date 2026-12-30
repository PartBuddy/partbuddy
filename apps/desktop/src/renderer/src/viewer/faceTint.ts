/**
 * Hover and selection tint of a body's faces in the shader (UI 2027 B4). The vertex colours carry the
 * body, change and misfit colours; a byte attribute holds per vertex how hovered and how selected its face
 * was when the last fade started and where it goes, and one uniform the fade. A hover change so rewrites
 * the vertices of the faces it touches, once, instead of every body's colour buffer on every frame of the fade.
 * (A per-face texture read in the vertex shader cost the UHD 770 about 1 ms a frame on a 500k part.)
 */
import { Color, type BufferAttribute, type WebGLProgramParametersWithUniforms } from 'three';

import { beforeTone } from './wallTint';

/** One set per body for its whole life: the material binds them once. */
export interface FaceTintUniforms {
  faceFade: { value: number };
  hoverTint: { value: Color };
  selectedTint: { value: Color };
}

export interface FaceTint {
  /** `faceTint` of the geometry: unsigned bytes, normalised, four per vertex. */
  attribute: BufferAttribute;
  /** Per face: hover and selection at the start of the fade, then at its end. */
  state: Float32Array;
  /** The vertices of face f are `vertices[offsets[f]]` up to `vertices[offsets[f + 1]]`. */
  offsets: Uint32Array;
  vertices: Uint32Array;
  uniforms: FaceTintUniforms;
  /** When the running fade started (performance.now); 0 before the first state. */
  started: number;
}

export const faceTintUniforms = (): FaceTintUniforms => ({ faceFade: { value: 1 }, hoverTint: { value: new Color() }, selectedTint: { value: new Color() } });

const luminance = (color: Color) => 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;

/**
 * The fill of a selected face: `share` of the selection colour over the body, mixed as CSS mixes (sRGB), lifted to the
 * body's lightness and set back by the tone curve like the thin-wall colour. Mixed in three's linear space and toned, the
 * blue drowned in the grey and the fill read grey-lavender beside the target picture's light blue (review of #718); the
 * mix alone read darker than the body. The lift stops where a lit face no longer reaches the colour through the tone
 * curve (the light theme's fill at about 70 % of the body): past it the fill turns cyan.
 */
export function selectionFill(body: Color, selection: Color, share: number): Color {
  const mixed = body.clone().convertLinearToSRGB().lerp(selection.clone().convertLinearToSRGB(), share).convertSRGBToLinear();
  for (let light = 1; ; light -= 0.05) {
    const lifted = mixed.clone().multiplyScalar(Math.max(1, (light * luminance(body)) / Math.max(luminance(mixed), 1e-6)));
    const fill = beforeTone(lifted.setRGB(Math.min(1, lifted.r), Math.min(1, lifted.g), Math.min(1, lifted.b)));
    if (light <= 0.5 || Math.max(fill.r, fill.g, fill.b) < 0.999) return fill;
  }
}

/** The tint of a model: groups its vertices by face and reads the state the attribute holds (none for a new model). */
export function createFaceTint(vertexFaces: Uint32Array, faces: number, attribute: BufferAttribute, uniforms: FaceTintUniforms): FaceTint {
  const offsets = new Uint32Array(faces + 2);
  for (const face of vertexFaces) offsets[face + 2] = (offsets[face + 2] ?? 0) + 1;
  for (let f = 2; f < offsets.length; f += 1) offsets[f] = (offsets[f] ?? 0) + (offsets[f - 1] ?? 0);
  const vertices = new Uint32Array(vertexFaces.length);
  // Counting sort: offsets[f + 1] runs from the start of face f to its end, which is where face f + 1 starts.
  vertexFaces.forEach((face, v) => {
    const at = offsets[face + 1] ?? 0;
    vertices[at] = v;
    offsets[face + 1] = at + 1;
  });
  // A body drawn again with the same model starts from what its buffer already shows.
  const bytes = attribute.array as Uint8Array;
  const state = new Float32Array(faces * 4);
  for (let f = 0; f < faces; f += 1) {
    const first = vertices[offsets[f] ?? 0] ?? 0;
    if ((offsets[f] ?? 0) < (offsets[f + 1] ?? 0)) for (let n = 0; n < 4; n += 1) state[f * 4 + n] = (bytes[first * 4 + n] ?? 0) / 255;
  }
  uniforms.faceFade.value = 1;
  return { attribute, state, offsets, vertices, uniforms, started: 0 };
}

/**
 * Starts a fade to the new state; `fadeMs` 0 shows it at once. A fade cut short starts from where the faces
 * stand now. Only the vertices of faces whose state changed are written and uploaded.
 */
export function setFaceTint(tint: FaceTint, hovered: number, selected: ReadonlySet<number>, now: number, fadeMs: number): void {
  const { state, offsets, vertices } = tint;
  const bytes = tint.attribute.array as Uint8Array;
  const k = fadeMs > 0 ? Math.min(1, (now - tint.started) / fadeMs) : 1;
  let low = Infinity;
  let high = -1;
  for (let face = 0; face < state.length / 4; face += 1) {
    const i = face * 4;
    const was = [state[i] ?? 0, state[i + 1] ?? 0, state[i + 2] ?? 0, state[i + 3] ?? 0];
    const hover = face === hovered ? 1 : 0;
    const pick = selected.has(face) ? 1 : 0;
    const next = fadeMs > 0 ? [(was[0] ?? 0) + ((was[2] ?? 0) - (was[0] ?? 0)) * k, (was[1] ?? 0) + ((was[3] ?? 0) - (was[1] ?? 0)) * k, hover, pick] : [hover, pick, hover, pick];
    if (next.every((value, n) => value === was[n])) continue;
    state.set(next, i);
    const [a, b, c, d] = next.map((value) => Math.round(value * 255));
    for (let n = offsets[face] ?? 0; n < (offsets[face + 1] ?? 0); n += 1) {
      const v = vertices[n] ?? 0;
      bytes[v * 4] = a ?? 0;
      bytes[v * 4 + 1] = b ?? 0;
      bytes[v * 4 + 2] = c ?? 0;
      bytes[v * 4 + 3] = d ?? 0;
      low = Math.min(low, v);
      high = Math.max(high, v);
    }
  }
  if (high >= 0) {
    // Added to the ranges not yet uploaded (three clears them after the upload).
    tint.attribute.addUpdateRange(low * 4, (high - low + 1) * 4);
    tint.attribute.needsUpdate = true;
  }
  tint.started = now;
  tint.uniforms.faceFade.value = fadeMs > 0 ? 0 : 1;
}

/** Moves the fade on; returns how far it is (0 … 1). */
export function stepFaceTint(tint: FaceTint, now: number, fadeMs: number): number {
  const k = Math.min(1, (now - tint.started) / fadeMs);
  tint.uniforms.faceFade.value = k;
  return k;
}

/** Hooks the tint into a MeshStandardMaterial (onBeforeCompile); the program is shared by every body. */
export function patchFaceTint(shader: WebGLProgramParametersWithUniforms, uniforms: FaceTintUniforms): void {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = `attribute vec4 faceTint;
uniform float faceFade;
uniform vec3 hoverTint;
uniform vec3 selectedTint;
${shader.vertexShader.replace(
  '#include <color_vertex>',
  `#include <color_vertex>
  // As the colour buffer did: hover over the body colour, selection over both.
  vec2 faceWeight = mix(faceTint.xy, faceTint.zw, faceFade);
  vColor.rgb = mix(mix(vColor.rgb, hoverTint, faceWeight.x), selectedTint, faceWeight.y);`,
)}`;
}
