import {
  AdaptiveDpr,
  CameraControls,
  CameraControlsImpl,
  GizmoHelper,
  GizmoViewport,
  Grid,
  Line,
  OrthographicCamera,
  PerspectiveCamera,
  PointMaterial,
} from '@react-three/drei';
import { advance, Canvas, createPortal, useFrame, useThree } from '@react-three/fiber';
import { disposeViewerModel, SKETCH_STYLE } from '@partbuddy/geometry';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Box3, BufferAttribute, type BufferGeometry, Color, DoubleSide, FrontSide, GreaterDepth, Group, type Material, Matrix4, Quaternion, Mesh, MeshBasicMaterial, Object3D, OrthographicCamera as ThreeOrthographicCamera, type PerspectiveCamera as ThreePerspectiveCamera, Plane, PlaneGeometry, PMREMGenerator, Raycaster, Scene as ThreeScene, ShaderMaterial, Sphere, Vector2, Vector3, type WebGLProgramParametersWithUniforms, type WebGLRenderTarget } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { acceleratedRaycast } from 'three-mesh-bvh';

import type { PlayStep } from '../../../shared/assembly';
import type { MirroredSketch } from '../../../shared/contract';
import { useCommand } from '../commands/useCommand';
import { useScans } from '../scan/useScans';
import { cutThrough, dropMark, followForm, GLUE_GAP, leaveScanTools, markScan, measureFace, restoreScan, smoothScan, standScan } from '../scan/actions';
import { clickPair } from '../scan/mergeActions';
import { ScanMarking } from '../scan/ScanMarking';
import { useSelectedScan } from '../scan/ScanPanel';
import { ScanPartDialog } from '../scan/ScanPartDialog';
import { ScanReading } from '../scan/ScanReading';
import { ScanMeshes, scanMeshes } from '../scan/ScanMeshes';
import { currentDeviation, samePick, shownScans, treeBodies, useStudio, type BodyModel, type Capture, type DisplayMode, type Pick, type ScanModel } from '../state/store';
import { Busy } from '../ui/Feedback';
import { ConnectionNotice } from './ConnectionNotice';
import { SelectionDock } from './DimensionHud';
import { DimensionArrow, LogoArrows } from './DimensionArrow';
import { leaveFaceTool } from './FaceTools';
import { frameDrawn } from './recording';
import { shotFrame, shotView } from './screenshot';
import { type Reach } from './shotTiles';
import { PresentationHint, Turntable } from './Presentation';
import { cameraStep, LONGEST_STEP as SPACE_MOUSE_LONGEST_STEP } from './spaceMouse';
import { onSpaceMouseMove, spaceMouseAxes } from './useSpaceMouse';
import { OverheadLight, SkyLight, SoftShadow, StudioBackground } from './SceneLook';
import { silhouetteMaterial } from './silhouette';
import { faceGeometry, outlineLines, outlineMaskMaterial, outlineScene } from './selectionOutline';
import { bodiesBox, keeps, useSectionPlanes } from './section';
import { SectionHandle } from './SectionHandle';
import { MeasureAsk } from './MeasureAsk';
import { MeasureLayer, snapOfPick } from './MeasureTool';
import { Printability, usePrintability, useWallTints } from './printability';
import { measureWall } from './wallAt';
import { beforeTone } from './wallTint';
import { SectionCut } from './SectionCut';
import { LiveBar } from './LiveBar';
import { previewBodies, type PreviewBody } from './previewBody';
import { nearSegments, nearVertices, PICK_PIXELS, pickFrustum, prebuildPickTrees, type Project } from './picking';
import { useTokenColors, type ViewerColors } from './useTokenColors';
import { StepPreviews } from './StepPreviews';
import { animateCamera, upright, ViewCube, ViewCubeSync } from './ViewCube';
import { edgeLookFor, gridStep, lineScaleFor, needsReframe, type EdgeLook } from './framing';
import { pickBox, selectionBox, VIEW_DIRECTIONS, type PickArrays } from './camera';
import { ViewTools } from './ViewTools';
import { JointDrag } from './JointDrag';
import { pickerLink } from './pickerLink';
import { SelectionBarSync, ViewportControls } from './ViewportMenu';
import { StatsOverlay, StatsProbe } from './ViewportStats';
import { readGraphics } from './readGraphics';
import { QUALITY, qualityLevel } from './quality';
import { aoRadiusOf, PostEffects } from './PostEffects';
import { layerUniforms, patchLayerLines } from './layerLines';
import { CARBON, FILAMENT_LOOKS, usePrintedLooks, type PrintedLook } from './printedLook';
import { createFaceTint, faceTintUniforms, patchFaceTint, selectionFill, setFaceTint, stepFaceTint, type FaceTint } from './faceTint';
import { viewStateOf, type CameraView } from './viewState';
import { lastView } from './lastView';
import { dragAction, GESTURE_MS, NAVIGATION, wheelSource, type Button } from './navigation';
import { frameOf, inFrame, type Frame } from './frameSelect';
import { pickedBodies } from './viewHidden';
import { platform } from '../platform';
import { selectedStatus, useAssistant } from '../assistant/store';
import { NotePins } from '../notes/NotePins';
import { FindingMarks } from './FindingMarks';
import { useDepthCue, useScreenDashes } from './lineLook';
import { DimensionMarks, useDimensionMarks } from './Dimensions';
import { activeStep, fitsUndrawn, type Vec3 as ExplodeVec } from './explode';
import { hasScrewHole } from './holeWall';
import { Animator, ExplodeCamera, frameBoxes, overlays, PlateBed, PlaybackCamera, PlaybackClock, usePlateLayout, usePlaySteps, useProjectViewData, useTargetPoses, type PlateLayout, type Pose } from './motion';
import { MoveFields, MoveHandle } from './MoveHandle';

import { PlateBar } from './PlateBar';
import { AssemblyPlayer } from './AssemblyPlayer';

Object3D.DEFAULT_UP.set(0, 0, 1);
Mesh.prototype.raycast = acceleratedRaycast;

/** Scene constants in model units (mm). Colours come from design tokens. */
const scene = {
  viewDirection: [0.55, -0.68, 0.48] as [number, number, number],
  fieldOfView: 32,
  // Grid cells follow the part's size (framing.gridStep); a section line every five cells.
  gridSections: 5,
  // The grid fades out at this many part radii, never closer than gridFadeMin mm.
  gridFadeRadii: 6,
  gridFadeMin: 120,
  // Key light from front left and above, the camera from front right: faces turned to the camera
  // differ in brightness, which gives depth. The fill light from the right softens it.
  keyLight: [-70, -90, 130] as [number, number, number],
  fillLight: [100, 30, 50] as [number, number, number],
  // The axis triad in the lower left corner.
  // Large enough to read its letters at a glance (audit B-29).
  triadMargin: [60, 60] as [number, number],
  triadScale: 40,
  // Matte faces and strong model edges (UI upgrade, view look "calm").
  roughness: 0.8,
  // Feature edges thin and crisp, the outline of curved faces a little stronger (studio look, UI 2027 B5;
  // CSS pixels, so the same at every pixel ratio).
  edgeWidth: 1.5,
  silhouetteWidth: 1.5,
  // Feature edges of the shaded look finer still, in a grey of their own (target picture, UI 2027 B3): the silhouette carries the shape.
  featureEdgeWidth: 1.25,
  // How far a changed face moves from the body colour toward the change colour.
  // At full glow; the glow fades out after a change (LiveBar), so no face stays tinted.
  changeTint: 0.35,
  hoverTint: 0.35,
  // A tint that keeps the shading readable (audit B-22); the outline carries the selection. 0.25 read greyish beside the target picture (B3).
  // Mixed as CSS mixes and set back by the tone curve (`selectionFill`): mixed linearly it read grey-lavender (review of #718).
  selectionTint: 0.4,
  // What a preview adds or cuts, a little stronger than the picked face it lies on, so a shallow logo still reads; at 0.75
  // the walls of a pattern outshone its openings on the light ground.
  freshTint: 0.5,
  // Parts outside the assembly step that plays move this far toward the background (audit B-22).
  dimmedTint: 0.35,
  // Hover and selection fade in and out over this long, at once under reduced motion (audit M-12).
  colorFadeMs: 120,
  // See-through faces in the X-ray display mode.
  xrayOpacity: 0.4,
  // Studio look: soft room light from above (Z up).
  environmentIntensity: 0.45,
  // "As printed": lit by lamps whose reflections tell glossy from matte.
  panelIntensity: 0.8,
  // Highlight line widths in CSS pixels.
  hoverEdgeWidth: 3,
  selectedEdgeWidth: 3.5,
  selectedFaceOutline: 2.5,
  // The part of a selection's outline behind the part shows faintly (UI 2027 B5): this far toward the body colour
  // it is seen through (toward the background it stayed too strong on the light body of the dark theme), this wide.
  // 0.55 read pale from behind (B3); the composer draws it as wide as the seen outline.
  hiddenSelectionFade: 0.35,
  // Dark: the vivid outline blue stayed loud on the grey body, the bores of a hidden face read as holes in the near side.
  hiddenSelectionFadeDark: 0.6,
  hiddenSelectionWidth: 1.5,
  vertexPixels: 11,
  // A press that moves less than this is a click, not an orbit.
  clickSlop: 4,
  // Sketch line widths in CSS pixels; the sketch being edited is drawn stronger.
  sketchWidth: 1.5,
  activeSketchWidth: 2.25,
  constructionWidth: 1,
  // Construction dashes follow the sketch size, so they read alike on small and large parts.
  dashPerDiagonal: 1 / 80,
  dashMin: 0.4,
  dashMax: 8,
  // Hatch lines of a cut in the plane (W6), as far apart as this share of the part's radius: about 7 px when fitted.
  hatchPerRadius: 1 / 35,
  // Hidden edges dashed in CSS pixels (W6), and how far the wireframe's farthest lines move toward the background.
  hiddenDashPixels: 6,
  hiddenGapPixels: 4,
  wireDepthCue: 0.6,
};

const noRaycast = () => null;

/** A picture of the view is taken or the model presented (B13): without hover, selection and the view's tools. */
/**
 * A picture larger than the view widens lines drawn in screen pixels by its factor, so they keep their weight (W5); its
 * tiles drawn at a higher resolution widen them by their scale already.
 */
const shotScale = (capture: Capture | null) => (capture ? capture.factor / capture.scale : 1);
const useShotScale = () => useStudio((s) => shotScale(s.capture));

const plainView = (s: { capture: unknown; presenting: unknown }) => s.capture !== null || s.presenting !== null;

/** The body meshes, for picking; filled by each body, indexed like the bodies. */
type MeshList = RefObject<(Mesh | null)[]>;

/**
 * The bodies as the value or change being tried would make them, and the names of the real ones they stand for (decided
 * 2027-01-02): drawn over the solid part, the openings of a pattern showed its face instead of what lies behind it.
 */
function usePreview(bodies: BodyModel[], off: boolean): { previews: PreviewBody[]; replaced: string[] } {
  const ghost = useStudio((s) => (off ? null : (s.selectionGhost ?? s.markGhost ?? s.parameterGhost)));
  const usedUp = useStudio((s) => s.ghostUsesUp);
  const picks = useStudio((s) => s.selections);
  const hidden = useStudio((s) => s.viewHidden);
  // A body hidden in the view stays hidden while a value of it is tried.
  const previews = useMemo(() => (ghost ? previewBodies(ghost, bodies, picks).filter((body) => !hidden.includes(body.name)) : []), [ghost, bodies, picks, hidden]);
  useEffect(
    () => () => {
      for (const body of previews) disposeViewerModel(body.model);
    },
    [previews],
  );
  return useMemo(() => ({ previews, replaced: previews.length > 0 ? [...previews.map((body) => body.name), ...(usedUp === null ? [] : [usedUp])] : [] }), [previews, usedUp]);
}

/**
 * A body hidden in the view (B8) that the structure tree picks shows as a faint ghost in the selection colour, so the
 * pick points at something, as SolidWorks shows a hidden body picked in its tree; not drawn into picks or shadows.
 */
function HiddenPick({ bodies, color }: { bodies: BodyModel[]; color: ViewerColors['selection'] }) {
  const name = useStudio((s) => (s.treeSelection?.kind === 'body' && s.viewHidden.includes(s.treeSelection.name) ? s.treeSelection.name : null));
  const body = name === null ? undefined : bodies.find((entry) => entry.name === name);
  if (!body) return null;
  // Its B-rep edges carry the shape (ghosts as edges, after APS: referenzen.md), a faint fill says it is one body; both
  // through the other bodies, as a screw in its hole is mostly inside.
  return (
    <group name="hidden pick">
      <mesh geometry={body.model.geometry} raycast={noRaycast} renderOrder={3}>
        <meshBasicMaterial color={color} transparent opacity={0.12} depthWrite={false} depthTest={false} />
      </mesh>
      <lineSegments geometry={body.model.edges} raycast={noRaycast} renderOrder={3}>
        <lineBasicMaterial color={color} transparent opacity={0.9} depthWrite={false} depthTest={false} />
      </lineSegments>
    </group>
  );
}

