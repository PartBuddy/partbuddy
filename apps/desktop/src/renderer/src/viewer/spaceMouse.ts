import type { SpaceMouseSpeed } from '../../../shared/contract';
import type { CommandId } from '../commands/registry';

/**
 * The 3D mouse (UI 2027, B15) as plain functions: its HID input reports, and the camera move they ask for per frame.
 * Report format and sources: docs/ui-2027/viewport.md (B15). WebHID hands the report id apart from the data.
 */
export type Triple = [number, number, number];

export interface SpaceMouseReport {
  /** Cap pushed right, pulled toward the user, pushed down (raw counts). */
  translation?: Triple;
  /** Cap tilted and twisted about those three axes (raw counts). */
  rotation?: Triple;
  /** One bit per key, bit 0 first. */
  buttons?: number;
}

/** Report 1: translation, and on newer devices the rotation right after it; 2: rotation; 3: keys. Anything else: null. */
export function readReport(reportId: number, data: DataView): SpaceMouseReport | null {
  const triple = (offset: number): Triple => [data.getInt16(offset, true), data.getInt16(offset + 2, true), data.getInt16(offset + 4, true)];
  if (reportId === 1 && data.byteLength >= 12) return { translation: triple(0), rotation: triple(6) };
  if (reportId === 1 && data.byteLength >= 6) return { translation: triple(0) };
  if (reportId === 2 && data.byteLength >= 6) return { rotation: triple(0) };
  if (reportId === 3 && data.byteLength >= 1) {
    let buttons = 0;
    for (let index = 0; index < Math.min(data.byteLength, 4); index += 1) buttons |= data.getUint8(index) << (8 * index);
    return { buttons: buttons >>> 0 };
  }
  return null;
}

/** The commands the keys pressed since the last report run: left (Fit on the Pro family) fits, right goes iso. */
export function pressedCommands(before: number, now: number, pro: boolean): CommandId[] {
  const pressed = now & ~before;
  const keys: [number, CommandId][] = pro ? [[1, 'view.fit']] : [[0, 'view.fit'], [1, 'view.iso']];
  return keys.filter(([bit]) => (pressed & (1 << bit)) !== 0).map(([, id]) => id);
}

/** Counts at full deflection (the devices' logical range). */
export const FULL_SCALE = 350;
/** Share of the full deflection a resting cap may drift without moving the view. */
export const DEAD_ZONE = 0.06;
/** A frame later than this after the one before moves no further than this would (ms), as the turntable (B13). */
export const LONGEST_STEP = 100;

/** One axis as -1 … 1: zero inside the dead zone, growing from zero at its edge, clipped at full deflection. */
export function axis(raw: number): number {
  const value = Math.max(-1, Math.min(1, raw / FULL_SCALE));
  const size = Math.abs(value);
  return size <= DEAD_ZONE ? 0 : (Math.sign(value) * (size - DEAD_ZONE)) / (1 - DEAD_ZONE);
}

const SPEEDS: Record<SpaceMouseSpeed, number> = { slow: 0.5, normal: 1, fast: 2 };
/** At full deflection per second: turn (radians), pan (share of the visible height), zoom (share of the distance). */
const RATE = { turn: 2, pan: 1, zoom: 1.5 };

export interface CameraStep {
  /** Radians for camera-controls' `rotate`. */
  azimuth: number;
  polar: number;
  /** Shares of the visible height for `truck`. */
  truckX: number;
  truckY: number;
  /** Share of the distance to the pivot to come closer by (negative: away). */
  zoom: number;
}

/**
 * The camera move for one frame of `seconds`, or null while the cap rests (the view then stops drawing). Object mode,
 * as 3Dconnexion sets it up: the part follows the cap. Push right, it goes right; lift, it goes up; pull, it comes
 * closer; twist and tilt, it turns with the cap. The signs are derived from the sources, not tried on a device.
 */
export function cameraStep(translation: Triple, rotation: Triple, seconds: number, feel: { speed: SpaceMouseSpeed; invertRotate: boolean; invertPan: boolean }): CameraStep | null {
  const [x, y, z] = translation.map(axis) as Triple;
  const [tilt, , twist] = rotation.map(axis) as Triple;
  if (x === 0 && y === 0 && z === 0 && tilt === 0 && twist === 0) return null;
  const scale = SPEEDS[feel.speed] * seconds;
  const turn = RATE.turn * scale * (feel.invertRotate ? -1 : 1);
  const move = scale * (feel.invertPan ? -1 : 1);
  // `truck` moves the camera, so the part goes the other way; its y points down.
  return { azimuth: twist * turn, polar: -tilt * turn, truckX: -x * RATE.pan * move, truckY: -z * RATE.pan * move, zoom: y * RATE.zoom * move };
}
