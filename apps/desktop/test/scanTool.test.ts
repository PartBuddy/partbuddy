import { describe, expect, it } from 'vitest';

import type { UpstreamTools } from '../src/main/agents/gateProxy';
import { ASK_TOOL } from '../src/main/agents/questions';
import { SCAN_TOOL, ScanDesk, withScanTool } from '../src/main/agents/scanTool';
import { changesDesign } from '../src/main/agents/workLog';
import type { ScanAsk, ScanEntry, ScanSketchRequest } from '../src/shared/scan';
import { DEFAULT_PRINTER } from '../src/shared/toolFit';

const upstream: UpstreamTools = { instructions: () => undefined, listTools: () => Promise.resolve([]), callTool: () => Promise.reject(new Error('unused')) };
const PLUG: ScanEntry = { id: 'scan-a1', name: 'Plug', format: 'ply', unit: 'mm', control: { scan: 20.02, real: 20 } };

const SIZE = { id: 'scan-a1', min: [0, 0, 0], max: [40, 20, 30], triangles: 1000 };

function setup(scans: ScanEntry[], answers: Partial<Record<ScanAsk['ask'], unknown>>, cut: number | null = 7, putBack: unknown[] = [], pictures = true, refusals = 0) {
  let refused = 0;
  const asked: ScanAsk[] = [];
  const cuts: string[] = [];
  const sketches: ScanSketchRequest[] = [];
  const forms: string[] = [];
  const stood: string[] = [];
  const desk: ScanDesk = new ScanDesk((id, ask) => {
    if (ask.ask !== 'sizes') asked.push(ask);
    desk.answer(id, ask.ask === 'sizes' ? { ok: true, result: [{ ...SIZE, putBack }] } : ask.ask in answers ? { ok: true, result: answers[ask.ask] } : { ok: false, message: 'still being read' });
  });
  const tools = withScanTool(upstream, {
    scans: () => scans,
    desk,
    printer: () => DEFAULT_PRINTER,
    bodies: () => ['Holder'],
    cut: (body) => {
      cuts.push(body);
      return Promise.resolve(cut);
    },
    sketch: (request) => {
      sketches.push(request);
      return Promise.resolve({ sketch: 'Section Z 5', profiles: request.loops.length });
    },
    freeform: (_, name) => {
      forms.push(name);
      if (refused < refusals) {
        refused += 1;
        return Promise.reject(new Error('folds over'));
      }
      return Promise.resolve(cut === null ? null : { body: name, revision: cut });
    },
    revision: () => Promise.resolve(9),
    pictures: () => pictures,
    standing: {
      plan: (body, way, others) => (way[0] === 1 ? Promise.reject(new Error('no flat face')) : Promise.resolve({ said: `PartBuddy itself stands "${body}".`, keep: () => stood.push(`${body} ${way.join()} ${others?.join() ?? '-'}`) })),
      forget: (body) => stood.push(`${body} elsewhere`),
    },
  });
  const call = async (args: Record<string, unknown>) => {
    const result = await tools.callTool(SCAN_TOOL, args);
    return { text: String(result.content[0]?.text), failed: result.isError === true, image: result.content[1] };
  };
  return { tools, asked, cuts, sketches, forms, stood, call };
}

const HULL = { stl: new Uint8Array(200), step: 0.4, filled: 0.12 };
const SECTION = {
  loops: [
    { curves: [{ kind: 'line', from: [0, 0], to: [10, 0] }, { kind: 'arc', from: [10, 0], through: [5, 5], to: [0, 0], guess: true }], gaps: [{ from: [10, 0], to: [10, 2], length: 2 }] },
    { curves: [{ kind: 'circle', centre: [5, 2], radius: 1.5 }], gaps: [] },
  ],
  stray: 0.2,
  usual: 0.05,
  designed: false,
  putBack: [],
};
const pocket = { action: 'pocket', body: 'Holder', opening: 'top', stands: 'table', down: [0, 1, -2] };

