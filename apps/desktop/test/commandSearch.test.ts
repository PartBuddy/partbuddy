import { describe, expect, it } from 'vitest';

import { COMMANDS } from '../src/renderer/src/commands/registry';
import { keywordList, matchRanges, rank, score, splitPrefix, withRecent, type SearchEntry } from '../src/renderer/src/commands/search';
import de from '../src/renderer/src/i18n/de.json';
import en from '../src/renderer/src/i18n/en.json';

function lookup(strings: unknown, key: string): string {
  const value = key.split('.').reduce<unknown>((node, part) => (typeof node === 'object' && node !== null ? (node as Record<string, unknown>)[part] : undefined), strings);
  return typeof value === 'string' ? value : '';
}

/** The register's commands as the search sees them: German name first, both languages' synonyms. */
const commands: SearchEntry[] = COMMANDS.filter((entry) => !entry.via && !entry.overviewAs).map((entry) => ({
  id: entry.id,
  names: [lookup(de, entry.label), lookup(en, entry.label)],
  keywords: keywordList(lookup(de, entry.keywords), lookup(en, entry.keywords)),
}));
const ids = (query: string, recent: string[] = []) => rank(commands, query, recent).map((entry) => entry.id);

describe('command search ranking (UI 2027, A8)', () => {
  it('puts an exact alias over a prefix, a prefix over a fuzzy name, a fuzzy name over a synonym', () => {
    const entries: SearchEntry[] = [
      { id: 'synonym', names: ['Ansicht'], keywords: ['schnttbild'] },
      { id: 'fuzzy', names: ['Schnittansicht'], keywords: [] },
      { id: 'prefix', names: ['Schnttafel'], keywords: [] },
      { id: 'alias', names: ['Querschnitt'], keywords: ['schnt'] },
    ];
    // "schnt" is a typo of "Schnitt": the fuzzy tier still finds it.
    expect(rank(entries, 'schnt').map((entry) => entry.id)).toEqual(['alias', 'prefix', 'fuzzy', 'synonym']);
    // Letters far apart are no match: "schn" does not find "Automatisch nach Updates suchen".
    expect(score({ id: 'x', names: ['Automatisch nach Updates suchen'], keywords: [] }, 'schn')).toBe(0);
  });

  it('finds the section with "schn", German and English', () => {
    expect(ids('schn')[0]).toBe('view.section');
    expect(ids('section')[0]).toBe('view.section');
    // Fuzzy only from a word start: "schn" does not find "löschen".
    expect(score({ id: 'x', names: ['löschen'], keywords: [] }, 'schn')).toBe(0);
  });

  it('finds by synonyms in both languages and ignores accents and case', () => {
    expect(ids('cut')).toContain('view.section');
    expect(ids('querschnitt')).toContain('view.section');
    expect(ids('STL')[0]).toBe('export.stl');
    expect(ids('ruckgangig')).toContain('design.undo');
    expect(ids('undo')[0]).toBe('design.undo');
    expect(ids('druckplatte')[0]).toBe('view.plate');
  });

  it('lets the recent order break ties only within a tier', () => {
    const entries: SearchEntry[] = [
      { id: 'a', names: ['Export STL'], keywords: [] },
      { id: 'b', names: ['Export STEP'], keywords: [] },
      { id: 'c', names: ['Exakt'], keywords: ['export'] },
    ];
    expect(rank(entries, 'export').map((entry) => entry.id)).toEqual(['c', 'a', 'b']);
    expect(rank(entries, 'expo').map((entry) => entry.id)).toEqual(['a', 'b', 'c']);
    expect(rank(entries, 'expo', ['b']).map((entry) => entry.id)).toEqual(['b', 'a', 'c']);
    expect(rank(entries, 'expo', ['c']).map((entry) => entry.id)).toEqual(['a', 'b', 'c']);
  });

  it('reads the prefixes > # ? and keeps the rest as the query', () => {
    expect(splitPrefix('>schn')).toEqual({ prefix: '>', query: 'schn' });
    expect(splitPrefix('# Wand 2')).toEqual({ prefix: '#', query: 'Wand 2' });
    expect(splitPrefix('?tg')).toEqual({ prefix: '?', query: 'tg' });
    expect(splitPrefix('schnitt')).toEqual({ prefix: '', query: 'schnitt' });
  });

  it('keeps each recent entry once, newest first, at most 50', () => {
    expect(withRecent(['a', 'b', 'c'], 'b')).toEqual(['b', 'a', 'c']);
    const full = Array.from({ length: 50 }, (_, index) => String(index));
    expect(withRecent(full, 'new')).toHaveLength(50);
    expect(withRecent(full, 'new')[0]).toBe('new');
  });

  it('marks where the query stands in the shown name, for bold matches', () => {
    const bold = (name: string, query: string) => matchRanges(name, query).map(([start, end]) => name.slice(start, end));
    expect(bold('Schnittansicht', 'schn')).toEqual(['Schn']);
    expect(bold('Zoom auf Auswahl', 'ausw')).toEqual(['Ausw']);
    expect(bold('Über PartBuddy', 'uber')).toEqual(['Über']);
    // Upper case and umlauts in the query fold like the name; the name keeps its own letters.
    expect(bold('Zoom auf Auswahl', 'AUSW')).toEqual(['Ausw']);
    expect(bold('Löschen', 'LÖSCH')).toEqual(['Lösch']);
    expect(bold('Über PartBuddy', 'über p')).toEqual(['Über P']);
    // Fuzzy from a word start: the letters, adjacent ones together.
    expect(bold('Schnittansicht', 'schnt')).toEqual(['Schn', 't']);
    // Found by a synonym or not at all: nothing bold.
    expect(bold('Als STL exportieren', 'drucken')).toEqual([]);
    // Found by its name in the other language: nothing of the shown one is bold.
    expect(bold('Schnittansicht', 'section')).toEqual([]);
    expect(bold('Löschen', 'schn')).toEqual([]);
    expect(matchRanges('Löschen', '')).toEqual([]);
  });

  it('gives every searched command a name and synonyms in both languages', () => {
    expect(commands.filter((entry) => entry.names.some((name) => name === '') || entry.keywords.length === 0).map((entry) => entry.id)).toEqual([]);
  });
});
