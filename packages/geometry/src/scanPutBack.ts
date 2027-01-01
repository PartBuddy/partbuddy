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

/** The box round each piece put back, largest first. */
export function putBackBoxes(mesh: ScanMesh): PutBackBox[] {
  const part = putBackOf(mesh);
  if (!part) return [];
  const { positions, index } = part;
  const parent = new Map<number, number>();
  const root = (v: number): number => {
    let at = v;
    for (let up = parent.get(at) ?? at; up !== at; up = parent.get(at) ?? at) {
      parent.set(at, parent.get(up) ?? up);
      at = up;
    }
    return at;
  };
  for (let i = 0; i < index.length; i += 3) for (const k of [1, 2]) parent.set(root(index[i + k] ?? 0), root(index[i] ?? 0));
  const boxes = new Map<number, PutBackBox>();
  for (const v of index) {
    const box = boxes.get(root(v)) ?? { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    for (const axis of [0, 1, 2] as const) {
      const value = positions[v * 3 + axis] ?? 0;
      box.min[axis] = Math.min(box.min[axis], value);
      box.max[axis] = Math.max(box.max[axis], value);
    }
    boxes.set(root(v), box);
  }
  const size = ({ min, max }: PutBackBox) => Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  // Crumbs left along the break belong to the piece beside them.
  return [...boxes.values()].filter((box) => size(box) > 1).sort((a, b) => size(b) - size(a));
}