function Body({
  index,
  body,
  colors,
  register,
  registerGroup,
  mode,
  planes,
  emphasis,
  dimmed,
  lineScale,
  edgeLook,
  printClasses,
  wallTints,
  printed,
  plain,
  hatch,
  replaced = false,
  preview,
}: {
  index: number;
  body: BodyModel;
  colors: ViewerColors;
  register: (index: number, mesh: Mesh | null) => void;
  /** The group the animator moves between assembled, exploded, played and on the plate. */
  registerGroup: (index: number, group: Group | null) => void;
  mode: DisplayMode;
  /** The section planes (B10b: up to three), none without a section. */
  planes: Plane[];
  /** The part of the assembly step that plays, or a part that does not fit the bed. */
  emphasis: 'active' | 'misfit' | null;
  /** Another part plays in the assembly: this one steps back instead of the playing one being tinted. */
  dimmed: boolean;
  /** Line widths shrink with the part on screen (lineScale), so a small part keeps clean lines. */
  lineScale: number;
  /** How faint and thin the feature edges are drawn (edgeLookFor); selected parts and the line drawing keep theirs. */
  edgeLook: EdgeLook;
  /** The printability class per vertex while those colours are on (B12), else null. */
  printClasses: Uint8Array | null;
  /** How much of the thin-wall colour each vertex takes by the wall under it (B12 thickness map), else null. */
  wallTints: Float32Array | null;
  /** What it looks like off the printer, in that display mode; null for a bought part and in the other modes. */
  printed: PrintedLook | null;
  /** Without the second layer of gloss, for a slow graphics card. */
  plain: boolean;
  /** How far apart the hatch lines of a cut lie (mm), the same for every body. */
  hatch: number;
  /** A preview stands for it: not drawn, but still there for picking. */
  replaced?: boolean;
  /** Set for a body that is a preview itself; its `index` is then -1, which no pick or change names. */
  preview?: PreviewBody;
}) {
  // Only this body's hovered and selected faces: a hover elsewhere does not touch it. None in a picture or a presentation (B13).
  const hovered = useStudio((s) => (!plainView(s) && s.hover?.kind === 'face' && s.hover.body === index ? s.hover.face : -1));
  const selectedFaces = useStudio((s) => (preview ? preview.picked.join(',') : plainView(s) ? '' : s.selections.flatMap((pick) => (pick.kind === 'face' && pick.body === index ? [pick.face] : [])).join(',')));
  const changes = useStudio((s) => s.changes);
  const stepHighlight = useStudio((s) => s.stepHighlight);
  const glow = useStudio((s) => s.changeGlow);
  // The structure tree or a frame picked this body as a whole.
  const picked = useStudio((s) => !plainView(s) && treeBodies(s.treeSelection).includes(body.name));
  const { model } = body;
  // A body with its own colour in SolidCraft (a colour of a logo) shows in it; the others in the theme's.
  const given = useStudio((s) => (s.colourTrial?.bodies.includes(body.name) ? (s.colourTrial.colour ?? undefined) : s.model.status === 'ready' ? s.model.structure.bodies.find((entry) => entry.name === body.name)?.colour : undefined));
  const own = preview?.fill ? `#${preview.fill}` : given;
  const shownIn = own ?? (printed?.kind === 'cf' ? CARBON : undefined);
  const invalidate = useThree((state) => state.invalidate);
  // The geometry whose colours are on screen; a new one is painted at once, not faded in from black.
  const painted = useRef<BodyModel['model'] | null>(null);
  const paper = mode === 'hiddenEdges';
  const plays = emphasis === 'active';
  const base = useMemo(() => {
    const color = (paper ? colors.paper.clone() : shownIn ? new Color(shownIn) : colors.body.clone()).lerp(colors.background, dimmed ? scene.dimmedTint : 0);
    return plays ? selectionFill(color, colors.selection, scene.selectionTint) : color;
  }, [paper, shownIn, colors, dimmed, plays]);

  // Hover and selection tint the face in the shader (faceTint.ts); the outline drawn around it carries the strong colour.
  const uniforms = useRef(faceTintUniforms());
  const faceTint = useRef<FaceTint | null>(null);
  const patch = useCallback((shader: WebGLProgramParametersWithUniforms) => {
    patchFaceTint(shader, uniforms.current);
  }, []);
  const layers = useRef(layerUniforms());
  const patchPrinted = useCallback((shader: WebGLProgramParametersWithUniforms) => {
    patchFaceTint(shader, uniforms.current);
    patchLayerLines(shader, layers.current);
  }, []);
  useEffect(() => {
    if (!printed) return;
    const { depth, fibre } = FILAMENT_LOOKS[printed.kind];
    layers.current.layerUp.value.copy(printed.up);
    layers.current.layerHeight.value = printed.layer;
    layers.current.trackWidth.value = printed.track;
    layers.current.layerDepth.value = depth;
    layers.current.fibre.value = fibre ?? 0;
    invalidate();
  }, [printed, invalidate]);
  useEffect(() => {
    faceTint.current = createFaceTint(model.vertexFaces, model.table.faces.length, model.geometry.getAttribute('faceTint') as BufferAttribute, uniforms.current);
  }, [model]);
  useEffect(() => {
    uniforms.current.hoverTint.value.copy(base).lerp(colors.hover, scene.hoverTint);
    uniforms.current.selectedTint.value.copy(selectionFill(base, colors.selection, scene.selectionTint));
    invalidate();
  }, [base, colors, invalidate]);
  useEffect(() => {
    const tint = faceTint.current;
    if (!tint) return;
    // A new model shows its state at once, as its colours.
    const fadeMs = tint.started === 0 || matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : scene.colorFadeMs;
    setFaceTint(tint, hovered, new Set(selectedFaces ? selectedFaces.split(',').map(Number) : []), performance.now(), fadeMs);
    invalidate();
    if (fadeMs === 0) return;
    let frame = 0;
    const step = () => {
      const k = stepFaceTint(tint, performance.now(), fadeMs);
      invalidate();
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [model, hovered, selectedFaces, invalidate]);

  useEffect(() => {
    const attribute = model.geometry.getAttribute('color') as BufferAttribute;
    const changed = new Set(changes?.bodies.find((entry) => entry.body === index)?.faces ?? []);
    // A body that is new as a whole is not tinted: the whole part in the change colour reads as a
    // toy, not as a change. Changed faces of an existing body get a tint of the body colour.
    if (changed.size >= model.table.faces.length) changed.clear();
    const tint = base.clone().lerp(colors.changed, scene.changeTint * glow);
    if (glow === 0 && !stepHighlight) changed.clear();
    // A work-log card under the pointer lights up the faces of its step that still exist.
    const lit = stepHighlight?.filter((entry) => entry.body === body.name) ?? [];
    const stepFaces = new Set(lit.flatMap((entry) => entry.faces));
    // Material taken away since a version, in its own colour (W6b).
    const takenFaces = new Set(lit.flatMap((entry) => (entry.tone === 'removed' ? entry.faces : [])));
    const taken = new Set<number>();
    if (stepHighlight) {
      changed.clear();
      for (const face of model.table.faces) {
        if (stepFaces.has(face.name)) changed.add(face.index);
        if (takenFaces.has(face.name)) taken.add(face.index);
      }
    }
    const target = new Float32Array(attribute.array.length);
    // A part that does not fit the bed is tinted; a part picked in the tree gets an outline only. The step that plays
    // has the selection's tint and outline too: the others stepping back alone (audit B-22) did not tell which part it
    // was where the placed ones are pale anyway (Rollwagen, 12.12.2026).
    const whole = emphasis === 'misfit' ? base.clone().lerp(colors.misfit, 0.6) : null;
    const tinted = new Color();
    // A colour body of a logo shows its own colour instead.
    const fresh = preview && !preview.fill ? { faces: preview.fresh, color: selectionFill(base, colors.selection, scene.freshTint) } : null;
    // Set back by the tone curve, so lit faces show the legend's violet, not a paler one (`beforeTone`).
    const thinWall = beforeTone(colors.thinWall);
    for (let v = 0; v < model.vertexFaces.length; v += 1) {
      const face = model.vertexFaces[v] ?? -1;
      let color = whole ?? (fresh?.faces[face] ? fresh.color : base);
      // Printability (B12) over the body colour, under a change being shown.
      // A wall that does not print wins over an overhang, which prints with support; the fade above the minimum is a hint and
      // gives way to both, but shows over the bed, whose rim the outline marks anyway.
      const printClass = printClasses?.[v] ?? Printability.None;
      const wall = wallTints?.[v] ?? 0;
      if (printClass === Printability.ThinWall || wall >= 1) color = thinWall;
      else if (printClass === Printability.Support) color = colors.overhangSupport;
      else if (printClass === Printability.Borderline) color = colors.overhangBorderline;
      else if (wall > 0) color = tinted.copy(color).lerp(thinWall, wall);
      else if (printClass === Printability.Bed) color = colors.bedContact;
      if (changed.has(face)) color = !stepHighlight ? tint : taken.has(face) ? colors.removed : colors.changed;
      target.set([color.r, color.g, color.b], v * 3);
    }
    const array = attribute.array as Float32Array;
    const show = (k: number, from: Float32Array) => {
      for (let i = 0; i < array.length; i += 1) array[i] = (from[i] ?? 0) + ((target[i] ?? 0) - (from[i] ?? 0)) * k;
      attribute.needsUpdate = true;
      invalidate();
    };
    if (painted.current !== model || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      painted.current = model;
      show(1, target);
      return;
    }
    const from = array.slice();
    const start = performance.now();
    let frame = 0;
    const step = () => {
      const k = Math.min(1, (performance.now() - start) / scene.colorFadeMs);
      show(k, from);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    step();
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [model, index, base, colors, changes, stepHighlight, body.name, emphasis, glow, invalidate, printClasses, wallTints, preview]);
  const edge = picked || plays ? colors.selection : colors.edge;

  const clipping = planes;
  const cut = planes.length > 0;
  return (
    <group
      name={body.name}
      ref={(group) => {
        registerGroup(index, group);
      }}
    >
      <mesh
        ref={(mesh) => {
          register(index, mesh);
        }}
        geometry={model.geometry}
        userData={{ body: index, replaced }}
      >
        {/* Wireframe keeps the faces for picking but does not draw them. Hidden edges draw a line drawing on flat
            paper, unlit (W6, target picture `darstellungsarten.webp`; shaded, it read as "shaded with edges"). */}
        {mode === 'hiddenEdges' ? (
          <meshBasicMaterial
            key={`${mode}-${String(planes.length)}`}
            vertexColors
            onBeforeCompile={patch}
            polygonOffset
            polygonOffsetFactor={1}
            polygonOffsetUnits={1}
            visible={!replaced}
            clippingPlanes={clipping}
            clipIntersection
          />
        ) : printed ? (
          <meshPhysicalMaterial
            key={`printed-${printed.kind}-${String(planes.length)}`}
            vertexColors
            onBeforeCompile={patchPrinted}
            {...FILAMENT_LOOKS[printed.kind].material}
            {...(plain ? { clearcoat: 0, sheen: 0, ...FILAMENT_LOOKS[printed.kind].plain } : {})}
            sheenColor={base}
            polygonOffset
            polygonOffsetFactor={1}
            polygonOffsetUnits={1}
            visible={!replaced}
            clippingPlanes={clipping}
            clipIntersection
          />
        ) : (
        <meshStandardMaterial
          key={`${mode}-${String(planes.length)}`}
          vertexColors
          onBeforeCompile={patch}
          roughness={scene.roughness}
          metalness={0}
          polygonOffset
          polygonOffsetFactor={1}
          polygonOffsetUnits={1}
          visible={mode !== 'wireframe' && !replaced}
          // X-ray: both sides, which three draws as two passes (back, then front), so the faces blend in order
          // within a body; bodies are sorted by the centre of their bounds.
          side={mode === 'xray' ? DoubleSide : FrontSide}
          transparent={mode === 'xray'}
          opacity={mode === 'xray' ? scene.xrayOpacity : 1}
          depthWrite={mode !== 'xray'}
          clippingPlanes={clipping}
          // Several planes take away only the corner on the cut side of all of them (B10b).
          clipIntersection
        />
        )}
      </mesh>
      {/* The cut (B10): a hatched cap where the body is closed, its outline always; X-ray and wireframe show the outline only. */}
      {!replaced
        ? planes.map((plane, i) => (
            <SectionCut
              key={String(i)}
              model={model}
              plane={plane}
              // A plane's cap shows only where the other planes cut too: elsewhere the body is whole there.
              others={planes.filter((_, j) => j !== i).map((other) => other.clone().negate())}
              turned={index % 2 === 1}
              colors={colors}
              filled={mode !== 'xray' && mode !== 'wireframe'}
              width={scene.edgeWidth * lineScale}
              spacing={hatch}
            />
          ))
        : null}
      {!cut && (mode === 'shadedEdges' || mode === 'hiddenEdges') && !replaced ? <Silhouette geometry={model.geometry} color={edge} opacity={1} scale={picked || plays ? lineScale * 1.6 : Math.max(lineScale, SILHOUETTE_MIN_SCALE)} /> : null}
      {mode === 'hiddenEdges' && !replaced ? <HiddenEdges geometry={model.edges} color={colors.hiddenEdge} plane={clipping} width={scene.edgeWidth * lineScale} /> : null}
      {/* Faint edges are not drawn at all: at opacity 0 they still wrote depth and left stripes on far-out walls (Rollwagen, 11.12.2026). */}
      {mode === 'shaded' || mode === 'printed' || replaced || (!picked && mode === 'shadedEdges' && edgeLook.opacity < MIN_EDGE_OPACITY) ? null : mode === 'wireframe' ? (
        <WireEdges geometry={model.edges} color={picked ? colors.selection : colors.wire} background={colors.background} width={(picked ? scene.selectedFaceOutline : scene.edgeWidth) * lineScale} opacity={1} clipping={clipping} />
      ) : (
        <FatEdges
          geometry={model.edges}
          // The line drawing of hidden edges keeps its dark lines (darstellungsarten.webp).
          color={picked || mode === 'hiddenEdges' ? edge : colors.featureEdge}
          width={(picked ? scene.selectedFaceOutline : mode === 'hiddenEdges' ? scene.edgeWidth : scene.featureEdgeWidth) * lineScale * (picked || mode === 'hiddenEdges' ? 1 : edgeLook.width)}
          opacity={picked || mode === 'hiddenEdges' ? 1 : edgeLook.opacity}
          clipping={clipping}
        />
      )}
      {printClasses && !replaced ? <BedOutline model={model} classes={printClasses} color={colors.bedContact} width={scene.selectedEdgeWidth * lineScale} clipping={clipping} /> : null}
    </group>
  );
}

/**
 * The section plane itself, faint and outlined, so the user sees where it cuts and how it lies
 * when it follows a slanted face (viewport CAD round). Never picked.
 */
export function SectionPlaneMark({ index, plane, others, bodies, color, dark }: { index: number; plane: Plane; others: Plane[]; bodies: BodyModel[]; color: ViewerColors['sectionPlane']; dark: boolean }) {
  const shot = useShotScale();
  // Its handle or panel row under the pointer: fill and frame stronger, so the three are seen together (B10 fidelity).
  const lit = useStudio((s) => s.sectionHover === index);
  const { position, quaternion, w, h } = useMemo(() => {
    const box = bodiesBox(bodies);
    const centre = plane.projectPoint(box.getCenter(new Vector3()), new Vector3());
    const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), plane.normal);
    // As far as the bodies reach in the plane, with a margin (W6 review: a square of the diagonal stood far over a flat part).
    const back = turn.clone().invert();
    const reach = new Box3();
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) reach.expandByPoint(new Vector3(x, y, z).sub(centre).applyQuaternion(back));
    const margin = box.getSize(new Vector3()).length() * 0.06;
    return { position: centre, quaternion: turn, w: Math.max(Math.abs(reach.min.x), Math.abs(reach.max.x)) + margin, h: Math.max(Math.abs(reach.min.y), Math.abs(reach.max.y)) + margin };
  }, [plane, bodies]);
  return (
    <group position={position} quaternion={quaternion} name="section plane">
      <mesh raycast={noRaycast} renderOrder={3}>
        <planeGeometry args={[w * 2, h * 2]} />
        {/* Fainter on a dark background, where the same fill competed with the cap (B10 review). */}
        {/* With several planes only the part over the corner they cut away, as the caps (W6: they overlapped whole). */}
        {/* Blue as the target picture (W6b): orange like the cap, its rim in front of the part read as one of the part's edges. */}
        <meshBasicMaterial color={color} transparent opacity={(dark ? 0.05 : 0.1) * (lit ? 2 : 1)} side={DoubleSide} depthWrite={false} clippingPlanes={others} />
      </mesh>
      <Line points={[[-w, -h, 0], [w, -h, 0], [w, h, 0], [-w, h, 0], [-w, -h, 0]]} color={color} lineWidth={shot * (lit ? 2 : 1)} transparent opacity={lit ? 1 : dark ? 0.55 : 0.6} clippingPlanes={others} raycast={noRaycast} />
    </group>
  );
}

/**
 * Explosion lines: dashed, along each part's own move out, from where the side it joins by sat on its counterpart to where
 * that side is now. From middle to middle a tall part's line began in the air above what it stands on. In the dimensions'
 * blue: in the edges' colour they read as edges, and were gone on a dark background.
 */
function ExplosionLines({ bodies, targets, color, dash }: { bodies: BodyModel[]; targets: Map<string, Pose>; color: ViewerColors['dimension']; dash: number }) {
  const shot = useShotScale();
  const lines = useMemo(
    () =>
      bodies.flatMap((body, i) => {
        const pose = targets.get(body.name);
        if (!pose) return [];
        const from = new Vector3(...(pose.from ?? [0, 0, 0]));
        const to = new Vector3(...pose.position);
        if (from.distanceTo(to) < 0.01) return [];
        const box = new Box3().setFromBufferAttribute(body.model.geometry.getAttribute('position') as BufferAttribute);
        const out = to.clone().sub(from).normalize();
        const half = box.getSize(new Vector3()).multiplyScalar(0.5);
        const centre = box.getCenter(new Vector3()).addScaledVector(out, -(Math.abs(out.x) * half.x + Math.abs(out.y) * half.y + Math.abs(out.z) * half.z));
        return [{ key: `${body.name}-${String(i)}`, points: [centre.clone().add(from).toArray(), centre.clone().add(to).toArray()] as [ExplodeVec, ExplodeVec] }];
      }),
    [bodies, targets],
  );
  return (
    <>
      {lines.map((line) => (
        <Line key={line.key} points={line.points} color={color} lineWidth={1.5 * shot} dashed dashSize={dash} gapSize={dash * 0.75} raycast={noRaycast} />
      ))}
    </>
  );
}

/**
 * Edges behind the faces, dashed and faint (display mode "hidden edges"): drawn only where the
 * depth test fails, so they never cover the visible edges.
 */
function HiddenEdges({ geometry, color, plane, width }: { geometry: BodyModel['model']['edges']; color: ViewerColors['edge']; plane: Plane[]; width: number }) {
  const points = useMemo(() => Array.from((geometry.getAttribute('position') as BufferAttribute).array as Float32Array), [geometry]);
  // Dashes in CSS pixels, the same at any zoom (W6).
  const line = useScreenDashes(geometry, scene.fieldOfView);
  if (points.length === 0) return null;
  // Fat dashed lines like the visible edges (UI 2027 B7; the 1-px WebGL lines were barely there), a little thinner.
  // Pulled toward the camera past the visible edges, so an edge on the surface never passes the "behind" test
  // and the visible edges do not break into grey dashes (B7 review).
  return <Line ref={line} points={points} segments dashed dashSize={scene.hiddenDashPixels} gapSize={scene.hiddenGapPixels} color={color} lineWidth={width * 0.8} depthFunc={GreaterDepth} depthWrite={false} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-6} transparent opacity={0.7} clippingPlanes={plane} clipIntersection renderOrder={1} raycast={noRaycast} />;
}

