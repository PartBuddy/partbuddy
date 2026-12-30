import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';

import { parseScan3mf, ScanError } from './scan';
import { cube3mf, model3mf } from './testShapes';

/** The box and the volume of a 3MF read as a template. */
function read(bytes: Uint8Array) {
  const { positions, index } = parseScan3mf(bytes, 'all').mesh;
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

  it('offers its real parts once, the largest first, and reads the chosen one', () => {
    const objects = [
      `<object id="1" name="Pin &amp; cap">${cube3mf(4)}</object>`,
      `<object id="2">${cube3mf(20, 10, 5)}</object>`,
      `<object id="3" name="splinter">${cube3mf(3, 0.2, 0.2)}</object>`,
      '<object id="4" name="empty"><mesh><vertices/><triangles/></mesh></object>',
      '<object id="9"><components><component objectid="2"/><component objectid="1"/></components></object>',
    ].join('');
    const settings = '<config><object id="9"><metadata key="name" value="Holder"/><part id="2" subtype="normal_part"><metadata key="name" value="Body"/></part></object></config>';
    const file = model3mf(objects, '<item objectid="1" transform="1 0 0 0 1 0 0 0 1 50 0 0"/><item objectid="3"/><item objectid="4"/><item objectid="9"/>', 'millimeter', { 'Metadata/model_settings.config': strToU8(settings) });
    const { mesh, parts } = parseScan3mf(file);
    expect(parts).toEqual([{ part: 3, name: 'Body', size: [20, 10, 5] }, { part: 0, name: 'Pin & cap', size: [4, 4, 4] }]);
    expect(Math.max(...mesh.positions)).toBe(20);
    expect(Math.max(...parseScan3mf(file, 0).mesh.positions)).toBe(54);
    expect(parseScan3mf(file, 'all').mesh.index.length / 3).toBe(48);
  });

  it('has one part to offer when the rest are splinters', () => {
    const file = model3mf(`<object id="1">${cube3mf(0.3)}</object><object id="2">${cube3mf(9)}</object>`, '<item objectid="1"/><item objectid="2"/>');
    expect(parseScan3mf(file).parts).toEqual([{ part: 1, name: '', size: [9, 9, 9] }]);
  });

  it('refuses what is no model', () => {
    expect(() => read(model3mf('', ''))).toThrow(ScanError);
    expect(() => read(zipSync({ 'a.txt': strToU8('a') }))).toThrow('has no 3D/3dmodel.model');
    // Two objects that show each other.
    const circle = [1, 2].map((id) => `<object id="${String(id)}"><components><component objectid="${String(3 - id)}"/></components></object>`).join('');
    expect(() => read(model3mf(circle, '<item objectid="1"/>'))).toThrow('more than 10000 parts');
  });
});
