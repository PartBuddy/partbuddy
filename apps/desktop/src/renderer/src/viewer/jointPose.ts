import type { Joint } from '../../../shared/contract';

type Vec3 = [number, number, number];

/** A rigid move of bodies in the view: turned about the world origin, then shifted. */
export interface JointMove {
  position: Vec3;
  quaternion: [number, number, number, number];
}

/**
 * Where a joint's bodies stand in the view while its slider is dragged (ADR 0027, G4): the bodies
 * as mirrored, moved by the difference between the slider and the value the joint has in the
 * mirror. An angle turns them about the joint's axis, right-handed as SolidCraft drives it; a
 * distance shifts them along it. Null when the mirror gave the joint no axis, or nothing moved.
 */
export function jointMove(joint: Joint, index: number, value: number): JointMove | null {
  const current = joint.values[index];
  if (!current || !joint.axis || !joint.origin) return null;
  const length = Math.hypot(...joint.axis);
  const delta = value - current.value;
  if (length < 1e-9 || Math.abs(delta) < 1e-9) return null;
  const axis = joint.axis.map((component) => component / length) as Vec3;
  if (current.unit === 'mm') return { position: axis.map((component) => component * delta) as Vec3, quaternion: [0, 0, 0, 1] };
  const half = (delta * Math.PI) / 360;
  const sin = Math.sin(half);
  const quaternion: [number, number, number, number] = [axis[0] * sin, axis[1] * sin, axis[2] * sin, Math.cos(half)];
  // A turn about the axis through the joint's origin: turn about the world origin, then put the origin back.
  const turned = rotate(quaternion, joint.origin);
  return { position: joint.origin.map((component, i) => component - (turned[i] ?? 0)) as Vec3, quaternion };
}

/** A point turned by a unit quaternion. */
export function rotate([x, y, z, w]: [number, number, number, number], [px, py, pz]: Vec3): Vec3 {
  // t = 2 q × p; p' = p + w t + q × t
  const tx = 2 * (y * pz - z * py);
  const ty = 2 * (z * px - x * pz);
  const tz = 2 * (x * py - y * px);
  return [px + w * tx + (y * tz - z * ty), py + w * ty + (z * tx - x * tz), pz + w * tz + (x * ty - y * tx)];
}

/** Seconds a joint takes from one end of its range to the other at normal speed. */
export const TRAVEL_SECONDS = 2.5;

/**
 * One frame of a joint that plays: the value moved by `amount` in its direction. Reaching an end of
 * the range it stands exactly there for that frame (`turned`); from an end it turns round
 * (`bounce`) or starts over at the other end (`loop`). A value outside the range is taken into it.
 */
export function playStep(value: number, direction: 1 | -1, [min, max]: [number, number], amount: number, mode: 'bounce' | 'loop'): { value: number; direction: 1 | -1; turned: boolean } {
  if (!(max - min > 0)) return { value: min, direction, turned: true };
  let from = Math.min(max, Math.max(min, value));
  let heading = direction;
  if (from === (heading === 1 ? max : min)) {
    if (mode === 'bounce') heading = heading === 1 ? -1 : 1;
    else from = heading === 1 ? min : max;
  }
  const next = from + heading * amount;
  // Only the end it heads for turns it: a frame of no time at the other one threw the joint across its whole way.
  if (heading === 1 ? next < max : next > min) return { value: next, direction: heading, turned: false };
  return { value: heading === 1 ? max : min, direction: heading, turned: true };
}

/** A joint value shown away from where the mirror has it. */
export interface JointPreview {
  joint: number;
  index: number;
  value: number;
}

/**
 * The previews, and with them the values that follow those through a motion link (a gear turns its
 * mate): what SolidCraft would move along when the joint is driven.
 */
