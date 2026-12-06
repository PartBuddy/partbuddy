import { Vector3 } from 'three';

/** Where the camera stands and looks, kept by the view as it moves; a new camera (another projection) starts there. */
export const lastView = { position: new Vector3(78, -96, 70), target: new Vector3(0, 0, 0), height: 1 };

/** Where the camera stands and looks now, for a saved view (UI 2027 B9). */
export function currentCamera(): { position: [number, number, number]; target: [number, number, number] } {
  return { position: lastView.position.toArray(), target: lastView.target.toArray() };
}
