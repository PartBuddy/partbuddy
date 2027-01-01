import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';

import { joinPieces } from '../src/main/print/pieces3mf';
import { sentBodies } from '../src/main/print/slicerProject';
import { filamentSlots } from '../src/main/projects/parts';

type Box = [[number, number, number], [number, number, number]];

/** A 3MF as SolidCraft's `file.export` writes it: one mesh object and one build item per body, in the design's frame. */
function exported(boxes: Record<string, Box>, { build = '<build>', extra = '' } = {}): Uint8Array {
  const objects = Object.entries(boxes).map(([name, [[x0, y0, z0], [x1, y1, z1]]], i) => {
    const vertices = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    return `  <object id="${String(i + 2)}" type="model" name="${name}">\n   <mesh>\n    <vertices>\n${vertices.map(([x, y, z]) => `     <vertex x="${String(x)}" y="${String(y)}" z="${String(z)}"/>`).join('\n')}\n    </vertices>\n    <triangles>\n     <triangle v1="0" v2="1" v3="2"/>\n    </triangles>\n   </mesh>\n  </object>`;
  });
  const items = Object.keys(boxes).map((_, i) => `  <item objectid="${String(i + 2)}"/>`);
  const model = `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n <resources>\n${extra}${objects.join('\n')}\n </resources>\n ${build}\n${items.join('\n')}\n </build>\n</model>\n`;
  return zipSync({ '3D/3dmodel.model': strToU8(model), '[Content_Types].xml': strToU8('<Types/>') });
}

const entry = (file: Uint8Array | null, name: string) => strFromU8(unzipSync(file ?? new Uint8Array())[name] ?? new Uint8Array());
const modelOf = (file: Uint8Array | null) => entry(file, '3D/3dmodel.model');
const items = (model: string) => [...model.matchAll(/<item\b[^>]*\/>/g)].map((match) => match[0]);
const design: Record<string, Box> = { 'Box & co': [[0, 0, 0], [40, 30, 30]], Loose: [[0, 50, 5], [10, 60, 15]], Lid: [[44, 0, 22], [84, 30, 30]] };

