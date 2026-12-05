import type { CameraControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { EffectComposer } from '@react-three/postprocessing';
import { N8AOPostPass } from 'n8ao';
import { Effect } from 'postprocessing';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Color, Uniform, Vector2, type Camera, type Scene } from 'three';

import { depthKey, same } from './depthKey';

import type { PostProfile } from './quality';

/**
 * Post-processing of the view (UI 2027 B2): the composer smooths edges (MSAA in its buffer) and adds
 * ambient occlusion (N8AO) at rest. While the camera moves the occlusion is off (motion mode, after
 * xeokit's FastNav) and the resolution stays; at rest a frame that only changes colours (hover, selection) reuses
 * the occlusion of the last frame instead of computing it again.
 */
const post = {
  // The camera counts as resting this long after its last change.
  restMs: 300,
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
 * background gives what the renderer draws, also for the grid's fade and smoothed edges.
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
uniform vec3 background;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  float a = inputColor.a;
  vec3 toned = a > 0.0 ? acesFilmic(inputColor.rgb / a) * a : vec3(0.0);
  outputColor = vec4(toned + background * (1.0 - a), 1.0);
}
`;

class SceneToneMapping extends Effect {
  constructor() {
    super('SceneToneMapping', toneFragment, { uniforms: new Map([['background', new Uniform(new Color())]]) });
  }

  /** The background's token colour (linear, as three keeps colours). */
  setBackground(color: Color): void {
    (this.uniforms.get('background')?.value as Color).copy(color);
  }
}

/** A frame count past N8AO's accumulation limit (1024 / samples): it composites its stored result without computing. */
const REUSE = 1e9;

/** Lets N8AO show its stored occlusion or compute it anew; outside the component, whose values the compiler keeps immutable. */
function occlusionFrame(pass: N8AOPostPass, reuse: boolean): void {
  if (reuse) pass.frame = REUSE;
  else pass.needsFrame = true;
}

function newAoPass(scene: Scene, camera: Camera): N8AOPostPass {
  const pass = new N8AOPostPass(scene, camera);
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

/** True while the camera moves and for `restMs` after (at least two frame intervals, for slow frames). */
function useMoving(): boolean {
  const controls = useThree((state) => state.controls) as CameraControls | null;
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    if (!controls) return;
    let timer = 0;
    let last = 0;
    let gap = 0;
    const onUpdate = () => {
      const now = performance.now();
      if (last > 0) gap = now - last;
      last = now;
      setMoving(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(
        () => {
          last = 0;
          setMoving(false);
        },
        Math.max(post.restMs, Math.min(2000, gap * 2)),
      );
    };
    controls.addEventListener('update', onUpdate);
    return () => {
      window.clearTimeout(timer);
      controls.removeEventListener('update', onUpdate);
    };
  }, [controls]);
  return moving;
}

/**
 * Decides before the composer draws (priority 0.5 < its 1) whether N8AO computes the occlusion anew
 * or composites the stored one: anew whenever the depth buffer may have changed.
 */
function AoReuse({ pass }: { pass: N8AOPostPass }) {
  const key = useRef<number[]>([]);
  const size = useMemo(() => new Vector2(), []);
  const last = useRef<number[] | null>(null);
  useFrame(({ scene, camera, gl }) => {
    if (!pass.enabled) {
      last.current = null;
      return;
    }
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    const next = depthKey(scene, camera, gl.getDrawingBufferSize(size), key.current);
    const reuse = last.current !== null && same(last.current, next);
    occlusionFrame(pass, reuse);
    if (!reuse) last.current = [...next];
  }, 0.5);
  return null;
}

/**
 * The composer of the balanced and quality profiles; `radius` sizes the occlusion, `occlusion` false
 * draws none (X-ray, wireframe). It lays the scene over `background`; the scene itself has none.
 */
export function PostEffects({ profile, radius, occlusion, background }: { profile: PostProfile; radius: number; occlusion: boolean; background: Color }) {
  const moving = useMoving();
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  // N8AO's own pass, not drei's wrapper: the wrapper makes the composer add a copy of the whole
  // picture after it, which cost the orbit about 2 fps on the Quadro (B2 measurement).
  const ao = useMemo(() => newAoPass(scene, camera), [scene, camera]);
  useEffect(() => () => {
    ao.dispose();
  }, [ao]);
  const tone = useMemo(() => new SceneToneMapping(), []);
  useEffect(() => () => {
    tone.dispose();
  }, [tone]);
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    tone.setBackground(background);
    invalidate();
  }, [tone, background, invalidate]);
  const aoRadius = Math.min(post.aoRadiusMax, Math.max(post.aoRadiusMin, radius * post.aoRadiusShare));
  const aoOn = occlusion && !moving;
  useEffect(() => {
    configureAo(ao, aoOn, profile.aoHalfRes, aoRadius);
    invalidate();
  }, [ao, aoOn, profile.aoHalfRes, aoRadius, invalidate]);
  return (
    <>
      <AoReuse pass={ao} />
      <EffectComposer multisampling={4}>
        <primitive object={ao} />
        <primitive object={tone} />
      </EffectComposer>
    </>
  );
}
