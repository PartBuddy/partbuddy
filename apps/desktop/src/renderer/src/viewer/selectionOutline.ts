import { Effect, EffectAttribute } from 'postprocessing';
import {
  BufferGeometry,
  Color,
  CustomBlending,
  DoubleSide,
  Float32BufferAttribute,
  MaxEquation,
  type Mesh,
  type Object3D,
  OrthographicCamera,
  RGFormat,
  Scene,
  ShaderMaterial,
  Uniform,
  Vector2,
  WebGLRenderTarget,
  type Camera,
  type PerspectiveCamera,
  type Texture,
  type WebGLRenderer,
} from 'three';

import { depthKey, same } from './depthKey';

/**
 * The outline of a selected face in screen space (UI 2027 B3): offset fat lines along the face's edges broke into dashes
 * where a neighbour wall covered half their width (a face meeting a wall, hingedBox under the hinge rolls). Instead the
 * face is drawn into a mask, red where it is seen (its depth against the composer's), green wherever it lies; the
 * composer then draws a ring of even width, mostly inside both, the seen one in the selection colour and the rest faintly. The
 * fat lines stay for the frames without a composer (performance profile, turns in the balanced one); frames with one leave them out.
 */

/** The selected faces to outline, put here by the view (a portal), drawn only into the mask. */
export const outlineScene = new Scene();

/** The fat lines of selected faces (Viewer.tsx), hidden in the frames the composer draws: its ring replaces them. */
export const outlineLines = new Set<Object3D>();

