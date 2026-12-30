import i18next from 'i18next';
import { beforeAll, describe, expect, it } from 'vitest';

import { initI18n } from '../i18n';
import { formatDuration, statusOfAll, toolName, type ToolItem } from './ToolCall';

const tool = (name: string, summary: string, ok?: boolean, decision: ToolItem['decision'] = 'allowed'): ToolItem => ({ kind: 'tool', key: 1, id: name, name, summary, decision, ok });

describe('the lines of the work log', () => {
  beforeAll(() => {
    // initI18n sets the page language; the node test environment has no page.
    Object.assign(globalThis, { document: { documentElement: {} } });
    initI18n('de');
  });
  const t = i18next.t.bind(i18next);
  const exists = (key: string) => i18next.exists(key);

  it('gives every duration one format', () => {
    expect(formatDuration(t, 400)).toBe('< 1 s');
    expect(formatDuration(t, 7_200)).toBe('7 s');
    expect(formatDuration(t, 65_000)).toBe('1 min 5 s');
  });

  it('names a tool in words: reading tools by name, a change by what it does', () => {
    expect(toolName(t, exists, tool('inspect_design', '{}'))).toBe('Teil ansehen');
    expect(toolName(t, exists, tool('execute', JSON.stringify({ command: 'solid.box', params: { length: 20, width: 20, height: 10 } })))).toMatch(/20 × 20 × 10 mm/);
    expect(toolName(t, exists, tool('something_new', 'not json'))).toContain('something_new');
  });

  it('runs while one call runs and failed when one failed or was refused', () => {
    expect(statusOfAll([tool('a', '', true), tool('b', '')])).toBe('running');
    expect(statusOfAll([tool('a', '', true), tool('b', '', false)])).toBe('failed');
    expect(statusOfAll([tool('a', '', true), tool('b', '', undefined, 'denied')])).toBe('failed');
    expect(statusOfAll([tool('a', '', true)])).toBe('done');
  });
});
