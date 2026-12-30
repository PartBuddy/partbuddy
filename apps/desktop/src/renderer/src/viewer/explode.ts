import { Vector3, type Box3 } from 'three';

import type { PlayStep } from '../../../shared/assembly';

/**
 * Exploded view and assembly playback (F7, viewport CAD round 2026-11-07): where each body stands
 * when the parts are pulled apart along the directions they are joined in, and at any moment of the
 * animated assembly. Both read the assembly order (the assistant's, or the one proposed from the
 * geometry), so the explosion is the assembly run backwards. Pure, so tests run without WebGL.
 */

export type Vec3 = [number, number, number];
export interface Box {
  min: Vec3;
  max: Vec3;
}

/** How far a part moves out per millimetre of its own extent along its direction, at full explosion. */
export const SPREAD = 1.4;

/**
 * The same for the assembly playback: a part comes in from closer than the explosion puts it, so the
 * whole playback, framed once, keeps the parts large (Manuel 10.12.2026).
 */
export const PLAY_SPREAD = 0.8;

const unit = (v: Vec3): Vec3 => {
  const length = Math.hypot(...v) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
};

function union(boxes: readonly (Box | undefined)[]): Box | null {
  let result: Box | null = null;
  for (const box of boxes) {
    if (!box) continue;
    result = result
      ? { min: [0, 1, 2].map((i) => Math.min(result?.min[i] ?? 0, box.min[i] ?? 0)) as Vec3, max: [0, 1, 2].map((i) => Math.max(result?.max[i] ?? 0, box.max[i] ?? 0)) as Vec3 }
      : { min: [...box.min], max: [...box.max] };
  }
  return result;
}

/** The extent of a box along a unit direction. */
const extentAlong = (box: Box, d: Vec3) => Math.abs(d[0]) * (box.max[0] - box.min[0]) + Math.abs(d[1]) * (box.max[1] - box.min[1]) + Math.abs(d[2]) * (box.max[2] - box.min[2]);

/** Whether two boxes overlap seen along a unit direction, so one would run into the other on its way out. */
const inTheWay = (a: Box, b: Box, d: Vec3) => [0, 1, 2].every((i) => Math.abs(d[i] ?? 0) >= 0.5 || ((a.min[i] ?? 0) < (b.max[i] ?? 0) && (b.min[i] ?? 0) < (a.max[i] ?? 0)));

/**
 * How far each step's part travels, in mm: its own extent along the direction plus a gap, added on
 * top of an earlier step of its group that goes the same way and stands in its way, so a lid clears
 * the board beneath it. Parts side by side (four towers set on a base) do not stack: stacked, they
 * flew metres away (Manuel 10.12.2026). The first part of each group (no target) stays.
 */
export function travel(steps: readonly PlayStep[], boxes: ReadonlyMap<string, Box>): number[] {
  const all = union([...boxes.values()]);
  const gap = all ? Math.hypot(all.max[0] - all.min[0], all.max[1] - all.min[1], all.max[2] - all.min[2]) * 0.08 : 5;
  const done: { group: string | null; d: Vec3; box: Box; total: number }[] = [];
  return steps.map((step) => {
    if (step.target === null) return 0;
    const d = unit(step.direction);
    const moved = union(step.bodies.map((body) => boxes.get(body)));
    const own = moved ? extentAlong(moved, d) : 0;
    const below = done.filter((earlier) => earlier.group === step.group && earlier.d[0] * d[0] + earlier.d[1] * d[1] + earlier.d[2] * d[2] > 0.95 && moved !== null && inTheWay(earlier.box, moved, d));
    const total = Math.max(0, ...below.map((earlier) => earlier.total)) + own + gap;
    if (moved) done.push({ group: step.group, d, box: moved, total });
    return total;
  });
}

/** Where each body stands at `amount` from 0 (assembled) to 1 (fully apart): every step's part backs out against its direction. */
export function explodeAlong(steps: readonly PlayStep[], boxes: ReadonlyMap<string, Box>, amount: number): Map<string, Vec3> {
  return new Map([...explodeTraces(steps, boxes, amount)].map(([body, trace]) => [body, trace.offset]));
}

/**
 * Where each body stands exploded (`offset`), and where its own last move out began (`from`): carried
 * with the part it is joined to, then backed out. The explosion lines draw only that last move, along
 * its axis; drawn from the assembled place they crossed the whole scene (Manuel 10.12.2026).
 */
export function explodeTraces(steps: readonly PlayStep[], boxes: ReadonlyMap<string, Box>, amount: number): Map<string, { offset: Vec3; from: Vec3 }> {
  const factor = Math.min(1, Math.max(0, amount)) * SPREAD;
  const distances = travel(steps, boxes);
  const offsets = new Map<string, Vec3>();
  const starts = new Map<string, Vec3>();
  steps.forEach((step, k) => {
    const d = unit(step.direction);
    const distance = (distances[k] ?? 0) * factor;
    // A part goes with what it is joined to, then backs out of it: left behind, a base's side part
    // floated beside the board that had moved away (Manuel 10.12.2026).
    const [bx, by, bz] = offsets.get(anchorOf(step, steps, boxes) ?? '') ?? [0, 0, 0];
    for (const body of step.bodies) {
      const [x, y, z] = offsets.get(body) ?? [0, 0, 0];
      starts.set(body, [x + bx, y + by, z + bz]);
      offsets.set(body, [x + bx - d[0] * distance, y + by - d[1] * distance, z + bz - d[2] * distance]);
    }
  });
  return new Map([...offsets].map(([body, offset]) => [body, { offset, from: starts.get(body) ?? [0, 0, 0] }]));
}

