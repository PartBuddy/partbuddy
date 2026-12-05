/**
 * Hover and selection tint of a body's faces in the shader (UI 2027 B4). The vertex colours carry the
 * body, change and misfit colours; a small texture holds per face how hovered and how selected it was
 * when the last fade started and where it goes, and one uniform the fade. A hover change so writes a
 * few kilobytes for the bodies it touches, instead of every body's colour buffer on every frame of the fade.
 */
import { Color, DataTexture, FloatType, NearestFilter, RGBAFormat, type WebGLProgramParametersWithUniforms } from 'three';

const WIDTH = 1024;

/** One set per body for its whole life: the material binds them once, a new model only swaps the texture. */
export interface FaceTintUniforms {
  faceState: { value: DataTexture | null };
  faceFade: { value: number };
  /** 0 while no face of the body is or was tinted: the shader then skips the texture. */
  faceTintOn: { value: number };
  hoverTint: { value: Color };
  selectedTint: { value: Color };
}

export interface FaceTint {
  texture: DataTexture;
  uniforms: FaceTintUniforms;
  /** When the running fade started (performance.now); 0 before the first state. */
  started: number;
  /** The fade ends with no face tinted. */
  ending: boolean;
}

export const faceTintUniforms = (): FaceTintUniforms => ({ faceState: { value: null }, faceFade: { value: 1 }, faceTintOn: { value: 0 }, hoverTint: { value: new Color() }, selectedTint: { value: new Color() } });

/** The state texture for a model with this many faces, bound to the uniforms. */
export function createFaceTint(faces: number, uniforms: FaceTintUniforms): FaceTint {
  const width = Math.max(1, Math.min(WIDTH, faces));
  const height = Math.max(1, Math.ceil(faces / WIDTH));
  const texture = new DataTexture(new Float32Array(width * height * 4), width, height, RGBAFormat, FloatType);
  texture.minFilter = NearestFilter;
  texture.magFilter = NearestFilter;
  texture.needsUpdate = true;
  uniforms.faceState.value = texture;
  uniforms.faceTintOn.value = 0;
  return { texture, uniforms, started: 0, ending: true };
}

/**
 * Starts a fade to the new state; `fadeMs` 0 shows it at once. Per face (RGBA): hover and selection at
 * the start of the fade, then at its end. A fade cut short starts from where the faces stand now.
 */
export function setFaceTint(tint: FaceTint, hovered: number, selected: ReadonlySet<number>, now: number, fadeMs: number): void {
  const data = tint.texture.image.data as Float32Array;
  const k = fadeMs > 0 ? Math.min(1, (now - tint.started) / fadeMs) : 1;
  let on = false;
  for (let i = 0; i < data.length; i += 4) {
    const face = i / 4;
    const hover = face === hovered ? 1 : 0;
    const pick = selected.has(face) ? 1 : 0;
    const fromHover = data[i] ?? 0;
    const fromPick = data[i + 1] ?? 0;
    data[i] = fadeMs > 0 ? fromHover + ((data[i + 2] ?? 0) - fromHover) * k : hover;
    data[i + 1] = fadeMs > 0 ? fromPick + ((data[i + 3] ?? 0) - fromPick) * k : pick;
    data[i + 2] = hover;
    data[i + 3] = pick;
    on ||= (data[i] ?? 0) + (data[i + 1] ?? 0) + hover + pick > 0;
  }
  tint.texture.needsUpdate = true;
  tint.started = now;
  tint.uniforms.faceFade.value = fadeMs > 0 ? 0 : 1;
  tint.uniforms.faceTintOn.value = on ? 1 : 0;
  tint.ending = hovered < 0 && selected.size === 0;
}

/** Moves the fade on; at its end a body left without tint stops reading the texture. */
export function stepFaceTint(tint: FaceTint, now: number, fadeMs: number): number {
  const k = Math.min(1, (now - tint.started) / fadeMs);
  tint.uniforms.faceFade.value = k;
  if (k >= 1 && tint.ending) tint.uniforms.faceTintOn.value = 0;
  return k;
}

/** Hooks the tint into a MeshStandardMaterial (onBeforeCompile); the program is shared by every body. */
export function patchFaceTint(shader: WebGLProgramParametersWithUniforms, uniforms: FaceTintUniforms): void {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = `attribute float faceId;
uniform sampler2D faceState;
uniform float faceFade;
uniform float faceTintOn;
uniform vec3 hoverTint;
uniform vec3 selectedTint;
${shader.vertexShader.replace(
  '#include <color_vertex>',
  `#include <color_vertex>
  if (faceTintOn > 0.5) {
    int face = int(faceId + 0.5);
    int width = textureSize(faceState, 0).x;
    vec4 state = texelFetch(faceState, ivec2(face % width, face / width), 0);
    vec2 weight = mix(state.xy, state.zw, faceFade);
    // As the colour buffer did: hover over the body colour, selection over both.
    vColor.rgb = mix(mix(vColor.rgb, hoverTint, weight.x), selectedTint, weight.y);
  }`,
)}`;
}
