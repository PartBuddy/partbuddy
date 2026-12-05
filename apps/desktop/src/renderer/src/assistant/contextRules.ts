import { offers, type Offer, type OfferState } from '../commands/offers';

/** A next step offered above the chat's input; the rules live in the one offer model (UI 2027, A9). */
export type ContextButton = Exclude<Offer, { kind: 'command' } | { kind: 'action' }>;

export type ContextState = OfferState;

/** At most three, the most pressing first; none that would not help now. The assistant's suggestion keeps the last place. */
export function contextButtons(state: ContextState): ContextButton[] {
  // The chat's rules give no commands; the filter only tells the types so.
  return offers(state, 'chat').filter((offer): offer is ContextButton => offer.kind !== 'command' && offer.kind !== 'action');
}

// The assistant's last line "Next: …" (ANSWER_GUIDANCE), bold or not; longer ones are not a button's words.
const NEXT = /\n[ \t]*(?:\*\*|__)?Next:(?:\*\*|__)?[ \t]*(.{3,120}?)[ \t]*(?:\*\*|__)?[ \t]*$/;

/** An answer without its `Next:` line, and that line's step; the line is hidden while it streams in too. */
export function nextOf(text: string): { text: string; next: string | null } {
  const found = NEXT.exec(`\n${text.trimEnd()}`);
  if (!found) return { text, next: null };
  return { text: `\n${text.trimEnd()}`.slice(0, found.index).trim(), next: found[1]?.trim() ?? null };
}
