/**
 * The surface of a printed part in the shader ("As printed"): layer lines along the print direction, the tracks of the top
 * layer, carbon fibres. No geometry and no slicer: a height along the build direction in the body's own millimetres.
 *
 * One bead is a small texture the graphics card averages with distance (mipmaps), and the slope lost in that average comes
 * back as roughness (Toksvig/LEAN), so the lines neither shimmer nor beat against the pixels. After partforge's
 * patterns.js (github.com/pixiteapps/partforge, MIT).
 */
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, Vector3, type WebGLProgramParametersWithUniforms } from 'three';

/** One set per body for its whole life: the material binds them once. */
export interface LayerUniforms {
  /** Build direction in the body's coordinates, unit length. */
  layerUp: { value: Vector3 };
  layerHeight: { value: number };
  trackWidth: { value: number };
  layerDepth: { value: number };
  fibre: { value: number };
  bead: { value: DataTexture };
}

let beadTexture: DataTexture | null = null;
/** Across one bead: how deep the groove is (R), the slope (G) and its square (B). */
function bead(): DataTexture {
  if (beadTexture) return beadTexture;
  const size = 256;
  const data = new Uint8Array(size * 4);
  for (let i = 0; i < size; i += 1) {
    const t = ((i + 0.5) / size) * 2 - 1;
    const groove = Math.min(1, (1 - Math.abs(t)) / 0.35);
    const slope = Math.max(-3, Math.min(3, t / Math.sqrt(Math.max(1 - t * t, 0.04))));
    data.set([groove * groove * (3 - 2 * groove) * 255, (slope / 6 + 0.5) * 255, ((slope * slope) / 9) * 255, 255].map(Math.round), i * 4);
  }
  beadTexture = new DataTexture(data, size, 1, RGBAFormat);
  beadTexture.wrapS = RepeatWrapping;
  beadTexture.magFilter = LinearFilter;
  beadTexture.minFilter = LinearMipmapLinearFilter;
  beadTexture.generateMipmaps = true;
  beadTexture.needsUpdate = true;
  return beadTexture;
}

export const layerUniforms = (): LayerUniforms => ({ layerUp: { value: new Vector3(0, 0, 1) }, layerHeight: { value: 0.2 }, trackWidth: { value: 0.42 }, layerDepth: { value: 1 }, fibre: { value: 0 }, bead: { value: bead() } });

