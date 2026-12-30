import { AccumulativeShadows, CameraControls, Grid, RandomizedLight, type accumulativeContext } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { EffectComposer, N8AO, Outline } from '@react-three/postprocessing';
import { memo, useEffect, useMemo, useRef, useState, type ContextType, type Ref } from 'react';
import {
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  BackSide,
  GreaterDepth,
  type Mesh,
  PMREMGenerator,
  type Scene as ThreeScene,
  type ShaderMaterial,
  type Vector2,
  type WebGLRenderer,
  Sphere,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';

import type { ViewerModel } from '../viewer/model';
import type { ViewerColors } from './colors';
import { over } from './colors';
import type { Body, Scene } from './models';
import type { Params } from './params';
import { Probe, probe } from './probe';
import { silhouetteMaterial } from './silhouette';

const noRaycast = () => undefined;

/** Look constants; sizes in CSS pixels or relative to the model radius R. */
const BASE_DPR = Math.min(2, Math.max(1, window.devicePixelRatio));

const look = {
  fieldOfView: 32,
  /** Front right above, like the app's start view. */
  viewDirection: new Vector3(0.56, -0.69, 0.5).normalize(),
  edgeWidth: 1,
  silhouetteWidth: 1.5,
  hoverWidth: 1,
  selectionWidth: 2,
  xrayOpacity: 0.3,
  hoverOpacity: 0.22,
  /** Quiet time after the last camera change before AO and the soft shadow come back. */
  restMs: 300,
  motionMinDpr: 0.5,
  /** Above this mean frame interval while moving the resolution steps down. */
  motionBudgetMs: 20,
};

// ——— Studio surroundings ———————————————————————————————————————————————————————

/** Gradient background from the tokens; a texture background stays out of AO and tone. */
function gradientBackground(scene: ThreeScene, colors: ViewerColors): () => void {
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 512;
  const context = canvas.getContext('2d');
  if (!context) return () => undefined;
  const gradient = context.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, `#${colors.backgroundTop.color.getHexString(SRGBColorSpace)}`);
  gradient.addColorStop(1, `#${colors.backgroundBottom.color.getHexString(SRGBColorSpace)}`);
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  scene.background = texture;
  return () => {
    scene.background = null;
    texture.dispose();
  };
}

/** Image-based light from three's RoomEnvironment at 256 px per cube side (the app uses 64). */
function studioEnvironment(gl: WebGLRenderer, scene: ThreeScene, intensity: number): () => void {
  const pmrem = new PMREMGenerator(gl);
  const room = new RoomEnvironment();
  const target = pmrem.fromScene(room, 0.04, 0.1, 100, { size: 256 });
  room.dispose();
  pmrem.dispose();
  scene.environment = target.texture;
  scene.environmentIntensity = intensity;
  // RoomEnvironment is Y up; the model is Z up.
  scene.environmentRotation.set(Math.PI / 2, 0, 0);
  return () => {
    scene.environment = null;
    target.dispose();
  };
}

function Surroundings({ colors, intensity }: { colors: ViewerColors; intensity: number }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => gradientBackground(scene, colors), [scene, colors]);
  useEffect(() => studioEnvironment(gl, scene, intensity), [gl, scene, intensity]);
  return null;
}

type ShadowApi = ContextType<typeof accumulativeContext>;

/**
 * Soft contact shadow, summed over randomised lights while the view rests (drei, Y up, hence the
 * turned group). Memoised: drei restarts the sum on every render of AccumulativeShadows.
 */
const SoftShadow = memo(function SoftShadow({ radius, opacity, moving }: { radius: number; opacity: number; moving: { current: boolean } }) {
  const api = useRef<ShadowApi>(null);
  const paused = useRef(0);
  const invalidate = useThree((s) => s.invalidate);
  // shortcut: pauses drei's sum by lowering its frame target while moving; drop once drei can pause.
  useFrame(() => {
    const a = api.current;
    if (!a) return;
    if (moving.current && a.count < a.frames) {
      paused.current = a.frames;
      a.frames = a.count;
    } else if (!moving.current && paused.current > 0) {
      a.frames = paused.current;
      paused.current = 0;
      invalidate();
    }
    probe.shadowDone = paused.current === 0 && a.count >= a.frames;
  }, -5);
  return (
    // alphaTest near the lit sum of the light map (about 1.3 here) gives a soft, linear falloff; drei's 0.75 cut it to the umbra.
    <group rotation={[Math.PI / 2, 0, 0]}>
      <AccumulativeShadows ref={api} temporal frames={48} scale={radius * 6} opacity={Math.min(1, opacity * 2.5)} alphaTest={1.2} colorBlend={2} color="black" resolution={1024}>
        <RandomizedLight
          amount={8}
          radius={radius * 1.5}
          ambient={0.5}
          intensity={Math.PI}
          position={[-radius * 1.2, radius * 3, radius * 1.8]}
          // Group space is Y up: this is the key light's side (front left, high), so the shadow falls back right.
          size={radius * 2.2}
          near={radius * 0.5}
          far={radius * 9}
          mapSize={1024}
          bias={0.0005}
        />
      </AccumulativeShadows>
    </group>
  );
});

