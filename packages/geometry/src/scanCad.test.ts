import { describe, expect, it } from 'vitest';

import { finer, isDesigned } from './scanCad';
import { scanDeviation } from './scanDeviation';
import { facetsOf } from './scanEdit';
import { mainFaces } from './scanFace';
import { boxOnTable, drilledBlock, noisyLever } from './testShapes';

describe('a designed mesh as a template', () => {
  const block = drilledBlock([20, 20, 8], 6, 16);
  const fine = finer(block);

  it('is told from a scan', () => {
    expect(isDesigned(block)).toBe(true);
    // Also once it was brought to small triangles, kept and read again.
    expect(isDesigned(fine)).toBe(true);
    expect(isDesigned(noisyLever())).toBe(false);
    expect(isDesigned(boxOnTable())).toBe(false);
  });

  it('keeps its surface and leaves no gap when its triangles are made small', () => {
    const surface = (mesh: typeof block) => facetsOf(mesh).area.reduce((sum, value) => sum + value, 0);
    expect(surface(fine)).toBeCloseTo(surface(block), 1);
    const edges = new Map<string, number>();
    fine.index.forEach((a, i) => {
      const b = fine.index[i % 3 === 2 ? i - 2 : i + 1] ?? 0;
      const key = `${String(Math.min(a, b))} ${String(Math.max(a, b))}`;
      edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : -1));
    });
    expect([...edges.values()].every((sum) => sum === 0)).toBe(true);
  });

  it('gives its faces and is measured all over, which its few corners do not allow', () => {
    expect(mainFaces(block, facetsOf(block), 10).filter(({ surface }) => surface.kind === 'plane').length).toBeLessThan(6);
    const faces = mainFaces(fine, facetsOf(fine), 10);
    expect(faces.filter(({ surface }) => surface.kind === 'plane')).toHaveLength(6);
    const [hole] = faces.flatMap(({ surface, spread, hollow }) => (surface.kind === 'cylinder' && hollow ? [{ radius: surface.radius, spread }] : []));
    // The size at the corners of the flats, as scanTool.ts works it out for the assistant.
    expect((hole?.radius ?? 0) * 2 + (hole?.spread ?? 0) * 4.47).toBeCloseTo(12, 1);
    // A dent in the middle of the top, where the designed mesh has no corner.
    const solid = drilledBlock([20, 20, 8.4], 6, 16);
    expect(scanDeviation(fine, solid)?.worst.some(({ at, off }) => at[2] === 8 && off < -0.3)).toBe(true);
  });
});
