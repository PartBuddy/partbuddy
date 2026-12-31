import { Box3, Vector3 } from 'three';
import type { MeshBVH } from 'three-mesh-bvh';

import { printDowns, within, type PrintCheckBody } from './printCheck';

type Vec3 = [number, number, number];

/** A pocket PartBuddy built for a bought part (a nut, a heat-set insert, a magnet), as the app wrote it down (its intent.json). */
export interface InsertPocket {
  /** The block or mechanism that built it. */
  kind: string;
  body: string;
  sizes: Record<string, number | string>;
  /** The middle of its opening, mm; the app carries it along when the faces move. */
  top: Vec3;
  /** Out of the opening. */
  axis: Vec3;
  /** Its faces by their tags, "F4:bore". */
  faces: string[];
}

/**
 * A pocket as its body prints: `open` when nothing lies over its opening (the part goes in after the print), `covered`
 * when the print closes it and it opens upwards (`height`: its rim over the bed, mm), `enclosed` when the print closes
 * it some other way.
 */
export interface PrintedPocket {
  kind: string;
  body: string;
  sizes: Record<string, number | string>;
  lies: 'open' | 'covered' | 'enclosed';
  height?: number;
}

/** How far (mm) over the rim material counts as a cover: under any layer. */
const OVER = 0.05;
/** Within 5° of the build direction a pocket opens upwards. */
const UPWARDS = Math.cos((5 * Math.PI) / 180);
/** How far (mm) outside the box round its faces a feature's place may lie: it is built on a face. */
const PLACE_SLACK = 1;
/** The tag of a face name, as the app's `faceTag` (shared/intent.ts) cuts it. */
const tagOf = (name: string) => name.split(':').slice(0, 2).join(':');

/** The box round the faces of a body that carry one of the tags; null when it has none. */
export function taggedBox(body: PrintCheckBody, tags: readonly string[]): Box3 | null {
  const wanted = new Set(tags);
  const own = new Set<number>();
  body.model.table.faces.forEach((face, f) => {
    if (wanted.has(tagOf(face.name))) own.add(f);
  });
  const index = body.model.geometry.index?.array;
  if (own.size === 0 || !index) return null;
  const positions = body.model.geometry.getAttribute('position').array;
  const box = new Box3();
  const corner = new Vector3();
  for (let t = 0; t < index.length / 3; t += 1) {
    if (!own.has(body.model.triangleFaces[t] ?? -1)) continue;
    for (let k = 0; k < 3; k += 1) box.expandByPoint(corner.fromArray(positions, (index[t * 3 + k] ?? 0) * 3));
  }
  return box.isEmpty() ? null : box;
}

/**
 * How each pocket prints, for the list of parts to put in. A pocket is closed when material of its own piece (its body,
 * or a body printed in one piece with it) lies just over the middle of its opening. A pocket whose place no longer lies
 * at its faces (it moved and changed its size in one step) is left out: no line rather than a wrong layer.
 * shortcut: a cover that leaves the middle of the opening free (a ring, a slot) reads as open, and a pocket moved less
 * than its own size while it changed passes with its old place; take the opening's outline from the pocket's faces if such covers come up.
 */
export function pocketsAsPrinted(pockets: readonly InsertPocket[], bodies: readonly PrintCheckBody[]): PrintedPocket[] {
  const downs = printDowns(bodies);
  return pockets.flatMap((pocket): PrintedPocket[] => {
    const b = bodies.findIndex((body) => body.name === pocket.body);
    const body = bodies[b];
    if (!body || body.model.openEdges > 0) return [];
    const top = new Vector3(...pocket.top);
    if (!taggedBox(body, pocket.faces)?.expandByScalar(PLACE_SLACK).containsPoint(top)) return [];
    const { kind, sizes } = pocket;
    const piece = bodies.filter((other) => other === body || (body.group !== undefined && other.group === body.group));
    const axis = new Vector3(...pocket.axis).normalize();
    const over = top.clone().addScaledVector(axis, OVER);
    const closed = piece.some((other) => {
      const bvh = other.model.geometry.boundsTree as unknown as MeshBVH | undefined;
      return !!bvh && within(over, bvh);
    });
    if (!closed) return [{ kind, body: body.name, sizes, lies: 'open' as const }];
    const down = downs[b] ?? new Vector3(0, 0, -1);
    if (-axis.dot(down) < UPWARDS) return [{ kind, body: body.name, sizes, lies: 'enclosed' as const }];
    // The bed lies under the lowest point of the piece.
    let bed = -Infinity;
    const corner = new Vector3();
    for (const other of piece) {
      const positions = other.model.geometry.getAttribute('position').array;
      for (let v = 0; v < positions.length; v += 3) bed = Math.max(bed, corner.fromArray(positions, v).dot(down));
    }
    return [{ kind, body: body.name, sizes, lies: 'covered' as const, height: Math.round((bed - top.dot(down)) * 1000) / 1000 }];
  });
}