/** The flat look's floor shadow: one overhead PCF light and a shadow-only plane (as the app). */
/** As the app: the shadow map is drawn once, not every frame (a module function, hook values stay immutable). */
function shadowOnce(gl: WebGLRenderer): () => void {
  gl.shadowMap.autoUpdate = false;
  gl.shadowMap.needsUpdate = true;
  return () => {
    gl.shadowMap.autoUpdate = true;
  };
}

function HardShadow({ radius, opacity }: { radius: number; opacity: number }) {
  const light = useRef<DirectionalLight>(null);
  const gl = useThree((s) => s.gl);
  useEffect(() => shadowOnce(gl), [gl, radius]);
  useEffect(() => {
    const current = light.current;
    if (!current) return;
    const camera = current.shadow.camera;
    camera.left = -radius * 1.4;
    camera.right = radius * 1.4;
    camera.top = radius * 1.4;
    camera.bottom = -radius * 1.4;
    camera.near = radius;
    camera.far = radius * 7;
    camera.updateProjectionMatrix();
  }, [radius]);
  return (
    <>
      <directionalLight
        ref={light}
        position={[radius * 0.48, -radius * 0.32, radius * 4]}
        intensity={0.35}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-normalBias={radius * 0.003}
      />
      <mesh position={[0, 0, -radius * 0.0004]} receiveShadow raycast={noRaycast}>
        <planeGeometry args={[radius * 5.6, radius * 5.6]} />
        <shadowMaterial opacity={opacity} transparent depthWrite={false} />
      </mesh>
    </>
  );
}

/** 1-2-5 stepped cell near R/6, a major line every five cells (as the app). */
function gridCell(radius: number): number {
  const raw = radius / 6;
  const decade = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((s) => s * decade).find((s) => s >= raw) ?? raw;
}

function Floor({ radius, colors }: { radius: number; colors: ViewerColors }) {
  const cell = gridCell(radius);
  return (
    <Grid
      rotation={[Math.PI / 2, 0, 0]}
      position={[0, 0, -radius * 0.0002]}
      infiniteGrid
      cellSize={cell}
      sectionSize={cell * 5}
      cellThickness={0.8}
      sectionThickness={1.1}
      cellColor={over(colors.gridMinor, colors.backgroundBottom)}
      sectionColor={over(colors.gridMajor, colors.backgroundBottom)}
      fadeDistance={radius * 4.5}
      fadeStrength={2.5}
      fadeFrom={0}
      // Front side only: from below the floor the grid disappears.
      side={BackSide}
      renderOrder={1}
    />
  );
}

// ——— Lines ————————————————————————————————————————————————————————————————————

interface LineStyle {
  color: Color;
  width: number;
  hidden?: { dash: number; opacity: number };
}

/** B-rep edges as fat lines: constant width in CSS pixels whatever the dpr (LineSegments2). */
function FatLines({ positions, style }: { positions: Float32Array; style: LineStyle }) {
  const size = useThree((s) => s.size);
  const line = useMemo(() => {
    const geometry = new LineSegmentsGeometry().setPositions(positions);
    const material = new LineMaterial({ color: style.color, linewidth: style.width });
    if (style.hidden) {
      // Hidden edges: dashed, only where something lies in front (as the app).
      material.dashed = true;
      material.dashSize = style.hidden.dash;
      material.gapSize = style.hidden.dash * 0.7;
      material.depthFunc = GreaterDepth;
      material.depthWrite = false;
      material.transparent = true;
      material.opacity = style.hidden.opacity;
    }
    const segments = new LineSegments2(geometry, material);
    if (style.hidden) segments.computeLineDistances();
    return segments;
  }, [positions, style]);
  useEffect(
    () => () => {
      line.geometry.dispose();
      line.material.dispose();
    },
    [line],
  );
  useEffect(() => {
    line.material.resolution.set(size.width, size.height);
  }, [line, size]);
  if (positions.length === 0) return null;
  return <primitive object={line} raycast={noRaycast} />;
}

