import { Effect, EffectAttribute, Pass } from 'postprocessing';
import {
  BufferGeometry,
  Color,
  CustomBlending,
  DoubleSide,
  Float32BufferAttribute,
  HalfFloatType,
  LinearMipmapNearestFilter,
  MaxEquation,
  Mesh,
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
 * composer then draws a ring of even width, mostly inside both, the seen one in the selection colour and the rest faintly,
 * but only while most of the face is out of sight: beside a seen face it read as the face shining through its neighbour. The
 * fat lines stay for the frames without a composer (performance profile, turns in the balanced one); frames with one leave them out.
 * The mask is drawn by a pass of its own before the occlusion, which keeps its deep darkening off the seen face (`liftOcclusion`).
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

// The depth twice: as usual for its slope, and at the centroid for the test. With MSAA a pixel only partly on a triangle
// runs at its centre, outside the triangle; on a face seen edge-on (a bore's tube behind the plate) the depth carried out
// there landed in front of the plate, and the ring drew a dotted line of crumbs along it (UI 2027 SL-3).
const maskVertex = /* glsl */ `
varying float vViewZ;
centroid varying float vInsideZ;
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vViewZ = mvPosition.z;
  vInsideZ = mvPosition.z;
  gl_Position = projectionMatrix * mvPosition;
}
`;

// Seen where the face is not behind what the composer drew. The tolerance takes in the body's own depth, pushed back
// by its polygon offset, and the edge lines drawn on it, pulled forward by theirs (a share of the slope). The slope is
// the smaller of the face's and the drawn surface's: where a curved face turns away behind a flat wall its own grew to
// millimetres, and a bore's tube behind the plate showed as seen dashes along its silhouette. The drawn surface's slope
// spans 2 px each way, past an edge line on the face: the line's own is flat, and a bore wall seen from behind banded.
const maskFragment = /* glsl */ `
#include <packing>
uniform sampler2D sceneDepth;
uniform float cameraNear;
uniform float cameraFar;
uniform bool ortho;
uniform vec2 depthScale;
uniform int fringe;
varying float vViewZ;
centroid varying float vInsideZ;
float sceneViewZ(ivec2 at) {
  float depth = texelFetch(sceneDepth, at, 0).r;
  return ortho ? orthographicDepthToViewZ(depth, cameraNear, cameraFar) : perspectiveDepthToViewZ(depth, cameraNear, cameraFar);
}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy * depthScale);
  float sceneZ = sceneViewZ(at);
  float slope = fwidth(vViewZ);
  // Only where the face turns away is its slope worth checking (four more reads; a large face seen flat costs none).
  if (slope > 0.001 * abs(vInsideZ)) {
    ivec2 x = ivec2(2, 0);
    ivec2 y = ivec2(0, 2);
    slope = min(slope, 0.25 * (abs(sceneViewZ(at + x) - sceneViewZ(at - x)) + abs(sceneViewZ(at + y) - sceneViewZ(at - y))));
  }
  // The farthest around: the edge line on a rim covers the face behind it, and a face that just
  // turns away at a silhouette, or a bore's wall below its rim from behind, still shows as a line of even width.
  ivec2 right = ivec2(fringe, 0);
  ivec2 up = ivec2(0, fringe);
  ivec2 rise = ivec2(int(0.7 * float(fringe) + 0.5));
  ivec2 fall = ivec2(rise.x, -rise.y);
  float farZ = min(sceneZ, min(min(sceneViewZ(at + right), sceneViewZ(at - right)), min(sceneViewZ(at + up), sceneViewZ(at - up))));
  farZ = min(farZ, min(min(sceneViewZ(at + rise), sceneViewZ(at - rise)), min(sceneViewZ(at + fall), sceneViewZ(at - fall))));
  // The slope counts for the face's front only. Its back lies behind the wall it bounds: past a bore's rim the slope let the
  // tube through by a pixel here and three there, and the ring stepped and doubled (SL-2).
  float tolerance = 0.0005 * abs(vInsideZ) + (gl_FrontFacing ? 2.0 * slope : 0.0);
  gl_FragColor = vec4(vInsideZ >= farZ - tolerance ? 1.0 : 0.0, 1.0, 0.0, 1.0);
}
`;

const maskUniforms = {
  sceneDepth: { value: null as Texture | null },
  cameraNear: { value: 0.5 },
  cameraFar: { value: 5000 },
  ortho: { value: false },
  // Scene depth pixels per mask pixel: 1, but more for the small square mask of the seen share.
  depthScale: { value: new Vector2(1, 1) },
  // How far (pixels) a face counts as seen beside what covers it: as wide as the ring's inner part.
  fringe: { value: 2 },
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
uniform sampler2D share;
// The hidden ring helps find a face that is mostly out of sight. Beside a face that is mostly seen, its hidden rest read as
// shining through the wall in front (hingedBox at its neighbour wall, a bore's tube behind the plate; studio look rests).
// The share mask's last mip level is its mean: red over green is the part of the face that is seen.
float hiddenWeight() {
  vec2 whole = textureLod(share, vec2(0.5), 8.0).rg;
  return 1.0 - smoothstep(0.1, 0.4, whole.r / max(whole.g, 1e-6));
}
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
  // The soft inner edge of the ring, where the face is barely wider than its two rings: a pixel between them is partly
  // ring, and the tone mapping turned that mix darker than either (a short bore wall from behind: a double band). With
  // the face's other edge within 1.5 px past the ring on the opposite side, it is all ring. Only there: 8 more taps.
  if (seen > 0.0 && seen < 1.0) {
    for (int i = 0; i < 4; i++) {
      float a = float(i) * 0.7853982;
      vec2 d = vec2(cos(a), sin(a)) * (radius + 1.5) * texelSize;
      seen = max(seen, here.r * (1.0 - max(texture2D(mask, uv + d).r, texture2D(mask, uv - d).r)));
    }
  }
  float hidden = ring.g * (1.0 - seen) * hiddenWeight();
  // Premultiplied, as the composer's buffer: the tone mapping after it lays it over the gradient.
  outputColor = inputColor * (1.0 - seen - hidden) + vec4(seenColor, 1.0) * seen + vec4(hiddenColor, 1.0) * hidden;
}
`;

// Where N8AO 2.1.0's composite declares its inputs and has its final occlusion.
const AO_INPUTS = 'uniform sampler2D tDiffuse;';
const AO_FINAL = 'finalAo = mix(finalAo, 1.0, fogFactor);';
// On a seen selected face the occlusion goes no deeper than this (a smooth floor, 0.2 wide): a bore's navy and black
// specks come off, the soft occlusion of a large wall stays as it is (it lies above the floor; review of the bore fix).
const OCCLUSION_FLOOR = 0.4;
// A smooth maximum of the occlusion and the floor, where the mask sees a selected face (selectionLift 1 with one, else 0).
const AO_LIFT = `        float liftH = clamp(0.5 + 0.5 * (finalAo - ${OCCLUSION_FLOOR.toFixed(2)}) / 0.2, 0.0, 1.0);
        float liftAo = mix(${OCCLUSION_FLOOR.toFixed(2)}, finalAo, liftH) + 0.2 * liftH * (1.0 - liftH);
        finalAo = mix(finalAo, liftAo, selectionLift * texture2D(selectionMask, vUv).r);`;

/** The parts of N8AO's pass (n8ao.d.ts) the lift touches. */
interface OcclusionComposite {
  configureEffectCompositer(...args: unknown[]): void;
  standardCompositerMaterial: ShaderMaterial | null;
  neuralCompositerMaterial: ShaderMaterial | null;
}

/**
 * How much deeper (pixels) the ring reaches into the face: the dark silhouette hull (silhouette.ts) reaches exactly as far
 * past a rim as the ring's three fifths, and its smoothed edge showed as a dark hairline inside the ring of a bore.
 */
const HULL_COVER = 0.75;

/** Runs a drawing between the composer's passes, without touching its buffers. */
class MaskPass extends Pass {
  constructor(private readonly draw: (renderer: WebGLRenderer) => void) {
    super('SelectionOutline.MaskPass');
    this.needsSwap = false;
  }

  override render(renderer: WebGLRenderer): void {
    this.draw(renderer);
  }
}

export class SelectionOutline extends Effect {
  // Two channels, smoothed by MSAA: the ring's edges come from the mask's, without it they stepped on slants (B3 review).
  private readonly mask = new WebGLRenderTarget(1, 1, { depthBuffer: false, format: RGFormat, samples: 4 });
  // The mask again, 256 square, for the seen share: its mipmaps average exactly. Those of the screen-sized mask (odd
  // sizes on the way down) lost a bore before the last level (Quadro, ANGLE). Half floats: in 8 bits a small face averaged to 0.
  private readonly share = new WebGLRenderTarget(256, 256, {
    depthBuffer: false,
    format: RGFormat,
    type: HalfFloatType,
    generateMipmaps: true,
    minFilter: LinearMipmapNearestFilter,
  });
  private depth: Texture | null = null;
  private camera: Camera | null = null;
  private scene: Object3D | null = null;
  private readonly clear = new Color();
  // What the mask in the buffer was drawn from (depthKey plus the outlined faces); null draws it anew. A hover frame
  // changes neither, so it keeps the mask instead of drawing and resolving it again (UHD 770: ~0.6 ms a frame).
  private drawn: number[] | null = null;
  private readonly key: number[] = [];
  private readonly size = new Vector2();
  /** Draws the mask; the composer runs it before the occlusion, which reads the mask the same frame. */
  readonly maskPass: Pass;
  // For the occlusion's composite: the mask, and how much of the occlusion comes off where it sees a selected face (0 without one).
  private readonly occlusion = { mask: new Uniform<Texture | null>(null), lift: new Uniform(0) };

  constructor() {
    super('SelectionOutline', ringFragment, {
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, Uniform>([
        ['mask', new Uniform(null)],
        ['share', new Uniform(null)],
        ['active', new Uniform(false)],
        ['radius', new Uniform(1)],
        ['outside', new Uniform(1)],
        ['seenColor', new Uniform(new Color())],
        ['hiddenColor', new Uniform(new Color())],
      ]),
    });
    this.mask.texture.name = 'SelectionOutline.Mask';
    (this.uniforms.get('mask') as Uniform).value = this.mask.texture;
    this.share.texture.name = 'SelectionOutline.Share';
    (this.uniforms.get('share') as Uniform).value = this.share.texture;
    this.occlusion.mask.value = this.mask.texture;
    this.maskPass = new MaskPass((renderer) => {
      this.drawMask(renderer);
    });
  }

  /** The ring's colours and its width in drawing-buffer pixels, three fifths of it (and HULL_COVER) inside the face. */
  configure(seen: Color, hidden: Color, width: number): void {
    (this.uniforms.get('seenColor')?.value as Color).copy(seen);
    (this.uniforms.get('hiddenColor')?.value as Color).copy(hidden);
    (this.uniforms.get('radius') as Uniform).value = width * 0.6 + HULL_COVER;
    (this.uniforms.get('outside') as Uniform).value = width * 0.4;
    maskUniforms.fringe.value = Math.round(width * 0.6);
    this.drawn = null;
  }

  /** The scene whose depth the mask is tested against, and the camera that draws it. */
  setView(scene: Object3D, camera: Camera): void {
    this.scene = scene;
    this.camera = camera;
  }

  /**
   * Lets the occlusion's composite (N8AO 2.1.0) read the mask: where it sees a selected face, the deep occlusion comes off.
   * In a bore it had turned the fill navy, with black specks (its noise to the power of its intensity). N8AO builds the
   * composite anew when half resolution or the camera type changes; its materials share one uniforms object.
   */
  liftOcclusion(pass: OcclusionComposite): void {
    const patch = (material: ShaderMaterial | null) => {
      if (!material || material.fragmentShader.includes('selectionLift')) return;
      if (!material.fragmentShader.includes(AO_INPUTS) || !material.fragmentShader.includes(AO_FINAL)) {
        console.warn('PartBuddy: the occlusion composite changed, a selected face keeps its full occlusion');
        return;
      }
      material.fragmentShader = material.fragmentShader
        .replace(AO_INPUTS, () => `${AO_INPUTS}\nuniform sampler2D selectionMask;\nuniform float selectionLift;`)
        .replace(AO_FINAL, () => `${AO_FINAL}\n${AO_LIFT}`);
      material.uniforms.selectionMask = this.occlusion.mask;
      material.uniforms.selectionLift = this.occlusion.lift;
      material.needsUpdate = true;
    };
    const configure = pass.configureEffectCompositer.bind(pass);
    pass.configureEffectCompositer = (...args: unknown[]) => {
      configure(...args);
      patch(pass.standardCompositerMaterial);
      patch(pass.neuralCompositerMaterial);
    };
    patch(pass.standardCompositerMaterial);
    patch(pass.neuralCompositerMaterial);
  }

  override setDepthTexture(depthTexture: Texture): void {
    this.depth = depthTexture;
    this.drawn = null;
  }

  override setSize(width: number, height: number): void {
    this.mask.setSize(width, height);
    this.drawn = null;
  }

  /** Draws the mask when its key changed (`maskPass`), before the occlusion and the ring read it. */
  drawMask(renderer: WebGLRenderer): void {
    const active = outlineScene.children.length > 0 && this.depth !== null && this.camera !== null && this.scene !== null;
    (this.uniforms.get('active') as Uniform).value = active;
    this.occlusion.lift.value = active ? 1 : 0;
    if (!active || !this.camera || !this.scene) return;
    const camera = this.camera as PerspectiveCamera | OrthographicCamera;
    // shortcut: fat lines are left out, as for the occlusion (depthKey); a hover line reaches past a body's silhouette by
    // about a pixel, so a mask drawn while one showed keeps that pixel until the next change. Add lines if that ever shows.
    depthKey(this.scene, camera, this.size.set(this.mask.width, this.mask.height), this.key);
    for (const face of outlineScene.children) if (face instanceof Mesh && face.geometry instanceof BufferGeometry) this.key.push(face.id, face.geometry.id);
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
    maskUniforms.depthScale.value.set(1, 1);
    renderer.render(outlineScene, camera);
    renderer.setRenderTarget(this.share);
    renderer.clear(true, false, false);
    maskUniforms.depthScale.value.set(this.mask.width / this.share.width, this.mask.height / this.share.height);
    renderer.render(outlineScene, camera);
    renderer.setClearColor(this.clear, alpha);
    renderer.setRenderTarget(target);
  }

  override dispose(): void {
    this.mask.dispose();
    this.share.dispose();
    super.dispose();
  }
}
