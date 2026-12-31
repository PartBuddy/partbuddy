import type { Joint } from './contract';

/**
 * The print pose: the ready-to-print check, the plate and the files for printing (3MF, STL, slicer) take the parts as
 * designed, each joint at rest, wherever its slider stands. A box closed to look at it prints as open as it was built.
 */

/** Joints whose every value runs along or about the axis the mirror gives: only those can the view take back as SolidCraft does. */
const ALONG_AXIS = new Set(['revolute', 'slider', 'cylindrical']);

/** Whether the joint is taken to rest for the print; any other is checked and exported where it stands, and the check says so. */
export const restsInPrint = (joint: Joint): boolean => ALONG_AXIS.has(joint.type) && joint.axis !== undefined && joint.origin !== undefined && joint.bodies !== undefined;

/** The value a joint has in the print: 0, as designed, or the limit nearest to it, as `joint.drive` holds it. */
export function printValue(joint: Joint, value: Joint['values'][number]): number {
  if (!restsInPrint(joint)) return value.value;
  const [low, high] = value.limits ?? [null, null];
  return Math.min(high ?? Infinity, Math.max(low ?? -Infinity, 0));
}

/** The joint values to drive for the print pose; one that follows a motion link moves with its driver. */
export function restMoves(joints: readonly Joint[]): { joint: number; index: number; value: number }[] {
  return joints.flatMap((joint) =>
    joint.values.flatMap((entry, index) => {
      const value = printValue(joint, entry);
      return entry.follows || Math.abs(entry.value - value) <= 1e-3 ? [] : [{ joint: joint.id, index, value }];
    }),
  );
}
