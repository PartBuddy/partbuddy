import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';

import { parseScan, ScanError } from './scan';
import { cube3mf, model3mf } from './testShapes';

/** The box and the volume of a 3MF read as a template. */
function read(bytes: Uint8Array) {
  const { positions, index } = parseScan(bytes, '3mf');
  const at = (v: number, k: number) => positions[(index[v] ?? 0) * 3 + k] ?? 0;
  const [min, max] = [Math.min, Math.max].map((most) => [0, 1, 2].map((k) => most(...positions.filter((_, i) => i % 3 === k))));
  let volume = 0;
  for (let v = 0; v < index.length; v += 3)
    volume += (at(v, 0) * (at(v + 1, 1) * at(v + 2, 2) - at(v + 1, 2) * at(v + 2, 1)) - at(v, 1) * (at(v + 1, 0) * at(v + 2, 2) - at(v + 1, 2) * at(v + 2, 0)) + at(v, 2) * (at(v + 1, 0) * at(v + 2, 1) - at(v + 1, 1) * at(v + 2, 0))) / 6;
  return { min, max, volume: Math.round(volume * 1000) / 1000, triangles: index.length / 3 };
}

describe('a 3MF as a template', () => {
  it('is read in the unit it states', () => {
    expect(read(model3mf(`<object id="1">${cube3mf(1)}</object>`, '<item objectid="1"/>', 'inch'))).toMatchObject({ min: [0, 0, 0], max: [25.4, 25.4, 25.4].map(Math.fround), triangles: 12 });
    expect(() => read(model3mf(`<object id="1">${cube3mf(1)}</object>`, '<item objectid="1"/>', 'cubit'))).toThrow('unknown unit: cubit');
  });

  it('places items and components, also from a file of their own, and leaves out helper volumes', () => {
    const objects = strToU8(`<model unit="millimeter"><resources><object id="1" type="model">${cube3mf(2)}</object><object id="2" type="other">${cube3mf(50)}</object></resources><build/></model>`);
    const root = '<object id="8" type="model"><components><component p:path="/3D/Objects/a.model" objectid="1" transform="0 1 0 -1 0 0 0 0 1 0 0 0"/><component p:path="/3D/Objects/a.model" objectid="2"/></components></object>';
    // Turned by 90° about Z, so it reaches from -2 to 0 in X; then moved.
    expect(read(model3mf(root, '<item objectid="8" transform="1 0 0 0 1 0 0 0 1 100 50 3"/>', 'millimeter', { '3D/Objects/a.model': objects }))).toEqual({ min: [98, 50, 3], max: [100, 52, 5], volume: 8, triangles: 12 });
  });

  it('keeps a mirrored part the right way out', () => {
    expect(read(model3mf(`<object id="1">${cube3mf(2)}</object>`, '<item objectid="1" transform="-1 0 0 0 1 0 0 0 1 0 0 0"/>')).volume).toBe(8);
  });

  it('refuses what is no model', () => {
    expect(() => read(model3mf('', ''))).toThrow(ScanError);
    expect(() => read(zipSync({ 'a.txt': strToU8('a') }))).toThrow('has no 3D/3dmodel.model');
    // Two objects that show each other.
    const circle = [1, 2].map((id) => `<object id="${String(id)}"><components><component objectid="${String(3 - id)}"/></components></object>`).join('');
    expect(() => read(model3mf(circle, '<item objectid="1"/>'))).toThrow('more than 10000 parts');
  });
});
