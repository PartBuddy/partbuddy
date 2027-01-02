import { Html, Line } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import type { CameraControls } from '@react-three/drei';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Box3, BufferAttribute, Group, type PerspectiveCamera, Quaternion, Sphere, Vector3 } from 'three';

import { playbackOrder, playsStored, type AssemblyPlan, type PlayStep } from '../../../shared/assembly';
import { platform } from '../platform';
import { asPrinted, printPoses } from '../print/printPose';
import { useStudio, type BodyModel } from '../state/store';
import type { NestRequest, NestResponse } from '../workers/nest.worker';
import { suggestAssembly, type PartBox } from './assemblyOrder';
import { explodeTraces, fitsUndrawn, playbackPoses, playedBoxes, playShot, type Box } from './explode';
import { fitBoxes, freeRegions, type Region } from './framing';
import { jointPoses } from './jointPose';
import type { NestResult } from './nesting';
import { platePieces } from './platePieces';
import type { ViewerColors } from './useTokenColors';
import { upright } from './ViewCube';

/**
 * How the bodies move between the views of a print of several parts (viewport CAD round,
 * 2026-11-07): assembled, exploded along the joining directions, played as an assembly, or laid
 * out on the printer's bed. Each view gives every body a target pose; the animator glides the
 * bodies there, so every change of view is animated and closing it is the way back.
 */

const noRaycast = () => null;
type Vec3 = [number, number, number];

/** A body's pose: where it stands and how it is turned, and whether it shows. */
export interface Pose {
  position: Vec3;
  quaternion: [number, number, number, number];
  visible: boolean;
  /** Taken at once instead of glided to: a pose that follows the pointer, and the way back from it. */
  snap?: boolean;
  /** Exploded: where the body's own last move out began, for its explosion line. */
  from?: Vec3;
}
export const REST: Pose = { position: [0, 0, 0], quaternion: [0, 0, 0, 1], visible: true };

/** Seconds per assembly step in the playback. */
export const STEP_SECONDS = 1.6;
/** Plate layout: gap between parts and to the bed edge (mm), turns tried per part. */
const PLATE = { spacing: 5, margin: 6, rotations: 24 };

function boxOf(body: BodyModel): Box {
  const box = new Box3().setFromBufferAttribute(body.model.geometry.getAttribute('position') as BufferAttribute);
  return { min: box.min.toArray(), max: box.max.toArray() };
}

/** The bodies' boxes by name. */
export function useBodyBoxes(bodies: BodyModel[]): Map<string, Box> {
  return useMemo(() => new Map(bodies.map((body) => [body.name, boxOf(body)])), [bodies]);
}

/**
 * The assembly order as it plays: the assistant's or the template's (ADR 0026), cut to the bodies that exist, or the
 * one proposed from the geometry when there is none, none of its parts exist any more or parts were added to a template.
 */
export function usePlaySteps(bodies: BodyModel[]): { steps: PlayStep[]; source: AssemblyPlan['source'] } {
  const { t } = useTranslation();
  const stored = useStudio((s) => s.assembly);
  const standard = useStudio((s) => (s.model.status === 'ready' ? s.model.structure.standardParts : undefined));
  const boxes = useBodyBoxes(bodies);
  return useMemo(() => {
    const names = new Set(bodies.map((body) => body.name));
    if (stored) {
      const steps = playbackOrder(stored)
        .map((step) => ({ ...step, bodies: step.bodies.filter((body) => names.has(body)) }))
        .filter((step) => step.bodies.length > 0);
      // Bodies the assistant's order does not name yet join at the end, from above.
      const named = new Set(steps.flatMap((step) => step.bodies));
      const rest = bodies.filter((body) => !named.has(body.name));
      if (steps.length > 0 && playsStored(stored, rest.map((body) => body.name).filter((name) => !standard?.includes(name)))) {
        const extra = rest.map((body): PlayStep => ({ name: t('assembly.join', { part: body.name, target: steps[0]?.bodies[0] ?? '' }), bodies: [body.name], target: steps[0]?.bodies[0] ?? null, direction: [0, 0, -1], group: null }));
        return { steps: [...steps, ...extra], source: stored.source };
      }
    }
    const parts: PartBox[] = bodies.map((body) => ({ name: body.name, ...(boxes.get(body.name) ?? { min: [0, 0, 0], max: [0, 0, 0] }), standard: standard?.includes(body.name) ?? false }));
    const plan = suggestAssembly(parts, (part, target) => (target ? t('assembly.join', { part, target }) : t('assembly.base', { part })));
    return { steps: plan ? playbackOrder(plan) : [], source: 'suggested' };
  }, [stored, bodies, boxes, standard, t]);
}

