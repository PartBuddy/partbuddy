import type { BodyModel, Pick } from '../state/store';
import type { Vec3 } from './selectionBar';

/** Material left round the picked faces of a fit test, in mm (own choice: walls and first layers print as in the whole part). */
const RIM = 5;

/** What a fit test cuts out of each picked body: the box round its picked faces, with a rim. A box of its own per body, so a hole and its peg stay small together. */
export function fitBoxes(bodies: readonly BodyModel[], picks: readonly Pick[]): { body: string; min: Vec3; max: Vec3 }[] {
  return [...new Set(picks.map((pick) => pick.body))].flatMap((index) => {
    const body = bodies[index];
    if (!body) return [];
    const picked = new Set(picks.flatMap((pick) => (pick.kind === 'face' && pick.body === index ? [pick.face] : [])));
    const positions = body.model.geometry.getAttribute('position').array;
    const min: Vec3 = [Infinity, Infinity, Infinity];
    const max: Vec3 = [-Infinity, -Infinity, -Infinity];
    body.model.vertexFaces.forEach((face, vertex) => {
      if (!picked.has(face)) return;
      for (const axis of [0, 1, 2] as const) {
        const at = positions[vertex * 3 + axis] ?? 0;
        min[axis] = Math.min(min[axis], at - RIM);
        max[axis] = Math.max(max[axis], at + RIM);
      }
    });
    return min[0] === Infinity ? [] : [{ body: body.name, min, max }];
  });
}