/** The outline of curved faces where they turn away (see silhouette.ts); one draw call per body. */
function Silhouette({ geometry, color, opacity, scale }: { geometry: BodyModel['model']['geometry']; color: ViewerColors['edge']; opacity: number; scale: number }) {
  const size = useThree((state) => state.size);
  const dpr = useThree((state) => state.viewport.dpr);
  const invalidate = useThree((state) => state.invalidate);
  const material = useMemo(() => silhouetteMaterial(color, scene.silhouetteWidth), [color]);
  useEffect(
    () => () => {
      material.dispose();
    },
    [material],
  );
  const mesh = useRef<Mesh>(null);
  useEffect(() => {
    // Through the mesh: the compiler keeps memoised values immutable.
    const current = mesh.current?.material as ShaderMaterial | undefined;
    if (!current) return;
    const uniforms = current.uniforms as { resolution: { value: Vector2 }; width: { value: number }; opacity: { value: number } };
    uniforms.resolution.value.set(size.width * dpr, size.height * dpr);
    uniforms.width.value = scene.silhouetteWidth * dpr * scale;
    uniforms.opacity.value = opacity;
    current.transparent = opacity < 1;
    invalidate();
  }, [material, size, dpr, opacity, scale, invalidate]);
  return <mesh ref={mesh} geometry={geometry} material={material} raycast={noRaycast} />;
}

/** Model edges as fat lines, for a look with stronger edges (lines of WebGL are always 1 px). */
function FatEdges({ geometry, color, width, opacity, clipping }: { geometry: BodyModel['model']['edges']; color: ViewerColors['edge']; width: number; opacity: number; clipping: Plane[] }) {
  const points = useMemo(() => Array.from((geometry.getAttribute('position') as BufferAttribute).array as Float32Array), [geometry]);
  if (points.length === 0) return null;
  // Pulled a little toward the camera: on hole rims and faces seen at a slant the faces beside an edge
  // otherwise cut into the line and it broke up (UI 2027 B5 review).
  return <Line points={points} segments color={color} lineWidth={width} transparent={opacity < 1} opacity={opacity} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-2} clippingPlanes={clipping} clipIntersection raycast={noRaycast} />;
}

/**
 * The rim of the faces a body stands on as printed (B12, W6): the face itself mostly looks away from the camera, so its
 * edges carry the mark, as the target picture `druckbarkeit-overlay.webp` draws the contact line.
 */
function BedOutline({ model, classes, color, width, clipping }: { model: BodyModel['model']; classes: Uint8Array; color: Color; width: number; clipping: Plane[] }) {
  const points = useMemo(() => {
    const bed = new Set<number>();
    classes.forEach((value, v) => {
      if (value === Printability.Bed) bed.add(model.vertexFaces[v] ?? -1);
    });
    const edges: number[] = [];
    for (let e = 0; e < model.edgeLengths.length; e += 1) if (bed.has(model.edgeFaces[e * 2] ?? -1) || bed.has(model.edgeFaces[e * 2 + 1] ?? -1)) edges.push(e);
    return edgePoints(model, edges);
  }, [model, classes]);
  if (points.length === 0) return null;
  return <Line points={points} segments color={color} lineWidth={width} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-4} clippingPlanes={clipping} clipIntersection raycast={noRaycast} />;
}

/** The wireframe's edges: as the fat edges, the far ones toward the background, so the depth reads (W6). */
function WireEdges({ geometry, color, background, width, opacity, clipping }: { geometry: BodyModel['model']['edges']; color: ViewerColors['edge']; background: Color; width: number; opacity: number; clipping: Plane[] }) {
  const points = useMemo(() => Array.from((geometry.getAttribute('position') as BufferAttribute).array as Float32Array), [geometry]);
  const cue = useDepthCue(geometry, background, scene.wireDepthCue);
  if (points.length === 0) return null;
  return <Line points={points} segments color={color} lineWidth={width} transparent={opacity < 1} opacity={opacity} clippingPlanes={clipping} clipIntersection raycast={noRaycast} {...cue} />;
}

/** The world axes through the origin on the ground, X red and Y green, as CAD programs draw them. */
function OriginAxes({ colors, reach }: { colors: ViewerColors; reach: number }) {
  const shot = useShotScale();
  return (
    <group name="origin axes" position={[0, 0, 0.02]}>
      <Line points={[[-reach, 0, 0], [reach, 0, 0]]} color={colors.axisX} lineWidth={shot} transparent opacity={0.45} raycast={noRaycast} />
      <Line points={[[0, -reach, 0], [0, reach, 0]]} color={colors.axisY} lineWidth={shot} transparent opacity={0.45} raycast={noRaycast} />
    </group>
  );
}

/** Segments of one edge, or of every edge around one face, as a flat xyz list for a fat line. */
function edgePoints(model: BodyModel['model'], edges: number[]): number[] {
  const points: number[] = [];
  for (const edge of edges) {
    const first = model.edgeRanges[edge * 2] ?? 0;
    const count = model.edgeRanges[edge * 2 + 1] ?? 0;
    points.push(...model.edgeSegments.subarray(first * 6, (first + count) * 6));
  }
  return points;
}

function edgesAroundFace(model: BodyModel['model'], face: number): number[] {
  const edges: number[] = [];
  for (let e = 0; e < model.edgeLengths.length; e += 1) {
    if (model.edgeFaces[e * 2] === face || model.edgeFaces[e * 2 + 1] === face) edges.push(e);
  }
  return edges;
}

type SelectionOutlineColors = { seen: Color; hidden: Color };

/** A selected face's fat line, left out where the composer draws its ring instead (selectionOutline.ts). */
function underRing(line: Object3D | null): (() => void) | undefined {
  if (!line) return undefined;
  outlineLines.add(line);
  return () => {
    outlineLines.delete(line);
    line.visible = true;
  };
}

/** Pre-highlight and selection: a fat line for edges and face outlines, a dot for a vertex. */
function Highlight({ pick, bodies, color, hidden, selected }: { pick: Pick; bodies: BodyModel[]; color: ViewerColors['hover']; hidden?: Color; selected: boolean }) {
  const model = bodies[pick.body]?.model;
  const points = useMemo(() => {
    if (!model) return [];
    if (pick.kind === 'edge') return edgePoints(model, [pick.edge]);
    if (pick.kind === 'face' && selected) return edgePoints(model, edgesAroundFace(model, pick.face));
    return [];
  }, [model, pick, selected]);
  // The face in the composer's mask (selectionOutline.ts), for an outline of even width in screen space.
  const mask = useMemo(() => {
    if (!model || pick.kind !== 'face' || !selected) return null;
    const arrays = pickArrays(model);
    return faceGeometry(arrays.positions, arrays.index, arrays.triangleFaces, pick.face);
  }, [model, pick, selected]);
  useEffect(
    () => () => {
      mask?.dispose();
    },
    [mask],
  );
  const vertex = useMemo(
    () => (model && pick.kind === 'vertex' ? Float32Array.from(model.vertices.subarray(pick.vertex * 3, pick.vertex * 3 + 3)) : null),
    [model, pick],
  );
  if (!model) return null;
  const width = pick.kind === 'face' ? scene.selectedFaceOutline : selected ? scene.selectedEdgeWidth : scene.hoverEdgeWidth;
  const ref = mask ? underRing : undefined;
  return (
    <group name={selected ? 'selection' : 'hover'}>
      {mask ? createPortal(<mesh geometry={mask} material={outlineMaskMaterial} raycast={noRaycast} />, outlineScene) : null}
      {/* Pulled toward the camera past the body's edge lines (−1/−2), which otherwise covered its middle: 2.5 px read as 1. */}
      {points.length > 0 ? <Line ref={ref} points={points} segments color={color} lineWidth={width} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-4} raycast={noRaycast} /> : null}
      {/* Only where something lies in front: a selection stays findable when the part turns away from it. Pulled
          a little toward the camera, so it never fights the visible line drawn on the same edge (that read as dots); transparent, so it is drawn after the bodies whose depth it tests. */}
      {points.length > 0 && hidden ? (
        <Line ref={ref} points={points} segments color={hidden} lineWidth={scene.hiddenSelectionWidth} depthFunc={GreaterDepth} depthWrite={false} transparent polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-8} raycast={noRaycast} />
      ) : null}
      {vertex ? (
        <points raycast={noRaycast} renderOrder={2}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[vertex, 3]} />
          </bufferGeometry>
          <PointMaterial color={color} size={scene.vertexPixels} sizeAttenuation={false} depthTest={false} transparent />
        </points>
      ) : null}
    </group>
  );
}

