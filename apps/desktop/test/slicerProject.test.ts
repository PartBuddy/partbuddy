import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { strFromU8, strToU8, unzipSync, zipSync, type Unzipped } from 'fflate';
import { afterEach, describe, expect, it } from 'vitest';

import { backupsOf, sentBodies, carryOver, savedFilaments, sentNoteOf, writeSlicerFile } from '../src/main/print/slicerProject';

const fixture = (name: string) => new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
/** SolidCraft 0.62's export of two boxes (Box 20 × 20 × 10 at the origin, Deckel 10 × 10 × 4 at x 30), and Bambu Studio 02.09's project of it. */
const exported = fixture('solidcraft-two.3mf');
const project = fixture('bambu-project.3mf');

const ROOT = '3D/3dmodel.model';
const SETTINGS = 'Metadata/model_settings.config';
const BOX = '3D/Objects/object_1.model';
const DECKEL = '3D/Objects/object_2.model';

const text = (files: Unzipped, path: string) => strFromU8(files[path] ?? new Uint8Array());
const changed = (before: Uint8Array, after: Uint8Array) => {
  const a = unzipSync(before);
  const b = unzipSync(after);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((path) => !a[path] || !b[path] || !Buffer.from(a[path]).equals(Buffer.from(b[path]))).sort();
};
/** The export with the vertices of one body moved as `at` says, or its name changed. */
function redesigned(body: string, at: (x: number, y: number, z: number) => [number, number, number], name = body): Uint8Array {
  const files = unzipSync(exported);
  const model = text(files, ROOT).replace(new RegExp(`<object [^>]*name="${body}"[\\s\\S]*?</object>`), (object) =>
    object
      .replace(`name="${body}"`, `name="${name}"`)
      .replace(/<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"/g, (_, x: string, y: string, z: string) => {
        const [nx, ny, nz] = at(Number(x), Number(y), Number(z));
        return `<vertex x="${String(nx)}" y="${String(ny)}" z="${String(nz)}"`;
      }),
  );
  return zipSync({ ...files, [ROOT]: strToU8(model) });
}
const taller = (z: number) => redesigned('Box', (x, y, was) => [x, y, was > 0 ? z : was]);
const zs = (model: string) => [...model.matchAll(/<vertex [^>]*z="([^"]+)"/g)].map((match) => Number(match[1]));
const item = (file: Uint8Array, object: number) => new RegExp(`<item objectid="${String(object)}"[^>]*transform="([^"]+)"`).exec(text(unzipSync(file), ROOT))?.[1];
const painted = (file: Uint8Array) => {
  const files = unzipSync(file);
  return zipSync({ ...files, [BOX]: strToU8(text(files, BOX).replace(/(<triangle [^>]*?)\/>/, '$1 paint_color="4"/>')) });
};

/** The note of the last send with one body's middle elsewhere. */
const shifted = async (body: string, centre: [number, number, number]) => {
  const sent = await sentBodies(exported);
  const was = sent[body];
  if (!was) throw new Error(`no body ${body}`);
  return { ...sent, [body]: { ...was, centre } };
};

const folders: string[] = [];
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

