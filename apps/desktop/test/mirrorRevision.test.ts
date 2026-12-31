import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { boughtParts, mirrorActiveDesign, MirrorScheduler, printGroupsOf, viewChords, withLogoGroups, type ControlRequester, type PartChecks } from '../src/main/solidcraft/mirror';
import { keepMeshes, readMesh } from '../src/main/solidcraft/meshCache';
import type { PartReference } from '../src/main/solidcraft/partReference';

describe('mirroring while the design changes', () => {
  it('names the revision from before its reads, so a change during them is mirrored again', async () => {
    let revision = 1;
    const client: ControlRequester = {
      request: <T,>(_method: string, params?: Record<string, unknown>): Promise<T> => {
        const commands = (params?.commands ?? []) as { command: string }[];
        const results = commands.map((step) => (step.command === 'document.revision' ? { document_id: 'doc', revision } : step.command === 'appearance.list' ? { bodies: {} } : step.command === 'document.inspect' ? { name: 'Part', bodies: [], sketches: [] } : {}));
        // The design changes right after its structure was read.
        if (commands.some((step) => step.command === 'document.inspect')) revision += 1;
        return Promise.resolve({ results } as T);
      },
    };
    const cache = mkdtempSync(join(tmpdir(), 'partbuddy-mirror-'));
    try {
      const mirrored = await mirrorActiveDesign(client, cache);
      // The structure is that of revision 1; revision 2 is still to be mirrored.
      expect(mirrored.revision).toBe(1);
    } finally {
      rmSync(cache, { recursive: true, force: true });
    }
  });
});

