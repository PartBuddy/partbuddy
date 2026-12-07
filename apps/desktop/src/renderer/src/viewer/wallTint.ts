/** Where the thickness map runs out, in thinnest walls: up to twice the minimum a wall still shows as thin-ish (B12). */
export const WALL_FADE = 2;
/**
 * How strongly a wall just over the minimum shows: under it is full, so the step at the minimum reads. A smooth fade above
 * it, not bands: a wall of a round size (2 mm at a 0.6 mm nozzle) sits on a band's edge, and the bands broke it into
 * clouds (review of B12, round 2).
 */
export const WALL_NEAR = 0.7;

/**
 * How much of the thin-wall colour a vertex takes by the wall under it (B12): all of it under the nozzle's minimum (a wall
 * of just the minimum is not under it, as in the check), from WALL_NEAR fading to none at WALL_FADE times the minimum.
 */
export function wallTint(thickness: number, minimum: number): number {
  if (thickness < minimum - 1e-3) return 1;
  const left = (WALL_FADE * minimum - thickness) / ((WALL_FADE - 1) * minimum);
  return left > 0 ? WALL_NEAR * Math.min(1, left) : 0;
}
