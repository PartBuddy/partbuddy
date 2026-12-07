import { Effect, EffectAttribute } from 'postprocessing';
import {
  BufferGeometry,
  Color,
  CustomBlending,
  DoubleSide,
  Float32BufferAttribute,
  MaxEquation,
  OrthographicCamera,
  RGFormat,
  Scene,
  ShaderMaterial,
  Uniform,
  WebGLRenderTarget,
  type Camera,
  type PerspectiveCamera,
  type Texture,
  type WebGLRenderer,
} from 'three';

/**
 * The outline of a selected face in screen space (UI 2027 B3): offset fat lines along the face's edges broke into dashes
 * where a neighbour wall covered half their width (a face meeting a wall, hingedBox under the hinge rolls). Instead the
 * face is drawn into a mask, red where it is seen (its depth against the composer's), green wherever it lies; the
 * composer then draws a ring of even width around both, the seen one in the selection colour and the rest faintly. The
 * fat lines stay for the frames without a composer (performance profile, turns in the balanced one); there the ring covers them.
 */

/** The selected faces to outline, put here by the view (a portal), drawn only into the mask. */
export const outlineScene = new Scene();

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

// A ring as wide as twice `radius` around the mask's edges: the largest minus the smallest value on a circle of taps.
const ringFragment = /* glsl */ `
uniform sampler2D mask;
uniform bool active;
uniform float radius;
uniform vec3 seenColor;
uniform vec3 hiddenColor;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  outputColor = inputColor;
  if (!active) return;
  vec2 low = texture2D(mask, uv).rg;
  vec2 high = low;
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 0.5235988;
    vec2 tap = texture2D(mask, uv + vec2(cos(a), sin(a)) * radius * texelSize).rg;
    low = min(low, tap);
    high = max(high, tap);
  }
  float seen = high.r - low.r;
  float hidden = (high.g - low.g) * (1.0 - seen);
  // Premultiplied, as the composer's buffer: the tone mapping after it lays it over the gradient.
  outputColor = inputColor * (1.0 - seen - hidden) + vec4(seenColor, 1.0) * seen + vec4(hiddenColor, 1.0) * hidden;
}
`;

export class SelectionOutline extends Effect {
  // Two channels, smoothed by MSAA: the ring's edges come from the mask's, without it they stepped on slants (B3 review).
  private readonly mask = new WebGLRenderTarget(1, 1, { depthBuffer: false, format: RGFormat, samples: 4 });
  private depth: Texture | null = null;
  private camera: Camera | null = null;
  private readonly clear = new Color();

  constructor() {
    super('SelectionOutline', ringFragment, {
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, Uniform>([
        ['mask', new Uniform(null)],
        ['active', new Uniform(false)],
        ['radius', new Uniform(1)],
        ['seenColor', new Uniform(new Color())],
        ['hiddenColor', new Uniform(new Color())],
      ]),
    });
    this.mask.texture.name = 'SelectionOutline.Mask';
    (this.uniforms.get('mask') as Uniform).value = this.mask.texture;
  }

  /** The ring's colours and its width in drawing-buffer pixels. */
  configure(seen: Color, hidden: Color, width: number): void {
    (this.uniforms.get('seenColor')?.value as Color).copy(seen);
    (this.uniforms.get('hiddenColor')?.value as Color).copy(hidden);
    (this.uniforms.get('radius') as Uniform).value = width / 2;
  }

  setCamera(camera: Camera): void {
    this.camera = camera;
  }

  override setDepthTexture(depthTexture: Texture): void {
    this.depth = depthTexture;
  }

  override setSize(width: number, height: number): void {
    this.mask.setSize(width, height);
  }

  override update(renderer: WebGLRenderer): void {
    const active = outlineScene.children.length > 0 && this.depth !== null && this.camera !== null;
    (this.uniforms.get('active') as Uniform).value = active;
    if (!active || !this.camera) return;
    const camera = this.camera as PerspectiveCamera | OrthographicCamera;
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
