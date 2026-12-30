import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { compactDescription, compactJson } from '../src/main/agents/toolNotes';

// SolidCraft 0.42.0's real answer to describe_command {id: "solid.box"}.
const box = readFileSync(join(__dirname, 'fixtures', 'describe-solid-box.json'), 'utf8');

describe('describe_command without its schemas (issue 446)', () => {
  it('keeps the signature, the description and one line per parameter with its values', () => {
    const result = compactDescription('describe_command', { content: [{ type: 'text', text: box }] });
    const part = result.content[0];
    const text = typeof part?.text === 'string' ? part.text : '';
    expect(text.length).toBeLessThan(box.length / 3);
    expect(text).toContain('solid.box (Box): Add a box primitive.');
    expect(text).toContain('params: length, width, height: expr;');
    expect(text).toContain('- length: Size along X.');
    expect(text).toContain('- operation?: How the box combines with existing bodies. Default: new. One of: new, join, cut, intersect,');
    expect(text).not.toContain('$defs');
  });

  it('passes other answers through unchanged', () => {
    const other = { content: [{ type: 'text', text: 'not json' }] };
    expect(compactDescription('describe_command', other)).toBe(other);
    // SolidCraft 0.77 describes a command short by itself, with `input` as text.
    const short = { content: [{ type: 'text' as const, text: JSON.stringify({ id: 'solid.box', label: 'Box', params: 'size', input: 'size: [x, y, z]' }) }] };
    expect(compactDescription('describe_command', short)).toBe(short);
    const result = { content: [{ type: 'text', text: box }] };
    expect(compactDescription('list_commands', result)).toBe(result);
  });
});

describe('JSON answers without indentation (issue 446)', () => {
  it('compacts a JSON answer and leaves text and broken JSON as they are', () => {
    const text = (result: ReturnType<typeof compactJson>) => result.content.map((part) => (typeof part.text === 'string' ? part.text : '')).join('|');
    const answer = { content: [{ type: 'text', text: '{\n  "a": [\n    1,\n    2\n  ]\n}' }, { type: 'text', text: 'note:\n  stays' }] };
    expect(text(compactJson(answer))).toBe('{"a":[1,2]}|note:\n  stays');
    const broken = { content: [{ type: 'text', text: '{\n  "a": ' }] };
    expect(compactJson(broken)).toBe(broken);
  });
});