function Highlights({ bodies, previews, colors, outline, hiddenFaces }: { bodies: BodyModel[]; previews: PreviewBody[]; colors: ViewerColors; outline: SelectionOutlineColors; hiddenFaces: boolean }) {
  const hover = useStudio((s) => s.hover);
  const selections = useStudio((s) => s.selections);
  const hidden = useMemo(() => colors.selection.clone().lerp(colors.body, scene.hiddenSelectionFade), [colors]);
  // A picked face is outlined as the preview has it: the old outline ran on across what a tried hole cuts away.
  const marked = useMemo(() => {
    const faces = selections.filter((pick) => pick.kind === 'face');
    const tried = previews.flatMap((body, i) => {
      const pick = faces.find((face) => bodies[face.body]?.name === body.name);
      return pick ? body.picked.map((face) => ({ pick: { ...pick, body: i, face }, on: previews })) : [];
    });
    const asItIs = selections.filter((pick) => pick.kind !== 'face' || !previews.some((body) => body.name === bodies[pick.body]?.name));
    return [...asItIs.map((pick) => ({ pick, on: bodies })), ...tried];
  }, [selections, previews, bodies]);
  return (
    <>
      {hover && !selections.some((pick) => samePick(pick, hover)) ? <Highlight pick={hover} bodies={bodies} color={colors.hover} selected={false} /> : null}
      {marked.map(({ pick, on }) => (
        <Highlight
          key={`${on === bodies ? '' : 'preview '}${pick.kind}:${pick.body}:${pick.kind === 'face' ? pick.face : pick.kind === 'edge' ? pick.edge : pick.vertex}`}
          pick={pick}
          bodies={on}
          color={pick.kind === 'face' ? outline.seen : colors.selection}
          {...(pick.kind !== 'face' ? { hidden } : hiddenFaces ? { hidden: outline.hidden } : {})}
          selected
        />
      ))}
    </>
  );
}

/**
 * Picks what is under the pointer: a vertex within a few pixels first, then an edge, then the face
 * hit by the ray (M1a). Edges and vertices hidden behind the part are skipped: a ray towards them
 * must not hit the mesh before reaching them. A press that does not move selects; empty space
 * clears the selection. Where the left button does not turn the view, a left drag frames whole bodies (B14).
 */
function Picker({ bodies, meshes, scanGroup }: { bodies: BodyModel[]; meshes: MeshList; scanGroup: RefObject<Group | null> }) {
  const { t } = useTranslation();
  const planes = useSectionPlanes(bodies);
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const setHover = useStudio((s) => s.setHover);
  const setScanHover = useStudio((s) => s.setScanHover);
  const select = useStudio((s) => s.select);
  const toggle = useStudio((s) => s.toggle);
  const selectInTree = useStudio((s) => s.selectInTree);
  // Escape in a field of the HUD resets the field first; outside it, with no menu or dialog open, it clears the selection.
  useCommand('selection.clear', () => {
    // While measuring Esc drops the started points first, then ends the tool (B11); the measures stay until a later Esc
    // with nothing selected removes them (W5).
    const { measuring, measurePoints, dropMeasure, setMeasuring, measurements, clearMeasurements, selections, scanTool, scanMark, scanRestore, scanMerge } = useStudio.getState();
    if (scanMark) {
      dropMark();
      return;
    }
    if (scanTool || scanRestore || scanMerge) {
      leaveScanTools();
      return;
    }
    if (measuring) {
      if (measurePoints.length > 0) dropMeasure();
      else setMeasuring(false);
      return;
    }
    if (selections.length === 0 && measurements.length > 0) clearMeasurements();
    else if (!leaveFaceTool()) select(null);
  });

  useEffect(() => {
    const dom = gl.domElement;
    const raycaster = new Raycaster();
    // With a section the first hit may lie in the part that is cut away; then every hit is needed.
    (raycaster as Raycaster & { firstHitOnly?: boolean }).firstHitOnly = planes.length === 0;
    const ndc = new Vector2();
    const scratch = new Vector3();
    const radius = boundsOf(bodies, [], useStudio.getState().scans).radius;
    const tolerance = Math.max(0.01, radius * 1e-3);

    // The place on a scan the last pick met before any body, or null.
    let onScan: { scan: string; point: [number, number, number]; normal: [number, number, number] } | null = null;
    const pickAt = (clientX: number, clientY: number): Pick | null => {
      onScan = null;
      const rect = dom.getBoundingClientRect();
      const pointer = { x: clientX - rect.left, y: clientY - rect.top };
      const list = [...meshes.current.filter((mesh): mesh is Mesh => mesh !== null), ...scanMeshes(scanGroup)];
      const project: Project = (x, y, z) => {
        scratch.set(x, y, z).project(camera);
        if (scratch.z < -1 || scratch.z > 1) return null;
        return { x: ((scratch.x + 1) / 2) * rect.width, y: ((1 - scratch.y) / 2) * rect.height, depth: scratch.z };
      };
      const firstHit = (x: number, y: number) => {
        ndc.set((x / rect.width) * 2 - 1, -(y / rect.height) * 2 + 1);
        raycaster.setFromCamera(ndc, camera);
        return raycaster.intersectObjects(list, false).find((hit) => keeps(planes, hit.point)) ?? null;
      };
      // Only vertices and segments near the pointer are projected (BVH); the same candidates as projecting all of them.
      const region = pickFrustum(camera, rect.width, rect.height, pointer, Math.max(PICK_PIXELS.vertex, PICK_PIXELS.edge), tolerance);
      const visible = (point: [number, number, number]) => {
        if (!keeps(planes, point)) return false;
        const screen = project(...point);
        if (!screen) return false;
        const hit = firstHit(screen.x, screen.y);
        const along = scratch.set(...point).sub(raycaster.ray.origin).dot(raycaster.ray.direction);
        return !hit || hit.distance >= along - tolerance;
      };

      // Vertices first, then edges: the nearest visible candidate over all bodies wins. A wall is measured under a face only.
      let best: { pick: Pick; pixels: number } | null = null;
      const { measuring, measureMode } = useStudio.getState();
      const snapped = measuring && measureMode === 'wall' ? [] : [...bodies.entries()];
      for (const [index, body] of snapped) {
        for (const candidate of nearVertices(body.model.vertices, region, project, pointer, PICK_PIXELS.vertex).slice(0, 4)) {
          if (best !== null && best.pixels <= candidate.pixels) break;
          if (visible(candidate.point)) {
            best = { pick: { kind: 'vertex', body: index, vertex: candidate.index, point: candidate.point }, pixels: candidate.pixels };
            break;
          }
        }
      }
      if (best !== null) return best.pick;
      for (const [index, body] of snapped) {
        for (const candidate of nearSegments(body.model.edgeSegments, region, project, pointer, PICK_PIXELS.edge).slice(0, 6)) {
          if (best !== null && best.pixels <= candidate.pixels) break;
          if (visible(candidate.point)) {
            const edge = body.model.edgeOfSegment[candidate.index] ?? 0;
            best = { pick: { kind: 'edge', body: index, edge, point: candidate.point }, pixels: candidate.pixels };
            break;
          }
        }
      }
      if (best !== null) return best.pick;
      const hit = firstHit(pointer.x, pointer.y);
      if (!hit || hit.faceIndex == null || !hit.face) return null;
      const { scan } = hit.object.userData as { scan?: string };
      if (scan !== undefined) {
        onScan = { scan, point: hit.point.toArray(), normal: hit.face.normal.toArray() };
        return null;
      }
      const index = (hit.object.userData as { body?: number }).body ?? 0;
      const face = bodies[index]?.model.triangleFaces[hit.faceIndex];
      if (face === undefined) return null;
      const n = hit.face.normal;
      return { kind: 'face', body: index, face, point: [hit.point.x, hit.point.y, hit.point.z], normal: [n.x, n.y, n.z] };
    };

    let frame = 0;
    let last: { x: number; y: number } | null = null;
    let pressed: { x: number; y: number } | null = null;
    const onMove = (event: PointerEvent) => {
      last = { x: event.clientX, y: event.clientY };
      if (frame || event.buttons !== 0) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!last) return;
        setHover(pickAt(last.x, last.y));
        setScanHover(onScan);
      });
    };
    const onLeave = () => {
      last = null;
      setHover(null);
      setScanHover(null);
    };
    const onDown = (event: PointerEvent) => {
      pressed = event.button === 0 ? { x: event.clientX, y: event.clientY } : null;
      const { measuring, navigation } = useStudio.getState();
      if (pressed && !measuring && dragAction(navigation, 'left', event) === null) startFrame(event);
    };

    // The frame (B14): drawn once the press moved past the click slop, on the window so it follows outside the view.
    let frameStart: { x: number; y: number; add: boolean } | null = null;
    let frameBox: HTMLDivElement | null = null;
    const frameAt = (event: PointerEvent): Frame | null => {
      if (!frameStart) return null;
      const rect = dom.getBoundingClientRect();
      const x = Math.min(rect.right, Math.max(rect.left, event.clientX)) - rect.left;
      const y = Math.min(rect.bottom, Math.max(rect.top, event.clientY)) - rect.top;
      return frameOf({ x: frameStart.x - rect.left, y: frameStart.y - rect.top }, { x, y });
    };
    const onFrameMove = (event: PointerEvent) => {
      // A press on the move or section handle is the handle's drag.
      if (useStudio.getState().handleDown) {
        endFrame();
        return;
      }
      const area = frameAt(event);
      if (!area || !frameStart || (!frameBox && Math.hypot(event.clientX - frameStart.x, event.clientY - frameStart.y) <= scene.clickSlop)) return;
      if (!frameBox) {
        frameBox = document.createElement('div');
        frameBox.className = 'pointer-events-none absolute border';
        frameBox.dataset.testid = 'selection-frame';
        // The selection colour from the tokens; dashed takes what it touches (crossing), solid what lies inside.
        frameBox.style.borderColor = 'var(--cs-viewer-selection)';
        frameBox.style.background = 'color-mix(in srgb, var(--cs-viewer-selection) 18%, transparent)';
        dom.parentElement?.append(frameBox);
      }
      frameBox.dataset.crossing = String(area.crossing);
      frameBox.style.borderStyle = area.crossing ? 'dashed' : 'solid';
      frameBox.style.left = `${String(area.left)}px`;
      frameBox.style.top = `${String(area.top)}px`;
      frameBox.style.width = `${String(area.right - area.left)}px`;
      frameBox.style.height = `${String(area.bottom - area.top)}px`;
    };
    const onFrameUp = (event: PointerEvent) => {
      const area = frameBox && event.button === 0 ? frameAt(event) : null;
      const add = frameStart?.add ?? false;
      endFrame();
      if (!area) return;
      const rect = dom.getBoundingClientRect();
      const point = new Vector3();
      const toScreen = new Matrix4();
      const framed: string[] = [];
      for (const mesh of meshes.current) {
        const name = mesh ? bodies[(mesh.userData as { body?: number }).body ?? -1]?.name : undefined;
        if (!mesh || !name) continue;
        // Every point of the mesh on screen, once on release (a box's corners stand far off a part seen at an angle, so
        // a window round the visible part missed it).
        toScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld);
        const positions = mesh.geometry.getAttribute('position');
        const screen = Array.from({ length: positions.count }, (_, i) => {
          point.fromBufferAttribute(positions, i).applyMatrix4(toScreen);
          return point.z < -1 || point.z > 1 ? null : { x: ((point.x + 1) / 2) * rect.width, y: ((1 - point.y) / 2) * rect.height };
        });
        const index = mesh.geometry.index;
        if (inFrame(area, screen, index ? index.array : screen.map((_, i) => i))) framed.push(name);
      }
      // Ctrl or Shift adds to what is picked, as a click does; picked faces count as their bodies.
      if (add && framed.length === 0) return;
      const names = add ? [...new Set([...pickedBodies(), ...framed])] : framed;
      const [only] = names;
      selectInTree(names.length > 1 ? { kind: 'bodies', names } : only ? { kind: 'body', name: only } : null);
    };
    // Esc drops a drawn frame and nothing else (the selection stays).
    const onFrameKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !frameBox) return;
      event.preventDefault();
      event.stopPropagation();
      endFrame();
    };
    const startFrame = (event: PointerEvent) => {
      frameStart = { x: event.clientX, y: event.clientY, add: event.ctrlKey || event.shiftKey || event.metaKey };
      window.addEventListener('pointermove', onFrameMove);
      window.addEventListener('pointerup', onFrameUp);
      window.addEventListener('keydown', onFrameKey, true);
    };
    const endFrame = () => {
      frameStart = null;
      frameBox?.remove();
      frameBox = null;
      window.removeEventListener('pointermove', onFrameMove);
      window.removeEventListener('pointerup', onFrameUp);
      window.removeEventListener('keydown', onFrameKey, true);
    };
    const onUp = (event: PointerEvent) => {
      // A press on the move handle is the handle's: a click on it keeps the body picked and the handle there.
      if (useStudio.getState().handleDown) {
        useStudio.setState({ handleDown: false });
        pressed = null;
        return;
      }
      if (!pressed || event.button !== 0) return;
      const moved = Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y);
      pressed = null;
      if (moved > scene.clickSlop) return;
      const found = pickAt(event.clientX, event.clientY);
      // The measure tool takes the point instead (B11); a click into empty space sets nothing.
      if (useStudio.getState().measuring) {
        if (useStudio.getState().measureMode === 'wall') {
          measureWall(bodies, found);
          return;
        }
        const end = found ? snapOfPick(bodies, found) : onScan ? ({ kind: 'face', point: onScan.point } as const) : null;
        if (end) useStudio.getState().measureAt(end);
        return;
      }
      const { scanTool, scanMark, treeSelection, scanMerge } = useStudio.getState();
      if (scanMerge) {
        if (onScan && scanTool === 'pairs') void clickPair(onScan.scan, onScan.point, t);
        return;
      }
      // The tools work in the scan's own coordinates, not where it is shown beside the others.
      const aside = useStudio.getState().scans.find(({ id }) => id === onScan?.scan)?.aside;
      if (onScan && aside) onScan = { ...onScan, point: new Vector3(...onScan.point).applyMatrix4(aside.clone().invert()).toArray() };
      // What the guided panel marked can be let be with a click, in any of the scans.
      if (scanMark?.guided && !scanTool) {
        if (onScan) void markScan(onScan.scan, { call: 'others', point: onScan.point }, t);
        return;
      }
      // With the space bar held the lasso leaves the button to the view, not to picking.
      if (scanTool === 'lasso' || scanTool === 'smoothLasso') return;
      if (scanTool && scanTool !== 'pairs') {
        if (onScan && treeSelection?.kind === 'scan' && treeSelection.id === onScan.scan) void (scanTool === 'loose' ? markScan(onScan.scan, { call: 'others', point: onScan.point }, t) : scanTool === 'face' ? measureFace(onScan.scan, onScan.point, t) : scanTool === 'form' ? followForm(onScan.scan, { point: onScan.point, axis: useStudio.getState().scanForm?.ask.axis ?? null }, t) : scanTool === 'smooth' ? smoothScan(onScan.scan, { point: onScan.point }, t) : scanTool === 'break' ? restoreScan(onScan.scan, onScan.point, GLUE_GAP, t) : scanTool === 'cut' ? cutThrough(onScan.scan, useStudio.getState().scanCut?.axis ?? 2, onScan.point[useStudio.getState().scanCut?.axis ?? 2], t) : standScan(onScan.scan, { point: onScan.point, way: scanTool }, t));
        return;
      }
      if (onScan) {
        selectInTree({ kind: 'scan', id: onScan.scan });
        return;
      }
      // Alt picks exactly this face or edge, also on a logo (a plain click there picks the whole logo).
      const pick = found && event.altKey ? { ...found, exact: true as const } : found;
      // Ctrl, Shift or Cmd adds to the selection or removes from it, and beside the part it changes nothing; a plain click starts anew.
      if (!(event.ctrlKey || event.shiftKey || event.metaKey)) select(pick);
      else if (pick) toggle(pick);
    };
    // The 3D view's menu picks what a right click hits (ViewportMenu).
    pickerLink.pickAt = pickAt;
    dom.addEventListener('pointermove', onMove);
    dom.addEventListener('pointerleave', onLeave);
    dom.addEventListener('pointerdown', onDown);
    dom.addEventListener('pointerup', onUp);
    return () => {
      cancelAnimationFrame(frame);
      endFrame();
      if (pickerLink.pickAt === pickAt) pickerLink.pickAt = null;
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerleave', onLeave);
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointerup', onUp);
    };
  }, [camera, gl, bodies, meshes, scanGroup, setHover, setScanHover, select, toggle, selectInTree, planes, t]);
  return null;
}

