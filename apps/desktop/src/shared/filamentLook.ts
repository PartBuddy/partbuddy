/** The surfaces "As printed" tells apart; every other filament looks like plain PLA. */
export const FILAMENT_KINDS = ['basic', 'matt', 'silk', 'petg', 'asa', 'cf'] as const;
export type FilamentKind = (typeof FILAMENT_KINDS)[number];

/** In this order: "PETG-CF" looks like carbon and "PLA Silk" like silk, whatever plastic carries them. */
const WORDS: [FilamentKind, RegExp][] = [
  ['cf', /carbon|kohlefaser|(?<![a-z])cf\d*(?![a-z])/i],
  ['silk', /silk|seide(?!nmatt)/i],
  ['matt', /(?<![a-zäöü])matt(?!er)/i],
  ['petg', /(?<![a-z])(petg?|pctg)(?![a-z])/i],
  ['asa', /(?<![a-z])(asa|abs)(?![a-z])/i],
];

/** The surface of a filament by what the user calls it ("PETG black", "PLA matt"); null for none noted. */
export function filamentKind(text: string | undefined): FilamentKind | null {
  if (!text?.trim()) return null;
  return WORDS.find(([, word]) => word.test(text))?.[0] ?? 'basic';
}

/** The kind a filament may be called by: one that only looks like PLA for want of its own surface ("TPU 95A") has none. */
export function namedKind(text: string | undefined): FilamentKind | null {
  const kind = filamentKind(text);
  return kind === 'basic' && !/pla(?![a-z])/i.test(text ?? '') ? null : kind;
}
