import { afterEach, expect, it, vi } from 'vitest';

import type { UpstreamTools } from '../src/main/agents/gateProxy';
import { SLOW_BLEND, withSlowCalls } from '../src/main/agents/slowCalls';

afterEach(() => void vi.restoreAllMocks());

it('advises against another try only after a round that took long and failed', async () => {
  const lines: string[] = [];
  const call = async (seconds: number, command: string, isError: boolean) => {
    vi.spyOn(performance, 'now').mockReturnValueOnce(0).mockReturnValueOnce(seconds * 1000);
    const upstream: UpstreamTools = { instructions: () => undefined, listTools: () => Promise.resolve([]), callTool: () => Promise.resolve({ content: [{ type: 'text', text: 'said' }], isError }) };
    const { content } = await withSlowCalls(upstream, (line) => lines.push(line)).callTool('execute', { command, params: {} });
    return content.map(({ text }) => text);
  };
  expect(await call(94, 'solid.fillet', true)).toEqual(['said', SLOW_BLEND]);
  expect(await call(3, 'solid.fillet', true)).toEqual(['said']);
  expect(await call(94, 'solid.fillet', false)).toEqual(['said']);
  expect(await call(94, 'solid.loft', true)).toEqual(['said']);
  expect(lines).toEqual(['execute (solid.fillet) took 94 s and failed', 'execute (solid.fillet) took 94 s', 'execute (solid.loft) took 94 s and failed']);
});
