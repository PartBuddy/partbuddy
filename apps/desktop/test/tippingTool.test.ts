import { describe, expect, it } from 'vitest';

import type { UpstreamTools } from '../src/main/agents/gateProxy';
import { decide } from '../src/main/agents/policy';
import { ScanDesk } from '../src/main/agents/scanTool';
import { TIPPING_TOOL, withTippingTool } from '../src/main/agents/tippingTool';
import type { ScanAsk } from '../src/shared/scan';

const upstream: UpstreamTools = { instructions: () => undefined, listTools: () => Promise.resolve([]), callTool: () => Promise.reject(new Error('unused')) };

/** A block of 20 × 20 × 100 mm, its middle `x` mm beside the middle of its foot. */
const block = (x = 0) => ({ base: [[-10, -10], [10, -10], [10, 10], [-10, 10]], bottom: 0, bodies: [{ centre: [x, 0, 50], volume: 40_000, surface: 8800 }] });

function setup(standing: unknown = block(), density: readonly [number, number] | null = [1.24, 1.24]) {
  const asked: ScanAsk[] = [];
  const desk: ScanDesk = new ScanDesk((id, ask) => {
    asked.push(ask);
    desk.answer(id, standing === null ? { ok: false, message: '"Stand" is no closed solid' } : { ok: true, result: standing });
  });
  const tools = withTippingTool(upstream, { desk, bodies: () => ['Stand'], revision: () => Promise.resolve(4), print: () => ({ nozzle: 0.4, density: density ?? undefined }) });
  const call = async (args: Record<string, unknown>) => {
    const result = await tools.callTool(TIPPING_TOOL, args);
    return { text: String(result.content[0]?.text), failed: result.isError === true };
  };
  return { asked, call };
}
const load = (grams: number, at: number[]) => ({ bodies: ['Stand'], loads: [{ what: 'phone', grams, at }] });

describe('partbuddy_tipping', () => {
  it('says at which lean the empty part tips', async () => {
    const { asked, call } = setup();
    const { text, failed } = await call({ bodies: ['Stand', 'Stand'] });
    expect(failed).toBe(false);
    expect(asked).toEqual([{ ask: 'standing', bodies: ['Stand'], revision: 4 }]);
    // atan(10 / 50)
    expect(text).toContain('- empty: tips at 11.3°');
    expect(text).toContain('centre of mass 50 mm up, 10 mm inside the edge');
    expect(text).not.toContain('UNSTEADY');
  });

  it('counts a load where it sits, and says how much further the foot must reach', async () => {
    const high = (await setup().call(load(5000, [0, 0, 100]))).text;
    expect(high).toContain('- empty: tips at 11.3°');
    expect(high).toMatch(/- with phone \(5000 g\): tips at 5\.\d°.* UNSTEADY \(under 10°\): the foot 7\.\d mm further/);
    expect((await setup().call(load(5000, [40, 0, 100]))).text).toMatch(/- with phone \(5000 g\): FALLS OVER on level ground, towards \[1, 0\]; .* OUTSIDE the edge/);
  });

  it('says that a part falls over by itself, or stands on an edge only', async () => {
    expect((await setup(block(15)).call({ bodies: ['Stand'] })).text).toContain('- empty: FALLS OVER on level ground, towards [1, 0]; centre of mass 50 mm up, 5 mm OUTSIDE');
    expect((await setup({ ...block(), base: [[-10, 0], [10, 0]] }).call({ bodies: ['Stand'] })).text).toMatch(/ON AN EDGE OR A TIP only[^]*- empty: FALLS OVER/);
  });

  it('weighs no load against a part of unknown density, but still tells how the empty part stands', async () => {
    const { call } = setup(block(), null);
    expect((await call({ bodies: ['Stand'] })).text).toContain('- empty: tips at 11.3°');
    expect(await call(load(200, [0, 0, 100]))).toMatchObject({ failed: true, text: expect.stringContaining('no density') as string });
  });

  it('refuses an unknown body and a load without a weight, and passes on why the view cannot answer', async () => {
    expect(await setup().call({ bodies: ['Lid'] })).toMatchObject({ failed: true, text: expect.stringContaining('No such body: Lid. Bodies of the design: Stand') as string });
    expect(await setup().call(load(0, [0, 0, 100]))).toMatchObject({ failed: true, text: expect.stringContaining('loads.0.grams') as string });
    expect(await setup(null).call({ bodies: ['Stand'] })).toMatchObject({ failed: true, text: expect.stringContaining('no closed solid') as string });
  });

  it('runs without asking the user', () => {
    expect(decide(TIPPING_TOOL, {})).toMatchObject({ allow: true });
  });
});
