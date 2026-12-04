import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { COMMANDS, commandFor, matches, type CommandId, type KeyPress } from '../src/renderer/src/commands/registry';
import de from '../src/renderer/src/i18n/de.json';
import en from '../src/renderer/src/i18n/en.json';

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !name.includes('.test.') ? [path] : [];
  });
}

function lookup(strings: unknown, key: string): unknown {
  return key.split('.').reduce<unknown>((node, part) => (typeof node === 'object' && node !== null ? (node as Record<string, unknown>)[part] : undefined), strings);
}

function press(key: string, extra: Partial<KeyPress> = {}): KeyPress {
  return { key, code: /^\d$/.test(key) ? `Digit${key}` : '', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...extra };
}

const all = () => true;
const none = { focusScopes: [], overlay: false, typing: false };

describe('command register (UI 2027, A2)', () => {
  it('has one handler in the code for every command that runs through useCommand, and none for overview rows', () => {
    const counts = new Map<string, number>();
    for (const file of sources(join(__dirname, '../src/renderer/src'))) {
      for (const [, id = ''] of readFileSync(file, 'utf8').matchAll(/\buseCommand\(\s*'([\w.]+)'/g)) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    const wrong = COMMANDS.filter((entry) => (counts.get(entry.id) ?? 0) !== (entry.via ? 0 : 1)).map((entry) => `${entry.id}: ${String(counts.get(entry.id) ?? 0)}`);
    const unknown = [...counts.keys()].filter((id) => !COMMANDS.some((entry) => entry.id === id));
    expect(wrong).toEqual([]);
    expect(unknown).toEqual([]);
  });

  it('has unique ids and no key twice within a scope', () => {
    expect(new Set(COMMANDS.map((entry) => entry.id)).size).toBe(COMMANDS.length);
    // A row that stands for others in the overview is itself a row.
    const merged = COMMANDS.filter((entry) => entry.overviewAs).map((entry) => COMMANDS.find((row) => row.id === entry.overviewAs));
    expect(merged.every((row) => row !== undefined && !row.overviewAs)).toBe(true);
    const seen = new Map<string, string>();
    const twice: string[] = [];
    for (const entry of COMMANDS) {
      for (const combo of entry.keys) {
        const key = `${entry.scope}:${[...combo].sort().join('+')}`;
        const other = seen.get(key);
        if (other) twice.push(`${key} (${other}, ${entry.id})`);
        seen.set(key, entry.id);
      }
    }
    expect(twice).toEqual([]);
  });

  it('names every command and its search words in German and English', () => {
    const missing = COMMANDS.flatMap((entry) =>
      [entry.label, entry.keywords].flatMap((key) => (['de', 'en'] as const).filter((lang) => typeof lookup(lang === 'de' ? de : en, key) !== 'string').map((lang) => `${lang} ${key}`)),
    );
    expect(missing).toEqual([]);
  });

  it('matches modifiers exactly, digits by their physical key and signs as the layout types them', () => {
    expect(matches(['ctrl', 'z'], press('z', { ctrlKey: true }))).toBe(true);
    expect(matches(['ctrl', 'z'], press('z', { metaKey: true }))).toBe(true);
    expect(matches(['ctrl', 'z'], press('Z', { ctrlKey: true, shiftKey: true }))).toBe(false);
    expect(matches(['ctrl', 'shift', 'z'], press('Z', { ctrlKey: true, shiftKey: true }))).toBe(true);
    expect(matches(['shift', '1'], press('!', { code: 'Digit1', shiftKey: true }))).toBe(true);
    expect(matches(['1'], press('End', { code: 'Numpad1' }))).toBe(true);
    expect(matches(['?'], press('?', { shiftKey: true }))).toBe(true);
    expect(matches(['esc'], press('Escape'))).toBe(true);
    expect(matches(['f'], press('f', { altKey: true }))).toBe(false);
  });

  it('asks the scopes around the focus first and keeps view keys out of open dialogs and menus', () => {
    const id = (found: { id: CommandId } | null) => found?.id ?? null;
    // The sketch's own undo wins over the design's.
    expect(id(commandFor(press('z', { ctrlKey: true }), { ...none, focusScopes: ['sketch'], overlay: true }, all))).toBe('sketch.undo');
    expect(id(commandFor(press('z', { ctrlKey: true }), none, all))).toBe('design.undo');
    // Under a dialog or menu: no view keys, no Esc for the selection; Ctrl keys of the app still work.
    expect(id(commandFor(press('5'), none, all))).toBe('view.projection');
    expect(id(commandFor(press('5'), { ...none, overlay: true }, all))).toBeNull();
    expect(id(commandFor(press('1', { ctrlKey: true }), { ...none, overlay: true }, all))).toBeNull();
    expect(id(commandFor(press('Escape'), { ...none, overlay: true }, all))).toBeNull();
    expect(id(commandFor(press('?', { shiftKey: true }), { ...none, overlay: true }, all))).toBeNull();
    expect(id(commandFor(press(',', { ctrlKey: true }), { ...none, overlay: true }, all))).toBe('app.settings');
    // Esc: the start page, then an open note, then the selection.
    expect(id(commandFor(press('Escape'), none, all))).toBe('home.close');
    expect(id(commandFor(press('Escape'), none, (cmd) => cmd !== 'home.close'))).toBe('note.close');
    expect(id(commandFor(press('Escape'), none, (cmd) => cmd === 'selection.clear'))).toBe('selection.clear');
    // In a text field plain keys and the field's own undo stay with it; Esc it let through closes the start page.
    expect(id(commandFor(press('f'), { ...none, typing: true }, all))).toBeNull();
    expect(id(commandFor(press('z', { ctrlKey: true }), { ...none, typing: true }, all))).toBeNull();
    expect(id(commandFor(press('n', { ctrlKey: true }), { ...none, typing: true }, all))).toBe('app.newProject');
    expect(id(commandFor(press('Escape'), { ...none, typing: true }, all))).toBe('home.close');
    expect(id(commandFor(press('Escape'), { ...none, typing: true }, (cmd) => cmd !== 'home.close'))).toBeNull();
    // A command without a handler (its component is not there) does not take the key.
    expect(id(commandFor(press('m'), { ...none, focusScopes: ['sketch'] }, (cmd) => cmd !== 'sketch.dimension'))).toBe('view.dimensions');
  });
});
