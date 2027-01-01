import { Vector3 } from 'three';

import type { MeasurePlaceOn } from '../../../shared/measurePlace';

/** The box of the thing measured. */
export interface Extent {
  min: Vector3;
  max: Vector3;
}

const AXES = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)] as const;
const ALIGNED = 0.9999;

/** All round the size, so from wherever one looks a line finds its place beside the thing, not across it. */
export const SIDES = 24;
/** The sides a dimension line can stand off to; the first of each quarter along the other axes where the size runs along one. */
export function sidesOf(along: Vector3): Vector3[] {
  const aligned = AXES.find((axis) => Math.abs(axis.dot(along)) > ALIGNED);
  const u = aligned ? (AXES.find((axis) => axis !== aligned) as Vector3).clone() : along.clone().cross(Math.abs(along.z) < 0.9 ? AXES[2] : AXES[0]).normalize();
  const w = along.clone().cross(u).normalize();
  return Array.from({ length: SIDES }, (_, i) => {
    const turn = (2 * Math.PI * i) / SIDES;
    return u.clone().multiplyScalar(Math.cos(turn)).addScaledVector(w, Math.sin(turn));
  });
}

/** The dimension line beside the thing on one side, its ends square over the two places on the surface. */
export function lineBeside({ from, to, along }: MeasurePlaceOn, { min, max }: Extent, side: Vector3): { a: Vector3; b: Vector3; off: number } {
  const [start, end, way] = [new Vector3(...from), new Vector3(...to), new Vector3(...along)];
  const length = Math.abs(end.clone().sub(start).dot(way));
  const middle = start.clone().add(end).multiplyScalar(0.5);
  // How far the thing, and the higher of both places, reach to this side.
  const edge = [min, max].reduce((most, _, i, [low, high]) => most + (i === 0 ? 0 : (['x', 'y', 'z'] as const).reduce((sum, k) => sum + Math.max((low as Vector3)[k] * side[k], (high as Vector3)[k] * side[k]), 0)), 0) - middle.dot(side);
  const near = Math.abs(end.clone().sub(start).dot(side)) / 2;
  const radius = max.distanceTo(min) / 2;
  // Clear of the thing, but a short size deep inside keeps its line close: over the part, where it is still seen whose it is.
  const off = Math.max(near, Math.min(edge, near + length / 2)) + Math.min(Math.max(radius * 0.12, 3), 15);
  const at = middle.clone().addScaledVector(side, off);
  const half = end.clone().sub(start).dot(way) / 2;
  return { a: at.clone().addScaledVector(way, -half), b: at.addScaledVector(way, half), off };
}

/** A side already taken stays until another is clearly better, so the lines do not jump to and fro while the view turns. */
const STAY = 0.1;

/** The side on which the line is seen best when looking along `view`: across the view rather than along it, and near the thing. */
export function bestSide(place: MeasurePlaceOn, extent: Extent, view: Vector3, now: number | null): number {
  const radius = Math.max(1, extent.max.distanceTo(extent.min) / 2);
  let best = { side: 0, score: -Infinity };
  sidesOf(new Vector3(...place.along)).forEach((side, i) => {
    const score = 2 * Math.sqrt(Math.max(0, 1 - side.dot(view) ** 2)) - 0.3 * (lineBeside(place, extent, side).off / radius) - 0.05 * side.dot(view) + (i === now ? STAY : 0);
    if (score > best.score) best = { side: i, score };
  });
  return best.side;
}

/** Directions looked from, all round the size. */
const LOOKS = 24;
/** About 4 degrees. */
const STEEP = 0.07;
/** About 11 degrees: the near eye then stands beyond one end of the size, where it sees a place on that end's face; the length still reads as it is. */
const TILT = 0.2;
/** Square to the size unless a place is hidden from there. */
const SQUARE = 0.7;

/**
 * From where (unit direction to the eye) a size is seen in (nearly) its full length with both its places in sight; of such views the
 * one nearest to the view now, rather from above.
 */
export function bestLook({ from, to, along }: MeasurePlaceOn, now: Vector3, sees: (at: Vector3, eye: Vector3) => boolean): Vector3 {
  const way = new Vector3(...along);
  const sides = sidesOf(way);
  const [u, w] = [sides[0], sides[SIDES / 4]] as [Vector3, Vector3];
  let best = { look: now.clone(), score: -Infinity };
  for (const tilt of [0, TILT, -TILT]) {
    const looks = Array.from({ length: LOOKS }, (_, i) => {
      const turned = (turn: number) => u.clone().multiplyScalar(Math.cos(turn)).addScaledVector(w, Math.sin(turn)).addScaledVector(way, tilt).normalize();
      const turn = (2 * Math.PI * i) / LOOKS;
      // Straight down or up the camera has no upright; a hair beside it still sees the bottom of a deep hole.
      const look = Math.abs(turned(turn).z) > 0.998 ? turned(turn + STEEP) : turned(turn);
      return { look, seen: Number(sees(new Vector3(...from), look)) + Number(sees(new Vector3(...to), look)) };
    });
    for (const [i, { look, seen }] of looks.entries()) {
      // Well inside what sees both, not at its edge: the eye is near, and the user turns a little.
      const beside = [1, LOOKS - 1].reduce((sum, step) => sum + (looks[(i + step) % LOOKS]?.seen ?? 0), 0);
      const score = 2 * seen + 0.25 * beside + 0.6 * look.dot(now) + 0.4 * Math.min(look.z, 0.6) - (tilt === 0 ? 0 : SQUARE);
      if (score > best.score) best = { look, score };
    }
  }
  return best.look;
}
