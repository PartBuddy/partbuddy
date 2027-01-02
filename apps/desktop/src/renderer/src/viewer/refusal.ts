import type { TFunction } from 'i18next';

import { PRINT_LIMIT, type BlockLimit } from '../../../shared/blocks';
import { NO_EVEN_RIM } from '../../../shared/contract';

/** Kinds of SolidCraft refusals that have a sentence of their own; `limit` is PartBuddy's own: a size that does not print. */
export type RefusalKind = 'limit' | 'check' | 'offFace' | 'shell' | 'fillet' | 'chamfer' | 'boolean' | 'needs070' | 'noFeature' | 'copyOutside' | 'needs073' | 'noSplit' | 'noCell' | 'noRim' | 'manyCells' | 'other';

/** Which known kind a raw SolidCraft error is (audit B-01); the raw text stays available as details. */
export function refusalKind(raw: string): RefusalKind {
  if (raw.startsWith(PRINT_LIMIT)) return 'limit';
  if (raw.includes(NO_EVEN_RIM)) return 'noRim';
  const text = raw.toLowerCase();
  // The kernel's own check of a finished shape; its report quotes values such as "offset=", which is no wall thickness.
  if (/check refuses the result|failed tests:/.test(text)) return 'check';
  // Since 0.48 an emboss whose text or logo runs off its face (or over another one's pocket) is refused, no longer cut off.
  // A drawing beside the part: SolidCraft builds it with a warning, PartBuddy refuses it (actions.ts missedPart).
  if (/not fitting the selected target face|lies? off it|removes no material|piece doesn't touch/.test(text)) return 'offFace';
  // Repeating a pocket, hole or boss by its face (action `repeat`); SolidCraft before 0.70 takes no faces.
  if (/must list features to copy/.test(text)) return 'needs070';
  if (/do not close into a pocket or a boss/.test(text)) return 'noFeature';
  if (/cop(y|ies) falls? outside/.test(text)) return 'copyOutside';
  // A body split along another one (action `combineSplit`); SolidCraft before 0.73 splits by surfaces only.
  if (/is not a surface body, so it cannot split/.test(text)) return 'needs073';
  if (/does not cut .* through/.test(text)) return 'noSplit';
  // A pattern of openings (actions `honeycomb` and `voronoi`, messages of SolidCraft 0.79.0).
  if (/no cell fits/.test(text)) return 'noCell';
  if (/more than the \d+ (a cell grid cuts|allowed: use larger cells)/.test(text)) return 'manyCells';
  if (/shell|hollow|thickness|offset/.test(text)) return 'shell';
  if (/fillet|blend|round/.test(text)) return 'fillet';
  if (/chamfer/.test(text)) return 'chamfer';
  if (/boolean|intersect|subtract|union|cut|fuse/.test(text)) return 'boolean';
  return 'other';
}

/** The limit a refusal of PartBuddy's print limits carries; null when it is none or cannot be read. */
export function limitOf(raw: string): BlockLimit | null {
  if (!raw.startsWith(PRINT_LIMIT)) return null;
  try {
    const limit = JSON.parse(raw.slice(PRINT_LIMIT.length)) as BlockLimit;
    return typeof limit.reason === 'string' ? limit : null;
  } catch {
    return null;
  }
}

/** The refusal as a sentence in the interface language, with what to try; a print limit with its size, why and what to give. */
export function refusalText(t: TFunction, raw: string): string {
  const limit = limitOf(raw);
  if (limit) return t(`blocks.limit.${limit.reason}`, limit as unknown as Record<string, unknown>);
  return t(`hud.refused.${refusalKind(raw)}`);
}
