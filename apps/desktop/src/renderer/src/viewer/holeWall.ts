import { Vector3 } from 'three';

import type { BodyModel, Pick } from '../state/store';

/**
 * The diameter of the hole whose wall is picked, or null when the pick is no hole wall. A hole is a cylinder the material
 * lies round: its outward normal points towards the axis (as printCheck's hollowAt); a rounded rim or a pin points away.
 * shortcut: the cylinder is taken in the frame model.faces gives it, as blockFace does; a moved body would need its transform.
 */
export function holeDiameter(bodies: BodyModel[], picks: Pick[]): number | null {
  const [pick] = picks;
  if (picks.length !== 1 || pick?.kind !== 'face') return null;
  const cylinder = bodies[pick.body]?.model.table.faces[pick.face]?.cylinder;
  if (!cylinder?.radius) return null;
  const axis = new Vector3(...cylinder.axis).normalize();
  const off = new Vector3(...pick.point).sub(new Vector3(...cylinder.origin));
  const radial = off.sub(axis.multiplyScalar(off.dot(axis)));
  return radial.dot(new Vector3(...pick.normal)) < 0 ? cylinder.radius * 2 : null;
}
