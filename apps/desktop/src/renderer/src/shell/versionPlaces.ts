import type { FindingBox } from '@partbuddy/geometry';
import { Box3, Vector3 } from 'three';

import type { VersionComparison } from '../../../shared/contract';
import type { BodyModel } from '../state/store';

type Change = VersionComparison['bodies'][number];

/** A changed place reaches at least this far around its middle (mm). */
const MIN_REACH_MM = 2;

/**
 * What "Show" lights up for a body changed since a version (W6, SH-143), with the faces a step changed as model
 * (`stepHighlight`): the faces around each place the comparison found, as far as a cube of the place's volume reaches,
 * split by the side of their nearest place (material added or taken away, W6b), and the box to frame. A body that is
 * new or moved, or a change without places, shows whole as added.
 */
export function changedPlaces(change: Change, body: Pick<BodyModel, 'model'>): { added: string[]; removed: string[]; box: FindingBox } | null {
  const { model } = body;
  const position = model.geometry.getAttribute('position');
  const places = change.status === 'changed' ? change.regions.flatMap((region) => (region.center ? [{ at: new Vector3(...region.center), reach: Math.max(MIN_REACH_MM, Math.cbrt(region.volume ?? 0)), side: region.side }] : [])) : [];
  const collect = (near: typeof places) => {
    const added = new Set<number>();
    const removed = new Set<number>();
    const box = new Box3();
    const point = new Vector3();
    for (let v = 0; v < model.vertexFaces.length; v += 1) {
      point.fromBufferAttribute(position, v);
      let side: 'added' | 'removed' = 'added';
      if (near.length > 0) {
        let best = Infinity;
        for (const place of near) {
          const distance = point.distanceTo(place.at);
          if (distance <= place.reach && distance < best) [best, side] = [distance, place.side];
        }
        if (best === Infinity) continue;
      }
      (side === 'removed' ? removed : added).add(model.vertexFaces[v] ?? -1);
      box.expandByPoint(point);
    }
    // A face near both sides shows as added, the change colour of a step.
    for (const face of added) removed.delete(face);
    return { added, removed, box };
  };
  let found = collect(places);
  // A place in the middle of a removed piece may lie farther from every face than its reach: then the body shows whole.
  if (found.added.size + found.removed.size === 0 && places.length > 0) found = collect([]);
  if (found.added.size + found.removed.size === 0) return null;
  const names = (faces: Set<number>) => model.table.faces.filter((face) => faces.has(face.index)).map((face) => face.name);
  return { added: names(found.added), removed: names(found.removed), box: { min: found.box.min.toArray(), max: found.box.max.toArray() } };
}
