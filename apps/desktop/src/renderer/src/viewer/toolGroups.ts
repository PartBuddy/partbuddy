import type { BlockKind } from '../../../shared/blocks';
import type { ActionKind } from './actionKinds';

const GROUPS = {
  decorate: ['honeycomb', 'voronoi', 'logo', 'text'],
  holes: ['part', 'hole', 'screwHole', 'tappedHole', 'insertSeat', 'nutTrap', 'boss', 'slot'],
  shape: ['extrude', 'shell', 'mirror', 'mirrorCopy', 'patternLinear', 'patternCircular', 'repeat', 'lip', 'snapFit'],
  print: ['printFace', 'layFlat'],
} as const satisfies Record<string, readonly (ActionKind | BlockKind | 'part' | 'printFace')[]>;
export type ToolId = (typeof GROUPS)[keyof typeof GROUPS][number];

/** The tools of a face in their groups: what its changes, blocks, hole and print face allow. */
export function toolGroups(allowed: ReadonlySet<string>): { group: keyof typeof GROUPS; tools: ToolId[] }[] {
  return (Object.keys(GROUPS) as (keyof typeof GROUPS)[]).map((group) => ({ group, tools: (GROUPS[group] as readonly ToolId[]).filter((id) => allowed.has(id)) })).filter(({ tools }) => tools.length > 0);
}

/** Every word typed is in the tool's name or its explanation. */
export function toolMatches(words: string, ...texts: string[]): boolean {
  const text = texts.join(' ').toLowerCase();
  return words.toLowerCase().split(/\s+/).every((word) => text.includes(word));
}
