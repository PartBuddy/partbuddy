import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import type { UpstreamTools } from '../src/main/agents/gateProxy';
import { PLACEHOLDER_TOOL, withPlaceholderTool } from '../src/main/agents/placeholderTool';
import { readPlaceholders, withPlaceholders, writePlaceholders } from '../src/main/projects/assembly';

let folder: string | null = null;
afterEach(() => {
  if (folder) rmSync(folder, { recursive: true, force: true });
  folder = null;
});

describe('placeholders for bought parts', () => {
  it('are written and read back, none without a file', () => {
    folder = mkdtempSync(join(tmpdir(), 'partbuddy-placeholders-'));
    expect(readPlaceholders(folder)).toEqual([]);
    writePlaceholders(folder, ['Castor 1', 'Castor 2', 'Castor 1']);
    expect(readPlaceholders(folder)).toEqual(['Castor 1', 'Castor 2']);
  });

  it('are marked and taken back without doubles', () => {
    expect(withPlaceholders(['A'], ['B', 'B', 'A'], true)).toEqual(['B', 'A']);
    expect(withPlaceholders(['A', 'B'], ['A'], false)).toEqual(['B']);
  });

  it('are set by the assistant through partbuddy_placeholder, checked, with the mark true by default', async () => {
    const upstream: UpstreamTools = { instructions: () => '', listTools: () => Promise.resolve([]), callTool: () => Promise.resolve({ content: [{ type: 'text', text: 'upstream' }] }) };
    const calls: [string[], boolean][] = [];
    const tools = withPlaceholderTool(upstream, (bodies, on) => {
      if (bodies.includes('Nope')) throw new Error('No such body: Nope');
      calls.push([bodies, on]);
      return 'ok';
    });
    expect((await tools.listTools()).map((tool) => tool.name)).toEqual([PLACEHOLDER_TOOL]);
    expect((await tools.callTool(PLACEHOLDER_TOOL, { bodies: ['Castor'] })).isError).toBeUndefined();
    await tools.callTool(PLACEHOLDER_TOOL, { bodies: ['Castor'], placeholder: false });
    expect(calls).toEqual([[['Castor'], true], [['Castor'], false]]);
    expect((await tools.callTool(PLACEHOLDER_TOOL, { bodies: [] })).isError).toBe(true);
    expect((await tools.callTool(PLACEHOLDER_TOOL, { bodies: ['Nope'] })).isError).toBe(true);
    expect((await tools.callTool('execute', {})).content[0]).toEqual({ type: 'text', text: 'upstream' });
  });
});
