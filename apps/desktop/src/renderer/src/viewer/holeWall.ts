import { Vector3 } from 'three';

import type { BodyModel, Pick } from '../state/store';

/** The material lies round the cylinder: at this point of its face the outward normal points towards the axis. */
function hollow(cylinder: { origin: [number, number, number]; axis: [number, number, number] }, point: Vector3, normal: Vector3): boolean {
  const axis = new Vector3(...cylinder.axis).normalize();
  const off = point.clone().sub(new Vector3(...cylinder.origin));
  return off.sub(axis.multiplyScalar(off.dot(axis))).dot(normal) < 0;
}

/** The widest hole a screw goes through that holds a bought part (mm radius). */
const SCREW_RADIUS = 6;

/** Whether a body has a screw hole along `direction`: where something the model does not hold can be fitted from there. */
export function hasScrewHole({ table, vertexFaces, geometry }: BodyModel['model'], direction: readonly [number, number, number]): boolean {
  const along = new Vector3(...direction).normalize();
  return table.faces.some((face) => {
    if (!face.cylinder || face.cylinder.radius > SCREW_RADIUS || Math.abs(new Vector3(...face.cylinder.axis).normalize().dot(along)) < 0.99) return false;
    const v = vertexFaces.indexOf(face.index);
    if (v < 0) return false;
    const at = (name: string) => new Vector3().fromBufferAttribute(geometry.getAttribute(name), v);
    return hollow(face.cylinder, at('position'), at('normal'));
  });
}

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
  return hollow(cylinder, new Vector3(...pick.point), new Vector3(...pick.normal)) ? cylinder.radius * 2 : null;
}
