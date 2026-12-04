import { Quaternion, Vector3, type Matrix4 } from 'three';

type Vec3 = [number, number, number];

/** What one pull snaps to: whole millimetres (tenths with Alt), turns in 15° steps (plan "design it yourself", 3b). */
const STEP_MM = 1;
const FINE_MM = 0.1;
const STEP_DEG = 15;

// To the step, then to a micrometre, so 46 tenths read 4.6 and not 4.6000000000000005.
const round = (value: number, step: number) => Math.round(Math.round(value / step) * step * 1000) / 1000 + 0;

/**
 * One pull of the handle as a move: the handle turns about its middle or moves along an axis or a plane, one at a time.
 * A turn snaps to 15° about the nearest world axis through the middle; a move to whole millimetres (Alt: tenths).
 * Null when it comes to nothing.
 */
export function pullOf(delta: Matrix4, fine: boolean): { translate: Vec3; axis?: Vec3; angle?: number } | null {
  const [position, turn] = [new Vector3(), new Quaternion()];
  delta.decompose(position, turn, new Vector3());
  const angle = (2 * Math.acos(Math.min(1, Math.abs(turn.w))) * 180) / Math.PI;
  if (angle > 0.5) {
    // The axis of the turn, as the world axis it lies along; its sense from the turn's sign.
    const sense = turn.w < 0 ? -1 : 1;
    const raw = [turn.x * sense, turn.y * sense, turn.z * sense];
    const k = [0, 1, 2].reduce((best, i) => (Math.abs(raw[i] ?? 0) > Math.abs(raw[best] ?? 0) ? i : best), 0);
    const axis = [0, 1, 2].map((i) => (i === k ? Math.sign(raw[k] ?? 1) : 0)) as Vec3;
    const snapped = round(angle, STEP_DEG);
    return snapped === 0 ? null : { translate: [0, 0, 0], axis, angle: snapped };
  }
  const step = fine ? FINE_MM : STEP_MM;
  const translate = [position.x - 0, position.y - 0, position.z - 0].map((value) => round(value, step)) as Vec3;
  return translate.every((value) => value === 0) ? null : { translate };
}
