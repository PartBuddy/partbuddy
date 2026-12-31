/**
 * The group of a parameter in the parameter panel (decided 2026-11-14). SolidCraft has no folders for
 * parameters (`parameters.move` only orders them, `browser.group` takes bodies, sketches and construction), so
 * the group leads the comment in brackets, as the assistant is told to write it: "[Monitor] Ultrawide-Höhe".
 * The assistant's fit mark may stand before it ("[auto 3×line] [Druck] Wand"). A bracket with a digit is never
 * a group: a range ("[50..90]", "[50-90]"), a size ("[M3] Schraubenloch") or the fit mark itself; nor is "[assumed]"
 * (designFit.ts), which may stand before the group too.
 */
const GROUP = /^(\s*(?:\[(?:auto\s[^\]]*|assumed)\]\s*)*)\[(?!assumed\])([^[\]\d]{1,40})\]\s*/i;

/** The group of the sizes PartBuddy fits to the printer (`[auto …]`); the panel shows it last. */
export const PRINT_GROUP = 'Druck';

/** "[Monitor] Ultrawide-Höhe [300..400]" → "Monitor"; null for a comment without a group. */
export function groupOf(comment: string): string | null {
  const name = GROUP.exec(comment)?.[2]?.trim() ?? '';
  return name === '' ? null : name;
}

/** The comment without its group, as the sharing package and the row show it. */
export function withoutGroup(comment: string): string {
  return groupOf(comment) === null ? comment : comment.replace(GROUP, (_, mark: string) => mark);
}

/** "Base plate length [50..90]" → { min: 50, max: 90 }: the range the designer wrote into the comment. */
export function rangeOf(comment: string): { min: number; max: number } | null {
  const match = /\[\s*(-?\d+(?:[.,]\d+)?)\s*\.\.\s*(-?\d+(?:[.,]\d+)?)\s*\]/.exec(comment);
  if (!match) return null;
  const min = Number.parseFloat((match[1] ?? '').replace(',', '.'));
  const max = Number.parseFloat((match[2] ?? '').replace(',', '.'));
  return Number.isFinite(min) && Number.isFinite(max) && min <= max ? { min, max } : null;
}
