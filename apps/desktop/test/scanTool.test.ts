import { describe, expect, it } from 'vitest';

import type { UpstreamTools } from '../src/main/agents/gateProxy';
import { ASK_TOOL } from '../src/main/agents/questions';
import { SCAN_TOOL, ScanDesk, withScanTool } from '../src/main/agents/scanTool';
import { changesDesign } from '../src/main/agents/workLog';
import type { ScanAsk, ScanEntry, ScanSketchRequest } from '../src/shared/scan';
import { DEFAULT_PRINTER } from '../src/shared/toolFit';

const upstream: UpstreamTools = { instructions: () => undefined, listTools: () => Promise.resolve([]), callTool: () => Promise.reject(new Error('unused')) };
const PLUG: ScanEntry = { id: 'scan-a1', name: 'Plug', format: 'ply', unit: 'mm', control: { scan: 20.02, real: 20 } };

function setup(scans: ScanEntry[], answers: Partial<Record<ScanAsk['ask'], unknown>>, cut: number | null = 7) {
  const asked: ScanAsk[] = [];
  const cuts: string[] = [];
  const sketches: ScanSketchRequest[] = [];
  const desk: ScanDesk = new ScanDesk((id, ask) => {
    asked.push(ask);
    desk.answer(id, ask.ask in answers ? { ok: true, result: answers[ask.ask] } : { ok: false, message: 'still being read' });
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
    revision: () => Promise.resolve(9),
  });
  const call = async (args: Record<string, unknown>) => {
    const result = await tools.callTool(SCAN_TOOL, args);
    return { text: String(result.content[0]?.text), failed: result.isError === true };
  };
  return { asked, cuts, sketches, call };
}

const HULL = { stl: new Uint8Array(200), step: 0.4, filled: 0.12 };
const SECTION = {
  loops: [
    { curves: [{ kind: 'line', from: [0, 0], to: [10, 0] }, { kind: 'arc', from: [10, 0], through: [5, 5], to: [0, 0], guess: true }], gaps: [{ from: [10, 0], to: [10, 2], length: 2 }] },
    { curves: [{ kind: 'circle', centre: [5, 2], radius: 1.5 }], gaps: [] },
  ],
  stray: 0.2,
  usual: 0.05,
};
const pocket = { action: 'pocket', body: 'Holder', opening: 'top' };

