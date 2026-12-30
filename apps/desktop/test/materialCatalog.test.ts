import { describe, expect, it } from 'vitest';

import { materialProfileSchema } from '../src/shared/contract';
import { heatOf, MATERIAL_CATALOG, profileOf } from '../src/shared/materialCatalog';
import { LARGEST_HOLE, PRINT_UNDERSIZE } from '../src/shared/tolerances';

describe('the material catalog', () => {
  it.each(MATERIAL_CATALOG.map((entry) => [entry.name, entry] as const))('%s is a valid material profile', (_name, entry) => {
    // shrink is what holeShrink is made of, not a field of the profile.
    const { source, checked, note, shrink, sheets, ...profile } = entry;
    // No density or heat figure without the data sheet it was read in.
    if (profile.density || profile.hdt) expect(sheets.sources.length).toBeGreaterThan(0);
    for (const url of sheets.sources) expect(new URL(url).protocol).toBe('https:');
    expect(sheets.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const [low, high] of [profile.density, profile.hdt].filter((span) => span !== undefined)) expect(low).toBeLessThanOrEqual(high);
    expect(shrink).toBeGreaterThanOrEqual(0);
    expect(materialProfileSchema.safeParse({ id: 'catalog', ...profile }).success).toBe(true);
    expect(new URL(source).protocol).toBe('https:');
    expect(checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(note.trim()).not.toBe('');
  });

  it('makes every hole allowance of the printing share and the shrinkage on the largest measured hole (audit T23, T55, MG-27)', () => {
    for (const entry of MATERIAL_CATALOG) {
      const exact = PRINT_UNDERSIZE + (entry.shrink / 100) * LARGEST_HOLE;
      // On 0.05 mm, so never more than half a step off the formula.
      expect(Math.abs(entry.holeShrink - exact)).toBeLessThanOrEqual(0.025 + 1e-9);
      expect(Math.round(entry.holeShrink * 20) / 20).toBe(entry.holeShrink);
    }
    const hole = (name: string) => MATERIAL_CATALOG.find((entry) => entry.name === name)?.holeShrink;
    // Changed by the sources read on 2026-11-13 (audit MG-28; the Raise3D data sheets speak of annealing, not cooling).
    expect([hole('PA (Nylon)'), hole('PA-CF'), hole('PA12-CF'), hole('PET-CF'), hole('PLA-CF'), hole('PETG-CF')]).toEqual([0.25, 0.2, 0.2, 0.15, 0.15, 0.15]);
    // Unchanged where the sources hold the old value.
    expect([hole('PLA'), hole('PETG'), hole('ABS'), hole('ABS-GF'), hole('ASA'), hole('PC'), hole('HIPS'), hole('TPU 95A'), hole('PP')]).toEqual([0.15, 0.15, 0.25, 0.15, 0.15, 0.2, 0.15, 0.1, 0.3]);
    // Fibre types never shrink more than their base (BC-20 review S3).
    for (const [fibre, base] of [['PLA-CF', 'PLA'], ['PETG-CF', 'PETG'], ['ABS-GF', 'ABS'], ['PA-CF', 'PA (Nylon)'], ['PA12-CF', 'PA (Nylon)']] as const) expect(hole(fibre)).toBeLessThanOrEqual(hole(base) ?? 0);
  });

  it('says in every note where a number has no source', () => {
    for (const entry of MATERIAL_CATALOG) expect(entry.note).toMatch(/Prusa|SpecialChem|Filament2Print|Bambu Lab|Hubs|Derived|own choice/);
  });

  it('gives a picked profile its data sheet figures, and an older one those of its name', () => {
    const pla = MATERIAL_CATALOG.find((entry) => entry.name === 'PLA');
    if (!pla) throw new Error('no PLA');
    expect(profileOf(pla, 'a')).toMatchObject({ density: pla.density, hdt: pla.hdt });
    expect(heatOf({ name: ' pla ' })).toEqual(pla.hdt);
    expect(heatOf({ name: 'PLA', hdt: [70, 70] })).toEqual([70, 70]);
    expect(heatOf({ name: 'My filament' })).toBeUndefined();
  });

  it('names every material once', () => {
    const names = MATERIAL_CATALOG.map((entry) => entry.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });
});
