import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { Box3, CanvasTexture, Color, DoubleSide, type Mesh, NoBlending, OrthographicCamera, type Scene, ShaderMaterial, SRGBColorSpace, type Texture, Vector3, type WebGLRenderer, WebGLRenderTarget } from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { HorizontalBlurShader } from 'three/examples/jsm/shaders/HorizontalBlurShader.js';
import { VerticalBlurShader } from 'three/examples/jsm/shaders/VerticalBlurShader.js';

import type { BodyModel } from '../state/store';

/**
 * The look of the view (studio look, UI 2027 B3, after Onshape, Fusion and Shapr3D): a quiet gradient
 * behind the part, a sky light from above (Z up) that sets top and bottom faces apart, and a soft
 * contact shadow on the floor right under the part. Everything follows the design tokens; nothing takes clicks.
 */

/** Sky light from above and a darker bounce from below, in model space (Z up). */
export function SkyLight({ sky, ground }: { sky: Color; ground: Color }) {
  return <hemisphereLight args={[sky, ground, 0.45]} position={[0, 0, 1]} />;
}

/**
 * The gradient behind the scene when it draws straight to the canvas (performance profile); the
 * composer lays it in itself (PostEffects). An sRGB texture is drawn without tone mapping, so the
 * token colours stay exact.
 */
export function StudioBackground({ top, bottom }: { top: Color; bottom: Color }) {
  const scene = useThree((state) => state.scene);
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    const release = gradientBackground(scene, top, bottom);
    invalidate();
    return release;
  }, [scene, top, bottom, invalidate]);
  return null;
}

/** The gradient as an sRGB texture, drawn without tone mapping, so the token colours stay exact; null without a 2D canvas. */
export function gradientTexture(top: Color, bottom: Color): CanvasTexture | null {
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const gradient = context.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, `#${top.getHexString(SRGBColorSpace)}`);
  gradient.addColorStop(1, `#${bottom.getHexString(SRGBColorSpace)}`);
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Sets the gradient as the scene's background; outside the component, whose hook values stay immutable. */
function gradientBackground(scene: Scene, top: Color, bottom: Color): () => void {
  const texture = gradientTexture(top, bottom);
  scene.background = texture;
  return () => {
    scene.background = null;
    texture?.dispose();
  };
}

/** Box around every body, or null for an empty design. */
function boxOf(bodies: BodyModel[]): Box3 | null {
  const box = new Box3();
  for (const body of bodies) {
    const geometry = body.model.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    if (geometry.boundingBox) box.union(geometry.boundingBox);
  }
  return box.isEmpty() ? null : box;
}

/** Where the part stands: its box centre, radius and lowest point. */
function usePlacement(bodies: BodyModel[]) {
  return useMemo(() => {
    const box = boxOf(bodies);
    if (!box) return null;
    const center = box.getCenter(new Vector3());
    const size = box.getSize(new Vector3());
    return { center, radius: Math.max(size.length() / 2, 1), floor: box.min.z };
  }, [bodies]);
}

/** Nearly straight down, a hair to the side so vertical faces do not shade alike. */
const OVERHEAD = new Vector3(0.12, -0.08, 1).normalize();

/** A soft light from overhead: it brightens the tops a little. Throws no shadow; the floor has its own (SoftShadow). */
export function OverheadLight({ bodies, intensity }: { bodies: BodyModel[]; intensity: number }) {
  const placement = usePlacement(bodies);
  const position = useMemo(() => (placement ? placement.center.clone().addScaledVector(OVERHEAD, placement.radius * 4) : OVERHEAD.clone()), [placement]);
  return <directionalLight position={position} intensity={intensity} />;
}

/** How the contact shadow is made, relative to the part's radius R. */
const contact = {
  // Side of the floor patch that holds the shadow.
  span: 3,
  // Height above the floor at which a part throws no shadow any more.
  reach: 0.8,
  // Blur steps as a share of the map's side (each pass reaches four steps): a wide pass that spreads the
  // shadow about 0.2 R beyond the part, then a narrow one that smooths the steps of the first.
  blur: [0.02, 0.008],
};

