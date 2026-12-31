import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { INTENT_FILE, IntentKeeper, insertPocketsOf, layerLoadsOf, readIntent, watchBuild } from '../src/main/projects/intent';
import { clearanceResultSchema } from '../src/shared/contract';
import { BLOCK_KINDS, defaultBlock } from '../src/shared/blocks';
import { UNDONE_LIMIT, builtEntries, followDesign, plannedBlock, plannedExtra, plannedMechanism, type IntentBody, type IntentEntry, type IntentFace } from '../src/shared/intent';

const folders: string[] = [];
const folder = () => {
  folders.push(mkdtempSync(join(tmpdir(), 'pb-intent-')));
  return folders.at(-1) as string;
};
afterEach(() => folders.splice(0).forEach((path) => rmSync(path, { recursive: true, force: true })));

/** Faces as SolidCraft names and measures a hole and a boss (0.62.0). */
const bore = (feature: number, x: number): IntentFace => ({ name: `F${String(feature)}:bore:side`, centroid: [x, 0, 7], area: 75, cylinder: { axis: [0, 0, -1] } });
const post = (feature: number): IntentFace => ({ name: `F${String(feature)}:post:side:0`, centroid: [0, 0, 14], area: 200, cylinder: { axis: [0, 0, 1] } });
const plate = (...faces: IntentFace[]): IntentBody => ({ name: 'Plate', faces: [{ name: 'F1:+z', centroid: [0, 0, 10], area: 2000, planeNormal: [0, 0, 1] }, ...faces] });
const entry = (faces: string[], body = 'Plate'): IntentEntry => ({
  ...{ kind: 'boss', body, faces, at: [0, 0, 10], axis: [0, 0, 1], sizes: { height: 8 }, role: { load: 'tension' } },
  marks: faces.map((tag) => ({ face: `${tag}:side:0`, at: [0, 0, 14], area: 200, line: [0, 0, 1] })),
});