/** The shader works in drawing-buffer pixels. */
function fitSilhouette(material: ShaderMaterial, width: number, height: number, rim: number): void {
  (material.uniforms.resolution?.value as Vector2 | undefined)?.set(width, height);
  if (material.uniforms.width) material.uniforms.width.value = rim;
}

function Silhouette({ geometry, color }: { geometry: BufferGeometry; color: Color }) {
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const material = useMemo(() => silhouetteMaterial(color, look.silhouetteWidth), [color]);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => {
    fitSilhouette(material, size.width * dpr, size.height * dpr, look.silhouetteWidth * dpr);
  }, [material, size, dpr]);
  return <mesh geometry={geometry} material={material} raycast={noRaycast} />;
}

// ——— Bodies ———————————————————————————————————————————————————————————————————

function BodyView({ body, params, colors, radius }: { body: Body; params: Params; colors: ViewerColors; radius: number }) {
  const { mode } = params;
  const xray = mode === 4;
  const color = body.imported ? colors.imported.color : colors.body.color;
  const hasEdges = body.edges.length > 0;
  const edgeStyle = useMemo<LineStyle>(() => ({ color: colors.edge.color, width: look.edgeWidth }), [colors]);
  const hiddenStyle = useMemo<LineStyle>(
    () => ({ color: colors.hiddenEdge.color, width: look.edgeWidth, hidden: { dash: radius / 70, opacity: 0.8 } }),
    [colors, radius],
  );
  return (
    <group position={body.offset} name={body.name}>
      <mesh geometry={body.geometry} castShadow receiveShadow={params.look === 'flach'} visible={mode !== 5 || !hasEdges} raycast={noRaycast}>
        {mode === 5 ? (
          // A mesh body has no B-rep edges: its wireframe is the triangle net.
          <meshBasicMaterial color={colors.edge.color} wireframe />
        ) : (
          <meshStandardMaterial
            key={xray ? 'xray' : 'solid'}
            color={color}
            roughness={0.5}
            metalness={0}
            polygonOffset
            polygonOffsetFactor={1}
            polygonOffsetUnits={1}
            transparent={xray}
            opacity={xray ? look.xrayOpacity : 1}
            depthWrite={!xray}
          />
        )}
      </mesh>
      {mode === 2 || mode === 3 ? <Silhouette geometry={body.geometry} color={colors.silhouette.color} /> : null}
      {mode !== 1 && hasEdges ? <FatLines positions={body.edges} style={edgeStyle} /> : null}
      {mode === 3 && hasEdges ? <FatLines positions={body.edges} style={hiddenStyle} /> : null}
    </group>
  );
}

// ——— Selection and hover ——————————————————————————————————————————————————————

