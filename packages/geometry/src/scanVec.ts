/** The little vector arithmetic the scan files share: tuples, since a million three.js vectors take longer. */
export type Vec3 = [number, number, number];

export const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: Vec3, b: Vec3): Vec3 => add(a, b, -1);
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm = (a: Vec3) => Math.sqrt(dot(a, a));
export const unit = (a: Vec3): Vec3 => {
  const length = norm(a) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
};
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const across = (axis: Vec3): [Vec3, Vec3] => {
  const first = unit(cross(axis, Math.abs(axis[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0]));
  return [first, cross(axis, first)];
};

/** Solves a small linear system by elimination; null where it has no single answer. */
export function solve(matrix: number[][], right: number[]): number[] | null {
  const n = right.length;
  const m = matrix.map((row, i) => [...row, right[i] ?? 0]);
  for (let column = 0; column < n; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < n; row += 1) if (Math.abs(m[row]?.[column] ?? 0) > Math.abs(m[pivot]?.[column] ?? 0)) pivot = row;
    const top = m[pivot];
    const swapped = m[column];
    if (!top || !swapped || Math.abs(top[column] ?? 0) < 1e-12) return null;
    m[pivot] = swapped;
    m[column] = top;
    for (let row = 0; row < n; row += 1) {
      const line = m[row];
      if (row === column || !line) continue;
      const factor = (line[column] ?? 0) / (top[column] ?? 1);
      for (let k = column; k <= n; k += 1) line[k] = (line[k] ?? 0) - factor * (top[k] ?? 0);
    }
  }
  return m.map((row, i) => (row[n] ?? 0) / (row[i] ?? 1));
}