describe('what a build is for', () => {
  it('gives every block kind a load', () => {
    const loads = Object.fromEntries(BLOCK_KINDS.map((kind) => [kind, plannedBlock(defaultBlock(kind, 'Plate', [0, 0, 10], 'M3'))[0]?.role.load]));
    expect(loads).toEqual({ tappedHole: 'thread', screwHole: 'clamp', insertSeat: 'insert', nutTrap: 'insert', boss: 'tension', slot: 'clamp', text: 'visible', logo: 'visible', lip: 'fit', snapFit: 'bend' });
  });

  it('gives a row of seats one entry each, with the top of its pocket, and a snap hook the way it bends', () => {
    const seats = plannedBlock({ block: 'insertSeat', body: 'Plate', point: [0, 0, 10], more: [[20, 0, 10]], size: 'M3', diameter: 4, depth: 6.7 });
    expect(seats.map((seat) => seat.role)).toEqual([{ load: 'insert', pocketTop: [0, 0, 10] }, { load: 'insert', pocketTop: [20, 0, 10] }]);
    expect(plannedBlock(defaultBlock('snapFit', 'Plate', [0, 0, 10], 'M3'))[0]).toMatchObject({ axis: [0, 0, 1], role: { load: 'bend', direction: [0, 1, 0] } });
    expect(plannedExtra({ block: 'magnet', body: 'Plate', point: [1, 2, 3], normal: [0, 0, 1], diameter: 8, height: 3 })[0]?.role).toEqual({ load: 'insert', pocketTop: [1, 2, 3] });
  });

  it('gives a screw joint a head on one body and an insert on the other', () => {
    const spec = { fixed: 'Base', moving: 'Top', from: [0, 0, 14] as [number, number, number], to: [0, 0, 8] as [number, number, number], more: [], size: 'M3' as const, head: 'cap' as const, thread: 'insert' as const, screws: false, name: 'S' };
    expect(plannedMechanism('screw', undefined, spec).map((e) => [e.body, e.role.load, e.at, e.axis])).toEqual([
      ['Top', 'clamp', [0, 0, 14], [0, 0, 1]],
      ['Base', 'insert', [0, 0, 8], [0, 0, 1]],
    ]);
  });

  it('reads the faces the build made: each hole its own, the axis out of the face, a boss insert at its top', () => {
    const planned = plannedBlock({ block: 'insertSeat', body: 'Plate', point: [0, 0, 10], more: [[20, 0, 10]], size: 'M3', diameter: 4, depth: 6.7 });
    const seats = builtEntries(planned, [plate(bore(2, 0), bore(3, 20))], new Set([2, 3]));
    expect(seats.map((seat) => [seat.faces, seat.axis])).toEqual([
      [['F2:bore'], [0, 0, 1]],
      [['F3:bore'], [0, 0, 1]],
    ]);
    const [boss] = builtEntries(plannedBlock({ block: 'boss', body: 'Plate', point: [0, 0, 10], size: 'M3', diameter: 9, height: 8 }), [plate(post(4))], new Set([4]));
    expect(boss).toMatchObject({ faces: ['F4:post'], axis: [0, 0, 1], role: { load: 'tension', pocketTop: [0, 0, 18] } });
    expect(builtEntries(planned, [plate()], new Set([2]))).toEqual([]);
  });

  it('sets an undone entry aside, brings it back on redo and follows a renamed body', () => {
    const intent = { entries: [entry(['F4:post'])], undone: [] };
    const undone = followDesign(intent, [plate()]);
    expect(undone).toEqual({ entries: [], undone: [entry(['F4:post'])] });
    expect(followDesign(undone, [plate(post(4))])).toEqual(intent);
    expect(followDesign(intent, [{ ...plate(post(4)), name: 'Tray' }]).entries[0]?.body).toBe('Tray');
    expect(followDesign(intent, [])).toEqual({ entries: [], undone: [entry(['F4:post'])] });
  });

  // An arm with its back towards -y, as SolidCraft lists it; `place` and `way` stand it elsewhere.
  type Point = [number, number, number];
  const quarter = ([x, y, z]: Point): Point => [z + 5, x - 3, y + 2];
  const quarterWay = ([x, y, z]: Point): Point => [z, x, y];
  const arm = (place = (p: Point) => p, way = (v: Point) => v, area = 50): IntentBody =>
    plate(
      { name: 'F5:arm:back', centroid: place([20, 0, 16]), area: 60, planeNormal: way([0, -1, 0]) },
      { name: 'F5:arm:side', centroid: place([22.5, 1, 16]), area: 20, planeNormal: way([1, 0, 0]) },
      { name: 'F5:arm:top', centroid: place([20, 1, 22]), area, planeNormal: way([0, 0, 1]) },
    );
  const hook = (body = arm()) =>
    followDesign({ entries: [{ kind: 'snapFit', body: 'Plate', faces: ['F5:arm'], at: [20, 1, 10], axis: [0, 0, 1], sizes: {}, role: { load: 'bend', direction: [0, 1, 0] } }], undone: [] }, [body]);

  it('carries place, axis and direction along when all faces move as one, and back again on undo', () => {
    const built = hook();
    expect(built.entries[0]?.marks).toHaveLength(3);
    expect(followDesign(built, [arm()])).toEqual(built);
    const turned = followDesign(built, [arm(quarter, quarterWay)]);
    expect(turned.entries[0]).toMatchObject({ at: [15, 17, 3], axis: [1, 0, 0], role: { direction: [0, 0, 1] } });
    expect(followDesign(turned, [arm()])).toEqual(built);
    // Out of the design meanwhile, it comes back where it lies then.
    expect(followDesign(followDesign(built, [plate()]), [arm(quarter, quarterWay)])).toEqual(turned);
  });

  it('leaves the place when a face changed its size, and follows from there', () => {
    const longer = followDesign(hook(), [arm(undefined, undefined, 70)]);
    expect(longer.entries[0]).toMatchObject({ at: [20, 1, 10], marks: [{ area: 70 }, { area: 60 }, { area: 20 }] });
    expect(followDesign(longer, [arm(quarter, quarterWay, 70)]).entries[0]).toMatchObject({ at: [15, 17, 3], axis: [1, 0, 0] });
    // Mirrored is no motion: the sizes are the same, the arm bends the other way.
    const mirror = ([x, y, z]: Point): Point => [x, y, -z];
    expect(followDesign(hook(), [arm(mirror, mirror)]).entries[0]).toMatchObject({ at: [20, 1, 10], axis: [0, 0, 1] });
  });

  it('follows a bore whose faces all lie on one line, and leaves what lies beside that line', () => {
    const seat = (x: number, way: Point): IntentBody => plate({ ...bore(2, x), cylinder: { axis: way } });
    const planned = plannedBlock({ block: 'insertSeat', body: 'Plate', point: [0, 0, 10], size: 'M3', diameter: 4, depth: 6.7 });
    const built = { entries: builtEntries(planned, [seat(0, [0, 0, -1])], new Set([2])), undone: [] };
    expect(followDesign(built, [seat(9, [0, -1, 0])]).entries[0]).toMatchObject({ at: [9, 3, 7], axis: [0, 1, 0], role: { pocketTop: [9, 3, 7] } });
    const beside = { ...built, entries: built.entries.map((one) => ({ ...one, at: [1, 0, 10] as Point })) };
    expect(followDesign(beside, [seat(9, [0, -1, 0])]).entries[0]).toMatchObject({ at: [1, 0, 10], axis: [0, 0, 1] });
  });
});