/** One face of a body as a geometry of its own: its triangles, with their vertices copied. */
export function faceGeometry(positions: ArrayLike<number>, index: ArrayLike<number>, triangleFaces: ArrayLike<number>, face: number): BufferGeometry {
  const renumbered = new Map<number, number>();
  const points: number[] = [];
  const triangles: number[] = [];
  for (let t = 0; t < triangleFaces.length; t += 1) {
    if (triangleFaces[t] !== face) continue;
    for (let k = 0; k < 3; k += 1) {
      const v = index[t * 3 + k] ?? 0;
      let n = renumbered.get(v);
      if (n === undefined) {
        n = renumbered.size;
        renumbered.set(v, n);
        points.push(positions[v * 3] ?? 0, positions[v * 3 + 1] ?? 0, positions[v * 3 + 2] ?? 0);
      }
      triangles.push(n);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setIndex(triangles);
  return geometry;
}

const maskVertex = /* glsl */ `
varying float vViewZ;
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vViewZ = mvPosition.z;
  gl_Position = projectionMatrix * mvPosition;
}
`;

// Seen where the face is not behind what the composer drew. The tolerance takes in the body's own depth, pushed back
// by its polygon offset, and the edge lines drawn on it, pulled forward by theirs (a share of the face's slope).
const maskFragment = /* glsl */ `
#include <packing>
uniform sampler2D sceneDepth;
uniform float cameraNear;
uniform float cameraFar;
uniform bool ortho;
varying float vViewZ;
void main() {
  float depth = texelFetch(sceneDepth, ivec2(gl_FragCoord.xy), 0).r;
  float sceneZ = ortho ? orthographicDepthToViewZ(depth, cameraNear, cameraFar) : perspectiveDepthToViewZ(depth, cameraNear, cameraFar);
  float tolerance = 0.0005 * abs(vViewZ) + 2.0 * fwidth(vViewZ);
  gl_FragColor = vec4(vViewZ >= sceneZ - tolerance ? 1.0 : 0.0, 1.0, 0.0, 1.0);
}
`;

const maskUniforms = {
  sceneDepth: { value: null as Texture | null },
  cameraNear: { value: 0.5 },
  cameraFar: { value: 5000 },
  ortho: { value: false },
};

/** All faces in the mask share it; both sides, without a depth test, the brightest value wins. */
export const outlineMaskMaterial = new ShaderMaterial({
  uniforms: maskUniforms,
  vertexShader: maskVertex,
  fragmentShader: maskFragment,
  side: DoubleSide,
  depthTest: false,
  depthWrite: false,
  blending: CustomBlending,
  blendEquation: MaxEquation,
});

// A ring around the mask's edges, `radius` into the face (the smallest value on a circle of taps) and `outside` out of
// it (the largest of four taps): the largest minus the smallest. Centred on the edge, the rings of both sides merged
// where the face is a few pixels wide (seen edge-on: twice as wide, a hole at a slant: a filled capsule; B3 review). The
// thin outer part covers the outer half of the body's edge lines and keeps a face seen exactly edge-on a line. 8 + 4 taps:
// as many as the centred ring had, so it costs what that did.
const ringFragment = /* glsl */ `
uniform sampler2D mask;
uniform bool active;
uniform float radius;
uniform float outside;
uniform vec3 seenColor;
uniform vec3 hiddenColor;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  outputColor = inputColor;
  if (!active) return;
  vec2 here = texture2D(mask, uv).rg;
  vec2 x = vec2(outside * texelSize.x, 0.0);
  vec2 y = vec2(0.0, outside * texelSize.y);
  vec2 high = max(here, max(max(texture2D(mask, uv + x).rg, texture2D(mask, uv - x).rg), max(texture2D(mask, uv + y).rg, texture2D(mask, uv - y).rg)));
  // No face near (red never exceeds green): the ring is 0 here, the 8 inner taps would not change that.
  if (high.g == 0.0) return;
  vec2 low = here;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7853982;
    low = min(low, texture2D(mask, uv + vec2(cos(a), sin(a)) * radius * texelSize).rg);
  }
  vec2 ring = high - low;
  float seen = ring.r;
  float hidden = ring.g * (1.0 - seen);
  // Premultiplied, as the composer's buffer: the tone mapping after it lays it over the gradient.
  outputColor = inputColor * (1.0 - seen - hidden) + vec4(seenColor, 1.0) * seen + vec4(hiddenColor, 1.0) * hidden;
}
`;

export class SelectionOutline extends Effect {
  // Two channels, smoothed by MSAA: the ring's edges come from the mask's, without it they stepped on slants (B3 review).
  private readonly mask = new WebGLRenderTarget(1, 1, { depthBuffer: false, format: RGFormat, samples: 4 });
  private depth: Texture | null = null;
  private camera: Camera | null = null;
  private scene: Object3D | null = null;
  private readonly clear = new Color();
  // What the mask in the buffer was drawn from (depthKey plus the outlined faces); null draws it anew. A hover frame
  // changes neither, so it keeps the mask instead of drawing and resolving it again (UHD 770: ~0.6 ms a frame).
  private drawn: number[] | null = null;
  private readonly key: number[] = [];
  private readonly size = new Vector2();

  constructor() {
    super('SelectionOutline', ringFragment, {
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, Uniform>([
        ['mask', new Uniform(null)],
        ['active', new Uniform(false)],
        ['radius', new Uniform(1)],
        ['outside', new Uniform(1)],
        ['seenColor', new Uniform(new Color())],
        ['hiddenColor', new Uniform(new Color())],
      ]),
    });
    this.mask.texture.name = 'SelectionOutline.Mask';
    (this.uniforms.get('mask') as Uniform).value = this.mask.texture;
  }

  /** The ring's colours and its width in drawing-buffer pixels, three fifths of it inside the face. */
  configure(seen: Color, hidden: Color, width: number): void {
    (this.uniforms.get('seenColor')?.value as Color).copy(seen);
    (this.uniforms.get('hiddenColor')?.value as Color).copy(hidden);
    (this.uniforms.get('radius') as Uniform).value = width * 0.6;
    (this.uniforms.get('outside') as Uniform).value = width * 0.4;
  }

  /** The scene whose depth the mask is tested against, and the camera that draws it. */
  setView(scene: Object3D, camera: Camera): void {
    this.scene = scene;
    this.camera = camera;
  }

  override setDepthTexture(depthTexture: Texture): void {
    this.depth = depthTexture;
    this.drawn = null;
  }

  override setSize(width: number, height: number): void {
    this.mask.setSize(width, height);
    this.drawn = null;
  }

  override update(renderer: WebGLRenderer): void {
    const active = outlineScene.children.length > 0 && this.depth !== null && this.camera !== null && this.scene !== null;
    (this.uniforms.get('active') as Uniform).value = active;
    if (!active || !this.camera || !this.scene) return;
    const camera = this.camera as PerspectiveCamera | OrthographicCamera;
    // shortcut: fat lines are left out, as for the occlusion (depthKey); a hover line reaches past a body's silhouette by
    // about a pixel, so a mask drawn while one showed keeps that pixel until the next change. Add lines if that ever shows.
    depthKey(this.scene, camera, this.size.set(this.mask.width, this.mask.height), this.key);
    for (const face of outlineScene.children) this.key.push(face.id, (face as Mesh).geometry.id);
    if (this.drawn !== null && same(this.drawn, this.key)) return;
    this.drawn = [...this.key];
    maskUniforms.sceneDepth.value = this.depth;
    maskUniforms.cameraNear.value = camera.near;
    maskUniforms.cameraFar.value = camera.far;
    maskUniforms.ortho.value = camera instanceof OrthographicCamera;
    const target = renderer.getRenderTarget();
    renderer.getClearColor(this.clear);
    const alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(this.mask);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);
    renderer.render(outlineScene, camera);
    renderer.setClearColor(this.clear, alpha);
    renderer.setRenderTarget(target);
  }

  override dispose(): void {
    this.mask.dispose();
    super.dispose();
  }
}
