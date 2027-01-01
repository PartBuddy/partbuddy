import { Matrix4, Vector3 } from 'three';

import type { FaceInfo } from './faceTable';
import { random } from './scanSurface';
import type { Vec3 } from './scanVec';

/** What is kept of a face to find the body it belongs to again, wherever it was moved. */
export interface FaceMark {
  name: string;
  area: number;
  centroid: Vec3;
  normal?: Vec3 | undefined;
}

/** More faces make the answer no surer. */
const MOST = 100;

/**
 * Marks the faces of a body, those within `round` before the others and large before small. Half the room is for the others:
 * a pocket cut from a scan has hundreds of faces, and once it is taken back only the others tell where the body lies.
 */
export function faceMarks(faces: readonly FaceInfo[], round: { min: ArrayLike<number>; max: ArrayLike<number> }): FaceMark[] {
  const inside = ({ centroid }: FaceInfo) => centroid.every((value, axis) => value > (round.min[axis] ?? 0) - 1 && value < (round.max[axis] ?? 0) + 1);
  const large = [...faces].sort((a, b) => b.area - a.area);
  const others = large.filter((face) => !inside(face));
  return [...large.filter(inside).slice(0, Math.max(MOST / 2, MOST - others.length)), ...others]
    .slice(0, MOST)
    .map(({ name, area, centroid, planeNormal }) => ({ name, area, centroid, ...(planeNormal ? { normal: planeNormal } : {}) }));
}

/** How far (mm) a face may lie from where the motion puts it, and how far out its normal is compared. */
const NEAR = 0.02;
const ARM = 10;
const TRIES = 300;

type Pair = [from: Vector3, to: Vector3];

/** The frame through three points; null when they are close to a line. */
function frame(a: Vector3, b: Vector3, c: Vector3): Matrix4 | null {
  const x = b.clone().sub(a);
  const z = x.clone().cross(c.clone().sub(a));
  if (z.length() < 0.1 * x.length() || z.length() < 1) return null;
  x.normalize();
  z.normalize();
  return new Matrix4().makeBasis(x, z.clone().cross(x), z).setPosition(a);
}

/**
 * How the marked faces were moved, and how many of them say so: turning and moving keeps a face's name and area, so each
 * that still has both is a pair, and the motion most of them share is the body's. A face of another size was changed and says
 * nothing. Staying put wins a tie. Null where too few are left to tell.
 */
export function faceMotion(marks: readonly FaceMark[], faces: readonly FaceInfo[]): { motion: Matrix4; agree: number } | null {
  const named = new Map<string, FaceInfo | null>();
  // A name that is there twice names neither.
  for (const face of faces) named.set(face.name, named.has(face.name) ? null : face);
  const pairs = marks.flatMap((mark): Pair[][] => {
    const face = named.get(mark.name);
    if (!face || Math.abs(face.area - mark.area) > 0.001 * mark.area) return [];
    const [from, to] = [new Vector3(...mark.centroid), new Vector3(...face.centroid)];
    if (!mark.normal || !face.planeNormal) return [[[from, to]]];
    return [[[from, to], [from.clone().addScaledVector(new Vector3(...mark.normal), ARM), to.clone().addScaledVector(new Vector3(...face.planeNormal), ARM)]]];
  });
  const agreeing = (motion: Matrix4) => pairs.filter((points) => points.every(([from, to]) => from.clone().applyMatrix4(motion).distanceTo(to) < NEAR)).length;
  let best = { motion: new Matrix4(), agree: agreeing(new Matrix4()) };
  const points = pairs.flat();
  const next = random(7);
  const pick = () => points[Math.floor(next() * points.length)];
  for (let i = 0; i < TRIES && best.agree < pairs.length; i += 1) {
    const [a, b, c] = [pick(), pick(), pick()];
    if (!a || !b || !c) break;
    const [from, to] = [frame(a[0], b[0], c[0]), frame(a[1], b[1], c[1])];
    if (!from || !to) continue;
    const motion = to.multiply(from.invert());
    const agree = agreeing(motion);
    if (agree > best.agree) best = { motion, agree };
  }
  return best.agree > 0 ? best : null;
}