/** The gap between two boxes in mm, 0 where they touch or overlap. */
const apart = (a: Box, b: Box) => Math.hypot(...[0, 1, 2].map((i) => Math.max(0, (a.min[i] ?? 0) - (b.max[i] ?? 0), (b.min[i] ?? 0) - (a.max[i] ?? 0))));

/** The body a step's part is joined to: its target, or of a target sub-assembly the body nearest the part. */
function anchorOf(step: PlayStep, steps: readonly PlayStep[], boxes: ReadonlyMap<string, Box>): string | null {
  if (step.target === null || boxes.has(step.target)) return step.target;
  const moved = union(step.bodies.map((body) => boxes.get(body)));
  const members = steps.filter((other) => other.group === step.target).flatMap((other) => other.bodies);
  const centre = (box: Box) => [0, 1, 2].map((i) => ((box.min[i] ?? 0) + (box.max[i] ?? 0)) / 2);
  let best: string | null = null;
  let nearest: [number, number] = [Infinity, Infinity];
  for (const body of members) {
    const box = boxes.get(body);
    if (!box || !moved) continue;
    // Touching bodies tie at no gap; the one whose middle is nearest carries the part.
    const [a, b] = [centre(box), centre(moved)];
    const score: [number, number] = [apart(box, moved), Math.hypot(...[0, 1, 2].map((i) => (a[i] ?? 0) - (b[i] ?? 0)))];
    if (score[0] < nearest[0] - 1e-6 || (Math.abs(score[0] - nearest[0]) <= 1e-6 && score[1] < nearest[1])) {
      nearest = score;
      best = body;
    }
  }
  return best;
}

/** Where a body stands at a moment of the playback, and whether it is there yet. */
export interface PlayPose {
  offset: Vec3;
  visible: boolean;
}

/**
 * The bodies at playback position `p` from 0 (nothing placed) to the number of steps (all placed):
 * during step k (k ≤ p < k + 1) its part comes in along its direction; a part shows from the start
 * of its first step. A sub-assembly is built away from its place and moves in as one piece.
 */
export function playbackPoses(steps: readonly PlayStep[], boxes: ReadonlyMap<string, Box>, p: number): Map<string, PlayPose> {
  const distances = travel(steps, boxes);
  const poses = new Map<string, PlayPose>();
  steps.forEach((step, k) => {
    const d = unit(step.direction);
    const remaining = 1 - Math.min(1, Math.max(0, p - k));
    // Smooth start and stop of each move.
    const eased = remaining * remaining * (3 - 2 * remaining);
    const distance = (distances[k] ?? 0) * PLAY_SPREAD * eased;
    for (const body of step.bodies) {
      const pose = poses.get(body) ?? { offset: [0, 0, 0], visible: false };
      pose.offset = [pose.offset[0] - d[0] * distance, pose.offset[1] - d[1] * distance, pose.offset[2] - d[2] * distance];
      pose.visible ||= p >= k;
      poses.set(body, pose);
    }
  });
  return poses;
}

/**
 * The step playing at position `p`; on the end of a step (a whole number) the step just done, so a
 * step back or forward names the step it shows. -1 before anything plays.
 */
export function activeStep(p: number, count: number): number {
  if (count === 0 || p < 0) return -1;
  return Math.min(count - 1, Math.max(0, Math.ceil(p - 1e-6) - 1));
}

/**
 * How far from `centre` along `direction` a perspective camera must stand to see all eight corners of
 * the box: tighter than the bounding sphere, which left a long, flat scene small in the middle of the
 * view (assembly playback, Manuel 10.12.2026).
 */
export function fitDistance(camera: { fov: number; aspect: number; up: Vector3 }, box: Box3, centre: Vector3, direction: Vector3): number {
  const forward = direction.clone().normalize().negate();
  const right = forward.clone().cross(camera.up).normalize();
  if (right.lengthSq() < 1e-9) right.set(1, 0, 0);
  const up = right.clone().cross(forward).normalize();
  const tanV = Math.tan((camera.fov * Math.PI) / 360);
  const tanH = tanV * camera.aspect;
  let distance = 1;
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) {
        const v = new Vector3(x, y, z).sub(centre);
        // A corner nearer the camera (positive along -forward) needs it farther back.
        const depth = v.dot(forward);
        distance = Math.max(distance, Math.abs(v.dot(right)) / tanH - depth, Math.abs(v.dot(up)) / tanV - depth);
      }
    }
  }
  return distance;
}