describe('the slicer project is kept and only the meshes are replaced', () => {
  it('takes only a project a slicer saved, and gives it back as it is when the design did not change', async () => {
    expect(await carryOver(exported, exported)).toBeNull();
    const carried = await carryOver(project, exported, { sent: await sentBodies(exported) });
    expect(carried?.file).toBe(project);
    // Without the note the slicer's own offset places the meshes.
    expect((await carryOver(project, exported))?.file).toBe(project);
  });

  it('replaces the mesh of the changed body and leaves every other byte of the project', async () => {
    const carried = await carryOver(project, taller(15), { sent: await sentBodies(exported) });
    const file = carried?.file ?? new Uint8Array();
    expect(changed(project, file)).toEqual([BOX]);
    expect(Math.max(...zs(text(unzipSync(file), BOX)))).toBe(15);
    expect(carried?.painted).toEqual([]);
  });

  it('keeps a body that grew downwards on the bed, and its place on it', async () => {
    const file = (await carryOver(project, redesigned('Box', (x, y, z) => [x, y, z < 0 ? -15 : z]), { sent: await sentBodies(exported) }))?.file ?? new Uint8Array();
    expect(item(file, 2)).toBe('1 0 0 0 1 0 0 0 1 100 105.99998 15');
    expect(item(file, 4)).toBe(item(project, 4));
    expect(text(unzipSync(file), SETTINGS)).toBe(text(unzipSync(project), SETTINGS));
  });

  it('moves a new mesh by the same shift as the old, whatever the slicer centred', async () => {
    // As if the last send had the box 3 mm to the side and the slicer had centred its mesh again since.
    const file = (await carryOver(project, taller(15), { sent: await shifted('Box', [3, 0, 0]) }))?.file ?? new Uint8Array();
    expect(Math.min(...[...text(unzipSync(file), BOX).matchAll(/<vertex x="([^"]+)"/g)].map((match) => Number(match[1])))).toBe(-13);
  });

  it('adds a new body beside the others and takes out one that is gone from the design', async () => {
    const fresh = redesigned('Deckel', (x, y, z) => [x, y, z > 0 ? 9 : z], 'Knopf');
    const file = (await carryOver(project, fresh, { sent: await sentBodies(exported), filaments: { Box: 1, Knopf: 2 } }))?.file ?? new Uint8Array();
    const files = unzipSync(file);
    expect(files[DECKEL]).toBeUndefined();
    expect(text(files, '3D/_rels/3dmodel.model.rels')).not.toContain('object_2.model');
    expect(text(files, '3D/_rels/3dmodel.model.rels')).toContain('/3D/Objects/partbuddy_1.model');
    const settings = text(files, SETTINGS);
    expect(settings).not.toContain('Deckel');
    expect(settings).not.toContain('<metadata key="object_id" value="4"/>');
    expect(settings).toContain('<metadata key="name" value="Knopf"/>\n    <metadata key="extruder" value="2"/>');
    // Beside the box (world x 90 to 110), its own lowest point on the bed.
    expect(Number(item(file, 6)?.split(' ')[9])).toBeCloseTo(110 + 5 + 5 - 30, 3);
    expect(files['Metadata/project_settings.config']).toEqual(unzipSync(project)['Metadata/project_settings.config']);
  });

  it('knows a body that only got another name, settings and all', async () => {
    const carried = await carryOver(project, redesigned('Deckel', (x, y, z) => [x, y, z], 'Knopf & Co'), { sent: await sentBodies(exported) });
    expect(carried?.dropped).toEqual([]);
    const file = carried?.file ?? new Uint8Array();
    expect(changed(project, file)).toEqual([SETTINGS]);
    expect(text(unzipSync(file), SETTINGS)).toBe(text(unzipSync(project), SETTINGS).replaceAll('value="Deckel"', 'value="Knopf &amp; Co"'));
  });

  it('turns an object whose print face changed, keeping its place on the plate, and otherwise leaves the lay', async () => {
    const sent = await sentBodies(exported);
    const onSide = () => {
      const files = unzipSync(exported);
      // The box laid on a side: a quarter turn about X.
      return zipSync({ ...files, [ROOT]: strToU8(text(files, ROOT).replace('<item objectid="2"/>', '<item objectid="2" transform="1 0 0 0 0 1 0 -1 0 0 0 10"/>')) });
    };
    const carried = await carryOver(project, onSide(), { sent });
    const file = carried?.file ?? new Uint8Array();
    // Box 20 × 20 × 10 at 100 / 105.99998: on its side 10 mm of the 20 are its height, its middle where it was.
    const values = (item(file, 2) ?? '').split(' ').map(Number);
    expect(values.slice(0, 9)).toEqual([1, 0, 0, 0, 0, 1, 0, -1, 0]);
    expect(values[9]).toBeCloseTo(100, 3);
    expect(values[10]).toBeCloseTo(105.99998, 3);
    expect(values[11]).toBeCloseTo(10, 3);
    expect(item(file, 4)).toBe(item(project, 4));
    expect(changed(project, file)).toEqual([ROOT]);
    // The same face again: nothing to turn.
    expect((await carryOver(file, onSide(), { sent: await sentBodies(onSide()) }))?.file).toBe(file);
  });

  it('lists a new object in the first plate', async () => {
    const fresh = redesigned('Deckel', (x, y, z) => [x, y, z > 0 ? 9 : z], 'Knopf');
    const file = (await carryOver(project, fresh, { sent: await sentBodies(exported) }))?.file ?? new Uint8Array();
    const settings = text(unzipSync(file), SETTINGS);
    expect(/<plate>[\s\S]*<metadata key="object_id" value="6"\/>[\s\S]*<\/plate>/.test(settings)).toBe(true);
  });

  it('lays new bodies printed together on the bed as one object, by the lowest of them', async () => {
    const files = unzipSync(exported);
    // Two new bodies in place of the lid, the second reaching 5 mm lower than the first.
    const lid = /<object id="3"[\s\S]*?<\/object>/.exec(text(files, ROOT))?.[0] ?? '';
    const pin = lid.replace('name="Deckel"', 'name="Stift"').replace('id="3"', 'id="4"').replace(/z="-2"/g, 'z="-7"');
    const model = text(files, ROOT).replace(lid, () => lid.replace('name="Deckel"', 'name="Knopf"').replace(/z="2"/g, 'z="3"') + pin).replace('</build>', '<item objectid="4"/></build>');
    const file = (await carryOver(project, zipSync({ ...files, [ROOT]: strToU8(model) }), { sent: await sentBodies(exported), groups: [['Knopf', 'Stift']] }))?.file ?? new Uint8Array();
    expect(text(unzipSync(file), SETTINGS)).toContain('<metadata key="name" value="Knopf + Stift"/>');
    const added = [...text(unzipSync(file), ROOT).matchAll(/<item objectid="(\d+)"[^>]*transform="([^"]+)"/g)].filter((match) => match[1] !== '2');
    expect(added).toHaveLength(1);
    expect(added[0]?.[2]?.split(' ')[11]).toBe('7');
  });

  it('puts an inlay added later into the object of its part, and says when the project lacks its filament', async () => {
    const fresh = redesigned('Deckel', (x, y, z) => [x, y, z > 0 ? 9 : z], 'Badge 000000 1');
    const file = (await carryOver(project, fresh, { sent: await sentBodies(exported), groups: [['Box', 'Badge 000000 1']], filaments: { Box: 1, 'Badge 000000 1': 2 } }))?.file ?? new Uint8Array();
    const settings = text(unzipSync(file), SETTINGS);
    expect(settings.match(/<object /g)).toHaveLength(1);
    expect(settings).toMatch(/value="Box"[\s\S]*<metadata key="name" value="Badge 000000 1"\/><metadata key="extruder" value="2"\/><\/part>/);
    const folder = mkdtempSync(join(tmpdir(), 'partbuddy-filaments-'));
    folders.push(folder);
    const path = join(folder, 'a.3mf');
    writeFileSync(path, file);
    const own = (JSON.parse(text(unzipSync(project), 'Metadata/project_settings.config')) as { filament_colour: string[] }).filament_colour.length;
    expect(await savedFilaments(path, { Box: 1, Badge: own + 1 })).toEqual({ saved: true, short: own + 1 });
    expect(await savedFilaments(path, { Box: 1, Badge: own })).toEqual({ saved: true, short: null });
    writeFileSync(path, exported);
    expect(await savedFilaments(path, { Box: 1, Badge: 9 })).toEqual({ saved: false, short: null });
  });

  it('without the note removes nothing', async () => {
    const file = (await carryOver(project, redesigned('Deckel', (x, y, z) => [x, y, z], 'Knopf')))?.file ?? new Uint8Array();
    expect(text(unzipSync(file), SETTINGS)).toContain('Deckel');
  });

  it('writes nothing over painted parts whose shape changed until told to, and keeps what the slicer saved', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'partbuddy-slicer-'));
    folders.push(folder);
    const file = join(folder, 'Case.3mf');
    expect(await writeSlicerFile(file, exported, {})).toBeNull();
    expect(await writeSlicerFile(file, exported, {})).toBeNull();
    expect(backupsOf(file)).toEqual([]);
    // The slicer saves its project over PartBuddy's file, the user paints the box.
    const saved = painted(project);
    writeFileSync(file, saved);
    // Painted but unchanged: the paint stays, nothing to ask.
    expect(await writeSlicerFile(file, exported, {})).toBeNull();
    expect(new Uint8Array(readFileSync(file))).toEqual(saved);

    const note = readFileSync(sentNoteOf(file), 'utf8');
    expect(await writeSlicerFile(file, taller(15), {})).toEqual({ painted: ['Box'], dropped: [] });
    expect(new Uint8Array(readFileSync(file))).toEqual(saved);
    expect(readFileSync(sentNoteOf(file), 'utf8')).toBe(note);

    copyFileSync(file, `${file}.before`);
    expect(await writeSlicerFile(file, taller(15), { discard: true })).toBeNull();
    expect(text(unzipSync(readFileSync(file)), BOX)).not.toContain('paint_color');
    expect(readFileSync(backupsOf(file).at(-1) ?? '')).toEqual(readFileSync(`${file}.before`));
    const kept = backupsOf(file);
    // PartBuddy's own result is not backed up over the slicer's file.
    expect(await writeSlicerFile(file, taller(16), {})).toBeNull();
    expect(backupsOf(file)).toEqual(kept);
    // The slicer saves again and again: the last five copies stay.
    for (let i = 0; i < 7; i += 1) {
      writeFileSync(file, painted(project).slice());
      await new Promise((resolve) => setTimeout(resolve, 5));
      await writeSlicerFile(file, taller(17 + i), { discard: true });
    }
    expect(backupsOf(file)).toHaveLength(5);
  });
});
