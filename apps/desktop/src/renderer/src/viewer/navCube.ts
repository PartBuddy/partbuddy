/**
 * The geometry of the view cube, after Bentley's iTwin.js CubeNavigationAid (MIT,
 * github.com/iTwin/appui, ui/imodel-components-react/src/imodel-components-react/navigationaids/Cube.tsx):
 * each face is a flat element turned into place with a CSS matrix3d, and divided into 3 × 3 cells
 * for its corners, edges and centre. World Z is up and front is -Y, as in iTwin and in our view.
 * Pure functions, so tests run without a DOM.
 */

export type Vec3 = [number, number, number];
/** A 3 × 3 matrix, row-major. */
export type Mat3 = [number, number, number, number, number, number, number, number, number];
export type CubeFace = 'front' | 'back' | 'right' | 'left' | 'top' | 'bottom';

const at = (values: ArrayLike<number>, i: number): number => values[i] ?? 0;
const mul = (a: Mat3, b: Mat3): Mat3 =>
  [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => at(a, r * 3) * at(b, c) + at(a, r * 3 + 1) * at(b, 3 + c) + at(a, r * 3 + 2) * at(b, 6 + c))) as Mat3;

/** Where each face sits (reposition) and how its content is turned (reorient), from iTwin's Cube.tsx. */
export const FACES: Record<CubeFace, { position: Mat3; orient: Mat3 }> = {
  front: { position: [1, 0, 0, 0, 0, -1, 0, 1, 0], orient: [1, 0, 0, 0, -1, 0, 0, 0, 1] },
  back: { position: [1, 0, 0, 0, 0, 1, 0, -1, 0], orient: [-1, 0, 0, 0, 1, 0, 0, 0, 1] },
  right: { position: [0, 0, 1, 0, 1, 0, -1, 0, 0], orient: [0, 1, 0, 1, 0, 0, 0, 0, 1] },
  left: { position: [0, 0, -1, 0, 1, 0, 1, 0, 0], orient: [0, -1, 0, -1, 0, 0, 0, 0, 1] },
  top: { position: [1, 0, 0, 0, 1, 0, 0, 0, 1], orient: [1, 0, 0, 0, -1, 0, 0, 0, 1] },
  bottom: { position: [-1, 0, 0, 0, 1, 0, 0, 0, -1], orient: [-1, 0, 0, 0, 1, 0, 0, 0, 1] },
};
export const FACE_ORDER: CubeFace[] = ['front', 'back', 'right', 'left', 'top', 'bottom'];

/**
 * The CSS transform of one face for the view rotation `rotation` (world to view, rows are the
 * view's right, up and back axes in world coordinates) and half the face width in px.
 */
export function faceTransform(rotation: Mat3, face: CubeFace, half: number): string {
  const { position, orient } = FACES[face];
  const placed = mul(rotation, position);
  const v = [at(placed, 2) * half, at(placed, 5) * half, at(placed, 8) * half];
  const m = mul(placed, orient);
  const list = [at(m, 0), -at(m, 3), at(m, 6), 0, at(m, 1), -at(m, 4), at(m, 7), 0, at(m, 2), -at(m, 5), at(m, 8), 0, at(v, 0), -at(v, 1), at(v, 2) - half, 1];
  return `matrix3d(${list.map((value) => (Math.abs(value) < 1e-9 ? 0 : Number(value.toFixed(6)))).join(',')})`;
}

/**
 * The direction to look from for a cell of a face: `column` -1 (left) to 1 (right) and `row` -1
 * (top) to 1 (bottom) as the face is seen from outside; the centre is the face itself, an edge cell
 * the view between two faces, a corner cell the view between three.
 */
export function cellDirection(face: CubeFace, column: -1 | 0 | 1, row: -1 | 0 | 1): Vec3 {
  const { position, orient } = FACES[face];
  const m = mul(position, orient);
  const local: Vec3 = [column, row, 1];
  const world: Vec3 = [0, 1, 2].map((r) => at(m, r * 3) * local[0] + at(m, r * 3 + 1) * local[1] + at(m, r * 3 + 2) * local[2]) as Vec3;
  return world.map((value) => Math.round(value)) as Vec3;
}

/** The view rotation from a camera's world matrix (columns are its right, up and back axes). */
export function viewRotation(world: ArrayLike<number>): Mat3 {
  // Rows of the world-to-view rotation are the camera's axes: the transpose of the world matrix's rotation.
  return [0, 1, 2, 4, 5, 6, 8, 9, 10].map((i) => at(world, i)) as Mat3;
}

