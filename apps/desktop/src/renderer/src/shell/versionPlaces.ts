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
 * and the box to frame. A body that is new or moved, or a change without places, shows whole.
 */
export function changedPlaces(change: Change, body: Pick<BodyModel, 'model'>): { faces: string[]; box: FindingBox } | null {
  const { model } = body;
  const position = model.geometry.getAttribute('position');
  const places = change.status === 'changed' ? change.regions.flatMap((region) => (region.center ? [{ at: new Vector3(...region.center), reach: Math.max(MIN_REACH_MM, Math.cbrt(region.volume ?? 0)) }] : [])) : [];
  const collect = (near: typeof places) => {
    const hit = new Set<number>();
    const box = new Box3();
    const point = new Vector3();
    for (let v = 0; v < model.vertexFaces.length; v += 1) {
      point.fromBufferAttribute(position, v);
      if (near.length > 0 && !near.some((place) => point.distanceTo(place.at) <= place.reach)) continue;
      hit.add(model.vertexFaces[v] ?? -1);
      box.expandByPoint(point);
    }
    return { hit, box };
  };
  let found = collect(places);
  // A place in the middle of a removed piece may lie farther from every face than its reach: then the body shows whole.
  if (found.hit.size === 0 && places.length > 0) found = collect([]);
  if (found.hit.size === 0) return null;
  const faces = model.table.faces.filter((face) => found.hit.has(face.index)).map((face) => face.name);
  return { faces, box: { min: found.box.min.toArray(), max: found.box.max.toArray() } };
}
