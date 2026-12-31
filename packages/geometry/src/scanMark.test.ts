import { expect, it } from 'vitest';

import type { ScanMesh } from './scan';
import { facetsOf, likelyTable, tableAndRests } from './scanEdit';
import { allBut, keptPiece, markedWith } from './scanMark';

it('adds to what is marked and takes off it', () => {
  const [some, more] = [Uint32Array.of(1, 4), Uint32Array.of(4, 0)];
  expect([...markedWith(6, null, some, 'add')]).toEqual([1, 4]);
  expect([...markedWith(6, some, more, 'add')]).toEqual([0, 1, 4]);
  expect([...markedWith(6, some, more, 'off')]).toEqual([1]);
  expect(markedWith(6, some, some, 'off')).toHaveLength(0);
});

/** A block 40 mm wide and 30 high on a larger table of 120 mm, hanging together with it by its walls or lying apart, and the triangles of each. */
function onTable(touching: boolean): { mesh: ScanMesh; block: number[]; table: number[] } {
  const height = (i: number, j: number) => (Math.abs(i - 30) <= 10 && Math.abs(j - 30) <= 10 ? 30 : 0);
  const positions = Array.from({ length: 61 * 61 }, (_, v) => [(v % 61) * 2 - 60, Math.floor(v / 61) * 2 - 60, height(v % 61, Math.floor(v / 61))]).flat();
  const [index, block, table]: [number[], number[], number[]] = [[], [], []];
  for (let j = 0; j < 60; j += 1)
    for (let i = 0; i < 60; i += 1) {
      const a = j * 61 + i;
      for (const corners of [[a, a + 1, a + 62], [a, a + 62, a + 61]]) {
        const heights = corners.map((v) => positions[v * 3 + 2]);
        const flat = heights.every((z) => z === heights[0]);
        if (!flat && !touching) continue;
        (flat && heights[0] === 0 ? table : block).push(index.length / 3);
        index.push(...corners);
      }
    }
  return { mesh: { positions: Float32Array.from(positions), index: Uint32Array.from(index), colors: null }, block, table };
}

it('leaves a cap that floats over the part with it, and takes a crumb and a piece farther off', () => {
  const { mesh, block, table } = onTable(true);
  const [positions, index] = [Array.from(mesh.positions), Array.from(mesh.index)];
  /** A flat square of 2 × 2 mm cells. */
  const square = (x: number, y: number, z: number, cells: number) => {
    const first = index.length / 3;
    for (let j = 0; j < cells; j += 1)
      for (let i = 0; i < cells; i += 1) {
        const v = positions.length / 3;
        // A triangle without area ties each cell to the first.
        positions.push(...[[0, 0], [2, 0], [2, 2], [0, 2]].flatMap(([a = 0, b = 0]) => [x + i * 2 + a, y + j * 2 + b, z]));
        index.push(v, v + 1, v + 2, v, v + 2, v + 3);
        if (i + j > 0) index.push(v, v, first === index.length / 3 ? v : (index[first * 3] ?? v));
      }
    return Array.from({ length: index.length / 3 - first }, (_, i) => first + i);
  };
  const cap = square(-6, -6, 34, 6);
  const crumb = square(0, 0, 40, 1);
  const off = square(40, 40, 20, 6);
  const scan = { positions: Float32Array.from(positions), index: Uint32Array.from(index), colors: null };
  const facets = facetsOf(scan);
  for (const taken of [allBut(scan, facets, [0, -20, 30], likelyTable(scan, facets)?.triangles ?? null), tableAndRests(scan, facets, 170) ?? new Uint32Array()]) {
    const gone = new Set(taken);
    expect([...block, ...cap].filter((t) => gone.has(t))).toEqual([]);
    expect([...crumb, ...off].every((t) => gone.has(t))).toBe(true);
    expect(table.filter((t) => gone.has(t)).length).toBeGreaterThan(table.length * 0.95);
  }
});

it.each([true, false])('marks all but the part clicked, though the table is larger (touching: %s)', (touching) => {
  const { mesh, block, table } = onTable(touching);
  const facets = facetsOf(mesh);
  const found = likelyTable(mesh, facets)?.triangles ?? null;
  const others = new Set(allBut(mesh, facets, [0, 0, 30], found));
  expect(block.filter((t) => others.has(t))).toEqual([]);
  // Where they touch, a seam one triangle wide stays with the block: 84 squares go round it.
  expect(table.filter((t) => !others.has(t)).length).toBeLessThanOrEqual(touching ? 2 * 92 : 0);
  const all = Uint32Array.from(others).sort();
  // Clicked once more it is not marked; the table clicked then stays too.
  expect(keptPiece(mesh.index.length / 3, all, all)).toBeNull();
  if (!touching) expect(keptPiece(mesh.index.length / 3, all, allBut(mesh, facets, [50, 50, 0], found))).toHaveLength(0);
  // Clicked itself, the wide plate is the part.
  expect([...allBut(mesh, facets, [50, 50, 0], found)]).toEqual(touching ? [] : block);
});