describe('a print-in-place hinge in the exported 3MF (audit G1)', () => {
  it('writes the group as one object of components on the bodies\' meshes, which stay where they are', async () => {
    const file = exported(design);
    const joined = await joinPieces(file, [['Box & co', 'Lid']]);
    const model = modelOf(joined);
    expect(model).toContain('<object id="5" type="model" name="Box &amp; co + Lid"><components><component objectid="2"/><component objectid="4"/></components></object>');
    // One build item for the hinge, where the box's was, and the loose body's; the meshes are untouched, so the bodies keep
    // their place to each other.
    expect(items(model)).toEqual(['<item objectid="5"/>', '<item objectid="3"/>']);
    expect(model.match(/<vertex [^>]*>/g)).toEqual(modelOf(file).match(/<vertex [^>]*>/g));
    // The parts keep their bodies' names in Bambu Studio and OrcaSlicer (review of PR 366, K5).
    expect(entry(joined, 'Metadata/model_settings.config')).toContain('<object id="5"><metadata key="name" value="Box &amp; co + Lid"/><part id="2" subtype="normal_part"><metadata key="name" value="Box &amp; co"/></part><part id="4" subtype="normal_part"><metadata key="name" value="Lid"/></part></object>');
  });

  it('lays each piece on the first print face among its bodies, its lowest point on the bed', async () => {
    // The lid's top (+z) down: the piece turns half a turn (about Y), and its top at z 30 comes to z 0. A body by itself
    // with a print face is laid too; one without keeps its item.
    const model = modelOf(await joinPieces(exported(design), [['Box & co', 'Lid']], { Lid: [0, 0, 1], Loose: [1, 0, 0] }));
    expect(items(model)).toEqual(['<item objectid="5" transform="-1 0 0 0 1 0 0 0 -1 0 0 30"/>', '<item objectid="3" transform="0 0 -1 0 1 0 1 0 0 0 0 10"/>']);
  });

  it('counts every id of the resources, takes a build with attributes, and keeps what it does not know (review of PR 366, K4)', async () => {
    const extra = '  <basematerials id="9"><base name="PLA"/></basematerials>\n  <object id="7" type="model"><mesh><vertices/><triangles/></mesh></object>\n';
    const file = exported(design, { build: '<build p:UUID="b">', extra });
    const model = modelOf(await joinPieces(file, [['Box & co', 'Lid']]));
    expect(model).toContain('<object id="10" type="model" name="Box &amp; co + Lid">');
    expect(model).toContain('<build p:UUID="b">');
    expect(items(model)).toEqual(['<item objectid="10"/>', '<item objectid="3"/>']);
  });

  it('gives each placement of a part SolidCraft wrote once a mesh of its own, and lays it on the bed (0.77.0)', async () => {
    // As SolidCraft 0.77.0 writes a foot placed again, turned a quarter about X and moved: a component on the first one's mesh.
    const files = unzipSync(exported({ Foot: [[0, 0, 40], [20, 10, 45]] }));
    const once = strFromU8(files['3D/3dmodel.model'] ?? new Uint8Array())
      .replace('name="Foot"', 'name="Foot" pid="1" pindex="0"')
      .replace(' </resources>', '  <object id="3" type="model" name="Foot (Foot:2)">\n   <components>\n    <component objectid="2" transform="1 0 0 0 0.00000000000000006 1 0 -1 0 50 0 7"/>\n   </components>\n  </object>\n </resources>')
      .replace(' </build>', '  <item objectid="3"/>\n </build>');
    const file = zipSync({ ...files, '3D/3dmodel.model': strToU8(once) });
    // The copy lies at x 50…70, y -45…-40, z 7…17; its lower side at z 7 is printed on the bed.
    const laid = await joinPieces(file, [], { 'Foot (Foot:2)': [0, 0, -1] });
    expect(items(modelOf(laid))).toEqual(['<item objectid="2"/>', '<item objectid="3" transform="1 0 0 0 1 0 0 0 1 0 0 -7"/>']);
    expect(modelOf(laid)).not.toContain('<component');
    expect(modelOf(laid)).toContain('name="Foot (Foot:2)" pid="1" pindex="0">');
    const sent = await sentBodies(laid ?? file);
    expect(sent['Foot (Foot:2)']?.centre).toEqual([60, -42.5, 12]);
    expect(sent.Foot?.centre).toEqual([10, 5, 42.5]);
    // Without a print face too: the slicer's project knows a body by its mesh.
    expect(Object.keys(await sentBodies((await joinPieces(file, [])) ?? file))).toEqual(['Foot', 'Foot (Foot:2)']);
  });

  it('changes nothing without a group or a print face, and leaves a body of a group that is not exported out', async () => {
    const file = exported(design);
    expect(await joinPieces(file, [])).toBeNull();
    expect(await joinPieces(file, [['Lid', 'Gone']])).toBeNull();
  });
});