/**
 * Soft studio light from a room environment (no download), turned so its ceiling is +Z. It is
 * built when the browser is idle and small (64 px faces are plenty for soft light), so the first
 * frame of a design and the live steps are never held up by it. With `panels` a studio of bright lamps instead, in
 * `size` px faces: what a glossy filament reflects.
 */
function StudioLight({ panels, size }: { panels: boolean; size: number }) {
  const get = useThree((state) => state.get);
  const shown = useRef<WebGLRenderTarget | null>(null);
  useEffect(() => {
    // Read from the store inside the effect: the scene is three.js state, not React state.
    const { gl, scene: threeScene, invalidate } = get();
    const build = () => {
      const pmrem = new PMREMGenerator(gl);
      const room = panels ? lampStudio() : new RoomEnvironment();
      const light = pmrem.fromScene(room, panels ? 0.01 : 0.04, 0.1, 100, { size: panels ? size : 64 });
      pmrem.dispose();
      room.traverse((thing) => {
        if (!(thing instanceof Mesh)) return;
        (thing.geometry as BufferGeometry).dispose();
        (thing.material as Material).dispose();
      });
      // The light before stays until this one is ready: switching the display does not go dark in between.
      threeScene.environment = light.texture;
      // The target, not its texture: three frees the memory on the target's event.
      shown.current?.dispose();
      shown.current = light;
      threeScene.environmentIntensity = panels ? scene.panelIntensity : scene.environmentIntensity;
      threeScene.environmentRotation.set(panels ? 0 : Math.PI / 2, 0, 0);
      invalidate();
    };
    const idle = requestIdleCallback(build, { timeout: 1500 });
    return () => {
      cancelIdleCallback(idle);
    };
  }, [get, panels, size]);
  useEffect(
    () => () => {
      const { scene: threeScene } = get();
      threeScene.environment = null;
      shown.current?.dispose();
      shown.current = null;
    },
    [get],
  );
  return null;
}

/** Lamps round the part over a pale floor, Z up: [position, width, height, brightness]. */
const LAMPS: [[number, number, number], number, number, number][] = [
  [[-6, -5, 6], 5, 5, 9],
  [[7, -3, 3], 2, 7, 5],
  [[0, 3, 9], 9, 4, 4],
  [[3, 8, 3], 5, 2, 5],
  [[-8, 3, 1], 1.2, 7, 4],
];
function lampStudio(): ThreeScene {
  const studio = new ThreeScene();
  studio.background = new Color(0.2, 0.2, 0.21);
  for (const [at, width, height, light] of LAMPS) {
    const lamp = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ color: new Color(light, light, light), side: DoubleSide }));
    lamp.position.set(...at);
    lamp.lookAt(0, 0, 0);
    studio.add(lamp);
  }
  const floor = new Mesh(new PlaneGeometry(40, 40), new MeshBasicMaterial({ color: new Color(0.34, 0.33, 0.32) }));
  floor.position.z = -3;
  studio.add(floor);
  return studio;
}

function sketchBox(sketch: MirroredSketch, box = new Box3()): Box3 {
  const point = new Vector3();
  for (let i = 0; i < sketch.positions.length; i += 3) box.expandByPoint(point.fromArray(sketch.positions, i));
  return box;
}

/**
 * One mirrored sketch (#21): free curves, fully constrained curves and the curves the latest
 * step changed in one fat line set, construction geometry dashed. Lines never take clicks, so
 * faces behind a sketch stay selectable.
 */
function Sketch({ sketch, colors }: { sketch: MirroredSketch; colors: ViewerColors }) {
  const shot = useShotScale();
  const changes = useStudio((s) => s.changes);
  // The structure tree picked this sketch: drawn in the selection colour, strong.
  const picked = useStudio((s) => s.treeSelection?.kind === 'sketch' && s.treeSelection.id === sketch.id);
  const changed = useMemo(
    () => new Set(changes?.sketches.find((entry) => entry.sketch === sketch.id)?.curves ?? []),
    [changes, sketch.id],
  );
  const lines = useMemo(() => {
    const solid: number[] = [];
    const solidColors: [number, number, number][] = [];
    const construction: number[] = [];
    for (const curve of sketch.curves) {
      const moved = changed.has(curve.id);
      for (let s = curve.first; s < curve.first + curve.count; s += 1) {
        const segment = Array.from(sketch.positions.subarray(s * 6, s * 6 + 6));
        const style = sketch.styles[s];
        if (style === SKETCH_STYLE.construction) {
          construction.push(...segment);
          continue;
        }
        solid.push(...segment);
        const color = picked ? colors.selection : moved ? colors.changed : style === SKETCH_STYLE.constrained ? colors.sketchConstrained : colors.sketch;
        solidColors.push([color.r, color.g, color.b], [color.r, color.g, color.b]);
      }
    }
    const diagonal = sketchBox(sketch).getSize(new Vector3()).length();
    const dash = Math.min(scene.dashMax, Math.max(scene.dashMin, diagonal * scene.dashPerDiagonal));
    return { solid, solidColors, construction, dash };
  }, [sketch, changed, colors, picked]);

  return (
    <group name={`sketch ${sketch.name}`}>
      {lines.solid.length > 0 ? (
        <Line
          points={lines.solid}
          segments
          vertexColors={lines.solidColors}
          lineWidth={(sketch.active || picked ? scene.activeSketchWidth : scene.sketchWidth) * shot}
          raycast={noRaycast}
        />
      ) : null}
      {lines.construction.length > 0 ? (
        <Line
          points={lines.construction}
          segments
          color={colors.sketchConstruction}
          dashed
          dashSize={lines.dash}
          gapSize={lines.dash * 0.6}
          lineWidth={scene.constructionWidth * shot}
          raycast={noRaycast}
        />
      ) : null}
    </group>
  );
}

/** The picked logo's contours over the part, in the selection colour (its sketches are hidden, so not mirrored). */
function LogoOutline({ color }: { color: Color }) {
  const outline = useStudio((s) => s.logoOutline);
  if (!outline || outline.length < 6) return null;
  return <Line points={Array.from(outline)} segments color={color} lineWidth={scene.activeSketchWidth} raycast={noRaycast} />;
}

function boxOf(bodies: BodyModel[], sketches: MirroredSketch[], scans: ScanModel[]): Box3 {
  const box = new Box3();
  for (const { geometry, placed, aside } of scans) {
    const pose = placed ?? aside;
    if (geometry?.boundingBox) box.union(pose ? geometry.boundingBox.clone().applyMatrix4(pose) : geometry.boundingBox);
  }
  for (const body of bodies) {
    if (body.model.geometry.boundingBox) box.union(body.model.geometry.boundingBox);
  }
  for (const sketch of sketches) sketchBox(sketch, box);
  return box;
}

const sphereOf = (box: Box3) => box.getBoundingSphere(new Sphere());
const boundsOf = (...shown: Parameters<typeof boxOf>) => sphereOf(boxOf(...shown));

/**
 * Frames the design when a document first shows something, then keeps it in view while it grows
 * (the assistant often starts with a small sketch), until the user moves the camera: from then on
 * the camera is theirs. Runs inside the canvas, because the camera controls exist only after the
 * canvas has mounted its children.
 */
function FrameDesign({ documentId, bodies, sketches }: { documentId: string; bodies: BodyModel[]; sketches: MirroredSketch[] }) {
  const controls = useThree((state) => state.controls) as CameraControls | null;
  const canvas = useThree((state) => state.gl.domElement);
  const follow = useStudio((s) => s.followChanges);
  // The plate and the playback frame the camera themselves (PlateBed, PlaybackCamera). Their effects run
  // before this one, so a framing here would undo theirs when the controls arrive or change meanwhile.
  const framedElsewhere = useStudio((s) => s.viewMode === 'plate' || s.playback !== null);
  const scans = useStudio((s) => s.scans);
  const box = useMemo(() => boxOf(bodies, sketches, scans), [bodies, sketches, scans]);
  const framing = useRef<{ documentId: string | null; framed: Sphere | null; userMoved: boolean; controls: CameraControls | null }>({
    documentId: null,
    framed: null,
    userMoved: false,
    controls: null,
  });

  useEffect(() => {
    if (!controls) return;
    const moved = () => {
      framing.current.userMoved = true;
    };
    // Turning and panning report as control; a click to select starts a control without one, so
    // it leaves the camera to the framing. The wheel reports neither and is watched on the canvas.
    controls.addEventListener('control', moved);
    canvas.addEventListener('wheel', moved, { passive: true });
    return () => {
      controls.removeEventListener('control', moved);
      canvas.removeEventListener('wheel', moved);
    };
  }, [controls, canvas]);

  useEffect(() => {
    // An empty box gives a sphere of radius -1 (a sketch without curves yet): nothing to frame.
    const bounds = sphereOf(box);
    if (!controls || bounds.radius <= 0) return;
    const state = framing.current;
    if (state.documentId !== documentId) {
      framing.current = { documentId, framed: bounds.clone(), userMoved: false, controls };
      if (!framedElsewhere) lookFrom(controls, scene.viewDirection, box, false);
      return;
    }
    // A new camera (the canvas swaps its default one for ours right after mounting) has another
    // field of view: the distance that framed the design no longer does, so it is fitted again.
    const newCamera = state.controls !== controls;
    state.controls = controls;
    // Following changes moves the camera on its own; a user who moved it keeps their view.
    if (framedElsewhere || state.userMoved || follow || !(newCamera || needsReframe(state.framed, bounds))) return;
    state.framed = bounds.clone();
    fitView(controls, box, !newCamera && animateCamera());
    keepView(controls);
  }, [controls, documentId, box, follow, framedElsewhere]);
  return null;
}

/** Drops the pivot a drag under the cursor set (a focal offset in camera-controls), so a fit or view centres again. */
function centrePivot(controls: CameraControls, animate: boolean): void {
  void controls.setFocalOffset(0, 0, 0, animate);
}

/**
 * Fits the box into the view, in the direction the user looks from. The scan panel is tall enough to hide part of the
 * scan it works on: while it is open, the box goes beside it and its scroll bar (in perspective; otherwise in the middle),
 * never below it: the panel grows with the next step or measurement.
 */
