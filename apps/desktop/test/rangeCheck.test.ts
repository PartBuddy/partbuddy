import { describe, expect, it } from 'vitest';

import type { UpstreamTools } from '../src/main/agents/gateProxy';
import { decide } from '../src/main/agents/policy';
import { RANGE_TOOL, withRangeCheck } from '../src/main/agents/rangeCheck';

const parameter = (name: string, expression: string, comment: string, more: Record<string, unknown> = {}) => ({
  name,
  expression,
  comment,
  source: 'user',
  unit: expression.endsWith('deg') ? 'deg' : 'mm',
  value: Number.parseFloat(expression),
  ...more,
});

/** SolidCraft with these parameters; `broken` says what is wrong at a value (null: it builds), `ms` how long a call takes. */
function engine(parameters: unknown[], broken: (name: string, value: number) => Record<string, unknown> | null, ms = 0) {
  const built: Record<string, string>[] = [];
  let time = 0;
  const upstream: UpstreamTools = {
    instructions: () => '',
    listTools: () => Promise.resolve([]),
    callTool: (_name, args) => {
      time += ms;
      const answer = (reply: unknown) => Promise.resolve({ content: [{ type: 'text', text: JSON.stringify(reply) }] });
      if (args.command === 'parameters.list') return answer({ parameters });
      const { variants } = args.params as { variants: { name: string; set: Record<string, string> }[] };
      expect(variants.length).toBeLessThanOrEqual(12);
      return answer({
        baseline: { bodies: 1 },
        results: variants.map((variant) => {
          built.push(variant.set);
          const [name, value] = Object.entries(variant.set)[0] ?? ['', ''];
          return { name: variant.name, ok: true, diagnostics: { failed: [], joints_lost: [] }, metrics: { bodies: 1 }, ...broken(name, Number.parseFloat(value)) };
        }),
      });
    },
  };
  const tools = withRangeCheck(upstream, undefined, () => time);
  return { built, run: async () => { const result = await tools.callTool(RANGE_TOOL, {}); return { text: String(result.content[0]?.text), isError: result.isError }; } };
}

describe('the check of the ranges in the comments (partbuddy_check_ranges)', () => {
  it('is offered, let through, and builds both ends in the unit of the parameter', async () => {
    const { built, run } = engine([parameter('len', '60 mm', '[Platte] Länge [50..90]'), parameter('tilt', '30 deg', 'Neigung [10..80]'), parameter('count', '3', 'Anzahl [2..6]')], () => null);
    expect(decide(RANGE_TOOL, {})).toEqual({ allow: true });
    const { text } = await run();
    expect(built).toEqual([{ len: '50 mm' }, { len: '90 mm' }, { tilt: '10 deg' }, { tilt: '80 deg' }, { count: '2' }, { count: '6' }]);
    expect(text).toContain('- len "[Platte] Länge [50..90]", now 60 mm: holds at 50 mm; holds at 90 mm');
    expect(text).not.toContain('BREAKS');
  });

  it('halves back from an end that breaks to the last value that was built whole', async () => {
    const { built, run } = engine([parameter('slot', '40 mm', 'Schlitz [20..80]')], (_name, value) => (value > 57 ? { metrics: { bodies: 2 } } : null));
    expect((await run()).text).toContain('holds at 20 mm; BREAKS at 80 mm (2 bodies instead of 1); holds at 57 mm');
    expect(built).toContainEqual({ slot: '57 mm' });
    expect(built).toContainEqual({ slot: '58 mm' });
  });

  it('steps a short range by 0.1 and a count by whole numbers', async () => {
    const wall = engine([parameter('wall', '2 mm', 'Wand [2..4]')], (_name, value) => (value > 2.65 ? { ok: false, diagnostics: { failed: [{ feature: 7, name: 'Shell1', error: 'too thick' }] } } : null));
    expect((await wall.run()).text).toContain('BREAKS at 4 mm (failed: Shell1: too thick); holds at 2.6 mm');
    const count = engine([parameter('n', '3', 'Anzahl [3..8]')], (_name, value) => (value > 3 ? { ok: false } : null));
    expect((await count.run()).text).toContain('BREAKS at 8 (it could not be built); nothing built on the way there holds, only the present value');
    expect(count.built.every((set) => Number.isInteger(Number(set.n)))).toBe(true);
  });

  it('counts a warning, a lost joint and a value outside its range', async () => {
    const lost = engine([parameter('a', '95 mm', 'A [50..90]')], (_name, value) => (value === 50 ? { diagnostics: { joints_lost: ['Hinge'], warned: [{ name: 'Fillet1', warning: 'skipped an edge' }] } } : null));
    const { text } = await lost.run();
    expect(text).toContain('its value lies OUTSIDE its range');
    expect(text).toContain('joints lost: Hinge; warned: Fillet1: skipped an edge');
  });

  it('leaves out formulas, feature inputs and parameters without a range', async () => {
    const { built, run } = engine([parameter('half', 'len / 2', 'halb [10..80]', { value: 30 }), parameter('d1', '5 mm', '[1..9]', { source: 'feature' }), parameter('len', '60 mm', 'Länge')], () => null);
    expect((await run()).text).toContain('nothing to check');
    expect(built).toEqual([]);
  });

  it('stops when the time is up and says what was not built', async () => {
    const { built, run } = engine(['a', 'b', 'c', 'd'].map((name) => parameter(name, '5 mm', `${name} [1..9]`)), () => null, 40_000);
    expect((await run()).text).toContain('- d "d [1..9]", now 5 mm: 1 mm was not built, the time was up; 9 mm was not built, the time was up');
    expect(built).toHaveLength(4);
  });

  it('passes on why SolidCraft refused, and every other tool', async () => {
    const tools = withRangeCheck({ instructions: () => '', listTools: () => Promise.resolve([]), callTool: () => Promise.resolve({ content: [{ type: 'text', text: 'no document' }], isError: true }) });
    expect((await tools.listTools()).map((tool) => tool.name)).toEqual([RANGE_TOOL]);
    expect(await tools.callTool(RANGE_TOOL, {})).toEqual({ content: [{ type: 'text', text: 'The ranges could not be checked: no document' }], isError: true });
    expect((await tools.callTool('execute', {})).content[0]?.text).toBe('no document');
  });
});
