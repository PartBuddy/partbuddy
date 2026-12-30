import { describe, expect, it } from 'vitest';

import type { UpstreamTools } from '../src/main/agents/gateProxy';
import { SCAN_TOOL, ScanDesk, withScanTool } from '../src/main/agents/scanTool';
import { changesDesign } from '../src/main/agents/workLog';
import type { ScanAsk, ScanEntry } from '../src/shared/scan';
import { DEFAULT_PRINTER } from '../src/shared/toolFit';

const upstream: UpstreamTools = { instructions: () => undefined, listTools: () => Promise.resolve([]), callTool: () => Promise.reject(new Error('unused')) };
const PLUG: ScanEntry = { id: 'scan-a1', name: 'Plug', format: 'ply', unit: 'mm', control: { scan: 20.02, real: 20 } };

function setup(scans: ScanEntry[], answers: Partial<Record<ScanAsk['ask'], unknown>>, cut: number | null = 7) {
  const asked: ScanAsk[] = [];
  const cuts: string[] = [];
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
  });
  const call = async (args: Record<string, unknown>) => {
    const result = await tools.callTool(SCAN_TOOL, args);
    return { text: String(result.content[0]?.text), failed: result.isError === true };
  };
  return { asked, cuts, call };
}

const HULL = { stl: new Uint8Array(200), step: 0.4, filled: 0.12 };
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
    expect((await setup([PLUG], { faces: [{ surface: 'round' }] }).call({ action: 'faces' })).text).toContain('cannot read');
    expect((await call0({ action: 'faces' })).text).toContain('no 3D scan');
  });

  it('writes faces and sections as sizes', async () => {
    const { call } = setup([PLUG], {
      faces: [{ surface: { kind: 'cylinder', origin: [0, 0, 0], axis: [0, 0, 1], radius: 4 }, point: [4, 0, 1], spread: 0.031, hollow: true, round: 90, area: 210.4 }],
      section: [{ points: [[0, 0], [10, 0], [0, 0]], closed: true, length: 20, stray: 0.05 }],
    });
    expect((await call({ action: 'faces' })).text).toContain('- hole Ø 8 mm, axis [0, 0, 1] through [0, 0, 0]; at [4, 0, 1], 210 mm², spread 0.03 mm, only 90° of the way round scanned: size unsure');
    expect((await call({ action: 'section', axis: 'z', at: 5 })).text).toContain('- closed, 20 mm long, points within 0.05 mm: [0, 0] [10, 0] [0, 0]');
  });

  it('counts as a change of the design only when it cuts', () => {
    expect(changesDesign(SCAN_TOOL, pocket)).toBe(true);
    expect(changesDesign(SCAN_TOOL, { action: 'faces' })).toBe(false);
  });
});

const call0 = (args: Record<string, unknown>) => setup([], {}).call(args);
