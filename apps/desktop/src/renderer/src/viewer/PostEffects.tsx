import type { CameraControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { EffectComposer } from '@react-three/postprocessing';
import { N8AOPostPass } from 'n8ao';
import { Effect } from 'postprocessing';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ACESFilmicToneMapping, Color, SRGBColorSpace, Uniform, Vector2, type Camera, type OrthographicCamera, type PerspectiveCamera, type Scene, type Texture, type WebGLRenderer } from 'three';

import { AO_FRAMES, depthKey, same } from './depthKey';
import { gradientTexture } from './SceneLook';
import { outlineLines, SelectionOutline } from './selectionOutline';
import { viewBand } from './shotTiles';

import type { PostProfile } from './quality';

/**
 * Post-processing of the view (UI 2027 B2): the composer smooths edges (MSAA in its buffer) and adds
 * ambient occlusion (N8AO) at rest. While the camera moves the occlusion is off (motion mode, after
 * xeokit's FastNav) and the resolution stays. Once it rests the occlusion sums a few frames in a row
 * (no grain), then a frame that only changes colours (hover, selection) reuses it instead of computing it again.
 */
const post = {
  // Without a sleep of the controls (a stray update), the camera counts as resting this long after its last change.
  restMs: 600,
  // Occlusion radius in model units (mm), from the part's radius; strength after the prototype (prototyp-viewport.md).
  aoRadiusShare: 0.2,
  aoRadiusMin: 2,
  aoRadiusMax: 30,
  aoIntensity: 4.5,
};

/**
 * three's ACES filmic tone mapping (ShaderChunk tonemapping_pars_fragment, three 0.187, MIT), the
 * curve the renderer applies when it draws straight to the canvas. Inside a composer the renderer
 * tones nothing, so this effect does it at the end. The scene is drawn over a transparent clear, so
 * the buffer holds colour times coverage: toning the colour alone and laying it over the untoned
 * background gives what the renderer draws, also for the grid's fade and smoothed edges. A transparent picture of the view
 * (B13) keeps the coverage as alpha instead (the canvas is premultiplied, as the buffer is).
 */
const toneFragment = /* glsl */ `
vec3 acesFit(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}
vec3 acesFilmic(vec3 color) {
  const mat3 inputMat = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 outputMat = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  return clamp(outputMat * acesFit(inputMat * (color / 0.6)), 0.0, 1.0);
}
// The studio gradient (UI 2027 B3): mixed in sRGB like the CSS gradient of the same tokens, then made linear.
uniform vec3 top;
uniform vec3 bottom;
uniform bool transparent;
// The tile of a larger picture (B13) this frame draws: where its height lies in the whole picture's, for the gradient.
uniform vec2 band;
vec3 linear(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  float a = inputColor.a;
  vec3 toned = a > 0.0 ? acesFilmic(inputColor.rgb / a) * a : vec3(0.0);
  outputColor = transparent ? vec4(toned, a) : vec4(toned + linear(mix(bottom, top, band.x + uv.y * band.y)) * (1.0 - a), 1.0);
}
`;

class SceneToneMapping extends Effect {
  constructor() {
    super('SceneToneMapping', toneFragment, {
      uniforms: new Map<string, Uniform>([
        ['top', new Uniform(new Color())],
        ['bottom', new Uniform(new Color())],
        ['transparent', new Uniform(false)],
        ['band', new Uniform(new Vector2(0, 1))],
      ]),
    });
  }

  /** The gradient's token colours, as sRGB components for the shader. */
  setBackground(top: Color, bottom: Color): void {
    for (const [name, color] of [['top', top], ['bottom', bottom]] as const) {
      const target = this.uniforms.get(name)?.value as Color;
      color.getRGB(target, SRGBColorSpace);
    }
  }

  /** The gradient follows the whole picture when the camera draws a tile of it (B13). */
  setBand(camera: Camera): void {
    const [offset, scale] = viewBand((camera as Partial<PerspectiveCamera | OrthographicCamera>).view);
    (this.uniforms.get('band')?.value as Vector2 | undefined)?.set(offset, scale);
  }

  setTransparent(on: boolean): void {
    const uniform = this.uniforms.get('transparent');
    if (uniform) uniform.value = on;
  }
}

/** The occlusion radius in model units (mm) for a part of this radius; a picture's tiles overlap by it (B13). */
export const aoRadiusOf = (radius: number) => Math.min(post.aoRadiusMax, Math.max(post.aoRadiusMin, radius * post.aoRadiusShare));

/** A frame count past N8AO's accumulation limit (1024 / samples): it composites its stored result without computing. */
const REUSE = 1e9;

/**
 * Lets N8AO start a new sum, add a frame to it (its own count goes on) or show the stored sum;
 * outside the component, whose values the compiler keeps immutable.
 */
function occlusionFrame(pass: N8AOPostPass, step: 'anew' | 'add' | 'reuse'): void {
  if (step === 'reuse') pass.frame = REUSE;
  else if (step === 'anew') pass.needsFrame = true;
}