function faceGeometry(model: ViewerModel, face: number): BufferGeometry {
  const index = model.geometry.getIndex();
  const triangles: number[] = [];
  model.triangleFaces.forEach((f, t) => {
    if (f === face && index) triangles.push(index.getX(t * 3), index.getX(t * 3 + 1), index.getX(t * 3 + 2));
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', model.geometry.getAttribute('position'));
  geometry.setAttribute('normal', model.geometry.getAttribute('normal'));
  geometry.setIndex(triangles);
  return geometry;
}

function faceEdges(model: ViewerModel, face: number): Float32Array {
  const parts: number[] = [];
  for (let e = 0; e < model.edgeLengths.length; e += 1) {
    if (model.edgeFaces[e * 2] !== face && model.edgeFaces[e * 2 + 1] !== face) continue;
    const first = model.edgeRanges[e * 2] ?? 0;
    const count = model.edgeRanges[e * 2 + 1] ?? 0;
    parts.push(...model.edgeSegments.subarray(first * 6, (first + count) * 6));
  }
  return new Float32Array(parts);
}

/** The two largest faces that do not face down: the first is selected, the second hovered. */
function showcaseFaces(model: ViewerModel): number[] {
  return [...model.table.faces]
    .filter((f) => (f.planeNormal?.[2] ?? 0) > -0.9)
    .sort((a, b) => b.area - a.area)
    .slice(0, 2)
    .map((f) => f.index);
}

interface Mark {
  body: Body;
  geometry: BufferGeometry;
  outline: Float32Array;
}

/** `select=1`: one face (single part) or one body (assembly, knot) selected, one face hovered. */
function useMarks(scene: Scene): { selected: Mark | null; hovered: Mark | null } {
  return useMemo(() => {
    const single = scene.bodies.length === 1;
    const selectedBody = scene.bodies[single ? 0 : 1];
    const hoverBody = scene.bodies[single ? 0 : 2];
    let selected: Mark | null = null;
    let hovered: Mark | null = null;
    if (selectedBody) {
      const model = selectedBody.model;
      const face = single && model ? showcaseFaces(model)[0] : undefined;
      selected =
        model && face !== undefined
          ? { body: selectedBody, geometry: faceGeometry(model, face), outline: faceEdges(model, face) }
          : { body: selectedBody, geometry: selectedBody.geometry, outline: selectedBody.edges };
    }
    const hoverModel = hoverBody?.model;
    const hoverFace = hoverModel ? showcaseFaces(hoverModel)[single ? 1 : 0] : undefined;
    if (hoverBody && hoverModel && hoverFace !== undefined) {
      hovered = { body: hoverBody, geometry: faceGeometry(hoverModel, hoverFace), outline: faceEdges(hoverModel, hoverFace) };
    }
    return { selected, hovered };
  }, [scene]);
}

function MarkView({ mark, color, opacity, width, outlined, meshRef }: { mark: Mark; color: Color; opacity: number; width: number; outlined: boolean; meshRef?: Ref<Mesh> }) {
  const style = useMemo<LineStyle>(() => ({ color, width }), [color, width]);
  return (
    <group position={mark.body.offset}>
      <mesh ref={meshRef ?? null} geometry={mark.geometry} raycast={noRaycast} renderOrder={2}>
        <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
      </mesh>
      {outlined ? <FatLines positions={mark.outline} style={style} /> : null}
    </group>
  );
}

// ——— Camera, motion, rendering ————————————————————————————————————————————————

/**
 * Motion mode (xeokit FastNav): while the camera moves, AO and the shadow sum are off and the
 * resolution may drop (in one step, down to dpr 0.5) when frames run late; 300 ms after the last change all is back.
 */
function CameraRig({ scene, onMoving, moving }: { scene: Scene; onMoving: (moving: boolean) => void; moving: { current: boolean } }) {
  const controls = useRef<CameraControls>(null);
  const setDpr = useThree((s) => s.setDpr);
  const dpr = useRef(BASE_DPR);
  const intervals = useRef<number[]>([]);
  const last = useRef(0);
  const lastGap = useRef(0);

  useEffect(() => {
    const current = controls.current;
    if (!current) return;
    const sphere = scene.box.getBoundingSphere(new Sphere());
    const distance = (sphere.radius / Math.sin(((look.fieldOfView / 2) * Math.PI) / 180)) * 0.92;
    const eye = sphere.center.clone().addScaledVector(look.viewDirection, distance);
    void current.setLookAt(eye.x, eye.y, eye.z, sphere.center.x, sphere.center.y, sphere.center.z, false);
    let timer = 0;
    let armed = false;
    const frame = requestAnimationFrame(() => {
      armed = true;
    });
    const onUpdate = () => {
      if (!armed) return;
      if (!moving.current) {
        moving.current = true;
        onMoving(true);
      }
      window.clearTimeout(timer);
      // Slow frames (software) must not count as rest: wait at least two frame intervals.
      timer = window.setTimeout(() => {
        moving.current = false;
        probe.rests += 1;
        intervals.current = [];
        if (dpr.current !== BASE_DPR) {
          dpr.current = BASE_DPR;
          setDpr(dpr.current);
        }
        onMoving(false);
      }, Math.max(look.restMs, Math.min(2000, lastGap.current * 2)));
    };
    current.addEventListener('update', onUpdate);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      current.removeEventListener('update', onUpdate);
    };
  }, [scene, onMoving, moving, setDpr]);

  useFrame(() => {
    const now = performance.now();
    if (moving.current && last.current > 0) {
      const list = intervals.current;
      list.push(now - last.current);
      // Eight frames, or a quarter second when frames are very slow (software rendering).
      if (list.length >= 8 || list.reduce((a, b) => a + b, 0) >= 250) {
        const mean = list.reduce((a, b) => a + b, 0) / list.length;
        if (mean > look.motionBudgetMs && dpr.current > look.motionMinDpr) {
          // One step to the estimated fit (pixel cost ~ dpr²): every resize reallocates all render targets.
          const fit = Math.floor(dpr.current * Math.sqrt(look.motionBudgetMs / mean) * 4) / 4;
          dpr.current = Math.max(look.motionMinDpr, Math.min(dpr.current - 0.25, fit));
          setDpr(dpr.current);
        }
        intervals.current = [];
      }
    }
    if (last.current > 0) lastGap.current = now - last.current;
    last.current = now;
    probe.dpr = dpr.current;
    probe.minDpr = Math.min(probe.minDpr, dpr.current);
  }, -10);

  return <CameraControls ref={controls} makeDefault />;
}

/** Without a composer the scene is drawn here, so the probe after it sees the finished frame. */
function PlainRender() {
  useFrame(({ gl, scene, camera }) => {
    gl.render(scene, camera);
  }, 1);
  return null;
}

function SceneRoot({ params, scene, colors }: { params: Params; scene: Scene; colors: ViewerColors }) {
  const [moving, setMoving] = useState(false);
  const movingRef = useRef(false);
  const marks = useMarks(scene);
  const selectedMesh = useRef<Mesh>(null);
  const [outlineTarget, setOutlineTarget] = useState<Mesh | null>(null);
  const radius = scene.box.getSize(new Vector3()).length() / 2;
  const studio = params.look === 'neu';
  const xray = params.mode === 4;

  useEffect(() => {
    probe.moving = moving;
  }, [moving]);
  useEffect(() => {
    setOutlineTarget(selectedMesh.current);
  }, [marks]);

  return (
    <>
      <Surroundings colors={colors} intensity={studio ? 0.42 : 0.45} />
      <hemisphereLight args={[colors.backgroundTop.color, colors.backgroundBottom.color, studio ? 0.15 : 0.45]} position={[0, 0, 1]} />
      <directionalLight position={[-radius * 1.2, -radius * 2, radius * 3]} intensity={studio ? 0.85 : 0.85} />
      {studio ? null : <directionalLight position={[radius * 2, radius * 1.4, radius]} intensity={0.3} />}
      {scene.bodies.map((body) => (
        <BodyView key={body.name} body={body} params={params} colors={colors} radius={radius} />
      ))}
      {params.select && marks.hovered ? (
        <MarkView mark={marks.hovered} color={colors.hover.color} opacity={look.hoverOpacity} width={look.hoverWidth} outlined />
      ) : null}
      {params.select && marks.selected ? (
        <MarkView
          mark={marks.selected}
          meshRef={selectedMesh}
          color={colors.selection.color}
          opacity={colors.selectionFill.alpha}
          width={look.selectionWidth}
          // The studio look draws the outline as a post effect that also shows hidden parts.
          outlined={!studio}
        />
      ) : null}
      {xray ? null : studio ? <SoftShadow radius={radius} opacity={colors.shadowOpacity} moving={movingRef} /> : <HardShadow radius={radius} opacity={colors.shadowOpacity} />}
      <Floor radius={radius} colors={colors} />
      <CameraRig scene={scene} onMoving={setMoving} moving={movingRef} />
      {studio ? (
        <EffectComposer multisampling={4} autoClear={false}>
          <N8AO
            enabled={!moving && !xray}
            halfRes
            quality="medium"
            aoRadius={Math.min(30, Math.max(2, radius * 0.2))}
            distanceFalloff={1}
            intensity={colors.aoIntensity * 3}
          />
          {params.select && outlineTarget ? (
            <Outline
              selection={outlineTarget}
              xRay
              visibleEdgeColor={colors.selection.color.getHex()}
              hiddenEdgeColor={colors.selection.color.clone().lerp(colors.backgroundBottom.color, 0.45).getHex()}
              edgeStrength={6}
              blur={false}
            />
          ) : null}
        </EffectComposer>
      ) : (
        <PlainRender />
      )}
      <Probe />
    </>
  );
}

export function Viewport({ params, scene, colors }: { params: Params; scene: Scene; colors: ViewerColors }) {
  const radius = scene.box.getSize(new Vector3()).length() / 2;
  return (
    <Canvas
      frameloop="demand"
      flat
      shadows="percentage"
      dpr={BASE_DPR}
      // The studio look smooths in the composer (MSAA 4×); the flat look on the context, as the app.
      gl={{ antialias: params.look === 'flach' }}
      camera={{ fov: look.fieldOfView, near: radius / 50, far: radius * 60 }}
      style={{ position: 'absolute', inset: 0 }}
    >
      <SceneRoot params={params} scene={scene} colors={colors} />
    </Canvas>
  );
}