describe('partbuddy_scan', () => {
  it('waits for a scan that goes along with a body before it answers', async () => {
    const { asked, call } = setup([{ ...PLUG, follows: { faces: [{ name: 'F1:+x', area: 1, centroid: [0, 0, 0] }] } }], { settled: null, section: SECTION });
    await call({ action: 'section', axis: 'z', at: 5 });
    expect(asked).toEqual([{ ask: 'settled', revision: 9 }, { ask: 'section', scan: 'scan-a1', axis: 'z', at: 5 }]);
  });

  it('shows the thing sitting in a stand, says where it does not rest, and takes it out again', async () => {
    const wish = { action: 'seat', body: 'Holder', up: [0, 1, 0.2], front: [0, 0, 1], point: [0, 10, 60], stands: 'table' };
    const seat = { min: [-30, -20, 5], max: [30, 40, 110], moved: 2.5, turned: 4, least: -0.1 };
    const { asked, call } = setup([PLUG], { seat });
    expect((await call(wish)).text).toContain('"Plug" now sits in "Holder" in the view: from [-30, -20, 5] to [30, 40, 110] mm, 2.5 mm and 4° from what you named.');
    expect(asked).toEqual([{ ask: 'seat', scan: 'scan-a1', into: { body: 'Holder', revision: 9, up: wish.up, front: wish.front, point: wish.point } }]);
    expect((await call({ action: 'seat' })).text).toContain('lies as before');
    expect(asked.at(-1)).toEqual({ ask: 'seat', scan: 'scan-a1', into: null });
    expect((await call({ action: 'seat', body: 'Holder' })).failed).toBe(true);
    expect((await call({ ...wish, body: 'Nothing' })).text).toContain('No such body: "Nothing"');
    expect((await setup([PLUG], { seat: null }).call(wish)).text).toContain('does not come to rest');
    // Nothing of the design changes, so it is no step of it.
    expect(changesDesign(SCAN_TOOL, wish)).toBe(false);
  });

  it('cuts with the fit of the material and the extra for a scan, and says the room it measured', async () => {
    const { asked, cuts, call } = setup([PLUG], { hull: HULL, room: { least: 0.21, low: 0.38, tight: 0 } });
    const { text, failed } = await call(pocket);
    expect(failed).toBe(false);
    expect(cuts).toEqual(['Holder']);
    expect(asked).toEqual([
      { ask: 'hull', scan: 'scan-a1', clearance: 0.4, opening: [0, 0, 1] },
      { ask: 'room', scan: 'scan-a1', body: 'Holder', clearance: 0.4, revision: 7 },
    ]);
    expect(text).toContain('at least 0.21 mm of room, 0.38 mm or more at 99 %');
    expect(text).toContain('12 % of the hull');
  });

  it('cuts and seats nothing before it knows how the holder stands, and has it stood up only once it is cut', async () => {
    const answers = { hull: HULL, room: { least: 0.21, low: 0.38, tight: 0 } };
    const { cuts, stood, call } = setup([PLUG], answers);
    for (const [args, said] of [[{ stands: undefined }, '`stands`'], [{ down: undefined }, '`down`'], [{ down: [1, 0, 0] }, 'no flat face']] as const) expect(await call({ ...pocket, ...args })).toMatchObject({ failed: true, text: expect.stringContaining(said) as string });
    expect([cuts, stood]).toEqual([[], []]);
    expect((await call({ ...pocket, with: ['Lip'] })).text).toContain('PartBuddy itself stands "Holder".');
    expect((await call({ ...pocket, stands: 'elsewhere', down: undefined })).failed).toBe(false);
    expect(stood).toEqual(['Holder 0,1,-2 Lip', 'Holder elsewhere']);
    const late = setup([PLUG], answers, null);
    await late.call(pocket);
    expect(late.stood).toEqual([]);
    // What only bears the thing is built upright: it may still float.
    const seated = setup([PLUG], { seat: { min: [0, 0, 0], max: [1, 1, 1], moved: 0, turned: 0, least: 0 } });
    await seated.call({ action: 'seat', body: 'Holder', up: [0, 0, 1], front: [0, -1, 0], point: [0, 0, 9], stands: 'table' });
    expect(seated.stood).toEqual(['Holder 0,0,-1 -']);
  });

  it('cuts with an unchecked scale and says so, and nothing with the body unknown, or SolidCraft out of time', async () => {
    const open = setup([{ id: PLUG.id, name: PLUG.name, format: PLUG.format, unit: PLUG.unit }], { hull: HULL, room: { least: 0.21, low: 0.38, tight: 0 } });
    expect(await open.call(pocket)).toMatchObject({ failed: false, text: expect.stringContaining('scale NOT checked') as string });
    expect((await setup([PLUG], { hull: HULL }).call({ ...pocket, body: 'Lid' })).text).toContain('Bodies of the design: Holder');
    expect(await setup([PLUG], { hull: HULL }, null).call(pocket)).toMatchObject({ failed: true, text: expect.stringContaining('as before') as string });
  });

  it('asks which of several scans, passes on why the view cannot answer, and refuses an answer it cannot read', async () => {
    const two = setup([PLUG, { ...PLUG, id: 'scan-b2', name: 'Pin' }], {});
    expect((await two.call({ action: 'faces' })).text).toBe('Say which scan: "Plug" (scan-a1), "Pin" (scan-b2).');
    expect(await two.call({ action: 'faces', scan: 'Pin' })).toMatchObject({ failed: true, text: 'still being read' });
    expect((await setup([PLUG], { faces: { faces: [{ surface: 'round' }], open: null, designed: false } }).call({ action: 'faces' })).text).toContain('cannot read');
    expect((await call0({ action: 'faces' })).text).toContain('no 3D scan');
  });

  it('writes faces and sections as sizes', async () => {
    const { call } = setup([PLUG], {
      faces: { faces: [{ surface: { kind: 'cylinder', origin: [0, 0, 0], axis: [0, 0, 1], radius: 4 }, point: [4, 0, 1], spread: 0.031, hollow: true, round: 90, area: 210.4, putBack: 0 }], open: { facing: [0, 1, 0], area: 1439.1 }, designed: false },
      section: SECTION,
    });
    expect((await call({ action: 'faces' })).text).toContain('- hole Ø 8 mm, axis [0, 0, 1] through [0, 0, 0]; at [4, 0, 1], 210 mm², spread 0.03 mm, only 90° of the way round scanned: size unsure');
    expect((await call({ action: 'faces' })).text).toContain('NOT SCANNED: about 1439 mm² of the part facing [0, 1, 0]');
    const { text } = await call({ action: 'section', axis: 'z', at: 5 });
    expect(text).toContain('- outline 1, 2 curve(s), 1 gap(s) closed by guess: 2 mm from [10, 0] to [10, 2]: line [0, 0] to [10, 0]; GUESSED arc [10, 0] over [5, 5] to [0, 0], R 5');
    expect(text).toContain('- outline 2, 1 curve(s): circle Ø 3 round [5, 2]');
  });

  it('gives the rules for a rebuild with the first sizes, not with every face', async () => {
    const face = { surface: { kind: 'plane', origin: [0, 0, 0], normal: [0, 0, 1] }, point: [0, 0, 0], spread: 0.02, hollow: false, round: 360, putBack: 0 };
    const askew = async (lean?: number) => (await setup([PLUG], { faces: { faces: [face], open: null, designed: false, lean } }).call({ action: 'faces' })).text.includes('stands askew by about 2.5°');
    expect(await askew(2.46)).toBe(true);
    expect(await askew(0.9)).toBe(false);
    expect(await askew()).toBe(false);
    const { call } = setup([PLUG], { faces: { faces: [face], open: null, designed: false } });
    expect((await call({ action: 'faces' })).text).toContain('ask with ' + ASK_TOOL + ' only for the sizes a fit depends on');
    expect((await call({ action: 'faces', point: [0, 0, 0] })).text).not.toContain('To rebuild');
    expect((await setup([PLUG], { faces: { faces: [], open: null, designed: false } }).call({ action: 'faces' })).text).toContain('inserted as a part');
  });

  it('has the sizes of a designed model rounded and asks for no caliper, and leaves a scan its own rules', async () => {
    const hole = { surface: { kind: 'cylinder', origin: [0, 0, 0], axis: [0, 0, 1], radius: 5.9233 }, point: [5.9, 0, 1], spread: 0.0348, hollow: true, round: 360, area: 210.4, putBack: 0 };
    const model: ScanEntry = { id: 'scan-a1', name: 'Holder', format: '3mf', unit: 'mm', control: 'stated' };
    const read = async (designed: boolean) => (await setup([model], { faces: { faces: [hole], open: null, designed } }).call({ action: 'faces' })).text;
    const text = await read(true);
    expect(text).toContain('scale stated by the file');
    expect(text).toContain('hole Ø 11.85 mm');
    expect(text).toContain('corners lie on about Ø 12 mm');
    expect(text).toContain('12 for 11.97');
    expect(text).not.toContain('caliper or');
    const scanned = await read(false);
    expect(scanned).not.toContain('12 for 11.97');
    expect(scanned).not.toContain('corners lie');
    expect(scanned).toContain('need the caliper');
    expect((await setup([model], { section: { ...SECTION, designed: true } }).call({ action: 'section', axis: 'z', at: 5 })).text).toContain('designed model, not a scan');
  });

  it('keeps the outlines asked for as a sketch', async () => {
    const { call, sketches } = setup([PLUG], { section: SECTION });
    expect((await call({ action: 'sketch', axis: 'z', at: 5, outlines: [2] })).text).toContain('"Section Z 5", 1 closed profile(s)');
    expect(sketches).toEqual([{ axis: 'z', at: 5, loops: [SECTION.loops[1]?.curves], extrude: null }]);
    expect(await call({ action: 'sketch', axis: 'z', at: 5, outlines: [3] })).toMatchObject({ failed: true, text: 'No outline 3 there: the section has 2.' });
    const open = setup([{ id: PLUG.id, name: PLUG.name, format: PLUG.format, unit: PLUG.unit }], { section: SECTION });
    expect((await open.call({ action: 'sketch', axis: 'z', at: 5 })).text).toContain('scale NOT checked');
    expect(open.sketches).toHaveLength(1);
  });

  it('says how far the rebuilt body is off, and where material is missing or too much', async () => {
    const { asked, call } = setup([PLUG], { deviation: { middle: 0.01, usual: 0.12, within: { tenth: 0.9, quarter: 0.98 }, apart: 0.2, worst: [{ at: [1, 2, 3], off: 1.25, area: 30.2, facing: [0, 0, 1] }, { at: [4, 5, 6], off: -0.4, area: 0.2, facing: [1, 0, 0] }] } });
    const { text } = await call({ action: 'deviation', body: 'Holder' });
    expect(asked).toEqual([{ ask: 'deviation', scan: 'scan-a1', body: 'Holder', revision: 9 }]);
    expect(text).toContain('95 % within 0.12 mm, 90 % within 0.1 mm');
    expect(text).toContain('20 % of the scan lies more than 3 mm away');
    expect(text).toContain('- +1.25 mm at [1, 2, 3], over 30 mm² facing [0, 0, 1]\n- -0.4 mm at [4, 5, 6], a spot facing [1, 0, 0]');
    expect((await setup([PLUG], { deviation: null }).call({ action: 'deviation', body: 'Holder' })).text).toContain('nowhere near');
  });

  it('says in every answer what of the scan was put back and never scanned', async () => {
    const box = { min: [30, 0, 10], max: [40, 20, 30] };
    const face = { surface: { kind: 'plane', origin: [0, 0, 0], normal: [0, 0, 1] }, point: [35, 5, 30], spread: 0.02, hollow: false, round: 360, area: 80 };
    const { call } = setup(
      [PLUG],
      {
        faces: { faces: [{ ...face, putBack: 1 }, { ...face, putBack: 0.4 }, { ...face, putBack: 0 }], open: null, designed: false },
        section: { ...SECTION, putBack: [{ min: [30, 0], max: [40, 20] }] },
        deviation: { middle: 0, usual: 0.1, within: { tenth: 0.9, quarter: 1 }, apart: 0, worst: [{ at: [40.1, 3, 20], off: 0.4, area: 5, facing: [1, 0, 0] }, { at: [1, 3, 20], off: 0.3, area: 5, facing: [1, 0, 0] }] },
        hull: HULL,
        room: { least: 0.21, low: 0.38, tight: 0 },
      },
      7,
      [box],
    );
    const line = 'not scanned: the scan within [30, 0, 10] to [40, 20, 30]';
    expect((await call({ action: 'list' })).text).toContain('PUT BACK, not scanned: within [30, 0, 10] to [40, 20, 30]');
    const faces = (await call({ action: 'faces' })).text;
    expect(faces).toContain(line);
    expect(faces.match(/PUT BACK, not scanned\n|% of it PUT BACK/g)).toHaveLength(2);
    expect((await call({ action: 'section', axis: 'z', at: 20 })).text).toContain('the curves within [30, 0] to [40, 20]');
    expect((await call({ action: 'sketch', axis: 'z', at: 20 })).text).toContain('put back, not scanned');
    const deviation = (await call({ action: 'deviation', body: 'Holder' })).text;
    expect(deviation).toContain(line);
    expect(deviation.match(/, PUT BACK$/gm)).toHaveLength(1);
    expect((await call(pocket)).text).toContain(line);
  });

  it('shows the scan where the route shows pictures, and does not offer it elsewhere', async () => {
    const { tools, asked, call } = setup([PLUG], { picture: new Uint8Array([1, 2, 3]) });
    const { text, image } = await call({ action: 'picture', side: 'top' });
    expect(asked).toEqual([{ ask: 'picture', scan: 'scan-a1', side: 'top' }]);
    expect(text).toContain('"Plug" from the top');
    expect(image).toEqual({ type: 'image', data: 'AQID', mimeType: 'image/jpeg' });
    expect(JSON.stringify(await tools.listTools())).toContain('picture');
    const blind = setup([PLUG], { picture: new Uint8Array([1]) }, 7, [], false);
    expect(JSON.stringify(await blind.tools.listTools())).not.toContain('"picture');
    expect((await blind.call({ action: 'picture' })).failed).toBe(true);
    expect(blind.asked).toEqual([]);
  });

  it('only offers the user what broke off, and asks for sizes where the part does not show it', async () => {
    const point = [35, 5, 10];
    const { asked, call } = setup([PLUG], { restore: [{ source: { kind: 'mirror' }, share: 0.97, min: [30, 0, 10], max: [40, 20, 30] }, { source: { kind: 'turn', count: 6 }, share: 0.84, min: [30, 0, 10], max: [40, 20, 28] }] });
    const { text } = await call({ action: 'restore', point });
    expect(asked).toEqual([{ ask: 'restore', scan: 'scan-a1', at: point }]);
    expect(text).toContain('nothing is put back yet');
    expect(text).toContain('- 1: mirrored from the other side of the part, [30, 0, 10] to [40, 20, 30], 97 %');
    expect(text).toContain('- 2: taken from the 6 repeats round the part');
    const none = (await setup([PLUG], { restore: [] }).call({ action: 'restore', point })).text;
    expect(none).toContain(`ask the user with ${ASK_TOOL} for the sizes`);
    expect(none).toContain('call it a guess');
    expect((await call({ action: 'restore' })).failed).toBe(true);
  });

  it('ends open questions at once when the view stops, and asks again only when the new one listens', async () => {
    const sent: number[] = [];
    const desk = new ScanDesk((id) => sent.push(id));
    const open = desk.ask({ ask: 'sizes' });
    desk.viewGone();
    await expect(open).rejects.toThrow('loading again');
    await expect(desk.ask({ ask: 'sizes' })).rejects.toThrow('call again');
    expect(sent).toHaveLength(1);
    desk.viewReady();
    const next = desk.ask({ ask: 'sizes' });
    desk.answer(2, { ok: true, result: [] });
    await expect(next).resolves.toEqual([]);
  });

  it('says that the pocket is cut when only its room could not be measured', async () => {
    const { cuts, call } = setup([PLUG], { hull: HULL });
    expect(await call(pocket)).toMatchObject({ failed: true, text: expect.stringContaining('do not cut it again') as string });
    expect(cuts).toEqual(['Holder']);
  });

  const ring = (z: number) => ({ origin: [0, 0, z], x: [1, 0, 0], y: [0, 1, 0], points: Array.from({ length: 16 }, (_, k) => [10 * Math.cos((k * Math.PI) / 8), 6 * Math.sin((k * Math.PI) / 8)]) });
  const FORM = { rings: [ring(5), ring(20), ring(45)], length: 60, from: 5, to: 45, ends: ['cut', 'parts'], bridged: [{ from: 20, to: 28 }], usual: 0.09, worst: { at: [4, 5, 6], off: -0.4 }, designed: false };
  const OFF = { middle: 0, usual: 0.11, within: { tenth: 0.9, quarter: 1 }, apart: 0, worst: [{ at: [1, 2, 3], off: -0.35, area: 4, facing: [0, 0, 1] }] };
  const grip = { action: 'freeform', point: [10, 0, 20], from: 5 };

  it('says where a free form ends and what to expect, and builds nothing without a name for it', async () => {
    const { asked, forms, call } = setup([PLUG], { freeform: FORM });
    const { text, failed } = await call(grip);
    expect(failed).toBe(false);
    expect(asked).toEqual([{ ask: 'freeform', scan: 'scan-a1', form: { point: [10, 0, 20], from: 5 } }]);
    expect(text).toContain('at 5 mm: round [0, 0, 5], facing [0, 0, -1], 20 by 12 mm; cut there as asked');
    expect(text).toContain('it splits there');
    expect(text).toContain('A bore or slot runs through it at 20 to 28 mm');
    expect(text).toContain('the worst place -0.4 mm at [4, 5, 6]');
    expect(text).toContain('Nothing is built yet. Expected: 95 % of the scan within 0.09 mm');
    expect(forms).toEqual([]);
  });

  it('lofts a named free form and measures only its own part of the scan', async () => {
    const { asked, forms, call } = setup([PLUG], { freeform: FORM, deviation: OFF });
    const { text } = await call({ ...grip, body: 'Grip' });
    expect(forms).toEqual(['Grip']);
    expect(asked.at(-1)).toEqual({ ask: 'deviation', scan: 'scan-a1', body: 'Grip', revision: 7, form: { point: [10, 0, 20], from: 5 } });
    expect(text).toContain('Measured: 95 % of this part of the scan within 0.11 mm of the body, the worst place -0.35 mm at [1, 2, 3]');
  });

  it('takes calmer sections where SolidCraft refuses the first, and says what to change when it refuses those too', async () => {
    const once = setup([PLUG], { freeform: FORM, deviation: OFF }, 7, [], true, 1);
    expect((await once.call({ ...grip, body: 'Grip' })).text).toContain('Lofted "Grip"');
    expect(once.asked.slice(1)).toMatchObject([{ ask: 'freeform', form: { calm: true } }, { ask: 'deviation', form: { calm: true } }]);
    const twice = await setup([PLUG], { freeform: FORM }, 7, [], true, 2).call({ ...grip, body: 'Grip' });
    expect(twice).toMatchObject({ failed: true, text: expect.stringMatching(/shorten the stretch.*folds over/) as string });
  });

  it('lofts nothing where no outline closes, or when SolidCraft takes too long', async () => {
    const none = setup([PLUG], { freeform: null });
    expect((await none.call({ ...grip, body: 'Grip' })).text).toContain('No closed outline');
    expect(none.forms).toEqual([]);
    expect(await setup([PLUG], { freeform: FORM }, null).call({ ...grip, body: 'Grip' })).toMatchObject({ failed: true, text: expect.stringContaining('as before') as string });
    expect(await setup([PLUG], { freeform: FORM }).call({ ...grip, body: 'Grip' })).toMatchObject({ failed: true, text: expect.stringContaining('do not build it again') as string });
  });

  it('counts as a change of the design only when it cuts, sketches or lofts', () => {
    expect(changesDesign(SCAN_TOOL, { ...grip, body: 'Grip' })).toBe(true);
    expect(changesDesign(SCAN_TOOL, grip)).toBe(false);
    expect(changesDesign(SCAN_TOOL, pocket)).toBe(true);
    expect(changesDesign(SCAN_TOOL, { action: 'sketch', axis: 'z', at: 5 })).toBe(true);
    expect(changesDesign(SCAN_TOOL, { action: 'deviation', body: 'Holder' })).toBe(false);
    expect(changesDesign(SCAN_TOOL, { action: 'faces' })).toBe(false);
    expect(changesDesign(SCAN_TOOL, { action: 'restore', point: [0, 0, 0] })).toBe(false);
  });
});

const call0 = (args: Record<string, unknown>) => setup([], {}).call(args);