function newAoPass(scene: Scene, camera: Camera, ring: SelectionOutline): N8AOPostPass {
  const pass = new N8AOPostPass(scene, camera);
  ring.liftOcclusion(pass);
  pass.setQualityMode('Medium');
  // Keeps N8AO's frame count, so a stored result can be shown again (see REUSE).
  pass.configuration.accumulate = true;
  // Off: it would draw every transparent object (grid, ghosts) a second time each frame.
  pass.configuration.transparencyAware = false;
  pass.configuration.distanceFalloff = 1;
  pass.configuration.intensity = post.aoIntensity;
  return pass;
}

/** Outside the component, whose values the compiler keeps immutable. */
function configureAo(pass: N8AOPostPass, enabled: boolean, halfRes: boolean, radius: number): void {
  pass.enabled = enabled;
  // Every write to the configuration marks the occlusion for computing anew (halfRes also rebuilds its buffers): only changes.
  if (pass.configuration.halfRes !== halfRes) pass.configuration.halfRes = halfRes;
  if (pass.configuration.aoRadius !== radius) pass.configuration.aoRadius = radius;
}

/**
 * True while the camera moves: from its first update until the controls fall asleep (damping done)
 * with no button held. The occlusion then comes in the very next frame. A pause of a few hundred ms
 * before it would let the integrated GPU idle, and its first frame after idling took 150–400 ms
 * (UHD 770, UI 2027 B2/B3 measurement), which made the frame at rest the slowest of all.
 */
function useMoving(): boolean {
  const controls = useThree((state) => state.controls) as CameraControls | null;
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    if (!controls) return;
    let timer = 0;
    let held = false;
    let asleep = true;
    const settle = () => {
      if (!held && asleep) setMoving(false);
    };
    const onUpdate = () => {
      asleep = false;
      setMoving(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        asleep = true;
        settle();
      }, post.restMs);
    };
    const onSleep = () => {
      asleep = true;
      window.clearTimeout(timer);
      settle();
    };
    // A button held still keeps the motion mode: no occlusion flickering in while the user pauses a turn.
    const onStart = () => {
      held = true;
    };
    const onEnd = () => {
      held = false;
      settle();
    };
    controls.addEventListener('update', onUpdate);
    controls.addEventListener('sleep', onSleep);
    controls.addEventListener('controlstart', onStart);
    controls.addEventListener('controlend', onEnd);
    return () => {
      window.clearTimeout(timer);
      controls.removeEventListener('update', onUpdate);
      controls.removeEventListener('sleep', onSleep);
      controls.removeEventListener('controlstart', onStart);
      controls.removeEventListener('controlend', onEnd);
    };
  }, [controls]);
  return moving;
}

/**
 * Decides before the composer draws (priority 0.5 < its 1) whether N8AO computes the occlusion anew,
 * adds one more frame to its sum (and asks for the next one) or composites the stored sum: anew
 * whenever the depth buffer may have changed.
 */
function AoReuse({ pass }: { pass: N8AOPostPass }) {
  const key = useRef<number[]>([]);
  const size = useMemo(() => new Vector2(), []);
  const last = useRef<number[] | null>(null);
  const summed = useRef(0);
  useFrame(({ scene, camera, gl, invalidate }) => {
    if (!pass.enabled) {
      last.current = null;
      return;
    }
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    const next = depthKey(scene, camera, gl.getDrawingBufferSize(size), key.current);
    const unchanged = last.current !== null && same(last.current, next);
    if (!unchanged) {
      last.current = [...next];
      summed.current = 0;
    }
    summed.current += 1;
    occlusionFrame(pass, unchanged ? (summed.current > AO_FRAMES ? 'reuse' : 'add') : 'anew');
    if (summed.current < AO_FRAMES) invalidate();
  }, 0.5);
  return null;
}

/**
 * Draws the frame straight to the canvas while the camera moves (`directWhileMoving`): the scene in
 * three's own tone mapping over the gradient, as the performance profile draws it. Outside the
 * component, whose values the compiler keeps immutable.
 */
function drawDirect(gl: WebGLRenderer, scene: Scene, camera: Camera, background: Texture): void {
  const { autoClear, toneMapping } = gl;
  const own = scene.background;
  // The composer keeps the renderer at no tone mapping and no clearing while it is mounted.
  gl.autoClear = true;
  gl.toneMapping = ACESFilmicToneMapping;
  scene.background = background;
  gl.setRenderTarget(null);
  gl.render(scene, camera);
  scene.background = own;
  gl.toneMapping = toneMapping;
  gl.autoClear = autoClear;
}

/**
 * Builds the shader programs of the direct frame ahead (three keys them by tone mapping and target), in
 * the browser's parallel compiler: the first turn otherwise waited up to 440 ms for them (UHD 770).
 */
