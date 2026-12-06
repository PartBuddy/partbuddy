import type { ProjectEntry } from '../../../shared/contract';

/** Lower case without accents, so "grundplatte" finds "Grundplatte" and "ubersicht" "Übersicht". */
export function searchable(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase();
}

/** The projects whose name or tags hold every word of the query, in the list's order. */
export function matching(projects: ProjectEntry[], query: string): ProjectEntry[] {
  const words = searchable(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return projects;
  return projects.filter((project) => {
    const text = searchable([project.name, ...project.tags].join(' '));
    return words.every((word) => text.includes(word));
  });
}

/** Every tag of the projects once, in the language's order, for the filter (P5). */
export function tagsOf(projects: ProjectEntry[], language: string): string[] {
  const seen = new Map<string, string>();
  for (const tag of projects.flatMap((project) => project.tags)) if (!seen.has(tag.toLocaleLowerCase())) seen.set(tag.toLocaleLowerCase(), tag);
  return [...seen.values()].sort(new Intl.Collator(language, { sensitivity: 'base' }).compare);
}

/** Tags typed into one field, separated by commas. */
export function parseTags(text: string): string[] {
  return text.split(',').map((tag) => tag.trim()).filter(Boolean);
}

/** "vor 5 Minuten", "gestern", "vor 3 Wochen"; older than a year as a date; null for under a minute. */
export function relativeTime(modified: number, now: number, language: string): string | null {
  const seconds = Math.round((modified - now) / 1000);
  if (Math.abs(seconds) < 60) return null;
  const format = new Intl.RelativeTimeFormat(language, { numeric: 'auto' });
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ['minute', 60],
    ['hour', 24],
    ['day', 7],
    ['week', 4.35],
    ['month', 12],
  ];
  let value = seconds / 60;
  for (const [unit, size] of steps) {
    if (Math.abs(value) < size) return format.format(Math.round(value), unit);
    value /= size;
  }
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(modified);
}

/**
 * The tile an arrow key moves to among tiles at these places (A12): Left and Right in reading order, Up and Down to the
 * nearest tile of the row above or below, Home and End to the first and last; null at an edge or for another key.
 */
export function tileStep(boxes: readonly { left: number; top: number }[], from: number, key: string): number | null {
  const here = boxes[from];
  if (!here) return null;
  if (key === 'Home') return 0;
  if (key === 'End') return boxes.length - 1;
  if (key === 'ArrowLeft') return from > 0 ? from - 1 : null;
  if (key === 'ArrowRight') return from < boxes.length - 1 ? from + 1 : null;
  if (key !== 'ArrowUp' && key !== 'ArrowDown') return null;
  const up = key === 'ArrowUp';
  // The row next to this one: the nearest top above or below.
  const tops = boxes.map((box) => box.top).filter((top) => (up ? top < here.top : top > here.top));
  if (tops.length === 0) return null;
  const row = up ? Math.max(...tops) : Math.min(...tops);
  let best: number | null = null;
  boxes.forEach((box, index) => {
    if (box.top !== row) return;
    if (best === null || Math.abs(box.left - here.left) < Math.abs((boxes[best]?.left ?? 0) - here.left)) best = index;
  });
  return best;
}

export const PROJECT_SORTS = ['modified', 'name', 'created'] as const;
export type ProjectSort = (typeof PROJECT_SORTS)[number];

/** The projects in the chosen order: newest change or creation first, names in the language's order. */
export function sortProjects(projects: ProjectEntry[], sort: ProjectSort, language: string, reversed = false): ProjectEntry[] {
  const names = new Intl.Collator(language, { numeric: true, sensitivity: 'base' });
  const direction = reversed ? -1 : 1;
  // Favourites stay on top in every order (P5), also reversed (audit A-18).
  return [...projects].sort((a, b) => Number(b.favorite) - Number(a.favorite) || direction * (sort === 'name' ? names.compare(a.name, b.name) : b[sort] - a[sort]));
}
