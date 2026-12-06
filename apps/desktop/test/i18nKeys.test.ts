import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { IntlMessageFormat } from 'intl-messageformat';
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

/** Every text with its dotted key. */
function flat(strings: object, prefix = ''): Record<string, string> {
  return Object.fromEntries(
    Object.entries(strings).flatMap(([key, value]: [string, unknown]) => {
      const path = prefix ? `${prefix}.${key}` : key;
      return typeof value === 'object' && value !== null ? Object.entries(flat(value, path)) : [[path, String(value)]];
    }),
  );
}

interface IcuNode {
  type: number;
  value?: string;
  options?: Record<string, { value: IcuNode[] }>;
}

/** The arguments of an ICU text and, for a select, its cases: what de and en must share ("count", "kind=edge|face|other"). */
function argumentsOf(text: string): string[] {
  const found = new Set<string>();
  const walk = (nodes: IcuNode[]): void => {
    for (const node of nodes) {
      // 0 literal, 7 the # of a plural; every other type names an argument (1 plain, 2 number, 3 date, 4 time, 5 select, 6 plural).
      if (node.type !== 0 && node.type !== 7 && node.value) found.add(node.type === 5 ? `${node.value}=${Object.keys(node.options ?? {}).sort().join('|')}` : node.value);
      for (const option of Object.values(node.options ?? {})) walk(option.value);
    }
  };
  walk(new IntlMessageFormat(text, 'en').getAst());
  return [...found].sort();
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
        if (/\{\{\w+\}\}/.test(node)) doubled.push(path);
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

  // UI 2027, A19b: German and English say the same things, with the same arguments.
  it('has the same keys and the same ICU arguments in German and English', () => {
    const german = flat(de0);
    const english = flat(en0);
    expect(Object.keys(german).filter((key) => !(key in english))).toEqual([]);
    expect(Object.keys(english).filter((key) => !(key in german))).toEqual([]);
    const differing = Object.keys(german)
      .filter((key) => key in english && argumentsOf(german[key] ?? '').join(' ') !== argumentsOf(english[key] ?? '').join(' '))
      .map((key) => `${key}: ${argumentsOf(german[key] ?? '').join(' ')} / ${argumentsOf(english[key] ?? '').join(' ')}`);
    expect(differing).toEqual([]);
  });

  // UI 2027, A19b: every text is shown somewhere. A key counts as used when the code names it, its plural base or
  // a group it belongs to in a template (`viewer.kind.${kind}`), or a group handed on whose texts a template completes (CatalogPicker).
  it('has no text the code never uses', () => {
    const code = sources(join(__dirname, '../src/renderer/src')).map((file) => readFileSync(file, 'utf8')).join('\n');
    const quoted = new Set(Array.from(code.matchAll(/['"`]([a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)+)['"`]/g), (m) => m[1] ?? ''));
    const groups = new Set(Array.from(code.matchAll(/`([a-zA-Z0-9_.-]+)\.\$\{/g), (m) => m[1] ?? ''));
    const handedOn = new Set(Array.from(code.matchAll(/\$\{\w+\}\.([a-zA-Z0-9_]+)`/g), (m) => m[1] ?? ''));
    const unused = Object.keys(flat(de0)).filter((key) => {
      const parts = key.replace(/_(one|other)$/, '').split('.');
      if (quoted.has(parts.join('.'))) return false;
      for (let cut = 1; cut < parts.length; cut++) {
        const group = parts.slice(0, cut).join('.');
        if (groups.has(group)) return false;
        if (cut === parts.length - 1 && (quoted.has(group) || code.includes(`"${group}"`)) && handedOn.has(parts[cut] ?? '')) return false;
      }
      return true;
    });
    expect(unused).toEqual([]);
  });

  // UI 2027, A19b (glossary): a finding of the print check says its point in at most 25 words, in its longest plural or
  // select case; a placeholder counts as one word.
  it('keeps every print check finding at 25 words or fewer', () => {
    const words = (nodes: IcuNode[]): number =>
      nodes.reduce((sum, node) => {
        if (node.type === 0) return sum + (node.value ?? '').split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
        if (node.options) return sum + Math.max(...Object.values(node.options).map((option) => words(option.value)));
        return sum + 1;
      }, 0);
    const long = (['de', 'en'] as const).flatMap((name) =>
      Object.entries(flat({ de: de0, en: en0 }[name].check.finding))
        .map(([key, text]) => [`${name} check.finding.${key}`, words(new IntlMessageFormat(text, name).getAst() as IcuNode[])] as const)
        .filter(([, count]) => count > 25),
    );
    expect(long).toEqual([]);
  });
});