function fitView(controls: CameraControls, box: Box3, animate: boolean): void {
  if (document.querySelector('[data-testid="scan-panel"]')) {
    const direction = controls.getPosition(new Vector3()).sub(controls.getTarget(new Vector3())).normalize();
    frameBoxes(controls, [box], direction, overlays(['view-panels'], true), animate);
    return;
  }
  centrePivot(controls, animate);
  void controls.fitToSphere(sphereOf(box), animate);
}

/** Looks at the design from `direction` and fits it into the view, in either projection. */
function lookFrom(controls: CameraControls, direction: [number, number, number], box: Box3, animate: boolean): void {
  const bounds = sphereOf(box);
  const d = new Vector3(...direction).normalize().multiplyScalar(bounds.radius * 4.2);
  const { x, y, z } = bounds.center;
  upright(controls);
  centrePivot(controls, animate);
  void controls.setLookAt(x + d.x, y + d.y, z + d.z, x, y, z, animate);
  fitView(controls, box, animate);
  keepView(controls);
}

/**
 * Remembers where a camera move ends as the view to keep. The canvas may replace its camera right
 * after mounting (and does on a projection switch); the new camera starts from this view.
 */
function keepView(controls: CameraControls): void {
  controls.getPosition(lastView.position, true);
  controls.getTarget(lastView.target, true);
}

/** The arrays of a body a pick refers to, for the selection box. */
function pickArrays(model: BodyModel['model']): PickArrays {
  return {
    positions: (model.geometry.getAttribute('position') as BufferAttribute).array,
    index: model.geometry.getIndex()?.array ?? [],
    triangleFaces: model.triangleFaces,
    edgeSegments: model.edgeSegments,
    edgeRanges: model.edgeRanges,
    vertices: model.vertices,
  };
}

/** A selection smaller than this (mm) is framed with its neighbourhood. */
const SELECTION_CONTEXT = 12;

/** Runs the standard view the user asked for (buttons or keys in ViewTools). */
function StandardViews({ bodies, shown, sketches }: { bodies: BodyModel[]; shown: BodyModel[]; sketches: MirroredSketch[] }) {
  const controls = useThree((state) => state.controls) as CameraControls | null;
  const request = useStudio((s) => s.viewRequest);
  // Fit frames what is in the view: an isolated body fills it.
  const scans = useStudio((s) => s.scans);
  const scanHidden = useStudio((s) => s.scanHidden);
  const all = useMemo(() => boxOf(shown, sketches, shownScans({ scans, scanHidden })), [shown, sketches, scans, scanHidden]);
  const done = useRef(0);
  useEffect(() => {
    if (!controls || !request || request.serial === done.current || all.isEmpty()) return;
    done.current = request.serial;
    if (request.view === 'fit') {
      fitView(controls, all, animateCamera());
    } else if (request.view === 'selection') {
      const { selections: picks, treeSelection } = useStudio.getState();
      const whole = treeBodies(treeSelection);
      const box = selectionBox(
        [
          ...picks.map((pick) => {
            const model = bodies[pick.body]?.model;
            return model ? pickBox(pickArrays(model), pick) : null;
          }),
          // Bodies the tree or a frame picked whole (B14).
          ...bodies.filter((body) => whole.includes(body.name)).map((body) => {
            const geometry = body.model.geometry;
            if (!geometry.boundingBox) geometry.computeBoundingBox();
            const own = geometry.boundingBox;
            return own ? { min: own.min.toArray(), max: own.max.toArray() } : null;
          }),
        ],
        SELECTION_CONTEXT,
      );
      // Nothing selected: fit everything, as Fit does.
      centrePivot(controls, animateCamera());
      // A sphere keeps the direction the user looks from (a box fit turns to the nearest axis).
      if (box) void controls.fitToSphere(new Box3(new Vector3(...box.min), new Vector3(...box.max)).getBoundingSphere(new Sphere()), animateCamera());
      else void controls.fitToSphere(sphereOf(all), animateCamera());
    } else {
      lookFrom(controls, request.view === 'iso' ? scene.viewDirection : VIEW_DIRECTIONS[request.view], all, animateCamera());
    }
  }, [controls, request, all, bodies]);
  return null;
}

const BUTTONS: readonly Button[] = ['left', 'middle', 'right'];

/**
 * CAD navigation on top of the camera controls: zoom goes toward the cursor, and a drag turns
 * around the point of the part under the cursor where the press began (empty space keeps the
 * last pivot), as in Onshape and Fusion. The buttons follow the chosen navigation (B14): the
 * controls know no modifiers, so each press sets them for the keys held; a touchpad's swipe pans.
 */
function CursorNavigation({ meshes, scanGroup }: { meshes: MeshList; scanGroup: RefObject<Group | null> }) {
  const controls = useThree((state) => state.controls) as CameraControls | null;
  const regress = useThree((state) => state.performance.regress);
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const navigation = useStudio((s) => s.navigation);
  const touchpad = useStudio((s) => s.touchpadGestures);
  useEffect(() => {
    if (!controls) return;
    const dom = gl.domElement;
    const raycaster = new Raycaster();
    (raycaster as Raycaster & { firstHitOnly?: boolean }).firstHitOnly = true;
    const ndc = new Vector2();
    const { ACTION } = CameraControlsImpl;
    // The controls chose dolly for a perspective camera and zoom for an orthographic one.
    const zoom = controls.mouseButtons.wheel;
    const actions = { rotate: ACTION.ROTATE, pan: ACTION.TRUCK, zoom };
    // Set at each press, before the controls read them; nothing else reads the buttons.
    const assign = (keys: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) => {
      for (const button of BUTTONS) {
        const action = dragAction(navigation, button, keys);
        controls.mouseButtons[button] = action ? actions[action] : ACTION.NONE;
      }
    };
    const onDown = (event: PointerEvent) => {
      // The press pulls a moving part (JointDrag): the camera has no part in it.
      if (!controls.enabled) return;
      assign(event);
      const button = BUTTONS[event.button];
      // Only at rest: camera-controls moves the camera when the pivot changes during a transition.
      if (!button || dragAction(navigation, button, event) !== 'rotate' || controls.active) return;
      const rect = dom.getBoundingClientRect();
      ndc.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const hit = raycaster.intersectObjects([...meshes.current.filter((mesh): mesh is Mesh => mesh !== null), ...scanMeshes(scanGroup)], false)[0];
      if (hit) controls.setOrbitPoint(hit.point.x, hit.point.y, hit.point.z);
    };
    let touchpadUntil = 0;
    const onWheel = (event: WheelEvent) => {
      const source = touchpad ? wheelSource(event, touchpadUntil) : 'mouse';
      if (source === 'touchpad') touchpadUntil = event.timeStamp + GESTURE_MS;
      // A pinch (Ctrl) zooms in the controls themselves.
      controls.mouseButtons.wheel = source === 'touchpad' ? (event.shiftKey ? ACTION.ROTATE : ACTION.TRUCK) : zoom;
      // The controls zoom in on a wheel turned away; Fusion and SOLIDWORKS zoom out. The event's delta is read-only.
      if (source === 'mouse' && NAVIGATION[navigation].wheelOut) Object.defineProperty(event, 'deltaY', { value: -event.deltaY });
    };
    // Capture: before the controls start turning around the old pivot or read the wheel.
    dom.addEventListener('pointerdown', onDown, { capture: true });
    dom.addEventListener('wheel', onWheel, { capture: true, passive: true });
    // A camera move counts as busy: AdaptiveDpr may lower the resolution until it rests.
    const busy = () => {
      regress();
    };
    controls.addEventListener('control', busy);
    return () => {
      dom.removeEventListener('pointerdown', onDown, { capture: true });
      dom.removeEventListener('wheel', onWheel, { capture: true });
      controls.removeEventListener('control', busy);
      controls.mouseButtons.wheel = zoom;
    };
  }, [controls, camera, gl, meshes, scanGroup, regress, navigation, touchpad]);
  return null;
}

/**
 * The 3D mouse (UI 2027, B15): turns the camera about the pivot, pans and zooms, as far per second as the cap is
 * pushed. The view draws on demand, so each report wakes it and it keeps drawing while the cap is out of rest.
 * Moving the cap holds the presentation's turntable, as a drag does.
 */
function SpaceMouseNavigation() {
  const controls = useThree((state) => state.controls) as CameraControls | null;
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);
  const regress = useThree((state) => state.performance.regress);
  const last = useRef<number | null>(null);
  useEffect(() => {
    onSpaceMouseMove(invalidate);
    return () => {
      onSpaceMouseMove(null);
    };
  }, [invalidate]);
  useFrame(() => {
    const state = useStudio.getState();
    const feel = { speed: state.spaceMouseSpeed, invertRotate: state.spaceMouseInvertRotate, invertPan: state.spaceMouseInvertPan };
    const now = performance.now();
    const seconds = last.current === null ? 0 : Math.min(now - last.current, SPACE_MOUSE_LONGEST_STEP) / 1000;
    const step = controls ? cameraStep(spaceMouseAxes.translation, spaceMouseAxes.rotation, seconds, feel) : null;
    if (!controls || !step) {
      last.current = null;
      return;
    }
    last.current = now;
    if (state.presenting && !state.presenting.paused) state.setPresenting({ paused: true });
    // Pan by the height the view shows at the pivot; an orthographic camera zooms instead of coming closer.
    const ortho = camera instanceof ThreeOrthographicCamera;
    const height = ortho ? (camera.top - camera.bottom) / camera.zoom : 2 * controls.distance * Math.tan(((camera as ThreePerspectiveCamera).fov * Math.PI) / 360);
    void controls.rotate(step.azimuth, step.polar, false);
    void controls.truck(step.truckX * height, step.truckY * height, false);
    if (ortho) void controls.zoom(camera.zoom * step.zoom, false);
    else void controls.dolly(controls.distance * step.zoom, false);
    regress();
    invalidate();
  });
  return null;
}

/** Moves the camera where a saved view had it; an orthographic camera gets the zoom of that distance. */
function CameraRequest() {
  const controls = useThree((state) => state.controls) as CameraControls | null;
  const height = useThree((state) => state.size.height);
  const request = useStudio((s) => s.cameraRequest);
  const done = useRef(0);
  useEffect(() => {
    if (!controls || !request || request.serial === done.current) return;
    done.current = request.serial;
    const [px, py, pz] = request.position;
    const [tx, ty, tz] = request.target;
    // A new projection builds new controls at lastView: they start there.
    lastView.position.set(px, py, pz);
    lastView.target.set(tx, ty, tz);
    upright(controls);
    void controls.setLookAt(px, py, pz, tx, ty, tz, animateCamera());
    if (controls.camera instanceof ThreeOrthographicCamera) {
      const distance = Math.hypot(px - tx, py - ty, pz - tz);
      void controls.zoomTo(height / (2 * distance * Math.tan((scene.fieldOfView * Math.PI) / 360)), animateCamera());
    }
  }, [controls, request, height]);
  return null;
}

/**
 * Perspective or orthographic camera with the same view: switching keeps where the camera looks
 * from and how large the part appears (zoom matched to the perspective distance).
 */
function Cameras() {
  const projection = useStudio((s) => s.projection);
  const controls = useThree((state) => state.controls) as CameraControls | null;
  const size = useThree((state) => state.size);
  const fov = scene.fieldOfView;
  const height = useRef(size.height);
  useEffect(() => {
    height.current = size.height;
  }, [size.height]);

  useEffect(() => {
    if (!controls) return;
    const remember = () => {
      controls.getPosition(lastView.position);
      controls.getTarget(lastView.target);
      lastView.height = height.current;
    };
    controls.addEventListener('update', remember);
    // A new camera gets new controls: put them where the previous camera was. Only then: a
    // resize of the view must not undo the framing of the design that happened since.
    const distance = lastView.position.distanceTo(lastView.target);
    const { position: p, target: t } = lastView;
    // The new camera keeps a quarter turn of the old one (B6): its up first, then the orbit about it.
    controls.camera.up.copy(lastView.up);
    controls.updateCameraUp();
    void controls.setLookAt(p.x, p.y, p.z, t.x, t.y, t.z, false);
    if (controls.camera instanceof ThreeOrthographicCamera) {
      void controls.zoomTo(height.current / (2 * distance * Math.tan((fov * Math.PI) / 360)), false);
    }
    return () => {
      controls.removeEventListener('update', remember);
      lastView.up.copy(controls.camera.up);
    };
  }, [controls, fov]);

  return projection === 'orthographic' ? (
    <OrthographicCamera makeDefault position={lastView.position.toArray()} near={-10000} far={10000} />
  ) : (
    <PerspectiveCamera makeDefault position={lastView.position.toArray()} fov={fov} near={0.5} far={5000} />
  );
}

const depthBox = new Box3();
const depthSphere = new Sphere();

/**
 * Fits the perspective camera's near and far planes to the parts where they stand, every frame
 * (Manuel 10.12.2026): a fixed far of 5 m cut away parts when zooming out or exploding, and a fixed
 * near of 0.5 mm left the depth so coarse far out that faces showed black blots. Near stays at a
 * tenth of the distance at most, so the floor in front of the parts is still drawn.
 */