describe('filament per body in the file for the slicer', () => {
  const note = (filament: string) => ({ quantity: 1, printed: 0, filament, note: '' });

  it('numbers the filaments as they first appear, spelling aside, and stays out of it with only one', () => {
    const bodies = ['Box', 'Lid', 'Sign', 'Knob'];
    expect(filamentSlots(bodies, { Lid: note('PETG  white'), Sign: note('petg White'), Knob: note('PLA') }).slots).toEqual({ Box: 1, Lid: 2, Sign: 2, Knob: 3 });
    expect(filamentSlots(bodies, {})).toEqual({ slots: {}, needs: [] });
    // A logo's colour pieces go by their fill until a filament is noted; pieces of one fill share it.
    const logo = ['Box', 'Badge 1d71b8 1', 'Badge ffd500 1', 'Badge ffd500 1 (2)'];
    expect(filamentSlots(logo, {}, ['SVG-Logo Badge']).slots).toEqual({ Box: 1, 'Badge 1d71b8 1': 2, 'Badge ffd500 1': 3, 'Badge ffd500 1 (2)': 3 });
    // A noted filament does not take an inlay's colour away.
    expect(filamentSlots(logo, { Box: note('PLA'), 'Badge 1d71b8 1': note('pla') }, ['SVG-Logo Badge']).slots).toEqual({ Box: 1, 'Badge 1d71b8 1': 2, 'Badge ffd500 1': 3, 'Badge ffd500 1 (2)': 3 });
    expect(filamentSlots(logo, {}).slots).toEqual({});
    expect(filamentSlots(['Lid', 'Sign'], { Lid: note('PLA'), Sign: note('pla ') }).slots).toEqual({});
  });

  it('gives each colour and filament together a slot, and says what each has to hold', () => {
    const bodies = ['Box', 'Lid', 'Sign', 'Knob'];
    /* eslint-disable no-restricted-syntax -- filament colours as the design stores them */
    const [red, black] = ['#c9252d', '#2b2e33'];
    /* eslint-enable no-restricted-syntax */
    expect(filamentSlots(['Box', 'Lid'], {}, [], { Box: red, Lid: black })).toEqual({ slots: { Box: 1, Lid: 2 }, needs: [{ colour: red, filament: '', bodies: ['Box'] }, { colour: black, filament: '', bodies: ['Lid'] }] });
    expect(filamentSlots(bodies, { Box: note('PETG'), Lid: note('petg '), Sign: note('PLA') }, [], { Box: red, Lid: red.toUpperCase(), Sign: red })).toEqual({
      slots: { Box: 1, Lid: 1, Sign: 2, Knob: 3 },
      needs: [{ colour: red, filament: 'PETG', bodies: ['Box', 'Lid'] }, { colour: red, filament: 'PLA', bodies: ['Sign'] }, { colour: null, filament: '', bodies: ['Knob'] }],
    });
    // One colour for all is a slot too: without one the file would keep the colour and the slicer ask about it.
    expect(filamentSlots(['Box', 'Lid'], {}, [], { Box: red, Lid: red }).slots).toEqual({ Box: 1, Lid: 1 });
  });

  it('writes the slot of a body as its object or part, and takes the colours out that would override it', async () => {
    const coloured = exported(design, { extra: '  <basematerials id="1"><base name="a" displaycolor="red"/></basematerials>\n' });
    const files = unzipSync(coloured);
    const model = strFromU8(files['3D/3dmodel.model'] ?? new Uint8Array())
      .replace('name="Loose"', 'name="Loose" pid="1" pindex="0"')
      .replace('<triangle v1="0" v2="1" v3="2"/>', '<triangle v1="0" v2="1" v3="2" pid="1" p1="0"/>');
    const file = zipSync({ ...files, '3D/3dmodel.model': strToU8(model) });
    const joined = await joinPieces(file, [['Box & co', 'Lid']], {}, { 'Box & co': 1, Loose: 2, Lid: 3 });
    expect(modelOf(joined)).not.toMatch(/ (pid|pindex|p1)="/);
    const settings = entry(joined, 'Metadata/model_settings.config');
    expect(settings).toContain('<object id="3"><metadata key="name" value="Loose"/><metadata key="extruder" value="2"/></object>');
    expect(settings).toContain('<metadata key="name" value="Box &amp; co + Lid"/><metadata key="extruder" value="1"/>');
    expect(settings).toContain('<part id="4" subtype="normal_part"><metadata key="name" value="Lid"/><metadata key="extruder" value="3"/></part>');
    // Without a group or a print face the slots are still written.
    expect(entry(await joinPieces(file, [], {}, { Loose: 2 }), 'Metadata/model_settings.config')).toContain('value="2"');
  });
});