export function withFollowers(joints: Joint[], previews: JointPreview[]): JointPreview[] {
  const all = [...previews];
  // A follower of a follower comes in a later round; a train of gears is never this long here.
  for (let round = 0; round < 8; round += 1) {
    const before = all.length;
    for (const joint of joints) {
      joint.values.forEach((value, index) => {
        const link = value.follows;
        if (!link || all.some((entry) => entry.joint === joint.id && entry.index === index)) return;
        const driver = all.find((entry) => entry.joint === link.joint && entry.index === link.index);
        if (driver) all.push({ joint: joint.id, index, value: link.offset + link.ratio * driver.value });
      });
    }
    if (all.length === before) break;
  }
  return all;
}

/**
 * Where the bodies stand in the view with several joint values away from the mirror at once. A body
 * beyond two joints of a chain takes both moves: the one nearer to it first, then the one that
 * carries that joint along (it moves more bodies).
 */
export function jointPoses(joints: Joint[], previews: JointPreview[]): Map<string, JointMove> {
  const poses = new Map<string, JointMove>();
  const moved = withFollowers(joints, previews)
    .flatMap((preview) => {
      const joint = joints.find((entry) => entry.id === preview.joint);
      const move = joint ? jointMove(joint, preview.index, preview.value) : null;
      return joint?.bodies && move ? [{ id: joint.id, bodies: joint.bodies, move }] : [];
    })
    .sort((a, b) => a.bodies.length - b.bodies.length || a.id - b.id);
  for (const { bodies, move } of moved) {
    for (const name of bodies) {
      const inner = poses.get(name);
      poses.set(name, inner ? { quaternion: multiply(move.quaternion, inner.quaternion), position: rotate(move.quaternion, inner.position).map((value, i) => value + (move.position[i] ?? 0)) as Vec3 } : move);
    }
  }
  return poses;
}

type Quaternion = [number, number, number, number];

/** The turn `b`, then the turn `a`. */
function multiply([ax, ay, az, aw]: Quaternion, [bx, by, bz, bw]: Quaternion): Quaternion {
  return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
}

/** A stop is known to the tenth: half of that a value kept at it may lie beyond. */
const READ = 0.05 + 1e-9;

/**
 * The range a joint plays in, cut to where the check found parts in its way (`joint.sweep`, ADR
 * 0027): a stop on the way to a limit below the value ends the range there, one above likewise.
 * `low` and `high` are the stops the range now ends at, if any. The check ran from `rest` (shared/printPose.ts): a stop the
 * value already stands beyond does not end its range.
 */
export function playRange<Stop extends { at: number; limit: number }>([min, max]: [number, number], value: number, stops: readonly Stop[], rest = value): { range: [number, number]; low?: Stop; high?: Stop } {
  let low: Stop | undefined;
  let high: Stop | undefined;
  for (const stop of stops) {
    if (stop.limit < rest && stop.at >= min && stop.at <= value + READ && (!low || stop.at > low.at)) low = stop;
    if (stop.limit > rest && stop.at <= max && stop.at >= value - READ && (!high || stop.at < high.at)) high = stop;
  }
  return { range: [low ? Math.min(low.at, value) : min, high ? Math.max(high.at, value) : max], ...(low ? { low } : {}), ...(high ? { high } : {}) };
}

/** Steps of a GIF's study for one joint value's turn: 2 s at SolidCraft's 20 frames a second. */
export const GIF_STEPS = 40;

/**
 * A GIF of the joints playing (2026-12-12), as a SolidCraft motion study (`motion.study` keys): each value goes from where
 * it stands to the ends of its way and back, one after the other or all together. It ends where it began, so the GIF
 * loops without a jump. A value standing at an end goes to the other one and back.
 */
