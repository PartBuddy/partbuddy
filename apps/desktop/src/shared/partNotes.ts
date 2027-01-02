import type { PartNote } from './contract';

/**
 * The name that the copies of one part share: a further copy is called "<body> (<occurrence>:2)".
 * shortcut: a placement renamed in SolidCraft counts as a part of its own; go by `copiesOf` and the component list when that matters.
 */
export const partOf = (body: string): string => body.replace(/ \([^()]+:\d+\)$/, '');

/**
 * The filament noted for a body: that of its part, as all copies print in the same one (decided 2027-01-02). It stands at
 * the first copy; a list written before that may have it at another one only.
 */
export function filamentOf(parts: Readonly<Record<string, PartNote>>, body: string): string {
  const part = partOf(body);
  return parts[part]?.filament ?? Object.entries(parts).find(([name, note]) => partOf(name) === part && note.filament)?.[1].filament ?? '';
}
