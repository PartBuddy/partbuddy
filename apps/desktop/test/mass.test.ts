import { describe, expect, it } from 'vitest';

import { summarizeComparison } from '../src/main/projects/versionCompare';
import { printCheckNote } from '../src/main/print/printCheckNote';
import { gramsOf, gramsText, shellVolume } from '../src/shared/mass';
import type { PrintCheckReport } from '../src/shared/contract';

const report: PrintCheckReport = { status: 'ready', findings: [], nozzle: 0.4, revision: 1, bodies: [{ name: 'Box', volume: 6000, shell: 2580, height: 10, layers: 50, surface: 2200, contact: 600, support: 0 }] };

describe('the printed mass as an estimated span', () => {
  it('is two wall lines and sparse infill, never more than the solid, at the lowest and highest density', () => {
    // 2200 mm² × 0.9 mm = 1980 mm³ of walls, 15 % of the other 4020.
    expect(shellVolume(6000, 2200, 0.4)).toBeCloseTo(2583);
    expect(shellVolume(100, 2200, 0.4)).toBe(100);
    expect(gramsOf(10_000, [1.17, 1.24])).toEqual([11.7, 12.4]);
    expect(gramsOf(-1000, [1.17, 1.24])).toEqual([-1.24, -1.17]);
    expect(gramsText([11.7, 12.4], 'en')).toBe('11–13');
    expect(gramsText([12.1, 12.4], 'en')).toBe('12–13');
    expect(gramsText([0.001, 0.0012], 'en', true)).toBe('0');
    expect(gramsText([3.02, 3.2], 'de')).toBe('3–3,2');
    expect(gramsText([10.2, 12.1], 'en', true)).toBe('+10 … +13');
  });

  it('goes into the note only with a density, as an estimate, never with minutes', () => {
    const note = printCheckNote({ ...report, density: [1.17, 1.24] });
    expect(note).toContain('as a shell (estimated 3–3.2 g printed)');
    expect(note).toContain('Say grams only as the span given with a body and call it an estimate; promise no minutes:');
    expect(printCheckNote(report)).toContain('Promise neither grams nor minutes:');
    expect(printCheckNote(report)).not.toContain(' g printed');
  });

  it('says how much a change since a version adds or saves', () => {
    const measure = (name: string, volume: number) => ({ name, volume_mm3: volume, area_mm2: 1_000_000 });
    // Walls take all of each body here, so the change of the shell is the change of the volume.
    const raw = { pairs: [{ body: 'Box', version: 'Box (2)', result: { difference: { volume_percent: 10 } } }], onlyInVersion: ['Old (2)'], onlyNow: ['New'], measured: { bodies: [measure('Box (2)', 10_000), measure('Box', 20_000), measure('Old (2)', 1000), measure('New', 2000)] } };
    const [box, old, added] = summarizeComparison(raw, { density: [1, 1.2], nozzle: 0.4 }).bodies;
    expect(box?.grams).toEqual([10, 12]);
    expect(old?.grams).toEqual([-1.2, -1]);
    expect(added?.grams).toEqual([2, 2.4]);
    expect(summarizeComparison(raw).bodies[0]?.grams).toBeNull();
    // A bought part weighs nothing that is printed, in the version or now.
    const [screwed, gone] = summarizeComparison({ ...raw, bought: ['Box', 'Old'] }, { density: [1, 1.2], nozzle: 0.4 }).bodies;
    expect([screwed?.grams, gone?.grams]).toEqual([null, null]);
  });
});