/** Whether the view looks straight at a face: only then the cube offers its neighbours and the quarter turns (Fusion 360). */
export function faceOn(rotation: Mat3): boolean {
  return Math.max(Math.abs(at(rotation, 6)), Math.abs(at(rotation, 7)), Math.abs(at(rotation, 8))) > 0.9999;
}

/** The face beside the one looked at on the screen's `side`: the world axis nearest the view's up or right. */
export function neighbour(rotation: Mat3, side: 'up' | 'down' | 'left' | 'right'): Vec3 {
  const row = side === 'up' || side === 'down' ? 3 : 0;
  const sign = side === 'down' || side === 'left' ? -1 : 1;
  const axis = [0, 1, 2].map((i) => sign * at(rotation, row + i));
  const big = axis.reduce((best, value, i) => (Math.abs(value) > Math.abs(at(axis, best)) ? i : best), 0);
  return [0, 1, 2].map((i) => (i === big ? Math.sign(at(axis, i)) : 0)) as Vec3;
}

/** Whether a face looks towards the viewer for the view rotation `rotation`: only those take the keyboard focus. */
export function faceFacing(rotation: Mat3, face: CubeFace): boolean {
  // The face's outward normal is the third column of its placement; turned into the view, +Z points at the viewer.
  return at(mul(rotation, FACES[face].position), 8) > 1e-3;
}

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const length = Math.hypot(...a);
  return a.map((value) => value / length) as Vec3;
};
const turn = (rotation: Mat3, a: Vec3): Vec3 => [0, 1, 2].map((r) => at(rotation, r * 3) * a[0] + at(rotation, r * 3 + 1) * a[1] + at(rotation, r * 3 + 2) * a[2]) as Vec3;

/** A flat piece of the drawn cube in world axes: its centre, its outward normal, its own "right", and its size in px. */
export interface CubePart {
  /** The view it stands for, as {@link cellDirection}. */
  direction: Vec3;
  centre: Vec3;
  normal: Vec3;
  right: Vec3;
  width: number;
  height: number;
}

/** The CSS transform that lays an element, centred in the cube, on a part; `push` moves the cube back, as {@link faceTransform} does. */
export function partTransform(rotation: Mat3, { centre, normal, right }: Pick<CubePart, 'centre' | 'normal' | 'right'>, push: number): string {
  const [x, y, z, p] = [turn(rotation, right), turn(rotation, cross(right, normal)), turn(rotation, normal), turn(rotation, centre)];
  const list = [x[0], -x[1], x[2], 0, y[0], -y[1], y[2], 0, z[0], -z[1], z[2], 0, p[0], -p[1], p[2] - push, 1];
  return `matrix3d(${list.map((value) => (Math.abs(value) < 1e-9 ? 0 : Number(value.toFixed(6)))).join(',')})`;
}

/** The bevels of a cube `size` px wide: the twelve edges and eight corners, cut `chamfer` px deep. */
export function bevels(size: number, chamfer: number): CubePart[] {
  const half = size / 2;
  const parts: CubePart[] = [];
  for (const x of [-1, 0, 1]) {
    for (const y of [-1, 0, 1]) {
      for (const z of [-1, 0, 1]) {
        const direction: Vec3 = [x, y, z];
        const sides = direction.filter((value) => value !== 0).length;
        const normal = sides > 0 ? unit(direction) : direction;
        if (sides === 2) {
          const right = direction.map((value) => (value === 0 ? 1 : 0)) as Vec3;
          parts.push({ direction, normal, right, centre: direction.map((value) => value * (half - chamfer / 2)) as Vec3, width: size - 2 * chamfer, height: chamfer * Math.SQRT2 });
        } else if (sides === 3) {
          const up = unit([-x, -y, 2 * z]);
          const [width, height] = [chamfer * Math.SQRT2, chamfer * Math.SQRT2 * (Math.sqrt(3) / 2)];
          // The element's middle lies a sixth of its height above the triangle's centre of gravity.
          const centre = direction.map((value, i) => value * (half - (2 * chamfer) / 3) + (at(up, i) * height) / 6) as Vec3;
          parts.push({ direction, normal, right: cross(up, normal), centre, width, height });
        }
      }
    }
  }
  return parts;
}