function DepthRange({ groups, scanGroup, floor }: { groups: RefObject<(Group | null)[]>; scanGroup: RefObject<Group | null>; floor: number }) {
  useFrame(({ camera }) => {
    if (!(camera as ThreePerspectiveCamera).isPerspectiveCamera) return;
    depthBox.makeEmpty();
    for (const group of [...groups.current, scanGroup.current]) if (group?.visible) depthBox.expandByObject(group);
    if (depthBox.isEmpty()) return;
    depthBox.getBoundingSphere(depthSphere);
    const distance = camera.position.distanceTo(depthSphere.center);
    const near = Math.max(0.5, Math.min(distance - depthSphere.radius * 1.2, distance * 0.1));
    const far = distance + Math.max(depthSphere.radius * 1.2, floor);
    if (Math.abs(camera.near - near) < near * 0.01 && Math.abs(camera.far - far) < far * 0.01) return;
    camera.near = near;
    camera.far = far;
    camera.updateProjectionMatrix();
  });
  return null;
}

/** Moves the camera to the faces the latest step changed, when the user turned it on. */
function FollowChanges() {
  const controls = useThree((state) => state.controls) as CameraControls | null;
  const changes = useStudio((s) => s.changes);
  const follow = useStudio((s) => s.followChanges);
  const serial = changes?.serial ?? 0;
  const box = changes?.box ?? null;

  useEffect(() => {
    if (!follow || !controls || !box) return;
    const target = new Box3(new Vector3(...box.min), new Vector3(...box.max));
    // Small changes (one fillet) stay in context: frame at least a 40 mm neighbourhood.
    const size = target.getSize(new Vector3());
    target.expandByVector(new Vector3(Math.max(0, 40 - size.x) / 2, Math.max(0, 40 - size.y) / 2, Math.max(0, 40 - size.z) / 2));
    centrePivot(controls, animateCamera());
    void controls.fitToBox(target, animateCamera(), { paddingTop: 12, paddingBottom: 12, paddingLeft: 12, paddingRight: 12 });
  }, [follow, controls, serial, box]);
  return null;
}

/** Moves the camera to a finding of the ready-to-print check (M7) when the user asks for it. */
function FocusRequest() {
  const controls = useThree((state) => state.controls) as CameraControls | null;
  const request = useStudio((s) => s.focusRequest);
  const done = useRef(0);
  useEffect(() => {
    if (!controls || !request || request.serial === done.current) return;
    done.current = request.serial;
    const target = new Box3(new Vector3(...request.box.min), new Vector3(...request.box.max));
    // A point (a note's pin, UI 2027 A18) is framed from where the user looks: a box fit would turn to the nearest axis.
    if (target.getSize(new Vector3()).lengthSq() === 0) {
      centrePivot(controls, animateCamera());
      void controls.fitToSphere(new Sphere(target.getCenter(new Vector3()), 30), animateCamera());
      return;
    }
    // A small spot stays in context: frame at least a 30 mm neighbourhood.
    const size = target.getSize(new Vector3());
    target.expandByVector(new Vector3(Math.max(0, 30 - size.x) / 2, Math.max(0, 30 - size.y) / 2, Math.max(0, 30 - size.z) / 2));
    centrePivot(controls, animateCamera());
    // A change since a version is framed from where the user looks (W6 review: turned to the front, it was out of sight).
    if (request.keepView) void controls.fitToSphere(target.getBoundingSphere(new Sphere()), animateCamera());
    else void controls.fitToBox(target, animateCamera(), { paddingTop: 12, paddingBottom: 12, paddingLeft: 12, paddingRight: 12 });
  }, [controls, request]);
  return null;
}

/** Quiet time before the view is reported again, so orbiting does not flood the bridge. */
const REPORT_DELAY_MS = 300;

/**
 * Reports what the view shows to the main process when the camera comes to rest, the selection
 * changes or a revision arrives, for the assistant's `partbuddy_view` tool. Runs inside the
 * canvas, where the camera controls live.
 */
function ViewReporter() {
  const controls = useThree((state) => state.controls) as CameraControls | null;
  const model = useStudio((s) => s.model);
  const selections = useStudio((s) => s.selections);
  const changes = useStudio((s) => s.changes);
  const [camera, setCamera] = useState<CameraView | null>(null);

  useEffect(() => {
    if (!controls) return;
    const read = () => {
      const position = controls.getPosition(new Vector3());
      const target = controls.getTarget(new Vector3());
      setCamera({ position: position.toArray(), target: target.toArray() });
    };
    read();
    controls.addEventListener('rest', read);
    controls.addEventListener('controlend', read);
    return () => {
      controls.removeEventListener('rest', read);
      controls.removeEventListener('controlend', read);
    };
  }, [controls]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void platform().viewer.report(viewStateOf(model, selections, changes, camera));
    }, REPORT_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [model, selections, changes, camera]);
  return null;
}

/** The outline does not thin below this share of its width when the part is small: with the feature edges faded out it is all that shapes it (Rollwagen, 11.12.2026). */
const SILHOUETTE_MIN_SCALE = 0.8;

const FULL_EDGES: EdgeLook = { opacity: 1, width: 1 };

/** Feature edges fainter than this are left out instead of drawn nearly invisible. */
const MIN_EDGE_OPACITY = 0.15;

function LineScale({ bounds, onChange }: { bounds: Sphere; onChange: (scale: number, edges: EdgeLook) => void }) {
  const last = useRef({ scale: 1, opacity: 1, width: 1 });
  useFrame(({ camera, size }) => {
    if (bounds.radius <= 0) return;
    const pixels =
      camera instanceof ThreeOrthographicCamera
        ? bounds.radius * camera.zoom
        : (bounds.radius / (Math.max(1e-3, camera.position.distanceTo(bounds.center)) * Math.tan((scene.fieldOfView * Math.PI) / 360))) * (size.height / 2);
    const scale = lineScaleFor(pixels);
    const look = edgeLookFor(pixels);
    if (scale === last.current.scale && look.opacity === last.current.opacity && look.width === last.current.width) return;
    last.current = { scale, ...look };
    onChange(scale, look);
  });
  return null;
}

/** The note pins; changes to notes wait while the assistant works, like every change of the design. */
function ScenePins({ bodies }: { bodies: BodyModel[] }) {
  const busy = selectedStatus(useAssistant((s) => s.state)).state === 'busy';
  return <NotePins bodies={bodies} busy={busy} />;
}

/** Hands each drawn frame to a recording that runs: after the triad's helper (priority 1) drew the scene. */
function RecordingTap() {
  useFrame(({ gl }) => {
    frameDrawn(gl.domElement);
  }, 2);
  return null;
}

/**
 * Hands each drawn frame to a picture being taken (B13), as RecordingTap does, and asks for the next frame it needs;
 * `reach` is what the occlusion reaches (null without), for the overlap of the tiles.
 */
function CaptureTap({ reach }: { reach: Reach | null }) {
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);
  const get = useThree((state) => state.get);
  useEffect(() => {
    const context = gl.getContext();
    const maxSide = Math.min(gl.capabilities.maxTextureSize, context.getParameter(context.MAX_RENDERBUFFER_SIZE) as number);
    shotView({ canvas: gl.domElement, invalidate, advance: () => advance(performance.now(), true, get()), dpr: () => get().viewport.dpr, maxSide });
    return () => {
      shotView(null);
    };
  }, [gl, invalidate, get]);
  useFrame(({ gl: renderer, camera, scene: drawn }) => {
    if (shotFrame(renderer.domElement, camera, drawn, reach)) invalidate();
  }, 2);
  return null;
}

