import type { PrintFinding } from '@partbuddy/geometry';
import { Vector3 } from 'three';

import { placeOf } from '../print/findingPlaces';
import type { BodyModel } from '../state/store';

/** Marks sit this far in front of the face, so they do not sink into it (as the note pins). */
const LIFT_MM = 0.4;

/**
 * Where a finding's mark hangs (W6): on the corner of its faces nearest to their middle, a little in front of the face,
 * so the mark sits on the place and not in the air of a ring's middle; the middle of its box when it names no faces
 * (overlaps, tight gaps). Null when its bodies are not on screen.
 */
export function markPoint(finding: PrintFinding, bodies: readonly Pick<BodyModel, 'name' | 'model'>[]): [number, number, number] | null {
  const located = placeOf(finding);
  if (!located) return null;
  const corners: { at: Vector3; normal: Vector3 }[] = [];
  for (const place of located.places) {
    const model = bodies.find((body) => body.name === place.body)?.model;
    if (!model || place.faces.length === 0) continue;
    const names = new Set(place.faces);
    const faces = new Set(model.table.faces.filter((face) => names.has(face.name)).map((face) => face.index));
    const position = model.geometry.getAttribute('position');
    const normal = model.geometry.getAttribute('normal');
    model.vertexFaces.forEach((face, v) => {
      if (faces.has(face)) corners.push({ at: new Vector3().fromBufferAttribute(position, v), normal: new Vector3().fromBufferAttribute(normal, v) });
    });
  }
  if (corners.length === 0) {
    if (located.places.length > 0 || !located.box) return null;
    const { min, max } = located.box;
    return [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  }
  const middle = corners.reduce((sum, corner) => sum.add(corner.at), new Vector3()).divideScalar(corners.length);
  const near = corners.reduce((best, corner) => (corner.at.distanceToSquared(middle) < best.at.distanceToSquared(middle) ? corner : best));
  return near.at.addScaledVector(near.normal, LIFT_MM).toArray();
}
