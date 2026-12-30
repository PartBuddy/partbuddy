import { Color, Matrix3, Vector3 } from 'three';

/** Where the thickness map runs out, in thinnest walls: up to twice the minimum a wall still shows as thin-ish (B12). */
export const WALL_FADE = 2;
/**
 * How strongly a wall just over the minimum shows: under it is full, so the step at the minimum reads. A smooth fade above
 * it, not bands: a wall of a round size (2 mm at a 0.6 mm nozzle) sits on a band's edge, and the bands broke it into
 * clouds (review of B12, round 2). Half, not 70 %: at 70 % a box of 2 mm walls at a 0.8 mm nozzle read lavender all over and
 * where a wall's step falls between its vertices the edge stood out white against it (review of the smoothing, B12b).
 */
export const WALL_NEAR = 0.5;

/**
 * How much of the thin-wall colour a vertex takes by the wall under it (B12): all of it under the nozzle's minimum (a wall
 * of just the minimum is not under it, as in the check), from WALL_NEAR fading to none at WALL_FADE times the minimum.
 */
export function wallTint(thickness: number, minimum: number): number {
  if (thickness < minimum - 1e-3) return 1;
  const left = (WALL_FADE * minimum - thickness) / ((WALL_FADE - 1) * minimum);
  return left > 0 ? WALL_NEAR * Math.min(1, left) : 0;
}

// three's ACES filmic curve (PostEffects `toneFragment`), as matrices for Vector3.applyMatrix3 (row by row).
const ACES_IN = new Matrix3().set(0.59719, 0.35458, 0.04823, 0.076, 0.90834, 0.01566, 0.0284, 0.13383, 0.83777);
const ACES_OUT = new Matrix3().set(1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602);

/**
 * The colour (linear) that a face lit as fully as the body colour is meant to be seen (light 1) shows as `shown` after the
 * view's ACES tone mapping (B12 review: full thin-wall violet read lavender on lit faces). The grey body passes that curve
 * almost unchanged, a saturated violet comes out paler, so the thin-wall colour is set back by the curve's inverse before
 * the light: lit faces then show the legend's token, shaded ones darker, as every colour of the model.
 */
export function beforeTone(shown: Color): Color {
  const toned = new Vector3(shown.r, shown.g, shown.b).applyMatrix3(ACES_OUT.clone().invert());
  // The curve per channel, y = (v² + 0.0245786 v − 0.000090537) / (0.983729 v² + 0.432951 v + 0.238081), solved for v ≥ 0.
  const curve = (value: number) => {
    const y = Math.min(1, Math.max(0, value));
    const [a, b, c] = [1 - 0.983729 * y, 0.0245786 - 0.432951 * y, -(0.000090537 + 0.238081 * y)];
    return Math.max(0, (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a));
  };
  const lit = new Vector3(curve(toned.x), curve(toned.y), curve(toned.z)).applyMatrix3(ACES_IN.clone().invert()).multiplyScalar(0.6);
  return new Color(Math.min(1, Math.max(0, lit.x)), Math.min(1, Math.max(0, lit.y)), Math.min(1, Math.max(0, lit.z)));
}