describe('intent.json', () => {
  it('reads a missing, broken or older file as far as it can', () => {
    const path = folder();
    expect(readIntent(path)).toEqual({ entries: [], undone: [] });
    writeFileSync(join(path, INTENT_FILE), '{');
    expect(readIntent(path)).toEqual({ entries: [], undone: [] });
    writeFileSync(join(path, INTENT_FILE), JSON.stringify({ entries: [entry(['F4:post']), { kind: 'boss' }] }));
    expect(readIntent(path)).toEqual({ entries: [entry(['F4:post'])], undone: [] });
  });

  it('never fails on a file it cannot write, and writes it with the next step', () => {
    const path = folder();
    const lines: string[] = [];
    const keeper = new IntentKeeper({ folder: () => path, documentId: () => 'd', log: (line) => lines.push(line) });
    keeper.add([entry(['F4:post'])]);
    // A directory in the way of the temporary file stands for a file a scanner holds: the write throws.
    mkdirSync(join(path, `${INTENT_FILE}.tmp`));
    keeper.add([entry(['F5:post'])]);
    keeper.follow([plate()]);
    expect(lines.filter((line) => line.startsWith('intent not written'))).toHaveLength(2);
    expect(readIntent(path).entries).toEqual([entry(['F4:post'])]);
    expect(keeper.now().entries).toEqual([entry(['F4:post']), entry(['F5:post'])]);
    rmSync(join(path, `${INTENT_FILE}.tmp`), { recursive: true });
    keeper.follow([plate(post(4), post(5))]);
    expect(readIntent(path).entries).toEqual([entry(['F4:post']), entry(['F5:post'])]);
  });

  it('does not write over a file it cannot read', () => {
    const path = folder();
    const keeper = new IntentKeeper({ folder: () => path, documentId: () => 'd' });
    // A directory in its place cannot be read, as a locked file.
    mkdirSync(join(path, INTENT_FILE));
    keeper.add([entry(['F5:post'])]);
    keeper.follow([plate(post(5))]);
    rmSync(join(path, INTENT_FILE), { recursive: true });
    writeFileSync(join(path, INTENT_FILE), JSON.stringify({ entries: [entry(['F4:post'])], undone: [] }));
    keeper.follow([plate(post(4), post(5))]);
    expect(readIntent(path).entries).toEqual([entry(['F4:post']), entry(['F5:post'])]);
  });

  it('keeps a damaged file aside before writing over it', () => {
    for (const damaged of ['{', JSON.stringify({ entries: [{ kind: 'boss' }] })]) {
      const path = folder();
      const lines: string[] = [];
      writeFileSync(join(path, INTENT_FILE), damaged);
      new IntentKeeper({ folder: () => path, documentId: () => 'd', log: (line) => lines.push(line) }).add([entry(['F4:post'])]);
      const backup = readdirSync(path).find((name) => name.startsWith('intent.damaged-')) ?? '';
      expect(readFileSync(join(path, backup), 'utf8')).toBe(damaged);
      expect(lines.some((line) => line.includes(backup))).toBe(true);
      expect(readIntent(path).entries).toEqual([entry(['F4:post'])]);
    }
  });

  it('keeps only the latest set aside entries through a long run of undos', () => {
    let intent = { entries: Array.from({ length: UNDONE_LIMIT + 50 }, (_, i) => entry([`F${String(i + 2)}:post`])), undone: [] as IntentEntry[] };
    for (let last = UNDONE_LIMIT + 51; last >= 2; last--) intent = followDesign(intent, [plate(...Array.from({ length: last - 2 }, (_, i) => post(i + 2)))]);
    expect(intent.entries).toEqual([]);
    expect(intent.undone).toHaveLength(UNDONE_LIMIT);
    // The one undone last, the first built, is still there for a redo.
    expect(followDesign(intent, [plate(post(2))]).entries).toEqual([entry(['F2:post'])]);
  });

  it('logs what it drops over the limit of set aside entries, with the bodies', () => {
    const lines: string[] = [];
    const keeper = new IntentKeeper({ folder: () => null, documentId: () => 'd', log: (line) => lines.push(line) });
    keeper.add(Array.from({ length: UNDONE_LIMIT + 2 }, (_, i) => entry([`F${String(i + 2)}:post`], i < UNDONE_LIMIT ? 'Plate' : 'Lid')));
    keeper.follow([]);
    expect(keeper.now().undone).toHaveLength(UNDONE_LIMIT);
    expect(lines).toEqual([`intent: 2 set aside entries over the limit of ${String(UNDONE_LIMIT)} dropped, of bodies "Lid"`]);
  });

  it('keeps what was built before the design had a folder, and takes it out again on undo', () => {
    let at: string | null = null;
    const keeper = new IntentKeeper({ folder: () => at, documentId: () => 'd' });
    keeper.add([entry(['F4:post'])]);
    at = folder();
    keeper.follow([plate(post(4))]);
    expect(readIntent(at).entries).toEqual([entry(['F4:post'])]);
    keeper.follow([plate()]);
    expect(readIntent(at)).toEqual({ entries: [], undone: [entry(['F4:post'])] });
    // A new feature numbered like the undone one (a restored version) stands for those faces.
    keeper.add([entry(['F4:post'])]);
    expect(readIntent(at)).toEqual({ entries: [entry(['F4:post'])], undone: [] });
  });

  it('hands the print check the loads it holds against the layers, of the bodies asked for', () => {
    const hook: IntentEntry = { kind: 'snapFit', body: 'Plate', faces: ['F5:hook'], at: [5, 0, 10], axis: [0, 0, 1], sizes: {}, role: { load: 'bend', direction: [0, 1, 0] } };
    const seat: IntentEntry = { ...entry(['F6:bore']), kind: 'insertSeat', role: { load: 'insert', pocketTop: [0, 0, 10] } };
    expect(layerLoadsOf([entry(['F4:post']), hook, seat, entry(['F7:post'], 'Lid')], ['Plate'])).toEqual([
      { kind: 'boss', body: 'Plate', load: 'tension', at: [0, 0, 10], axis: [0, 0, 1], faces: ['F4:post'] },
      { kind: 'snapFit', body: 'Plate', load: 'bend', at: [5, 0, 10], axis: [0, 0, 1], direction: [0, 1, 0], faces: ['F5:hook'] },
    ]);
    expect(clearanceResultSchema.safeParse({ overlaps: [], near: [], loads: layerLoadsOf([entry(['F4:post']), hook], ['Plate']) }).success).toBe(true);
  });

  it('hands the print check the pockets for bought parts, with the opening and the way out of it', () => {
    const seat: IntentEntry = { kind: 'nutTrap', body: 'Plate', faces: ['F6:trap'], at: [8, 0, 10], axis: [0, 0, 1], sizes: { size: 'M3', flats: 5.7, depth: 2.6 }, role: { load: 'insert', pocketTop: [8, 0, 10] } };
    const pockets = insertPocketsOf([entry(['F4:post']), seat, { ...seat, body: 'Lid' }], ['Plate']);
    expect(pockets).toEqual([{ kind: 'nutTrap', body: 'Plate', sizes: { size: 'M3', flats: 5.7, depth: 2.6 }, top: [8, 0, 10], axis: [0, 0, 1], faces: ['F6:trap'] }]);
    expect(clearanceResultSchema.safeParse({ overlaps: [], near: [], inserts: pockets }).success).toBe(true);
  });

  it('records the features added by a build and never fails it', async () => {
    let built = false;
    const run = (commands: { command: string }[]) =>
      Promise.resolve(
        commands.map(({ command }) =>
          command === 'document.inspect'
            ? { timeline: built ? [{ id: 1 }, { id: 4 }] : [{ id: 1 }] }
            : { faces: [{ name: 'F4:post:side:0', centroid: [0, 0, 14], area: 200, plane_normal: null, cylinder: { axis: [0, 0, 1] } }] },
        ),
      );
    const kept: IntentEntry[] = [];
    const record = await watchBuild(run, (entries) => kept.push(...entries), () => undefined);
    built = true;
    await record(plannedBlock({ block: 'boss', body: 'Plate', point: [0, 0, 10], size: 'M3', diameter: 9, height: 8 }));
    expect(kept.map((e) => e.faces)).toEqual([['F4:post']]);
    const lines: string[] = [];
    const broken = await watchBuild(() => Promise.reject(new Error('engine gone')), () => undefined, (line) => lines.push(line));
    await broken([]);
    expect(lines).toEqual(['intent not recorded: engine gone']);
  });
});