const HEAD = /* glsl */ `
varying vec3 vPrintAt;
varying vec3 vPrintNormal;
uniform mat3 normalMatrix;
uniform vec3 layerUp;
uniform float layerHeight, trackWidth, layerDepth, fibre;
uniform sampler2D bead;
vec3 printNormal;
float printShade, printRough, printFibre;
float hash1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// Groove, slope and the variance of the slope the average lost; half a mip softer than the pixel asks for.
vec3 beadAt(float x) {
  vec3 p = textureGrad(bead, vec2(fract(x), 0.5), vec2(dFdx(x) * 1.5, 0.0), vec2(dFdy(x) * 1.5, 0.0)).rgb;
  float slope = p.g * 6.0 - 3.0;
  return vec3(p.r, slope, max(p.b * 9.0 - slope * slope, 0.0));
}
// Strokes up to a quarter of a millimetre long (times size), averaged over the pixel: how much they cover. They only
// change its colour: leaning strokes caught the light and shimmered.
float strokes(vec2 p, vec2 dx, vec2 dy, float size) {
  const vec2 cell = vec2(0.34, 0.07);
  float sum = 0.0;
  for (int i = 0; i < 4; i++) {
    float turn = float(i) * 0.3 - 0.45;
    mat2 m = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) / size;
    vec2 q = m * p + float(i) * vec2(3.71, 1.93), id = floor(q / cell);
    vec2 wide = max(abs(m * dx) + abs(m * dy), vec2(1e-5));
    vec3 key = vec3(id, float(i) * 17.0);
    vec2 reach = vec2(mix(0.05, 0.13, hash3(key)), 0.0045);
    vec2 at = q - (id + 0.5) * cell - (vec2(hash3(key + 5.0), hash3(key + 9.0)) - 0.5) * (cell - 2.0 * reach);
    vec2 part = clamp((min(reach, at + wide * 0.5) - max(-reach, at - wide * 0.5)) / wide, 0.0, 1.0);
    // Some lie at the surface, others show through the plastic.
    sum += part.x * part.y * mix(0.25, 1.0, hash3(key + 21.0));
  }
  return sum;
}
// How much of their grey the strokes bring: half as much on black, where they stood out too much (decided 2027-01-02), and on
// light plastic, where they shimmered from a middle distance.
float fibreStrength(vec3 ground) {
  float light = dot(ground, vec3(0.2126, 0.7152, 0.0722));
  return mix(mix(0.25, 0.55, smoothstep(0.03, 0.06, light)), 0.28, smoothstep(0.22, 0.42, light));
}
void printedSurface() {
  vec3 n = normalize(vPrintNormal), printDx = dFdx(vPrintAt), printDy = dFdy(vPrintAt);
  float c = dot(n, layerUp), s = sqrt(max(0.0, 1.0 - c * c));
  float z = dot(vPrintAt, layerUp) / layerHeight, id = floor(z);
  // Flat faces have no lines across; they show the tracks of their layer.
  float wall = smoothstep(0.10, 0.30, s);
  vec3 layer = beadAt(z), rise = s > 1e-3 ? (layerUp - n * c) / s : vec3(0.0);
  float near = 1.0 - smoothstep(0.25, 0.6, fwidth(z));
  // No layer is quite like the next.
  float vary = near > 0.0 ? ((hash1(id) - 0.5) * 0.05 + (noise3(vPrintAt * 0.35 + id * 7.3) - 0.5) * 0.06) * near : 0.0;
  float k = 0.34 * layerDepth * wall;
  printNormal = normalize(n + rise * (layer.y * k + vary * layerDepth * wall));
  printShade = mix(1.0, layer.x, 0.30 * layerDepth * wall);
  printRough = layer.z * k * k;
  // The tracks of a top layer: at 45 degrees, one line width apart.
  vec3 a = normalize(abs(layerUp.z) < 0.9 ? cross(layerUp, vec3(0, 0, 1)) : cross(layerUp, vec3(0, 1, 0)));
  vec3 across = normalize(a + cross(layerUp, a));
  float flat_ = 0.11 * layerDepth * (1.0 - wall);
  vec3 track = beadAt(dot(vPrintAt, across) / trackWidth);
  printNormal = normalize(printNormal + across * track.y * flat_);
  printShade *= mix(1.0, track.x, flat_);
  printRough += track.z * flat_ * flat_;
  // Chopped carbon fibres: single short strokes, mostly along the track, that fade to a fine grain with distance.
  printFibre = 0.0;
  if (fibre > 0.0) {
    // On the axes of the body the face lies along most: following the normal they tore apart on roundings.
    vec3 b = cross(layerUp, a);
    bool top = abs(c) > 0.85;
    vec3 along = top ? normalize(a - b) : abs(dot(n, a)) > abs(dot(n, b)) ? b : a, over = top ? across : layerUp;
    vec2 p = vec2(dot(vPrintAt, along), dot(vPrintAt, over));
    vec2 dx = vec2(dot(printDx, along), dot(printDx, over)), dy = vec2(dot(printDy, along), dot(printDy, over));
    float pixel = max(length(dx), length(dy)), far = smoothstep(0.012, 0.04, pixel);
    float one = far < 1.0 ? strokes(p, dx, dy, 1.0) * (1.0 - far) : 0.0;
    float grain = far > 0.0 && pixel < 0.2 ? strokes(p, dx, dy, 3.5) * far * (1.0 - smoothstep(0.08, 0.2, pixel)) : 0.0;
    printFibre = (one + grain * 0.6) * fibre;
    // The carbon between them greys the plastic too.
    printShade *= 1.0 - 0.18 * fibre;
  }
}
`;

/** Hooks the printed surface into a MeshPhysicalMaterial (onBeforeCompile), beside `patchFaceTint`. */
export function patchLayerLines(shader: WebGLProgramParametersWithUniforms, uniforms: LayerUniforms): void {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = `varying vec3 vPrintAt;
varying vec3 vPrintNormal;
${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPrintAt = position;\n  vPrintNormal = normal;')}`;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${HEAD}`)
    .replace('#include <color_fragment>', '#include <color_fragment>\n  printedSurface();\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09), min(printFibre, 1.0) * fibreStrength(diffuseColor.rgb)) * printShade;')
    .replace(
      '#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\n  float printAlpha = roughnessFactor * roughnessFactor;\n  roughnessFactor = clamp(sqrt(sqrt(max(printAlpha * printAlpha + printRough, 1e-4))), 0.05, 1.0);',
    )
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize(normalMatrix * printNormal);');
}