function Scene({ documentId, bodies, sketches, steps, layout }: { documentId: string; bodies: BodyModel[]; sketches: MirroredSketch[]; steps: PlayStep[]; layout: PlateLayout }) {
  const { t } = useTranslation();
  const displayMode = useStudio((s) => s.displayMode);
  const viewportStats = useStudio((s) => s.viewportStats);
  const profileName = qualityLevel(useStudio((s) => s.viewportQuality), readGraphics);
  const profile = QUALITY[profileName];
  const planes = useSectionPlanes(bodies);
  const colors = useTokenColors();
  // A selected face's outline, seen and behind the part: the fat lines and the composer's ring alike.
  const dark = colors.background.getHSL({ h: 0, s: 0, l: 0 }).l < 0.3;
  const outline = useMemo(() => ({ seen: colors.selectionOutline, hidden: colors.selectionOutline.clone().lerp(colors.body, dark ? scene.hiddenSelectionFadeDark : scene.hiddenSelectionFade) }), [colors, dark]);
  // The exploded view, the playback and the plate are for looking: picks, notes and dimensions sit on the assembled part.
  const exploded = useStudio((s) => s.explode !== null);
  const plateOpen = useStudio((s) => s.viewMode === 'plate');
  const playback = useStudio((s) => s.playback !== null);
  // So are joints away from where the mirror has them (dragged, playing or paused): what is picked, pinned and measured sits where the design is.
  const posed = useStudio((s) => s.jointPreview !== null);
  const moved = exploded || plateOpen || playback || posed;
  // A picture being taken or the presentation (B13): no highlights, handles or pins; a transparent picture has no grid.
  const capture = useStudio((s) => s.capture);
  const presenting = useStudio((s) => s.presenting !== null);
  const bare = moved || capture !== null || presenting;
  const { previews, replaced } = usePreview(bodies, bare);
  const targets = useTargetPoses(bodies, steps, layout);
  // Bodies hidden in the view (B8) are not drawn, so neither picked, shadowed nor framed.
  const viewHidden = useStudio((s) => s.viewHidden);
  const shown = useMemo(() => bodies.filter((body) => !viewHidden.includes(body.name)), [bodies, viewHidden]);
  // What stands on the floor and throws the shadow there: a preview instead of the body it stands for.
  const standing = useMemo(() => [...shown.filter((body) => !replaced.includes(body.name)), ...previews], [shown, previews, replaced]);
  const printClasses = usePrintability(bodies);
  const wallTints = useWallTints(bodies, printClasses);
  const looks = usePrintedLooks(bodies, displayMode === 'printed');
  const bed = useStudio((s) => s.print?.printer.bed ?? null);
  // Select the step number, not a list: a new list on every read would loop (React #185).
  const playing = useStudio((s) => (s.playback ? activeStep(s.playback.position, steps.length) : -1));
  // Castors screwed under a base the model holds without them: only the parts with holes for them stand out.
  const active = useMemo(() => {
    const step = steps[playing];
    if (!step) return [];
    const holed = fitsUndrawn(steps, playing) ? bodies.filter((body) => step.bodies.includes(body.name) && hasScrewHole(body.model, step.direction)).map((body) => body.name) : [];
    return holed.length > 0 ? holed : step.bodies;
  }, [steps, playing, bodies]);
  const misfits = plateOpen ? (layout.result?.misfits.map((entry) => entry.id) ?? []) : [];
  const meshes = useRef<(Mesh | null)[]>([]);
  const register = useCallback((index: number, mesh: Mesh | null) => {
    meshes.current[index] = mesh;
  }, []);
  // The previews' meshes, for the shadow alone: nothing picks them.
  const previewMeshes = useRef<(Mesh | null)[]>([]);
  const [lineScale, setLineScale] = useState(1);
  const [edgeLook, setEdgeLook] = useState<EdgeLook>({ opacity: 1, width: 1 });
  const scans = useStudio((s) => s.scans);
  const scanGroup = useRef<Group | null>(null);
  // Its surface would cover the scan's where the scan lies inside.
  const comparedBody = useStudio((s) => currentDeviation(s)?.body);
  const bounds = useMemo(() => boundsOf(bodies, sketches, scans), [bodies, sketches, scans]);
  const groups = useRef<(Group | null)[]>([]);
  const registerGroup = useCallback((index: number, group: Group | null) => {
    groups.current[index] = group;
  }, []);
  const radius = Math.max(1, bounds.radius);
  const occlusion = displayMode !== 'xray' && displayMode !== 'wireframe' && displayMode !== 'hiddenEdges';
  const reach = useMemo(() => (profile.post && occlusion ? { center: bounds.center, radius: Math.max(0, bounds.radius), ao: aoRadiusOf(radius) } : null), [profile.post, occlusion, bounds, radius]);
  const cell = gridStep(radius);
  const fadeDistance = Math.max(scene.gridFadeMin, radius * scene.gridFadeRadii);

  return (
    <Canvas
      // Draws only when something changes or moves (each change calls invalidate): an idle view costs no GPU (#484).
      frameloop="demand"
      // The quality profile (issue #484); anti-aliasing belongs to the WebGL context, so a new profile builds the canvas anew.
      key={profileName}
      gl={{ antialias: profile.antialias }}
      // A picture draws its tiles at a higher resolution (B13), fewer of them.
      dpr={capture?.dpr ?? profile.dpr}
      // While the camera moves, a large part may draw at a lower resolution for a moment (AdaptiveDpr).
      performance={{ min: profile.minDpr }}
      // The canvas starts with a camera of its own before ours takes over; with the same field of
      // view, a framing done in between keeps fitting.
      camera={{ fov: scene.fieldOfView, near: 0.5, far: 5000, position: lastView.position.toArray() }}
      onCreated={({ gl, get }) => {
        // Sections clip the bodies only, not the grid, the highlights or the pins.
        gl.localClippingEnabled = true;
        // The picture itself is the image; labels, pins and the HUD are HTML beside the canvas and
        // stay reachable for keyboards and screen readers (a role="img" wrapper would hide them).
        gl.domElement.setAttribute('role', 'img');
        gl.domElement.setAttribute('aria-label', t('viewer.canvasLabel'));
        // Frame and draw-call counters for the viewport measures (e2e/viewport-shots.spec.ts).
        (gl.domElement as HTMLCanvasElement & { __r3f?: unknown }).__r3f = get;
        // How the edges are smoothed, for the tests: by the context's MSAA, the composer's or not at all.
        gl.domElement.dataset.smoothing = profile.post ? 'composer-msaa' : profile.antialias ? 'msaa' : 'none';
      }}
    >
      <Cameras />
      <DepthRange groups={groups} scanGroup={scanGroup} floor={fadeDistance} />
      {/* With post-processing the composer lays the scene over the gradient (PostEffects). */}
      {profile.post || capture?.transparent ? null : <StudioBackground top={colors.backgroundTop} bottom={colors.backgroundBottom} />}
      <StudioLight panels={displayMode === 'printed'} size={profileName === 'performance' ? 64 : 256} />
      <SkyLight sky={colors.sky} ground={colors.ground} />
      <directionalLight position={scene.keyLight} intensity={0.85} />
      <OverheadLight bodies={shown} intensity={0.35} />
      {/* Not under a cut, an X-ray or a wireframe (it would show what is not drawn), nor under parts on the move. */}
      {moved || planes.length > 0 || profile.shadowMap === 0 || displayMode === 'xray' || displayMode === 'wireframe' ? null : (
        <SoftShadow bodies={standing} meshes={meshes} previews={previewMeshes} color={colors.shadow} opacity={colors.background.getHSL({ h: 0, s: 0, l: 0 }).l < 0.3 ? 0.95 : 0.75} size={profile.shadowMap} />
      )}
      <directionalLight position={scene.fillLight} intensity={0.3} />
      {bodies.map((body, i) =>
        viewHidden.includes(body.name) || body.name === comparedBody ? null : (
        <Body
          key={`${body.name}-${i}`}
          index={i}
          body={body}
          colors={colors}
          register={register}
          registerGroup={registerGroup}
          mode={displayMode}
          planes={planes}
          emphasis={active.includes(body.name) ? 'active' : misfits.includes(body.name) ? 'misfit' : null}
          printClasses={printClasses[i] ?? null}
          wallTints={wallTints[i] ?? null}
          printed={looks[i] ?? null}
          plain={profileName === 'performance'}
          hatch={radius * scene.hatchPerRadius}
          dimmed={active.length > 0 && !active.includes(body.name)}
          // A picture larger than the view keeps the lines as wide as on screen (B13).
          lineScale={lineScale * shotScale(capture)}
          edgeLook={capture || (moved && !exploded) ? FULL_EDGES : edgeLook}
          replaced={replaced.includes(body.name)}
        />
      ))}
      {previews.map((body, i) => (
        <Body
          key={`preview ${String(i)}`}
          index={-1}
          body={body}
          preview={body}
          colors={colors}
          register={(_, mesh) => {
            previewMeshes.current[i] = mesh;
          }}
          registerGroup={() => undefined}
          mode={displayMode}
          planes={planes}
          emphasis={null}
          printClasses={null}
          wallTints={null}
          // As the body it stands for prints.
          printed={looks[bodies.findIndex((entry) => entry.name === body.name)] ?? null}
          plain={profileName === 'performance'}
          hatch={radius * scene.hatchPerRadius}
          dimmed={false}
          lineScale={lineScale}
          edgeLook={edgeLook}
        />
      ))}
      {/* A scan has no place on the plate, in the exploded view or in the assembly. */}
      {moved ? null : <ScanMeshes colors={colors} planes={planes} group={scanGroup} opacity={displayMode === 'xray' ? scene.xrayOpacity : 1} />}
      <Animator bodies={bodies} groups={groups} targets={targets} />
      <MoveHandle bodies={bodies} />
      <RecordingTap />
      <CaptureTap reach={reach} />
      {presenting ? <Turntable center={bounds.center} /> : null}
      <LineScale bounds={bounds} onChange={(scale, edges) => { setLineScale(scale); setEdgeLook(edges); }} />
      {playback ? (
        <>
          <PlaybackClock count={steps.length} />
          <PlaybackCamera steps={steps} bodies={bodies} />
        </>
      ) : null}
      {plateOpen && bed ? <PlateBed bed={bed} colors={colors} /> : null}
      {planes.map((plane, i) => (
        <SectionPlaneMark key={String(i)} index={i} plane={plane} others={planes.filter((_, j) => j !== i).map((other) => other.clone().negate())} bodies={bodies} color={colors.sectionPlane} dark={dark} />
      ))}
      {bare ? null : <SectionHandle bodies={bodies} colors={colors} />}
      {exploded ? <ExplosionLines bodies={bodies} targets={targets} color={colors.dimension} dash={radius * 0.02} /> : null}
      {exploded ? <ExplodeCamera bodies={bodies} targets={targets} /> : null}
      {bare ? null : (
        <>
          <Highlights bodies={bodies} previews={previews} colors={colors} outline={outline} hiddenFaces={profile.post !== null} />
          <HiddenPick bodies={bodies} color={colors.selection} />
          <DimensionArrow />
          <LogoArrows />
          <LogoOutline color={colors.selection} />
          <ScenePins bodies={bodies} />
          <FindingMarks bodies={shown} />
          <MeasureLayer bodies={bodies} color={colors.selection} halo={colors.background} />
          <MeasureAsk bodies={shown} planes={planes} color={colors.dimension} halo={colors.background} active={colors.selection} />
          <DimensionMarks color={colors.dimension} meshes={meshes} planes={planes} />
          <Picker bodies={bodies} meshes={meshes} scanGroup={scanGroup} />
          <SelectionBarSync bodies={bodies} />
        </>
      )}
      {sketches.map((sketch) => (
        <Sketch key={sketch.id} sketch={sketch} colors={colors} />
      ))}
      {capture?.transparent ? null : (
        <Grid
          rotation={[Math.PI / 2, 0, 0]}
          cellSize={cell}
          sectionSize={cell * scene.gridSections}
          cellColor={colors.grid}
          sectionColor={colors.gridSection}
          cellThickness={0.8 * (capture?.factor ?? 1)}
          sectionThickness={1.1 * (capture?.factor ?? 1)}
          fadeDistance={fadeDistance}
          fadeStrength={1.5}
          // Fades around the origin where the parts stand, not around the camera: framed from farther away,
          // the camera stood beyond the fade and the floor vanished (Manuel 10.12.2026).
          fadeFrom={0}
          infiniteGrid
          position={[0, 0, -0.01]}
        />
      )}
      {capture?.transparent ? null : <OriginAxes colors={colors} reach={fadeDistance} />}
      <CameraControls makeDefault dollyToCursor />
      <AdaptiveDpr />
      <FrameDesign documentId={documentId} bodies={bodies} sketches={sketches} />
      <StandardViews bodies={bodies} shown={shown} sketches={sketches} />
      <CursorNavigation meshes={meshes} scanGroup={scanGroup} />
      <JointDrag bodies={bodies} meshes={meshes} scanGroup={scanGroup} clickSlop={scene.clickSlop} />
      <SpaceMouseNavigation />
      <FollowChanges />
      <FocusRequest />
      <CameraRequest />
      <ViewReporter />
      <StepPreviews />
      <ViewCubeSync />
      {viewportStats ? <StatsProbe /> : null}
      {profile.post ? <PostEffects profile={profile.post} radius={radius} occlusion={occlusion} top={colors.backgroundTop} bottom={colors.backgroundBottom} capture={capture} outline={{ ...outline, width: scene.selectedFaceOutline }} /> : null}
      {/* Without a composer the axis triad's helper draws the scene and the triad (priority 1); with one the composer draws the scene (1) and the helper only adds the triad (1.5). */}
      <GizmoHelper alignment="bottom-left" margin={scene.triadMargin} renderPriority={profile.post ? 1.5 : 1}>
        <GizmoViewport
          axisColors={[`#${colors.axisX.getHexString()}`, `#${colors.axisY.getHexString()}`, `#${colors.axisZ.getHexString()}`]}
          labelColor={`#${colors.axisLabel.getHexString()}`} hideNegativeAxes axisHeadScale={0.8} scale={scene.triadScale} disabled visible={capture === null && !presenting} />
      </GizmoHelper>
    </Canvas>
  );
}

const NO_BODIES: BodyModel[] = [];

export function Viewer() {
  const { t } = useTranslation();
  const model = useStudio((s) => s.model);
  const connection = useStudio((s) => s.connection);
  const offline = connection.state !== 'connected';
  useDimensionMarks();
  useProjectViewData();
  useScans();
  const scan = useSelectedScan();
  const scanned = useStudio((s) => s.scans.some((scan) => scan.geometry !== null));
  const bodies = model.status === 'ready' ? model.bodies : NO_BODIES;
  // The first hover would build the pick trees (up to ~4 ms); build them body by body while the browser is idle.
  useEffect(() => {
    let next = 0;
    let idle = 0;
    const build = (deadline: IdleDeadline) => {
      while (next < bodies.length && deadline.timeRemaining() > 0) {
        const body = bodies[next++];
        if (body) prebuildPickTrees(body.model.vertices, body.model.edgeSegments);
      }
      if (next < bodies.length) idle = requestIdleCallback(build);
    };
    idle = requestIdleCallback(build);
    return () => cancelIdleCallback(idle);
  }, [bodies]);
  const { steps, source } = usePlaySteps(bodies);
  const plateOpen = useStudio((s) => s.viewMode === 'plate' && bodies.length > 1);
  const bed = useStudio((s) => s.print?.printer.bed ?? null);
  const layout = usePlateLayout(bodies, plateOpen, bed);
  const playback = useStudio((s) => s.playback !== null);
  const viewportStats = useStudio((s) => s.viewportStats);
  // The presentation (B13): the view alone; the tools stay mounted (their keys work), only hidden.
  const presenting = useStudio((s) => s.presenting !== null);
  const hud = presenting ? 'hidden' : 'contents';
  useEffect(() => {
    void platform()
      .settings.app()
      .then((app) => {
        // The projection and display mode the view starts with (settings › 3D view, A14); keys switch them later.
        useStudio.setState({
          viewportStats: app.viewportStats,
          viewportQuality: app.viewportQuality,
          projection: app.projection,
          displayMode: app.displayMode,
          navigation: app.navigation,
          touchpadGestures: app.touchpadGestures,
          spaceMouseSpeed: app.spaceMouseSpeed,
          spaceMouseInvertRotate: app.spaceMouseInvertRotate,
          spaceMouseInvertPan: app.spaceMouseInvertPan,
        });
      })
      .catch((error: unknown) => {
        console.warn('PartBuddy: reading the view settings failed', error);
      });
  }, []);
  // Leaving a design of several parts for one of a single part closes what only the first had.
  useEffect(() => {
    if (bodies.length > 1) return;
    const state = useStudio.getState();
    if (state.viewMode !== 'assembled') state.setViewMode('assembled');
    if (state.playback) state.setPlayback(null);
  }, [bodies.length]);
  // A design without joints (another project, or the assistant took them out) has no moving-parts panel.
  const hasJoints = model.status === 'ready' && (model.structure.joints?.length ?? 0) > 0;
  useEffect(() => {
    if (!hasJoints && useStudio.getState().jointsOpen) useStudio.getState().setJointsOpen(false);
  }, [hasJoints]);

  return (
    <main
      // isolate: pins and dimension labels (drei Html, z 11–32) stay under dialogs, menus and the start page.
      // select-none: a drag in the view must not select the labels of the tools around it.
      className="@container relative isolate min-h-0 flex-1 select-none bg-surface-sunken outline-none focus-visible:after:pointer-events-none focus-visible:after:absolute focus-visible:after:inset-0 focus-visible:after:z-50 focus-visible:after:focus-ring-inset"
      aria-label={t('viewer.canvasLabel')}
      // An F6 region of the work area (UI 2027, A10): reached by F6, not by Tab; its ring lies over the canvas.
      data-region="viewport"
      tabIndex={-1}
      data-testid="viewer"
      data-revision={model.status === 'ready' ? model.revision : undefined}
      data-sketches={model.status === 'ready' ? model.sketches.length : undefined}
    >
      <ScanPartDialog />
      {model.status === 'ready' && (model.bodies.length > 0 || model.sketches.length > 0 || scanned) ? (
        <>
          <div className={`relative h-full w-full ${offline ? 'opacity-50 grayscale' : ''}`} data-testid="viewport">
            <Scene documentId={model.documentId} bodies={model.bodies} sketches={model.sketches} steps={steps} layout={layout} />
            {scan ? <ScanMarking scan={scan} /> : null}
          </div>
          <div className={hud}>
            <ViewCube />
            <ViewportControls bodies={model.bodies} />
            {viewportStats ? <StatsOverlay /> : null}
            {/* The axis triad is drawn in the canvas: this empty box over it keeps labels off it (B11, a measure label covered it). */}
            <div aria-hidden className="pointer-events-none absolute size-[100px]" style={{ left: scene.triadMargin[0] - 50, bottom: scene.triadMargin[1] - 50 }} data-view-overlay />
            {plateOpen ? <PlateBar layout={layout} bed={bed} /> : playback ? <AssemblyPlayer steps={steps} source={source} /> : (
              <>
                <SelectionDock bodies={model.bodies} />
                <MoveFields bodies={model.bodies} />
              </>
            )}
          </div>
          {presenting ? <PresentationHint /> : null}
        </>
      ) : null}
      {/* One column at the top left: view tools first, then what the view reports; nothing overlaps at any width. */}
      {/* Room on the right for the view cube's card (its width, set by ViewCube) and a gap, so the tools never run under it. */}
      <div className={`pointer-events-none absolute inset-0 flex flex-col items-start gap-2 p-3 pr-[calc(var(--view-cube-room,132px)+20px)] ${presenting ? 'hidden' : ''}`}>
        {model.status === 'ready' && (model.bodies.length > 0 || model.sketches.length > 0 || scanned) ? <ViewTools /> : null}
        {connection.state === 'connected' && connection.mirror === 'rebuilding' ? (
          <div className="rounded-md bg-surface-raised px-2 py-1 shadow-2">
            <Busy label={t('viewer.rebuilding')} />
          </div>
        ) : null}
        <ConnectionNotice />
        <ScanReading />
        <LiveBar />
      </div>
    </main>
  );
}