/** Keeps the assembly order and the print faces of the open project in the store, read again with every design. */
export function useProjectViewData(): void {
  const documentId = useStudio((s) => (s.model.status === 'ready' ? s.model.documentId : null));
  useEffect(() => {
    let live = true;
    const api = platform();
    void Promise.all([api.assembly.get(), api.design.printFaces()])
      .then(([plan, faces]) => {
        if (!live) return;
        useStudio.getState().setAssembly(plan);
        useStudio.getState().setPrintFaces(faces);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [documentId]);
  // The parts list too: "As printed" shows each body's filament, with the structure tree closed as well.
  useEffect(() => {
    let live = true;
    void platform()
      .project.parts()
      .then(({ parts }) => {
        if (live) useStudio.setState({ parts });
      })
      .catch(() => {
        if (live) useStudio.setState({ parts: {} });
      });
    return () => {
      live = false;
    };
  }, [documentId]);
  useEffect(
    () =>
      platform().project.onPartsChanged(({ parts }) => {
        useStudio.setState({ parts });
      }),
    [],
  );
  useEffect(
    () =>
      platform().assembly.onChange((plan) => {
        useStudio.getState().setAssembly(plan);
      }),
    [],
  );
  useEffect(
    () =>
      platform().design.onPrintFaces((faces) => {
        useStudio.getState().setPrintFaces(faces);
      }),
    [],
  );
}

export interface PlateLayout {
  status: 'computing' | 'ready' | 'error';
  /** The input the layout was worked out for; another input means a new one is on its way. */
  input?: unknown;
  result: NestResult | null;
  poses: Map<string, { position: Vec3; quaternion: Quaternion; plate: number }>;
}

const COMPUTING: PlateLayout = { status: 'computing', result: null, poses: new Map() };

/** The layout on the bed, worked out in a worker while the plate view is open. */
export function usePlateLayout(bodies: BodyModel[], open: boolean, bed: [number, number, number] | null): PlateLayout {
  const faces = useStudio((s) => s.printFaces);
  const standard = useStudio((s) => (s.model.status === 'ready' ? s.model.structure.standardParts : undefined));
  const groups = useStudio((s) => (s.model.status === 'ready' ? s.model.structure.printGroups : undefined));
  const joints = useStudio((s) => (s.model.status === 'ready' ? s.model.structure.joints : undefined));
  const [layout, setLayout] = useState<PlateLayout>({ status: 'computing', result: null, poses: new Map() });
  // Laid out as they print: every joint as designed.
  const rest = useMemo(() => printPoses(joints), [joints]);
  const inputs = useMemo(() => (open ? platePieces(asPrinted(bodies, rest), groups ?? [], faces, standard) : []), [bodies, faces, groups, open, rest, standard]);
  useEffect(() => {
    if (!open || !bed || inputs.length === 0) return;
    const worker = new Worker(new URL('../workers/nest.worker.ts', import.meta.url), { type: 'module' });
    const request: NestRequest = { id: 1, parts: inputs.map((input) => ({ id: input.name, points: input.points, height: input.height })), options: { bed, spacing: PLATE.spacing, margin: PLATE.margin, rotations: PLATE.rotations } };
    // The check fits a part to the bed's edge, as the slicer does: when the margin leaves a part off, it is laid again without (audit D38).
    let margin = PLATE.margin;
    worker.onmessage = (event: MessageEvent<NestResponse>) => {
      const response = event.data;
      if (response.ok && response.result.misfits.length > 0 && margin > 0) {
        margin = 0;
        worker.postMessage({ ...request, options: { ...request.options, margin } });
        return;
      }
      if (!response.ok) {
        console.warn(`plate layout failed: ${response.message}`);
        setLayout({ status: 'error', result: null, poses: new Map(), input: inputs });
        return;
      }
      const poses = new Map<string, { position: Vec3; quaternion: Quaternion; plate: number }>();
      for (const placement of response.result.placements) {
        const input = inputs.find((entry) => entry.name === placement.id);
        if (!input) continue;
        const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), placement.angle).multiply(input.quaternion);
        for (const member of input.members) {
          const move = rest.get(member) ?? REST;
          const at = new Vector3(...move.position).applyQuaternion(turn);
          poses.set(member, { position: [placement.x + at.x, placement.y + at.y, at.z - input.floor], quaternion: turn.clone().multiply(new Quaternion(...move.quaternion)), plate: placement.plate });
        }
      }
      // A part that does not fit is each of its bodies, so the view marks them all.
      const misfits = response.result.misfits.flatMap((misfit) => (inputs.find((entry) => entry.name === misfit.id)?.members ?? [misfit.id]).map((id) => ({ ...misfit, id })));
      setLayout({ status: 'ready', result: { ...response.result, misfits }, poses, input: inputs });
    };
    worker.onerror = (event) => {
      console.warn(`plate layout failed: ${event.message}`);
      setLayout({ status: 'error', result: null, poses: new Map(), input: inputs });
    };
    worker.postMessage(request);
    return () => {
      worker.terminate();
    };
  }, [inputs, open, bed, rest]);
  return layout.input === inputs ? layout : COMPUTING;
}

/** The target pose of every body for the view that is open. */
export function useTargetPoses(bodies: BodyModel[], steps: PlayStep[], layout: PlateLayout): Map<string, Pose> {
  const boxes = useBodyBoxes(bodies);
  const explode = useStudio((s) => s.explode);
  const viewMode = useStudio((s) => s.viewMode);
  const plate = useStudio((s) => s.plate);
  const position = useStudio((s) => s.playback?.position ?? null);
  const preview = useStudio((s) => s.jointPreview);
  const joints = useStudio((s) => (s.model.status === 'ready' ? s.model.structure.joints : undefined));
  const drag = useStudio((s) => s.moveDrag);
  return useMemo(() => {
    const poses = new Map<string, Pose>();
    // The body the move handle pulls follows it at once.
    if (drag && viewMode !== 'plate') poses.set(drag.body, { ...REST, position: drag.position, quaternion: drag.quaternion, snap: true });
    if (viewMode === 'plate' && layout.status === 'ready') {
      for (const body of bodies) {
        const pose = layout.poses.get(body.name);
        // A body without a place (a standard part) does not show on the plate.
        poses.set(body.name, pose ? { position: pose.position, quaternion: pose.quaternion.toArray(), visible: pose.plate === plate } : { ...REST, visible: false });
      }
    } else if (position !== null) {
      for (const [name, pose] of playbackPoses(steps, boxes, position)) poses.set(name, { ...REST, position: pose.offset, visible: pose.visible });
    } else if (explode !== null) {
      for (const [name, trace] of explodeTraces(steps, boxes, explode)) poses.set(name, { ...REST, position: trace.offset, from: trace.from });
    } else if (preview) {
      // The joints' bodies follow their sliders (G4). Once the mirror shows them there the move is none, and they must not glide back.
      const moves = jointPoses(joints ?? [], preview);
      for (const id of new Set(preview.map((entry) => entry.joint))) {
        for (const name of joints?.find((entry) => entry.id === id)?.bodies ?? []) poses.set(name, { ...REST, ...moves.get(name), snap: true });
      }
    }
    return poses;
  }, [bodies, steps, boxes, explode, viewMode, plate, position, layout, preview, joints, drag]);
}

/** Plate and playback look from the front, above: the bed and each step read best that way. */
const OVERVIEW = new Vector3(0.45, -0.8, 0.75).normalize();
const BELOW = new Vector3(0.45, -0.8, -0.75).normalize();

/**
 * Looks at the boxes from the overview direction and fits them. A sphere, not fitToBox: camera-controls
 * turns a box fit to the nearest axis, which flattened the plate into a front view.
 */
export function frameBoxes(controls: CameraControls, boxes: readonly Box3[], direction: Vector3 = OVERVIEW, covers: readonly Region[] = overlays([]), animate = !reducedMotion()): void {
  upright(controls);
  const camera = controls.camera as PerspectiveCamera;
  if (!camera.isPerspectiveCamera) {
    const sphere = boxes.reduce((all, box) => all.union(box), new Box3()).getBoundingSphere(new Sphere());
    const from = sphere.center.clone().addScaledVector(direction, sphere.radius * 4 + 1);
    void controls.setFocalOffset(0, 0, 0, animate);
    void controls.setLookAt(from.x, from.y, from.z, sphere.center.x, sphere.center.y, sphere.center.z, animate);
    void controls.fitToSphere(sphere, animate);
    return;
  }
  const { target, distance, aside } = fitBoxes(camera, boxes, direction, freeRegions(covers));
  const from = target.clone().addScaledVector(direction, distance);
  void controls.setLookAt(from.x, from.y, from.z, target.x, target.y, target.z, animate);
  // The focal offset moves the camera aside and keeps the parts as the pivot; its y points down.
  void controls.setFocalOffset(aside[0], -aside[1], 0, animate);
}

export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Glides every body group toward its target pose (about a third of a second), and keeps drawing
 * only while something moves: on-demand rendering stays on.
 */
export function Animator({ bodies, groups, targets }: { bodies: BodyModel[]; groups: RefObject<(Group | null)[]>; targets: Map<string, Pose> }) {
  const invalidate = useThree((state) => state.invalidate);
  const target = useRef(targets);
  useEffect(() => {
    target.current = targets;
    invalidate();
  }, [targets, invalidate]);
  useFrame((_, delta) => {
    if (!glide(bodies, groups.current, target.current, delta)) return;
    invalidate();
  });
  return null;
}

const scratch = { position: new Vector3(), quaternion: new Quaternion() };

/** One frame of the glide: moves each group a step toward its pose; true while anything still moves. */
function glide(bodies: BodyModel[], groups: (Group | null)[], targets: Map<string, Pose>, delta: number): boolean {
  const k = reducedMotion() ? 1 : 1 - Math.exp(-Math.min(delta, 0.1) * 12);
  let moving = false;
  for (const [i, body] of bodies.entries()) {
    const group = groups[i];
    if (!group) continue;
    const pose = targets.get(body.name) ?? REST;
    scratch.position.set(...pose.position);
    scratch.quaternion.set(...pose.quaternion);
    group.visible = pose.visible;
    if (pose.snap) {
      // One more frame after a jump, so the shadow follows.
      if (group.position.distanceToSquared(scratch.position) > 1e-12 || group.quaternion.angleTo(scratch.quaternion) > 1e-9) moving = true;
      group.position.copy(scratch.position);
      group.quaternion.copy(scratch.quaternion);
      continue;
    }
    if (group.position.distanceToSquared(scratch.position) > 1e-6 || group.quaternion.angleTo(scratch.quaternion) > 1e-4) {
      group.position.lerp(scratch.position, k);
      group.quaternion.slerp(scratch.quaternion, k);
      moving = true;
    } else {
      group.position.copy(scratch.position);
      group.quaternion.copy(scratch.quaternion);
    }
  }
  return moving;
}

/** Advances the playback while it plays and stops at the end. */
export function PlaybackClock({ count }: { count: number }) {
  const invalidate = useThree((state) => state.invalidate);
  const playing = useStudio((s) => s.playback?.playing ?? false);
  useEffect(() => {
    if (playing) invalidate();
  }, [playing, invalidate]);
  useFrame((_, delta) => {
    const { playback, setPlayback } = useStudio.getState();
    if (!playback?.playing) return;
    const position = Math.min(count, playback.position + Math.min(delta, 0.1) / STEP_SECONDS);
    setPlayback({ position, playing: position < count });
    invalidate();
  });
  return null;
}

/** Room kept around the buttons (px). */
const COVER_GAP = 20;
/** The corner of the axes at the bottom left (px, from the corner). */
const AXES_SIZE = 104;

/** What covers the view now, for the framing to keep clear of: the axes, the toolbar, the cube and the panels named. */
export function overlays(panels: readonly string[], grow = false): Region[] {
  const view = document.querySelector('[data-testid="viewport"]')?.getBoundingClientRect();
  if (!view || view.width <= 0 || view.height <= 0) return [];
  const region = (left: number, top: number, right: number, bottom: number): Region => ({
    minX: ((left - COVER_GAP - view.left) / view.width) * 2 - 1,
    maxX: ((right + COVER_GAP - view.left) / view.width) * 2 - 1,
    minY: 1 - ((bottom + COVER_GAP - view.top) / view.height) * 2,
    maxY: 1 - ((top - COVER_GAP - view.top) / view.height) * 2,
  });
  const rects = (selectors: string[]) => selectors.flatMap((selector) => document.querySelector(selector)?.getBoundingClientRect() ?? []);
  const named = (id: string) => `[data-testid="${id}"]`;
  return rects(['#view-cube', named('view-tools')])
    .map((r) => region(r.left, r.top, r.right, r.bottom))
    .concat(rects(panels.map(named)).map((r) => region(r.left, r.top, r.right, grow ? view.bottom : r.bottom)))
    .concat(region(view.left, view.bottom - AXES_SIZE, view.left + AXES_SIZE, view.bottom));
}

/**
 * Keeps an exploded view in frame (audit B-19): a moment after the slider stops, the camera fits all
 * parts where they now stand, keeping its direction.
 */
export function ExplodeCamera({ bodies, targets }: { bodies: BodyModel[]; targets: Map<string, Pose> }) {
  const controls = useThree((state) => state.controls) as CameraControls | null;
  const boxes = useBodyBoxes(bodies);
  useEffect(() => {
    if (!controls) return;
    const timer = setTimeout(() => {
      const parts = [...boxes].map(([name, own]) => new Box3(new Vector3(...own.min), new Vector3(...own.max)).translate(new Vector3(...(targets.get(name)?.position ?? REST.position))));
      // Keeps the direction the user looks from, fitted to the parts' corners.
      if (parts.length > 0) frameBoxes(controls, parts, controls.camera.position.clone().sub(controls.getTarget(new Vector3())).normalize(), overlays(['explode-panel']));
    }, 300);
    return () => {
      clearTimeout(timer);
    };
  }, [controls, boxes, targets]);
  return null;
}

/**
 * Frames the playback section by section (`playSection`): everything in view during it and where its parts come in
 * from. Framed per step, the view jumped from step to step and cut off the parts already placed (Manuel 10.12.2026);
 * framed once for all, a base of flat boards was a tenth of the view (Rollwagen, 12.12.2026).
 */
export function PlaybackCamera({ steps, bodies }: { steps: PlayStep[]; bodies: BodyModel[] }) {
  const controls = useThree((state) => state.controls) as CameraControls | null;
  const boxes = useBodyBoxes(bodies);
  const position = useStudio((s) => s.playback?.position ?? 0);
  const { first, built } = playShot(steps, position);
  useEffect(() => {
    if (!controls) return;
    const parts = playedBoxes(steps, boxes, { first, built }).map((box) => new Box3(new Vector3(...box.min), new Vector3(...box.max)));
    if (parts.length === 0) return;
    // A step that fits what the model does not hold (castors under the base) shows the side it goes on.
    const below = fitsUndrawn(steps, first) && (steps[first]?.direction[2] ?? 0) > 0;
    frameBoxes(controls, parts, below ? BELOW : OVERVIEW, overlays(['assembly-panel']));
  }, [controls, steps, boxes, first, built]);
  return null;
}

/** The printer's bed in the plate view: the plate itself, its outline and its size along two edges. */
export function PlateBed({ bed, colors }: { bed: [number, number, number]; colors: ViewerColors }) {
  const { t } = useTranslation();
  const controls = useThree((state) => state.controls) as CameraControls | null;
  // drei's Html rebuilds its React root when the canvas connects its events after the first commit, and
  // that rebuild can leave the label empty: the labels wait for the connection (plate opened while the canvas mounts).
  const connected = useThree((state) => state.events.connected != null);
  const [width, depth] = bed;
  useEffect(() => {
    if (!controls) return;
    frameBoxes(controls, [new Box3(new Vector3(0, 0, 0), new Vector3(width, depth, Math.min(bed[2], 30)))]);
  }, [controls, width, depth, bed]);
  const outline: Vec3[] = [
    [0, 0, 0.05],
    [width, 0, 0.05],
    [width, depth, 0.05],
    [0, depth, 0.05],
    [0, 0, 0.05],
  ];
  const label = 'pointer-events-none whitespace-nowrap rounded-sm bg-surface-raised px-1 text-xs tabular-nums text-text-muted shadow-1';
  return (
    <group name="print bed">
      <mesh position={[width / 2, depth / 2, -0.06]} raycast={noRaycast}>
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial color={colors.bed} roughness={0.9} metalness={0} />
      </mesh>
      <Line points={outline} color={colors.bedEdge} lineWidth={1.2} raycast={noRaycast} />
      {connected ? (
        <>
          <Html position={[width / 2, -10, 0]} center zIndexRange={[12, 11]}>
            <span className={label} data-testid="bed-width">
              {t('units.mm', { value: width })}
            </span>
          </Html>
          <Html position={[-14, depth / 2, 0]} center zIndexRange={[12, 11]}>
            <span className={label} data-testid="bed-depth">
              {t('units.mm', { value: depth })}
            </span>
          </Html>
        </>
      ) : null}
    </group>
  );
}
