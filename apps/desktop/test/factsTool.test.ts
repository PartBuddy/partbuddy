import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { FACTS_TOOL, withFactsTool } from '../src/main/agents/factsTool';
import type { UpstreamTools } from '../src/main/agents/gateProxy';
import { ChatArchive } from '../src/main/chat/chatArchive';

const upstream: UpstreamTools = {
  instructions: () => '',
  listTools: () => Promise.resolve([]),
  callTool: () => Promise.resolve({ content: [{ type: 'text', text: 'upstream' }] }),
};

let folder: string | null = null;
afterEach(() => {
  if (folder) rmSync(folder, { recursive: true, force: true });
  folder = null;
});

describe('the key facts kept with the project (Manuel, 2026-12-06)', () => {
  it('are offered, checked, and passed on in full', async () => {
    const kept: string[][] = [];
    const tools = withFactsTool(upstream, (facts) => kept.push(facts));
    expect((await tools.listTools()).map((tool) => tool.name)).toEqual([FACTS_TOOL]);
    const result = await tools.callTool(FACTS_TOOL, { facts: ['Tube outer diameter 40.2 mm, measured', 'PETG'] });
    expect(result.isError).toBeUndefined();
    expect(kept).toEqual([['Tube outer diameter 40.2 mm, measured', 'PETG']]);
    expect((await tools.callTool(FACTS_TOOL, { facts: ['x'.repeat(201)] })).isError).toBe(true);
    expect((await tools.callTool('execute', {})).content[0]).toEqual({ type: 'text', text: 'upstream' });
  });

  it('keep what the part is for until it is told anew', async () => {
    folder = mkdtempSync(join(tmpdir(), 'partbuddy-facts-'));
    const design = join(folder, 'Halter.sc');
    const archive = new ChatArchive({ designFile: () => design, log: () => undefined });
    const tools = withFactsTool(upstream, (facts, use) => archive.keepFacts(facts, use));
    archive.save([{ kind: 'user', text: 'A holder for the dashboard' }]);
    await tools.callTool(FACTS_TOOL, { facts: ['PETG'], use: 'Phone holder in the car, in the sun.' });
    await tools.callTool(FACTS_TOOL, { facts: ['ASA'] });
    const next = new ChatArchive({ designFile: () => design, log: () => undefined });
    expect(next.load()?.use).toBe('Phone holder in the car, in the sun.');
    expect(next.partUse()).toBe('Phone holder in the car, in the sun.');
    expect(next.handover()).toContain('• Use: Phone holder in the car, in the sun.');
  });

  it('are saved with the chat, read back and go first into the summary for a fresh conversation', () => {
    folder = mkdtempSync(join(tmpdir(), 'partbuddy-facts-'));
    const design = join(folder, 'Halter.sc');
    const archive = new ChatArchive({ designFile: () => design, log: () => undefined });
    archive.save([{ kind: 'user', text: 'A holder for a 40 mm tube' }]);
    archive.keepFacts(['Tube outer diameter 40.2 mm, measured']);
    const next = new ChatArchive({ designFile: () => design, log: () => undefined });
    expect(next.load()?.facts).toEqual(['Tube outer diameter 40.2 mm, measured']);
    const summary = next.handover() ?? '';
    expect(summary).toContain('The key facts you kept with partbuddy_facts:\n  • Tube outer diameter 40.2 mm, measured');
    expect(summary.indexOf('key facts')).toBeLessThan(summary.indexOf("first request"));
  });
});
