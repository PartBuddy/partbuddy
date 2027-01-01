import { Matrix4, Vector3 } from 'three';

import type { BodyMove } from '../../shared/scan';

/** A number as `timeline.inspect` writes a length or an angle; null for an expression over parameters. */
function plain(value: unknown, unit: 'mm' | 'deg'): number | null {
  if (typeof value === 'number') return value;
  const found = typeof value === 'string' ? /^\s*(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)\s*(mm|deg)?\s*$/i.exec(value) : null;
  return found && (found[2] === undefined || found[2].toLowerCase() === unit) ? Number(found[1]) : null;
}
const three = (value: unknown) => {
  const all = Array.isArray(value) ? value.map((entry) => plain(entry, 'mm')) : [];
  const [x, y, z] = all;
  return all.length === 3 && typeof x === 'number' && typeof y === 'number' && typeof z === 'number' ? new Vector3(x, y, z) : null;
};

/**
 * How a step of the timeline turned and moved bodies, from `timeline.inspect` (SolidCraft 0.79.0: about `origin` first, then
 * along `translate`). Null where a size hangs on a parameter: where the bodies went is not known then.
 */
export function bodyMove(read: unknown): BodyMove | null {
  const made = (read as { definition?: Record<string, unknown> } | null)?.definition;
  if (!made || !Array.isArray(made.bodies)) return null;
  // The copies go, the bodies stay.
  if (made.copy === true) return { bodies: [], motion: new Matrix4().toArray() };
  const bodies = made.bodies.filter((name): name is string => typeof name === 'string');
  const along = made.translate === undefined ? new Vector3() : three(made.translate);
  if (bodies.length === 0 || !along) return null;
  const motion = new Matrix4();
  if (made.angle !== undefined) {
    const [angle, axis, origin] = [plain(made.angle, 'deg'), three(made.rotate_axis), made.origin === undefined ? new Vector3() : three(made.origin)];
    if (angle === null || !axis || !origin || axis.length() < 1e-9) return null;
    motion.makeRotationAxis(axis.normalize(), (angle * Math.PI) / 180);
    motion.setPosition(origin.clone().sub(origin.clone().applyMatrix4(motion)));
  }
  return { bodies, motion: motion.premultiply(new Matrix4().makeTranslation(along)).toArray() };
}
