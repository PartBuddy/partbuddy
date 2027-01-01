import type { ScanMesh } from './scan';
import type { Vec3 } from './scanVec';

// Apart from scanRestore.ts: the window reads this colour, and meshoptimizer's WebAssembly may only load in the worker.
/** Linear RGB of what was put back, so it never passes for scanned: about half as light as the grey of a scan or less, so it is told apart without seeing red and green, yet still green in the shade. */
export const RESTORED: Vec3 = [0.005, 0.17, 0.01];
/** The lighter green up to 0.3.19: projects kept with it still hold what was put back. */
const RESTORED_BEFORE: Vec3 = [0.05, 0.45, 0.15];
/** Written to the project's PLY and read again, a colour moves by up to half a 255th. */
const MOVED = 0.003;

/** Whether a triangle was put back: a photographed one hardly has that very colour at all three corners. */
export function isPutBack({ index, colors }: Pick<ScanMesh, 'index' | 'colors'>, t: number): boolean {
  return colors !== null && [RESTORED, RESTORED_BEFORE].some((green) => [0, 1, 2].every((k) => green.every((value, i) => Math.abs((colors[(index[t * 3 + k] ?? 0) * 3 + i] ?? 0) - value) < MOVED)));
}

/** Only what was put back of a scan, null where nothing was. */
export function putBackOf(mesh: ScanMesh): ScanMesh | null {
  if (!mesh.colors) return null;
  const index: number[] = [];
  for (let t = 0; t < mesh.index.length / 3; t += 1) if (isPutBack(mesh, t)) index.push(...mesh.index.subarray(t * 3, t * 3 + 3));
  return index.length > 0 ? { ...mesh, index: Uint32Array.from(index) } : null;
}

export interface PutBackBox {
  min: Vec3;
  max: Vec3;
}

/** So far (linear, in any channel) the colour round a place has to be from what was put back: in a green part's photo a corner may have that very colour by chance. */
const APART = 0.1;

/**
 * The box round each place put back, largest first: as many as holes were filled, the smallest too, of which only a corner or
 * two in the middle has the colour. Crumbs left along a break touch nothing scanned and belong to the piece beside them.
 */
export function putBackBoxes({ positions, index, colors }: ScanMesh): PutBackBox[] {
  if (!colors) return [];
  const from = ([r, g, b]: Vec3, v: number) => Math.max(Math.abs((colors[v * 3] ?? 0) - r), Math.abs((colors[v * 3 + 1] ?? 0) - g), Math.abs((colors[v * 3 + 2] ?? 0) - b));
  const off = (v: number) => Math.min(from(RESTORED, v), from(RESTORED_BEFORE, v));
  const green = new Uint8Array(positions.length / 3);
  for (let v = 0; v < green.length; v += 1) if (off(v) < MOVED) green[v] = 1;
  const parent = new Map<number, number>();
  const root = (v: number): number => {
    let at = v;
    for (let up = parent.get(at) ?? at; up !== at; up = parent.get(at) ?? at) {
      parent.set(at, parent.get(up) ?? up);
      at = up;
    }
    return at;
  };
  const touched: number[] = [];
  for (let t = 0; t < index.length; t += 3) {
    if (!green[index[t] ?? 0] && !green[index[t + 1] ?? 0] && !green[index[t + 2] ?? 0]) continue;
    touched.push(t);
    const own = [0, 1, 2].map((k) => index[t + k] ?? 0).filter((v) => green[v]);
    for (const v of own.slice(1)) parent.set(root(v), root(own[0] ?? v));
  }
  const places = new Map<number, PutBackBox & { whole: boolean; beside: boolean; like: boolean }>();
  for (const t of touched) {
    const corners = [0, 1, 2].map((k) => index[t + k] ?? 0);
    const scanned = corners.filter((v) => !green[v]);
    const key = root(corners.find((v) => green[v]) ?? 0);
    const place = places.get(key) ?? { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], whole: false, beside: false, like: false };
    place.whole ||= scanned.length === 0;
    place.beside ||= scanned.length > 0;
    place.like ||= scanned.some((v) => off(v) < APART);
    for (const v of corners)
      for (const axis of [0, 1, 2] as const) {
        const value = positions[v * 3 + axis] ?? 0;
        place.min[axis] = Math.min(place.min[axis], value);
        place.max[axis] = Math.max(place.max[axis], value);
      }
    places.set(key, place);
  }
  const size = ({ min, max }: PutBackBox) => Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  return [...places.values()]
    .filter((place) => (place.beside ? place.whole || !place.like : size(place) > 1))
    .sort((a, b) => size(b) - size(a))
    .map(({ min, max }) => ({ min, max }));
}