export function gifStudy(ways: readonly { joint: number; index: number; value: number; range: [number, number] }[], together: boolean): { steps: number; keys: { joint: number; index: number; points: [number, number][] }[] } {
  const steps = (together ? 1 : ways.length) * GIF_STEPS;
  const keys = ways.map((way, turn) => {
    const start = together ? 0 : turn * GIF_STEPS;
    const [low, high] = way.range;
    const ends = way.value - low < 1e-6 ? [high] : high - way.value < 1e-6 ? [low] : [low, high];
    const path = [way.value, ...ends, way.value];
    const points = path.map((value, at): [number, number] => [start + Math.round((GIF_STEPS * at) / (path.length - 1)), value]);
    // Standing still before and after its turn.
    return { joint: way.joint, index: way.index, points: [...(start > 0 ? [[0, way.value] as [number, number]] : []), ...points, ...(start + GIF_STEPS < steps ? [[steps, way.value] as [number, number]] : [])] };
  });
  return { steps, keys };
}

/** A joint value the user drives. */
export type JointHandle = Pick<JointPreview, 'joint' | 'index'>;

/**
 * What pulling at a body in the view drives (G4b): the values of the joint nearest to it (beyond two joints of a chain
 * the one that moves fewer bodies), and for one that follows a motion link the value that drives it. None for a body
 * no joint moves, or one the view cannot move.
 */
export function handlesOf(joints: Joint[], body: string): JointHandle[] {
  const [nearest] = joints.filter((joint) => joint.axis && joint.origin && joint.bodies?.includes(body)).sort((a, b) => (a.bodies?.length ?? 0) - (b.bodies?.length ?? 0) || a.id - b.id);
  return (nearest?.values ?? []).map((value, index) => {
    let handle: JointHandle = { joint: nearest?.id ?? -1, index };
    let link = value.follows;
    // As many links as withFollowers goes along.
    for (let round = 0; link && round < 8; round += 1) {
      const { joint, index: at } = link;
      handle = { joint, index: at };
      link = joints.find((entry) => entry.id === joint)?.values[at]?.follows;
    }
    return handle;
  });
}

/** A point of a body where the view shows it. */
export function posed(move: JointMove | undefined, point: Vec3): Vec3 {
  return move ? (rotate(move.quaternion, point).map((value, i) => value + (move.position[i] ?? 0)) as Vec3) : point;
}

/** The way back: a point of the moved body, to where it was before the move. */
export function unposed(move: JointMove, point: Vec3): Vec3 {
  const [x, y, z, w] = move.quaternion;
  return rotate([-x, -y, -z, w], point.map((value, i) => value - (move.position[i] ?? 0)) as Vec3);
}

/**
 * Where the layers of a body stack up, as the view shows it: away from the bed (`down` as it prints, -Z without a print
 * face), turned back by the move that takes it from the view to where it prints.
 */
export function buildUp(down: Vec3 | undefined, move: JointMove | undefined): Vec3 {
  const up: Vec3 = down ? [-down[0], -down[1], -down[2]] : [0, 0, 1];
  return move ? unposed({ ...move, position: [0, 0, 0] }, up) : up;
}

/**
 * The value within the range that brings the grabbed point nearest to the pointer: `off` is their distance on screen at
 * a value. Searched from where the joint stands, so a turn follows the pointer round and does not jump to the far side
 * of its circle where that looks as near.
 */
export function pullTo(off: (value: number) => number, from: number, [min, max]: [number, number]): { value: number; off: number } {
  let value = Math.min(max, Math.max(min, from));
  let best = off(value);
  for (let step = 8; step > 0.01; ) {
    const [low, high] = [Math.max(min, value - step), Math.min(max, value + step)];
    const [offLow, offHigh] = [off(low), off(high)];
    if (Math.min(offLow, offHigh) < best - 1e-9) {
      value = offLow < offHigh ? low : high;
      best = Math.min(offLow, offHigh);
    } else step /= 2;
  }
  return { value, off: best };
}

/** A pulled value in the slider's steps; the ends of the way are met exactly. */
export function pullStep(value: number, step: number, [min, max]: [number, number]): number {
  if (value - min < 1e-6) return min;
  if (max - value < 1e-6) return max;
  return Math.min(max, Math.max(min, Math.round(value / step) * step));
}
