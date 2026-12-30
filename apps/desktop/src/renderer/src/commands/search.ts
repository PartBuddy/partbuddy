/**
 * Ranking of the command search (UI 2027, A8; concept section 5), after Raycast: exact alias > prefix > fuzzy name >
 * synonym; how recently an entry ran only breaks ties within a tier. Names and search words come in German and
 * English, so either language finds an entry; only the interface language is shown.
 */
export interface SearchEntry {
  id: string;
  /** The names in every language, the shown one first. */
  names: readonly string[];
  /** Synonyms in every language, already folded. */
  keywords: readonly string[];
}

/** Lower case without accents, so "uber" finds "Über". */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase().trim();
}

/** Search words from a comma-separated list per language ("Schnitt, Querschnitt" and "section, cut"). */
export function keywordList(...lists: string[]): string[] {
  return lists.flatMap((list) => list.split(',')).map(fold).filter(Boolean);
}

const WORD = /[\s\-/(),·:]+/;

/** Where the words of a name begin. */
function wordStarts(name: string): number[] {
  return [...name.matchAll(/(?:^|[\s\-/(),·:]+)(?=\S)/g)].map((match) => match.index + match[0].length);
}

/** Letters of the query in order; 0 none, up to 1 all adjacent. */
function fuzzy(text: string, query: string): number {
  let at = -1;
  let first = -1;
  for (const letter of query) {
    at = text.indexOf(letter, at + 1);
    if (at < 0) return 0;
    if (first < 0) first = at;
  }
  return query.length / (at - first + 1);
}

/**
 * The tier of an entry for a query, 0 for no match: 5 exact name or synonym (the aliases), 4 name prefix, 3.5 prefix
 * of a word of the name, 3.3–3.4 fuzzy from a word start, 2 synonym. `recent` (newest first) adds less than a tier.
 */
export function score(entry: SearchEntry, query: string, recent: readonly string[] = []): number {
  const q = fold(query);
  const names = entry.names.map(fold);
  const at = recent.indexOf(entry.id);
  const bonus = at < 0 ? 0 : (recent.length - at) / (recent.length * 20);
  if (!q) return 1 + bonus;
  let tier = 0;
  const wordStart = names.some((name) => name.split(WORD).some((word) => word.startsWith(q)));
  // Among exact aliases the one whose name says it wins: "stl" is "Export as STL" before "Import … (STEP, STL, 3MF)".
  if (names.includes(q)) tier = 5.2;
  else if (entry.keywords.includes(q)) tier = wordStart ? 5.1 : 5;
  else if (names.some((name) => name.startsWith(q))) tier = 4;
  else if (wordStart) tier = 3.5;
  else {
    // Fuzzy only from a word start: "schn" finds "Schnittansicht", not "löschen" or "automatisch nach".
    const best = q.length > 1 ? Math.max(0, ...names.flatMap((name) => wordStarts(name).filter((start) => name[start] === q[0]).map((start) => fuzzy(name.slice(start), q)))) : 0;
    // Close letters only (a typo, a skipped letter): "schn" is no match for "suchen".
    if (best >= 0.75) tier = 3 + best / 2.5;
    else if (entry.keywords.some((word) => word.startsWith(q) || (q.length > 2 && word.includes(q)))) tier = 2;
  }
  return tier === 0 ? 0 : tier + bonus;
}

/**
 * Where the query stands in the shown name, as [start, end) ranges to set in bold (Raycast, VS Code): the query
 * whole at the start of the name or of a word, else its letters from the word start `score` matched them at. None
 * when the entry was found by a synonym or by its name in the other language.
 */
export function matchRanges(name: string, query: string): [number, number][] {
  const q = fold(query);
  if (!q) return [];
  // The folded name letter by letter, each with the place of its letter in the name ("Über" folds to "uber").
  let folded = '';
  const at: number[] = [];
  for (let i = 0; i < name.length; ) {
    const letter = String.fromCodePoint(name.codePointAt(i) ?? 0);
    const small = letter.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
    folded += small;
    for (let k = 0; k < small.length; k++) at.push(i);
    i += letter.length;
  }
  const end = (index: number) => {
    const start = at[index] ?? 0;
    return start + String.fromCodePoint(name.codePointAt(start) ?? 0).length;
  };
  const starts = wordStarts(folded);
  const whole = starts.find((start) => folded.startsWith(q, start));
  if (whole !== undefined) return [[at[whole] ?? 0, end(whole + q.length - 1)]];
  if (q.length < 2) return [];
  let best: number[] = [];
  let bestScore = 0;
  for (const start of starts.filter((index) => folded[index] === q[0])) {
    const score = fuzzy(folded.slice(start), q);
    if (score <= bestScore) continue;
    bestScore = score;
    best = [];
    let from = start - 1;
    for (const letter of q) best.push((from = folded.indexOf(letter, from + 1)));
  }
  if (bestScore < 0.75) return [];
  // Adjacent letters make one range.
  const ranges: [number, number][] = [];
  for (const index of best) {
    const last = ranges.at(-1);
    if (last && last[1] === (at[index] ?? 0)) last[1] = end(index);
    else ranges.push([at[index] ?? 0, end(index)]);
  }
  return ranges;
}

/** The entries that match, best first; equal ones keep their order. */
export function rank<E extends SearchEntry>(entries: readonly E[], query: string, recent: readonly string[] = []): E[] {
  return entries
    .map((entry, index) => ({ entry, index, score: score(entry, query, recent) }))
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((hit) => hit.entry);
}

export type SearchPrefix = '>' | '#' | '?' | '';

/** `>` only commands, `#` bodies and parameters of the open project, `?` help; the rest is the query. */
export function splitPrefix(text: string): { prefix: SearchPrefix; query: string } {
  const prefix = /^[>#?]/.exec(text)?.[0] as SearchPrefix | undefined;
  return { prefix: prefix ?? '', query: (prefix ? text.slice(1) : text).trim() };
}

const RECENT_KEY = 'partbuddy.commandSearch.recent';
export const RECENT_LIMIT = 50;

/** What ran from the search, newest first. */
export function readRecent(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string').slice(0, RECENT_LIMIT) : [];
  } catch {
    return [];
  }
}

export function writeRecent(list: readonly string[]): void {
  localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, RECENT_LIMIT)));
}

/** The list with `id` in front, once. */
export function withRecent(list: readonly string[], id: string): string[] {
  return [id, ...list.filter((entry) => entry !== id)].slice(0, RECENT_LIMIT);
}