describe('meshes kept while a body stays as it is', () => {
  const cache = () => mkdtempSync(join(tmpdir(), 'partbuddy-mirror-'));
  /** Two boxes; `area` is what tells a changed body, `exported` what was meshed. */
  function boxes() {
    const area: Record<string, number> = { A: 600, B: 600 };
    const exported: string[] = [];
    let revision = 1;
    let between: (() => void) | undefined;
    const answer = ({ command, params }: { command: string; params: { body?: string; bodies?: string[]; path?: string } }): unknown => {
      const face = (name: string) => ({ index: 0, name: 'F1:+z', surface_type: 'plane', area: area[name], centroid: [0, 0, 0], point: [0, 0, 0], plane_normal: [0, 0, 1], cylinder: null, exact: true });
      if (command === 'document.revision') return { document_id: 'doc', revision };
      if (command === 'document.inspect') return { name: 'Part', bodies: [{ name: 'A' }, { name: 'B' }], sketches: [] };
      if (command === 'inspect.measure') return { bodies: (params.bodies ?? []).map((name) => ({ name, area_mm2: area[name], bbox: { min: [0, 0, 0], max: [10, 10, 10] } })) };
      if (command === 'model.faces') return { body: params.body, faces: [face(params.body ?? '')] };
      if (command === 'file.export') {
        const [name = ''] = params.bodies ?? [];
        exported.push(name);
        writeFileSync(params.path ?? '', `${name} ${String(area[name])}`);
      }
      return {};
    };
    const client: ControlRequester = {
      request: <T,>(_method: string, params?: Record<string, unknown>): Promise<T> => {
        const commands = (params?.commands ?? []) as Parameters<typeof answer>[0][];
        const results = commands.map(answer);
        if (commands[0]?.command === 'inspect.measure') between?.();
        return Promise.resolve({ results } as T);
      },
    };
    const meshes = async (dir: string, version?: string) => (await mirrorActiveDesign(client, dir, undefined, version)).bodies.map((body) => Buffer.from(body.mesh).toString());
    const change = (name: string, to: number) => {
      area[name] = to;
      revision += 1;
    };
    return { meshes, exported, change, during: (run: (() => void) | undefined) => (between = run) };
  }

  it('meshes only the body that changed, and none of them after a switch back', async () => {
    const dir = cache();
    try {
      const { meshes, exported, change } = boxes();
      expect(await meshes(dir, '0.77.0')).toEqual(['A 600', 'B 600']);
      change('B', 700);
      expect(await meshes(dir, '0.77.0')).toEqual(['A 600', 'B 700']);
      change('B', 600);
      expect(await meshes(dir, '0.77.0')).toEqual(['A 600', 'B 600']);
      expect(exported).toEqual(['A', 'B', 'B']);
      // Another SolidCraft meshes anew, and an unknown one always.
      await meshes(dir, '0.78.0');
      await meshes(dir);
      expect(exported).toHaveLength(7);
      expect(readdirSync(dir)).toEqual(['meshes']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('takes no kept mesh for a body that changes while the mirror reads', async () => {
    const dir = cache();
    try {
      const { meshes, change, during } = boxes();
      await meshes(dir, '0.77.0');
      during(() => {
        during(undefined);
        change('A', 900);
      });
      expect(await meshes(dir, '0.77.0')).toEqual(['A 900', 'B 600']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('drops the longest unused meshes over the limit', async () => {
    const dir = cache();
    try {
      for (const key of ['one', 'two', 'three']) {
        const file = join(dir, key);
        writeFileSync(file, Buffer.alloc(40));
        await keepMeshes(dir, [{ key, file }], 1000);
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      // Used again, the oldest stays.
      await readMesh(dir, 'one');
      const file = join(dir, 'four');
      writeFileSync(file, Buffer.alloc(40));
      await new Promise((resolve) => setTimeout(resolve, 20));
      await keepMeshes(dir, [{ key: 'four', file }], 100);
      expect(await readMesh(dir, 'two')).toBeNull();
      expect(await readMesh(dir, 'four')).toHaveLength(40);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('chords of the view meshes', () => {
  const box = (name: string, max: number[]) => ({ name, bbox: { min: [0, 0, 0], max } });

  it('takes 1e-4 of a large body and never goes under 0.01 mm for a small one', () => {
    const chords = viewChords({ bodies: [box('Plate', [300, 400, 0]), box('Screw', [5.5, 5.5, 11]), box('Huge', [1e8, 0, 0])] });
    expect(chords.get('Plate')).toBeCloseTo(0.05);
    expect(chords.get('Screw')).toBe(0.01);
    expect(chords.get('Huge')).toBe(1000);
  });

  it('leaves out a body without a box and reads nothing from a failed answer', () => {
    expect(viewChords({ bodies: [{ name: 'Open' }, box('Bad', [1, 2])] }).size).toBe(0);
    expect(viewChords(undefined).size).toBe(0);
  });
});

// As SolidCraft 0.40.1 measures a countersunk M3x10 and a 0.3 mm lid.
const SCREW = { volume_mm3: 89.91686929002658, area_mm2: 167.0365086545463, faces: 11, edges: 23, vertices: 15 };
const LID = { volume_mm3: 360.00000000000506, area_mm2: 2442, faces: 6, edges: 12, vertices: 8 };
// Each face as inspect.measure {items: [{type: "face", index}]} answers, by index.
const SCREW_FACES = Array.from({ length: 11 }, (_, index) => ({ items: [{ type: 'face', area_mm2: 4 + index, perimeter_mm: 9 + index, ...(index === 1 ? { radius: 1.5 } : {}) }] }));
const SCREW_REFERENCE: PartReference = {
  shape: { volume: SCREW.volume_mm3, area: SCREW.area_mm2, faces: 11, edges: 23, vertices: 15, faceAreas: SCREW_FACES.map((face) => face.items[0]?.area_mm2 ?? 0), perimeters: SCREW_FACES.map((face) => face.items[0]?.perimeter_mm ?? 0), radii: [1.5] },
  partNumber: 'ISO 10642 M3x10',
};

/**
 * A design as SolidCraft 0.40.1 answers after partbuddy_mechanism {kind: screw, head: countersunk}: two
 * screws, each a component, and a holder of the user's. `answer` replaces what a command answers
 * (an Error is thrown, `{failed}` fails the batch it is in).
 */
function design(answer: (command: string, component: number | undefined, call: number) => unknown = () => undefined) {
  const descriptions: Record<number, string> = { 2: 'Countersunk socket screw M3x10', 9: 'Countersunk socket screw M3x10', 16: 'Hex nut holder' };
  const answers: Record<string, unknown> = {
    'document.revision': { document_id: 'doc', revision: 1 },
    // Hidden bodies are not exported, so the fake needs no mesh. The metadata holds the list of names PartBuddy kept until the audit.
    'document.inspect': {
      name: 'Part',
      bodies: ['Block', 'Plate', 'Body1', 'Body2', 'Holder'].map((name) => ({ name, visible: false })),
      sketches: [],
      metadata: { 'io.github.manuelstaggl.partbuddy.standard-parts': { bodies: ['Holder'] } },
    },
    'component.list': {
      components: [
        { id: 0, parent: null, bodies: ['Block', 'Plate'] },
        { id: 2, parent: 0, bodies: ['Body1'] },
        { id: 9, parent: 0, bodies: ['Body2'] },
        { id: 16, parent: 0, bodies: ['Holder'] },
      ],
    },
    'parts.library': { families: [{ family: 'countersunk_socket_screw', name: 'Countersunk socket screw', sizes: [{ size: 'M3' }] }, { family: 'hex_nut', name: 'Hex nut', sizes: [{ size: 'M3' }] }] },
    'inspect.measure': { bodies: [{ name: 'Body1', ...SCREW }, { name: 'Body2', ...SCREW }] },
  };
  const calls: Record<string, number> = {};
  const logs: string[] = [];
  const client: ControlRequester = {
    request: <T,>(_method: string, params?: Record<string, unknown>): Promise<T> => {
      const commands = (params?.commands ?? []) as { command: string; params: { component?: number; items?: { index: number }[] } }[];
      const results: unknown[] = [];
      for (const step of commands) {
        // One face of a body is asked with inspect.measure too; here it goes by a name of its own.
        const face = step.command === 'inspect.measure' ? step.params.items?.[0]?.index : undefined;
        const name = face === undefined ? step.command : 'face';
        calls[name] = (calls[name] ?? 0) + 1;
        const given = answer(name, step.params.component, calls[name] ?? 0);
        if (given instanceof Error) return Promise.reject(given);
        if (given === 'no results') return Promise.resolve({ completed: 0, results: [] } as T);
        if (typeof given === 'object' && given !== null && 'failed' in given) return Promise.resolve({ completed: results.length, results, failed: { index: results.length, command: step.command, error: String(given.failed) } } as T);
        results.push(given ?? (face !== undefined ? SCREW_FACES[face] : step.command === 'component.metadata' ? { description: descriptions[step.params.component ?? -1] ?? null } : (answers[step.command] ?? {})));
      }
      return Promise.resolve({ completed: results.length, results } as T);
    },
  };
  const checks: PartChecks = { log: (message) => void logs.push(message), references: (parts) => Promise.resolve(new Map(parts.map((part) => [part.description, SCREW_REFERENCE]))) };
  const structure = async (given: PartChecks = checks) => {
    const cache = mkdtempSync(join(tmpdir(), 'partbuddy-mirror-'));
    try {
      return (await mirrorActiveDesign(client, cache, given)).structure;
    } finally {
      rmSync(cache, { recursive: true, force: true });
    }
  };
  const mirror = async (given: PartChecks = checks) => (await structure(given)).standardParts;
  return { mirror, structure, logs, calls, checks };
}

describe('parts printed together in the mirrored structure (audit G1)', () => {
  const mark = (label: string) => ({ [`io.github.manuelstaggl.partbuddy.together.${label}`]: { joint: 'Hinge' } });
  // Components 2, 4, 6 … each placed once, as occurrence id + 1, with a body of their own.
  const names = ['Box', 'Lid', 'Flap', 'Drawer', 'Loose', 'Lid (2)', 'Box (2)', 'Lid (3)'];
  const parts = names.map((name, i) => ({ id: 2 + 2 * i, bodies: [name] }));
  const listing = { components: parts.map((part) => ({ ...part, parent: 0, occurrences: [{ id: part.id + 1 }] })) };
  const joint = (a: string, b: string, suppressed = false) => ({ a: 3 + 2 * names.indexOf(a), b: 3 + 2 * names.indexOf(b), suppressed });

  it('groups the bodies of two components a joint joins and that share the mark of a hinge, chains of hinges as one', () => {
    // Box and lid by one hinge, lid and flap by another; the drawer's guide joins it to the box without a mark.
    const described = [mark('a'), { ...mark('a'), ...mark('b') }, mark('b'), {}, mark('c')].map((metadata) => ({ metadata }));
    const joints = { joints: [joint('Box', 'Lid'), joint('Lid', 'Flap'), joint('Box', 'Drawer')] };
    // In the order of the design's bodies, which print check, plate and export all keep (review of PR 366, K1).
    expect(printGroupsOf(parts.slice(0, 5), described, listing, joints, ['Flap', 'Lid', 'Box', 'Drawer', 'Loose'])).toEqual([['Flap', 'Lid', 'Box']]);
  });

  it('groups the very copy a hinge joins of a part placed more than once, also in each copy of a sub-assembly', () => {
    // As SolidCraft 0.77.0 lists it: "Sub" with two "Foot" is placed twice, a lid hangs on the second foot.
    const at = (component: number, id: number, name: string) => ({ component, id, name });
    const both = [{ metadata: mark('a') }, { metadata: mark('a') }];
    const group = (components: unknown[], feet: string[], order: string[]) => printGroupsOf([{ id: 2, bodies: feet }, { id: 9, bodies: ['Lid'] }], both, { components }, { joints: [{ a: 7, b: 10 }] }, order);
    const foot = { id: 2, parent: 5, children: [], occurrences: [at(2, 3, 'Foot:1'), at(2, 7, 'Foot:2')] };
    const lid = (parent: number) => ({ id: 9, parent, children: [], occurrences: [at(9, 10, 'Lid:1')] });
    expect(group([{ id: 0, parent: null, children: [at(2, 3, 'Foot:1'), at(2, 7, 'Foot:2'), at(9, 10, 'Lid:1')] }, { ...foot, parent: 0 }, lid(0)], ['Foot'], ['Foot', 'Foot (Foot:2)', 'Lid'])).toEqual([['Foot (Foot:2)', 'Lid']]);
    const sub = { id: 5, parent: 0, children: [at(2, 3, 'Foot:1'), at(2, 7, 'Foot:2'), at(9, 10, 'Lid:1')], occurrences: [at(5, 6, 'Sub:1'), at(5, 8, 'Sub:2')] };
    expect(group([{ id: 0, parent: null, children: [at(5, 6, 'Sub:1'), at(5, 8, 'Sub:2')] }, foot, sub, lid(5)], ['Foot'], ['Foot (Sub:1/Foot:2)', 'Lid', 'Foot (Sub:2/Foot:2)', 'Lid (Sub:2/Lid:1)'])).toEqual([
      ['Foot (Sub:1/Foot:2)', 'Lid'],
      ['Foot (Sub:2/Foot:2)', 'Lid (Sub:2/Lid:1)'],
    ]);
  });

  it('takes no mark without its joint: a copied lid, a hinge whose joint is gone or suppressed, one mark taken back (review of PR 366, S1, S2, K2)', () => {
    // The lid copied with its metadata (component.paste_new) carries the mark, but no joint joins it to the box.
    const copied = [mark('a'), mark('a'), {}, {}, {}, mark('a')].map((metadata) => ({ metadata }));
    expect(printGroupsOf(parts.slice(0, 6), copied, listing, { joints: [joint('Box', 'Lid')] }, names)).toEqual([['Box', 'Lid']]);
    // The pair copied with its joint is a hinge of its own, not part of the first.
    const pair = [mark('a'), mark('a'), {}, {}, {}, {}, mark('a'), mark('a')].map((metadata) => ({ metadata }));
    expect(printGroupsOf(parts, pair, listing, { joints: [joint('Box', 'Lid'), joint('Box (2)', 'Lid (3)')] }, names)).toEqual([['Box', 'Lid'], ['Box (2)', 'Lid (3)']]);
    expect(printGroupsOf(parts.slice(0, 2), copied, listing, { joints: [] }, names)).toEqual([]);
    expect(printGroupsOf(parts.slice(0, 2), copied, listing, { joints: [joint('Box', 'Lid', true)] }, names)).toEqual([]);
    expect(printGroupsOf(parts.slice(0, 2), [{ metadata: mark('a') }, {}], listing, { joints: [joint('Box', 'Lid')] }, names)).toEqual([]);
  });

  it('reads the marks once, only in a design with joints, and says so in the log when they cannot be read', async () => {
    const placed = { components: [{ id: 0, parent: null, bodies: ['Block', 'Plate'] }, { id: 2, parent: 0, bodies: ['Body1'], occurrences: [{ id: 3 }] }, { id: 9, parent: 0, bodies: ['Body2'], occurrences: [{ id: 10 }] }, { id: 16, parent: 0, bodies: ['Holder'], occurrences: [{ id: 17 }] }] };
    const hinge = { joints: [{ id: 20, name: 'Hinge', type: 'revolute', a: 10, b: 17, values: [{ unit: 'deg', value: 0, limits: [0, 180] }] }] };
    const marked = design((command, component) => (command === 'component.list' ? placed : command === 'joint.list' ? hinge : command === 'component.metadata' && (component === 9 || component === 16) ? { metadata: mark('a') } : undefined));
    expect((await marked.structure()).printGroups).toEqual([['Body2', 'Holder']]);
    // One read of the metadata serves the standard parts as well.
    expect(marked.calls['component.metadata']).toBe(3);
    // Without a joint nothing is grouped and the marks are not asked for again.
    const plain = design((command, component) => (command === 'component.list' ? placed : command === 'component.metadata' && (component === 9 || component === 16) ? { metadata: mark('a') } : undefined));
    expect((await plain.structure()).printGroups).toBeUndefined();
    const unread = design((command, _component, call) => (command === 'component.list' ? placed : command === 'joint.list' ? hinge : command === 'component.metadata' && call === 1 ? new Error('timed out') : undefined));
    expect((await unread.structure()).printGroups).toBeUndefined();
    expect(unread.logs).toContain('parts printed together could not be read (timed out); each body is checked on its own bed');
  });
});

describe('standard parts in the mirrored structure (audit S-01, G2 and its review)', () => {
  it('takes the countersunk screws of a screw joint for standard parts, and no body for its name in the design\'s metadata', async () => {
    const { mirror, logs, calls } = design();
    // "Hex nut holder" is no part of the library, and the old list of names in the metadata no longer counts (review 3).
    expect(await mirror()).toEqual(['Body1', 'Body2']);
    expect(logs).toEqual([]);
    // The library is read once per engine, not with every mirror (review 5).
    expect(await mirror()).toEqual(['Body1', 'Body2']);
    expect(calls['parts.library']).toBe(1);
  });

  it('takes marked placeholders in as standard parts and names them; a name the design lacks is ignored', async () => {
    const { structure, checks } = design();
    const told = await structure({ ...checks, placeholders: () => ['Block', 'Gone', 'Body1'] });
    expect(told.standardParts).toEqual(['Body1', 'Body2', 'Block']);
    expect(told.placeholders).toEqual(['Block', 'Body1']);
    expect((await structure()).placeholders).toBeUndefined();
  });

  it('keeps a body printed that is described as a part but is not shaped like it', async () => {
    // Body2 with a plate joined on: the description still says screw, the body is something else.
    const joined = design((command) => (command === 'inspect.measure' ? { bodies: [{ name: 'Body1', ...SCREW }, { name: 'Body2', ...LID }] } : undefined));
    expect(await joined.mirror()).toEqual(['Body1']);
    expect(joined.logs).toHaveLength(1);
    expect(joined.logs[0]).toContain('body "Body2" is described as "Countersunk socket screw M3x10" but is not that part');
    // Only the screw's faces were asked for one by one: the lid's count already differs.
    expect(joined.calls.face).toBe(11);

    // Volume, area and counts of the screw, but one face of another size (second review, point 3): the 14th face asked for is Body2's third.
    const twin = design((command, _component, call) => (command === 'face' && call === 14 ? { items: [{ type: 'face', area_mm2: 6.5, perimeter_mm: 11 }] } : undefined));
    expect(await twin.mirror()).toEqual(['Body1']);
    expect(twin.logs[0]).toContain('body "Body2" is described as "Countersunk socket screw M3x10" but is not that part');

    const unread = design((command, _component, call) => (command === 'face' && call === 14 ? { failed: 'no face 2' } : undefined));
    expect(await unread.mirror()).toEqual([]);
    expect(unread.logs).toEqual(['standard parts could not be told from printed bodies (inspect.measure failed: no face 2); every body counts as printed']);
  });

  it('says so in the log when parts.library fails or is empty, and reads it again with the next mirror (review 5)', async () => {
    // Mirror by mirror: the batch fails, the request is rejected, no results come back, the library is empty; then it is there.
    const failures = [{ failed: 'unknown command `parts.library`' }, new Error('timed out'), 'no results', { families: [] }];
    const { mirror, logs, calls } = design((command, _component, call) => (command === 'parts.library' ? failures[call - 1] : undefined));
    for (let n = 0; n < failures.length; n += 1) expect(await mirror()).toEqual([]);
    expect(logs).toEqual([
      'standard parts cannot be told from printed bodies: parts.library failed (unknown command `parts.library`); every body counts as printed',
      'standard parts cannot be told from printed bodies: parts.library failed (timed out); every body counts as printed',
      'standard parts cannot be told from printed bodies: parts.library lists no families; every body counts as printed',
      'standard parts cannot be told from printed bodies: parts.library lists no families; every body counts as printed',
    ]);
    expect(await mirror()).toEqual(['Body1', 'Body2']);
    expect(calls['parts.library']).toBe(5);
  });

  it('leaves nothing unchecked when parts.library fails, so an export is not held up by it (last review, 3)', async () => {
    const listing = { components: [{ id: 0, parent: null, bodies: ['Block'] }, { id: 2, parent: 0, bodies: ['Body1'] }] };
    const none = { bought: [], pending: [], unchecked: [], unverified: [] };
    const asked: string[] = [];
    for (const answer of [() => Promise.resolve({ completed: 0, results: [], failed: { index: 0, command: 'parts.library', error: 'unknown command' } }), () => Promise.reject(new Error('timed out'))]) {
      const client: ControlRequester = {
        request: <T,>(_method: string, params?: Record<string, unknown>): Promise<T> => {
          asked.push(...((params?.commands ?? []) as { command: string }[]).map((step) => step.command));
          return answer() as Promise<T>;
        },
      };
      expect(await boughtParts(client, listing, { log: () => undefined, references: () => new Map() })).toEqual(none);
    }
    // Nothing else is asked of an engine without a library.
    expect(asked).toEqual(['parts.library', 'parts.library']);
  });

  it('counts every body as printed, with a line in the log, when a component cannot be read, measured or held against SolidCraft\'s part', async () => {
    const unread = design((command, component) => (command === 'component.metadata' && component === 9 ? { failed: 'no component `9`' } : undefined));
    expect(await unread.mirror()).toEqual([]);
    expect(unread.logs).toEqual(['standard parts could not be told from printed bodies (component.metadata failed: no component `9`); every body counts as printed']);

    const unmeasured = design((command) => (command === 'inspect.measure' ? { failed: 'no body `Body2`' } : undefined));
    expect(await unmeasured.mirror()).toEqual([]);
    expect(unmeasured.logs).toEqual(['standard parts could not be told from printed bodies (inspect.measure failed: no body `Body2`); every body counts as printed']);

    // solidcraft-cli is missing: nothing to hold the bodies against.
    const unbuilt = design();
    expect(await unbuilt.mirror({ ...unbuilt.checks, references: () => Promise.reject(new Error('SolidCraft is installed without solidcraft-cli')) })).toEqual([]);
    expect(unbuilt.logs).toEqual(['standard parts could not be told from printed bodies (SolidCraft is installed without solidcraft-cli); every body counts as printed']);

    // SolidCraft built the description as something else (or not at all): no reference for it.
    const unknown = design();
    expect(await unknown.mirror({ ...unknown.checks, references: () => new Map() })).toEqual([]);
    expect(unknown.logs).toHaveLength(2);
  });

  it('does not wait for a part SolidCraft is still building: its body counts as printed until the mirror after', async () => {
    const { structure, logs, checks } = design();
    let built = false;
    const references: PartChecks['references'] = (parts) => new Map(parts.map((part) => [part.description, built ? SCREW_REFERENCE : { building: true as const }]));
    // Neither standard parts nor printed for this moment: the print check leaves the bodies in `pendingParts` out (third review, c).
    expect(await structure({ ...checks, references })).toMatchObject({ standardParts: [], pendingParts: ['Body1', 'Body2'] });
    expect(logs).toEqual([
      'body "Body1" is described as "Countersunk socket screw M3x10", which SolidCraft is building to hold it against: it is neither printed nor bought until then',
      'body "Body2" is described as "Countersunk socket screw M3x10", which SolidCraft is building to hold it against: it is neither printed nor bought until then',
    ]);
    built = true;
    const after = await structure({ ...checks, references });
    expect(after.standardParts).toEqual(['Body1', 'Body2']);
    expect(after.pendingParts).toBeUndefined();
    // A part that could not be built, or that SolidCraft refuses, is printed again and checked: no body stays out for good.
    for (const state of [{ failed: 'no answer within 22 s' }, { refused: '`length` must be 0…2000 mm' }]) {
      const lost = await structure({ ...checks, references: (parts) => new Map(parts.map((part) => [part.description, state])) });
      expect(lost.standardParts).toEqual([]);
      expect(lost.pendingParts).toBeUndefined();
    }
  });
});

describe('mirroring once more when a reference was built', () => {
  const revision = (n: number) => ({ documentId: 'd', revision: n, designName: '', bodies: [], sketches: [], structure: { features: [], marker: null, bodies: [], sketches: [] }, history: { undo: 0, redo: 0 }, mirrorMs: 1 });

  it('mirrors the delivered revision again, once however often it is asked, and once more after a mirror that was running', async () => {
    let calls = 0;
    let release: (() => void) | null = null;
    const scheduler = new MirrorScheduler(
      async () => {
        calls += 1;
        await new Promise<void>((done) => {
          release = done;
        });
        return revision(1);
      },
      { started: () => undefined, delivered: () => undefined, failed: () => undefined, idle: () => undefined },
    );
    const finish = async (expected: number) => {
      await vi.waitFor(() => expect(calls).toBe(expected));
      (release as unknown as () => void)();
      await new Promise((done) => setTimeout(done, 20));
    };
    // Nothing mirrored yet: nothing to mirror again.
    scheduler.refresh();
    expect(calls).toBe(0);
    scheduler.request({ documentId: 'd', revision: 1 });
    await finish(1);
    // The same revision asked for again is not mirrored; a built reference mirrors it once more.
    scheduler.request({ documentId: 'd', revision: 1 });
    expect(calls).toBe(1);
    scheduler.refresh();
    await vi.waitFor(() => expect(calls).toBe(2));
    // While that mirror runs, three more references arrive: one mirror follows, not three.
    scheduler.refresh();
    scheduler.refresh();
    scheduler.refresh();
    await finish(2);
    await finish(3);
    expect(calls).toBe(3);
  });

  it('does not lose a reference built while a mirror fails, and mirrors nothing again after a reset (third review, e)', async () => {
    let calls = 0;
    const failures: string[] = [];
    const steps: ((fail: boolean) => void)[] = [];
    const scheduler = new MirrorScheduler(
      async () => {
        calls += 1;
        const fail = await new Promise<boolean>((done) => steps.push(done));
        if (fail) throw new Error('engine busy');
        return revision(1);
      },
      { started: () => undefined, delivered: () => undefined, failed: (error) => failures.push(error.message), idle: () => undefined },
    );
    const end = async (expected: number, fail: boolean) => {
      await vi.waitFor(() => expect(calls).toBe(expected));
      steps.shift()?.(fail);
      await new Promise((done) => setTimeout(done, 20));
    };
    scheduler.request({ documentId: 'd', revision: 1 });
    await vi.waitFor(() => expect(calls).toBe(1));
    // The reference arrives while the first mirror runs; that mirror fails.
    scheduler.refresh();
    await end(1, true);
    expect(failures).toEqual(['engine busy']);
    // It is tried once more for the reference, and only once when that fails too.
    await end(2, true);
    expect(calls).toBe(2);
    scheduler.request({ documentId: 'd', revision: 2 });
    await end(3, false);
    // After a reset (another design) an old reference mirrors nothing.
    scheduler.reset();
    scheduler.refresh();
    await new Promise((done) => setTimeout(done, 20));
    expect(calls).toBe(3);
  });

  it('hands a body that waited for its part back to the print check when the mirror after fails, and tries that mirror a few times only (last review, 1 and 6)', async () => {
    const pending = { ...revision(1), structure: { ...revision(1).structure, pendingParts: ['Nut'] } };
    const outcomes: (ReturnType<typeof revision> | Error)[] = [pending];
    const delivered: (string[] | undefined)[] = [];
    const timers: (() => void)[] = [];
    let called = 0;
    let calls = 0;
    const scheduler = new MirrorScheduler(
      () => {
        calls += 1;
        const outcome = outcomes.shift() ?? new Error('engine busy');
        return outcome instanceof Error ? Promise.reject(outcome) : Promise.resolve(outcome);
      },
      { started: () => undefined, delivered: (mirrored) => delivered.push(mirrored.structure.pendingParts), failed: () => undefined, idle: () => undefined },
      (callback) => {
        timers.push(callback);
        return () => (called += 1);
      },
    );
    const settle = () => new Promise((done) => setTimeout(done, 20));
    scheduler.request({ documentId: 'd', revision: 1 });
    await settle();
    expect(delivered).toEqual([['Nut']]);
    // The part is built, the mirror that would say what the body is fails: the body is checked as a printed one.
    scheduler.refresh();
    await settle();
    expect(delivered).toEqual([['Nut'], undefined]);
    // That mirror is still owed: it is tried three times, then no timer is left.
    for (let n = 0; n < 3; n += 1) {
      expect(timers).toHaveLength(n + 1);
      timers[n]?.();
      await settle();
    }
    expect(timers).toHaveLength(3);
    expect(calls).toBe(5);
    expect(delivered).toHaveLength(2);
    // A mirror that works ends the debt; a reset calls a waiting timer off.
    outcomes.push(pending);
    scheduler.refresh();
    await settle();
    scheduler.refresh();
    await settle();
    expect(delivered).toEqual([['Nut'], undefined, ['Nut'], undefined]);
    expect(timers).toHaveLength(4);
    scheduler.reset();
    expect(called).toBe(1);
  });
});

describe('a logo in colours and its part as one object for the slicer', () => {
  const face = (planeNormal: [number, number, number], point: [number, number, number]) => ({ index: 0, name: 'F', exact: true, area: 1, centroid: point, point, planeNormal });
  const box = (min: number[], max: number[]) => ({ min, max });
  const boxes = new Map([
    ['Case', box([0, 0, 0], [40, 40, 20])],
    ['Lid', box([0, 0, 20], [40, 40, 23])],
    ['Badge 000000 1', box([10, 10, 22.4], [20, 20, 23])],
    ['Star ff0000 1', box([10, 10, 23], [20, 20, 24])],
    ['Star ff0000 2', box([80, 0, 0], [90, 10, 2])],
    ['Star 00ff00 1', box([90, 0, 0], [99, 10, 2])],
    ['Through 0000ff 1', box([30, 30, 20], [35, 35, 23])],
  ]);
  const bodies = [
    { name: 'Case', faces: [face([0, 0, 1], [1, 1, 20])] },
    // The pocket's floor and the lid's top.
    { name: 'Lid', faces: [face([0, 0, 1], [15, 15, 22.4]), face([0, 0, 1], [1, 1, 23]), face([0, 0, -1], [1, 1, 20])] },
    { name: 'Badge 000000 1', faces: [face([0, 0, 1], [15, 15, 23]), face([0, 0, -1], [15, 15, 22.4])] },
    { name: 'Star ff0000 1', faces: [face([0, 0, -1], [15, 15, 23])] },
    { name: 'Star ff0000 2', faces: [face([0, 0, -1], [85, 5, 0])] },
    { name: 'Star 00ff00 1', faces: [face([0, 0, -1], [95, 5, 0])] },
    { name: 'Through 0000ff 1', faces: [] },
  ];
  const sketches = ['SVG-Logo Badge', 'SVG-Logo Star', 'SVG-Logo Through'];

  it('puts inlaid, raised and through pieces behind the body they touch, and a badge of its own together', () => {
    // The part comes first: where parts of an object overlap, the slicer lets the later one win.
    expect(withLogoGroups([], bodies, boxes, sketches)).toEqual([
      ['Lid', 'Badge 000000 1', 'Star ff0000 1', 'Through 0000ff 1'],
      ['Star ff0000 2', 'Star 00ff00 1'],
    ]);
  });

  it('joins a hinge the part belongs to, and leaves a design without a logo as it is', () => {
    expect(withLogoGroups([['Case', 'Lid']], bodies.slice(0, 3), boxes, sketches)).toEqual([['Case', 'Lid', 'Badge 000000 1']]);
    expect(withLogoGroups([['Case', 'Lid']], bodies.slice(0, 2), boxes, sketches)).toEqual([['Case', 'Lid']]);
    expect(withLogoGroups([], bodies.slice(0, 3), boxes, [])).toEqual([]);
  });
});