/** Writes how close each point of the part is to the floor (1 on it, 0 at `reach`) into every channel. */
const heightMaterial = () =>
  new ShaderMaterial({
    side: DoubleSide,
    blending: NoBlending,
    vertexShader: /* glsl */ `void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `void main() { float a = 1.0 - gl_FragCoord.z; gl_FragColor = vec4(a * a); }`,
  });

/**
 * The soft contact shadow (UI 2027 B3): the bodies seen from under the floor by an orthographic camera,
 * blurred, laid on the floor as a darkening. drei's ContactShadows cannot do this with Z up (its blur
 * plane is fixed in Y-up world space, found 2026-11-06), so the blur here draws full-screen quads of its
 * own. Drawn once per change of the bodies, not per frame: the camera does not matter to it. `size` is
 * the side of the shadow map in texels.
 */
export function SoftShadow({ bodies, meshes, previews, color, opacity, size }: { bodies: BodyModel[]; meshes: RefObject<(Mesh | null)[]>; previews: RefObject<(Mesh | null)[]>; color: Color; opacity: number; size: number }) {
  const placement = usePlacement(bodies);
  const invalidate = useThree((state) => state.invalidate);
  const parts = useMemo(() => {
    const targets = [new WebGLRenderTarget(size, size), new WebGLRenderTarget(size, size)] as const;
    const input = { value: null as Texture | null };
    const step = { value: 0 };
    const blur = { depthTest: false, depthWrite: false };
    const horizontal = new ShaderMaterial({ ...HorizontalBlurShader, ...blur, uniforms: { tDiffuse: input, h: step } });
    const vertical = new ShaderMaterial({ ...VerticalBlurShader, ...blur, uniforms: { tDiffuse: input, v: step } });
    return { targets, horizontal, vertical, input, step, quad: new FullScreenQuad(), height: heightMaterial(), camera: new OrthographicCamera() };
  }, [size]);
  useEffect(
    () => () => {
      for (const target of parts.targets) target.dispose();
      parts.horizontal.dispose();
      parts.vertical.dispose();
      parts.height.dispose();
      parts.quad.dispose();
    },
    [parts],
  );
  const dirty = useRef(true);
  useEffect(() => {
    dirty.current = true;
    invalidate();
  }, [bodies, placement, parts, invalidate]);

  useFrame(({ gl }) => {
    if (!dirty.current || !placement) return;
    dirty.current = false;
    drawContactShadow(gl, parts, placement, [...meshes.current, ...previews.current]);
  });

  if (!placement) return null;
  const span = placement.radius * contact.span;
  return (
    // Just under the grid, so the grid lines stay on top; never picked. Mirrored in X: the shadow camera looks
    // up from under the floor, so its picture is mirrored (a mirrored projection would defeat its frustum
    // culling). three keeps the front face up for a mirrored matrix.
    <mesh name="contact shadow" position={[placement.center.x, placement.center.y, placement.floor - 0.02]} scale={[-1, 1, 1]} raycast={() => undefined}>
      <planeGeometry args={[span, span]} />
      {/* alphaMap reads the green channel, where the blurred closeness lies. */}
      <meshBasicMaterial color={color} alphaMap={parts.targets[0].texture} transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
}

interface ShadowParts {
  targets: readonly [WebGLRenderTarget, WebGLRenderTarget];
  horizontal: ShaderMaterial;
  vertical: ShaderMaterial;
  /** The blur's input texture and step, shared by both blur materials. */
  input: { value: Texture | null };
  step: { value: number };
  quad: FullScreenQuad;
  height: ShaderMaterial;
  camera: OrthographicCamera;
}

/** Outside the component: it writes three.js state the compiler keeps immutable inside hooks. */
function drawContactShadow(gl: WebGLRenderer, parts: ShadowParts, placement: { center: Vector3; radius: number; floor: number }, meshes: (Mesh | null)[]): void {
  const { targets, camera, height, quad } = parts;
  const half = (placement.radius * contact.span) / 2;
  camera.left = -half;
  camera.right = half;
  camera.top = half;
  camera.bottom = -half;
  camera.near = 0;
  camera.far = placement.radius * contact.reach;
  camera.up.set(0, 1, 0);
  camera.position.set(placement.center.x, placement.center.y, placement.floor - placement.radius * 1e-3);
  camera.lookAt(placement.center.x, placement.center.y, placement.floor + 1);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const previous = gl.getRenderTarget();
  const autoClear = gl.autoClear;
  const clear = gl.getClearColor(new Color());
  const clearAlpha = gl.getClearAlpha();
  gl.autoClear = false;
  gl.setClearColor(new Color(0, 0, 0), 0);
  gl.setRenderTarget(targets[0]);
  gl.clear();
  for (const mesh of meshes) {
    // A body a preview stands for keeps its mesh for picking alone.
    if (!mesh || mesh.userData.replaced) continue;
    const own = mesh.material;
    mesh.material = height;
    gl.render(mesh, camera);
    mesh.material = own;
  }
  // Blur back and forth between the two targets; the result ends in the first, which the floor shows.
  for (const spread of contact.blur) {
    parts.step.value = spread;
    parts.input.value = targets[0].texture;
    quad.material = parts.horizontal;
    gl.setRenderTarget(targets[1]);
    quad.render(gl);
    parts.input.value = targets[1].texture;
    quad.material = parts.vertical;
    gl.setRenderTarget(targets[0]);
    quad.render(gl);
  }
  gl.setRenderTarget(previous);
  gl.setClearColor(clear, clearAlpha);
  gl.autoClear = autoClear;
}
