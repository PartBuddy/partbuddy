import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import de0 from '../src/renderer/src/i18n/de.json';
import en0 from '../src/renderer/src/i18n/en.json';
import { agentKindSchema } from '../src/shared/contract';
import { stepMessages } from '../src/shared/stepPhrases';

// The app adds the work-log phrases from shared/ under steps (i18n/index.ts).
const de = { ...de0, steps: stepMessages.de };
const en = { ...en0, steps: stepMessages.en };

function lookup(strings: unknown, key: string): unknown {
  return key.split('.').reduce<unknown>((node, part) => (typeof node === 'object' && node !== null ? (node as Record<string, unknown>)[part] : undefined), strings);
}

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !name.includes('.test.') ? [path] : [];
  });
}

describe('translations', () => {
  // Usability U-02: the format is ICU ({value}); a {{value}} reached the user as raw text.
  it('uses ICU placeholders, never {{name}}', () => {
    const doubled: string[] = [];
    const walk = (node: unknown, path: string): void => {
      if (typeof node === 'string') {
        if (/{{w+}}/.test(node)) doubled.push(path);
      } else if (typeof node === 'object' && node !== null) for (const [key, value] of Object.entries(node)) walk(value, path ? `${path}.${key}` : key);
    };
    walk(de0, 'de');
    walk(en0, 'en');
    expect(doubled).toEqual([]);
  });

  // Audit X-02: a missing key shows the raw key ("viewer.kind.face") in the interface.
  it('has every static t() key and every key prefix of a template t() in German and English', () => {
    const missing: string[] = [];
    for (const file of sources(join(__dirname, '../src/renderer/src'))) {
      const text = readFileSync(file, 'utf8');
      // Direct keys, and both keys of a choice inside the call: t(full ? 'a.b' : 'a.c', …) hid a group key (UI 2027, A0).
      const keys = [
        ...Array.from(text.matchAll(/\bt\('([a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)+)'/g), (m) => m[1] ?? ''),
        ...Array.from(text.matchAll(/\bt\([^'`;\n]*?\?\s*'([a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)+)'\s*:\s*'([a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)+)'/g), (m) => [m[1] ?? '', m[2] ?? '']).flat(),
      ];
      for (const key of keys) {
        for (const [name, strings] of [['de', de], ['en', en]] as const) {
          const value = lookup(strings, key);
          // A plural (key_one, key_other) counts as present; a group of keys does not: t() then shows an error text (UI 2027, A0).
          const plural = lookup(strings, `${key}_one`) ?? lookup(strings, `${key}_other`);
          if ((value === undefined || typeof value === 'object') && plural === undefined) missing.push(`${name} ${key} (${file})`);
        }
      }
      for (const [, prefix = '', rest] of text.matchAll(/\bt\(`([a-zA-Z0-9_.]+)\.\$\{[^}]+\}([a-zA-Z0-9_.]*)`/g)) {
        for (const [name, strings] of [['de', de], ['en', en]] as const) {
          const group = lookup(strings, prefix);
          if (typeof group !== 'object' || group === null) missing.push(`${name} ${prefix}.* (${file})`);
          else if (rest === '' && prefix === 'assistant.working') {
            for (const agent of agentKindSchema.options) if (lookup(group, agent) === undefined) missing.push(`${name} assistant.working.${agent}`);
          } else if (rest === '' && prefix === 'viewer.kind') {
            for (const kind of ['face', 'edge', 'vertex']) if (lookup(group, kind) === undefined) missing.push(`${name} viewer.kind.${kind}`);
          }
        }
      }
    }
    expect(missing).toEqual([]);
  });
});