function prewarm(gl: WebGLRenderer, scene: Scene, camera: Camera): void {
  const { toneMapping } = gl;
  const target = gl.getRenderTarget();
  gl.setRenderTarget(null);
  gl.toneMapping = ACESFilmicToneMapping;
  gl.compileAsync(scene, camera).catch((error: unknown) => {
    console.warn('PartBuddy: building the motion shaders ahead failed', error);
  });
  gl.toneMapping = toneMapping;
  gl.setRenderTarget(target);
}

/** Takes over drawing from the disabled composer (priority 1, as the composer's) while `active`. */
function DirectFrame({ active, top, bottom }: { active: boolean; top: Color; bottom: Color }) {
  const background = useMemo(() => gradientTexture(top, bottom), [top, bottom]);
  // At rest, after the composer drew (priority 2): whenever it built new programs (a model, revision or display mode),
  // build their direct twins too. Built only once at mount, the first turn after loading waited 60–90 ms (UHD 770).
  const known = useRef(-1);
  useFrame(({ gl, scene, camera }) => {
    if (active || (gl.info.programs?.length ?? 0) === known.current) return;
    prewarm(gl, scene, camera);
    known.current = gl.info.programs?.length ?? 0;
  }, 2);
  useEffect(
    () => () => {
      background?.dispose();
    },
    [background],
  );
  useFrame(({ gl, scene, camera }) => {
    if (active && background) drawDirect(gl, scene, camera, background);
  }, 1);
  return null;
}

/**
 * The composer of the balanced and quality profiles; `radius` sizes the occlusion, `occlusion` false
 * draws none (X-ray, wireframe). It lays the scene over the gradient from `top` to `bottom`, or over nothing for a transparent picture
 * (B13); the scene itself has no background.
 */
export function PostEffects({
  profile,
  radius,
  occlusion,
  top,
  bottom,
  capture,
  outline,
}: {
  profile: PostProfile;
  radius: number;
  occlusion: boolean;
  top: Color;
  bottom: Color;
  capture: { transparent: boolean } | null;
  /** A selected face's outline: its colours seen and behind the part, its width in CSS pixels. */
  outline: { seen: Color; hidden: Color; width: number };
}) {
  const moving = useMoving();
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  // N8AO's own pass, not drei's wrapper: the wrapper makes the composer add a copy of the whole
  // picture after it, which cost the orbit about 2 fps on the Quadro (B2 measurement).
  const ring = useMemo(() => new SelectionOutline(), []);
  useEffect(() => () => {
    ring.dispose();
  }, [ring]);
  const ao = useMemo(() => newAoPass(scene, camera, ring), [scene, camera, ring]);
  useEffect(() => () => {
    ao.dispose();
  }, [ao]);
  const tone = useMemo(() => new SceneToneMapping(), []);
  useEffect(() => () => {
    tone.dispose();
  }, [tone]);
  const invalidate = useThree((state) => state.invalidate);
  const transparent = capture?.transparent ?? false;
  useEffect(() => {
    tone.setBackground(top, bottom);
    invalidate();
  }, [tone, top, bottom, invalidate]);
  useEffect(() => {
    tone.setTransparent(transparent);
    invalidate();
  }, [tone, transparent, invalidate]);
  const dpr = useThree((state) => state.viewport.dpr);
  useEffect(() => {
    ring.configure(outline.seen, outline.hidden, outline.width * dpr);
    invalidate();
  }, [ring, outline.seen, outline.hidden, outline.width, dpr, invalidate]);
  const aoRadius = aoRadiusOf(radius);
  // A picture (B13) is drawn at rest, through the composer with occlusion, also right after a turn.
  const still = !moving || capture !== null;
  const aoOn = occlusion && still;
  const direct = profile.directWhileMoving && !still;
  useFrame(({ camera: drawn }) => {
    tone.setBand(drawn);
    ring.setView(scene, drawn);
    // The ring lies mostly inside the face; the fat lines centred on its edge would stick out (selectionOutline.ts). Before
    // AoReuse (0.5): its depth key counts visible lines, so a selection keeps the summed occlusion.
    for (const line of outlineLines) line.visible = direct;
  }, 0.4);
  useEffect(
    () => () => {
      for (const line of outlineLines) line.visible = true;
    },
    [],
  );
  useEffect(() => {
    configureAo(ao, aoOn, profile.aoHalfRes, aoRadius);
    invalidate();
  }, [ao, aoOn, profile.aoHalfRes, aoRadius, invalidate]);
  return (
    <>
      <AoReuse pass={ao} />
      {profile.directWhileMoving ? <DirectFrame active={direct} top={top} bottom={bottom} /> : null}
      <EffectComposer multisampling={4} enabled={!direct}>
        {/* The ring's mask first: the occlusion takes most of its darkening off the selected face it sees. */}
        <primitive object={ring.maskPass} />
        <primitive object={ao} />
        {/* Before the tone mapping, which tones it as it toned the fat lines it replaces. */}
        <primitive object={ring} />
        <primitive object={tone} />
      </EffectComposer>
    </>
  );
}
