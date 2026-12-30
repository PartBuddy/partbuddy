import { Vector3 } from 'three';

/**
 * Where the camera stands and looks, kept by the view as it moves; a new camera (another projection) starts there, with the
 * up of the old one (a quarter turn about the line of sight, B6).
 */
export const lastView = { position: new Vector3(78, -96, 70), target: new Vector3(0, 0, 0), up: new Vector3(0, 0, 1), height: 1 };

/**
 * Whether the view on screen is this saved one (W5, as Onshape marks it): the same projection and display mode, the
 * camera within a thousandth of its distance where it stood and looked.
 */
export function sameView(
  saved: { position: readonly number[]; target: readonly number[]; projection: string; displayMode: string },
  now: { position: readonly number[]; target: readonly number[]; projection: string; displayMode: string },
): boolean {
  const gap = (a: readonly number[], b: readonly number[]) => Math.hypot((a[0] ?? 0) - (b[0] ?? 0), (a[1] ?? 0) - (b[1] ?? 0), (a[2] ?? 0) - (b[2] ?? 0));
  const tolerance = Math.max(0.01, gap(saved.position, saved.target) * 1e-3);
  return saved.projection === now.projection && saved.displayMode === now.displayMode && gap(saved.position, now.position) <= tolerance && gap(saved.target, now.target) <= tolerance;
}

/** Where the camera stands and looks now, for a saved view (UI 2027 B9). */
export function currentCamera(): { position: [number, number, number]; target: [number, number, number] } {
  return { position: lastView.position.toArray(), target: lastView.target.toArray() };
}
