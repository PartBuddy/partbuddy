import { describe, expect, it } from 'vitest';

import { filamentKind, namedKind } from '../src/shared/filamentLook';

describe('the surface of a filament by its name', () => {
  it.each([
    ['PLA', 'basic'],
    ['PLA matt', 'matt'],
    ['PLA Matte charcoal', 'matt'],
    ['PLA mattschwarz', 'matt'],
    ['MatterHackers PLA', 'basic'],
    ['PLA Silk', 'silk'],
    ['PETG schwarz', 'petg'],
    ['petg', 'petg'],
    ['ASA / ABS', 'asa'],
    ['ABS+', 'asa'],
    ['Carbon', 'cf'],
    ['PETG-CF', 'cf'],
    ['PA6-CF15', 'cf'],
    ['TPU 95A', 'basic'],
    ['Basalt grey', 'basic'],
  ])('%s is %s', (text, kind) => {
    expect(filamentKind(text)).toBe(kind);
  });

  it.each([
    ['PLA', 'basic'],
    ['PLA+ grey', 'basic'],
    ['rPLA', 'basic'],
    ['PETG', 'petg'],
    ['TPU 95A', null],
    ['Plastic', null],
    ['', null],
  ])('%s is called %s', (text, kind) => {
    expect(namedKind(text)).toBe(kind);
  });

  it('is open while none is noted', () => {
    expect([filamentKind(undefined), filamentKind(' ')]).toEqual([null, null]);
  });
});