describe('partbuddy_scan', () => {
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

  it('cuts nothing while the scale is open, the body unknown, or SolidCraft out of time', async () => {
    const open = setup([{ id: PLUG.id, name: PLUG.name, format: PLUG.format, unit: PLUG.unit }], { hull: HULL });
    expect(await open.call(pocket)).toMatchObject({ failed: true, text: expect.stringContaining('was not checked') as string });
    expect(open.asked).toEqual([]);
    expect((await setup([PLUG], { hull: HULL }).call({ ...pocket, body: 'Lid' })).text).toContain('Bodies of the design: Holder');
    expect(await setup([PLUG], { hull: HULL }, null).call(pocket)).toMatchObject({ failed: true, text: expect.stringContaining('as before') as string });
  });

  it('asks which of several scans, passes on why the view cannot answer, and refuses an answer it cannot read', async () => {
    const two = setup([PLUG, { ...PLUG, id: 'scan-b2', name: 'Pin' }], {});
    expect((await two.call({ action: 'faces' })).text).toBe('Say which scan: "Plug" (scan-a1), "Pin" (scan-b2).');
    expect(await two.call({ action: 'faces', scan: 'Pin' })).toEqual({ failed: true, text: 'still being read' });
    expect((await setup([PLUG], { faces: { faces: [{ surface: 'round' }], open: null } }).call({ action: 'faces' })).text).toContain('cannot read');
    expect((await call0({ action: 'faces' })).text).toContain('no 3D scan');
  });

  it('writes faces and sections as sizes', async () => {
    const { call } = setup([PLUG], {
      faces: { faces: [{ surface: { kind: 'cylinder', origin: [0, 0, 0], axis: [0, 0, 1], radius: 4 }, point: [4, 0, 1], spread: 0.031, hollow: true, round: 90, area: 210.4 }], open: { facing: [0, 1, 0], area: 1439.1 } },
      section: SECTION,
    });
    expect((await call({ action: 'faces' })).text).toContain('- hole Ø 8 mm, axis [0, 0, 1] through [0, 0, 0]; at [4, 0, 1], 210 mm², spread 0.03 mm, only 90° of the way round scanned: size unsure');
    expect((await call({ action: 'faces' })).text).toContain('NOT SCANNED: about 1439 mm² of the part facing [0, 1, 0]');
    const { text } = await call({ action: 'section', axis: 'z', at: 5 });
    expect(text).toContain('- outline 1, 2 curve(s), 1 gap(s) closed by guess: 2 mm from [10, 0] to [10, 2]: line [0, 0] to [10, 0]; GUESSED arc [10, 0] over [5, 5] to [0, 0], R 5');
    expect(text).toContain('- outline 2, 1 curve(s): circle Ø 3 round [5, 2]');
  });

  it('gives the rules for a rebuild with the first sizes, not with every face', async () => {
    const face = { surface: { kind: 'plane', origin: [0, 0, 0], normal: [0, 0, 1] }, point: [0, 0, 0], spread: 0.02, hollow: false, round: 360 };
    const plane = (normal: number[]) => ({ ...face, surface: { kind: 'plane', origin: [0, 0, 0], normal }, area: 500 });
    const askew = async (...normals: number[][]) => (await setup([PLUG], { faces: { faces: normals.map(plane), open: null } }).call({ action: 'faces' })).text.includes('stands askew by about 2.9°');
    expect(await askew([0.05, 0, 0.99875], [0.99875, 0, -0.05])).toBe(true);
    expect(await askew([0, 0, 1], [1, 0, 0], [0.05, 0, 0.99875])).toBe(false);
    const { call } = setup([PLUG], { faces: { faces: [face], open: null } });
    expect((await call({ action: 'faces' })).text).toContain('propose the nominal sizes with ' + ASK_TOOL);
    expect((await call({ action: 'faces', point: [0, 0, 0] })).text).not.toContain('To rebuild');
    expect((await setup([PLUG], { faces: { faces: [], open: null } }).call({ action: 'faces' })).text).toContain('inserted as a part');
  });

  it('keeps the outlines asked for as a sketch, once the scale is settled', async () => {
    const { call, sketches } = setup([PLUG], { section: SECTION });
    expect((await call({ action: 'sketch', axis: 'z', at: 5, outlines: [2] })).text).toContain('"Section Z 5", 1 closed profile(s)');
    expect(sketches).toEqual([{ axis: 'z', at: 5, loops: [SECTION.loops[1]?.curves], extrude: null }]);
    expect(await call({ action: 'sketch', axis: 'z', at: 5, outlines: [3] })).toEqual({ failed: true, text: 'No outline 3 there: the section has 2.' });
    const open = setup([{ id: PLUG.id, name: PLUG.name, format: PLUG.format, unit: PLUG.unit }], { section: SECTION });
    expect((await open.call({ action: 'sketch', axis: 'z', at: 5 })).text).toContain('was not checked');
    expect(open.sketches).toEqual([]);
  });

  it('says how far the rebuilt body is off, and where material is missing or too much', async () => {
    const { asked, call } = setup([PLUG], { deviation: { middle: 0.01, usual: 0.12, within: { tenth: 0.9, quarter: 0.98 }, apart: 0.2, worst: [{ at: [1, 2, 3], off: 1.25, area: 30.2, facing: [0, 0, 1] }, { at: [4, 5, 6], off: -0.4, area: 0.2, facing: [1, 0, 0] }] } });
    const { text } = await call({ action: 'deviation', body: 'Holder' });
    expect(asked).toEqual([{ ask: 'deviation', scan: 'scan-a1', body: 'Holder', revision: 9 }]);
    expect(text).toContain('95 % within 0.12 mm, 90 % within 0.1 mm');
    expect(text).toContain('20 % of the scan lie more than 3 mm away');
    expect(text).toContain('- +1.25 mm at [1, 2, 3], over 30 mm² facing [0, 0, 1]\n- -0.4 mm at [4, 5, 6], a spot facing [1, 0, 0]');
    expect((await setup([PLUG], { deviation: null }).call({ action: 'deviation', body: 'Holder' })).text).toContain('nowhere near');
  });

  it('counts as a change of the design only when it cuts or sketches', () => {
    expect(changesDesign(SCAN_TOOL, pocket)).toBe(true);
    expect(changesDesign(SCAN_TOOL, { action: 'sketch', axis: 'z', at: 5 })).toBe(true);
    expect(changesDesign(SCAN_TOOL, { action: 'deviation', body: 'Holder' })).toBe(false);
    expect(changesDesign(SCAN_TOOL, { action: 'faces' })).toBe(false);
  });
});

const call0 = (args: Record<string, unknown>) => setup([], {}).call(args);
