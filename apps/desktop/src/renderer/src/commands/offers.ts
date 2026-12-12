import type { BodyKind } from '../shell/bodyKinds';
import type { ActionKind } from '../viewer/actionKinds';
import type { CommandId } from './registry';

/**
 * Next steps that help now (UI 2027, A9; concept section 6): one pure function from what PartBuddy knows for sure to
 * the offers, best first; each place takes the best up to its limit. The app's own functions run at once and are
 * undone like any step; work for the assistant only fills the chat's input (Manuel, 2026-12-04).
 */
export type Offer =
  | { kind: 'repair'; body: string }
  | { kind: 'convert'; body: string }
  | { kind: 'ask'; ask: 'fixFindings' | 'parameters' | 'caseAround' }
  | { kind: 'slicer'; id: string; name: string }
  | { kind: 'export' }
  | { kind: 'suggest'; text: string }
  | { kind: 'command'; id: CommandId }
  /** A change of the selection the dock carries out (fillet, extrude …): opens it there. */
  | { kind: 'action'; action: ActionKind };

/** Where offers show: `selection` is the bar at the selection in the 3D view, `context` the symbol row of its menu (B6). */
export type OfferPlace = 'chat' | 'selection' | 'context' | 'empty' | 'status' | 'palette';

export const OFFER_LIMITS: Readonly<Record<OfferPlace, number>> = { chat: 3, selection: 4, context: 4, empty: 2, status: 1, palette: 6 };

export type SelectionKind = 'none' | 'face' | 'edge' | 'body' | 'bodies';

/**
 * What the offers see picked: several bodies, else a face or an edge (a vertex counts as an edge), else one whole body
 * from the tree – also one the print check's "Show on part" picked as `bodies` with a single name.
 */
export function selectionKind(pick: 'face' | 'edge' | 'vertex' | null, pickedBodies: number, treeBodies: number): SelectionKind {
  if (Math.max(pickedBodies, treeBodies) > 1) return 'bodies';
  if (pick) return pick === 'face' ? 'face' : 'edge';
  return treeBodies === 1 ? 'body' : 'none';
}

export interface OfferState {
  /** The visible bodies that are not bought standard parts. */
  bodies: readonly { name: string; kind: BodyKind }[];
  /** Bodies the print check finds open. */
  open: ReadonlySet<string>;
  /** The print check once all is measured; null while it measures or could not measure all. */
  status: 'ready' | 'warn' | 'block' | null;
  findings: number;
  /** The design's parameters; null while not read for this revision. */
  parameters: number | null;
  /** The first slicer SolidCraft finds, if any. */
  slicer: { id: string; name: string } | null;
  /** The next step the assistant's last answer named (`Next:`), while nothing came after it. */
  suggestion?: string | null | undefined;
  /** A design is open in the work area (not the start page). */
  project?: boolean | undefined;
  /** All bodies of the open design, hidden ones too: none is an empty project. */
  bodyCount?: number | undefined;
  /** What is picked in the view or the tree. */
  selection?: SelectionKind | undefined;
  /** A section cuts the view. */
  section?: boolean | undefined;
  /** The changes the dock offers for the selection, its order (`actionsFor`). */
  actions?: readonly ActionKind[] | undefined;
  /** Visible bodies marked as placeholders for bought parts (a board just imported, a motor). */
  bought?: number | undefined;
}

interface Rule {
  weight: number;
  places: readonly OfferPlace[];
  offers: (state: OfferState) => Offer[];
}

const command = (...ids: CommandId[]): Offer[] => ids.map((id) => ({ kind: 'command', id }));
const ALL: readonly OfferPlace[] = ['chat', 'selection', 'context', 'status', 'palette'];
const AT_SELECTION: readonly OfferPlace[] = ['selection', 'context', 'palette'];

const RULES: readonly Rule[] = [
  // Project start: an open design without a body.
  { weight: 80, places: ['empty', 'palette'], offers: (s) => (s.project && s.bodyCount === 0 ? command('assistant.describe', 'project.fromTemplate', 'project.import', 'assistant.sketch') : []) },
  {
    weight: 75,
    places: ALL,
    offers: (s) => {
      const open = s.bodies.find((body) => body.kind === 'imported' && s.open.has(body.name));
      return open ? [{ kind: 'repair', body: open.name }] : [];
    },
  },
  {
    weight: 74,
    places: ALL,
    offers: (s) => {
      // Only a mesh the check measured closed: SolidCraft refuses an open one, and nothing in PartBuddy closes a mesh.
      const mesh = s.status === null ? undefined : s.bodies.find((body) => body.kind === 'mesh' && !s.open.has(body.name));
      return mesh ? [{ kind: 'convert', body: mesh.name }] : [];
    },
  },
  // The first two changes the dock has for the pick lead at the selection (concept: face → pull it, edge → fillet).
  { weight: 72, places: ['selection', 'context'], offers: (s) => (s.actions ?? []).slice(0, 2).map((action) => ({ kind: 'action', action })) },
  { weight: 70, places: AT_SELECTION, offers: (s) => (s.selection === 'face' ? command('view.sectionHere', 'selection.moveBody', 'view.selection') : []) },
  { weight: 70, places: AT_SELECTION, offers: (s) => (s.selection === 'edge' ? command('selection.moveBody', 'view.selection', 'selection.clear') : []) },
  { weight: 70, places: AT_SELECTION, offers: (s) => (s.selection === 'body' ? command('view.selection', 'selection.clear') : []) },
  { weight: 70, places: AT_SELECTION, offers: (s) => (s.selection === 'bodies' ? command('view.selection', 'view.explode', 'selection.clear') : []) },
  { weight: 65, places: ['selection', 'palette'], offers: (s) => (s.section ? command('view.section') : []) },
  { weight: 60, places: ['chat', 'status', 'palette'], offers: (s) => ((s.status === 'warn' || s.status === 'block') && s.findings > 0 ? [{ kind: 'ask', ask: 'fixFindings' }] : []) },
  // Only bought parts and nothing to print yet (a board dropped in, 2026-12-12): the case or holder round them is the next step.
  { weight: 70, places: ['chat', 'empty', 'palette'], offers: (s) => (s.project && (s.bought ?? 0) > 0 && s.bodies.length === 0 ? [{ kind: 'ask', ask: 'caseAround' }] : []) },
  // Only an imported solid gets sizes to name: a mesh has none until it is converted, a modelled part has them already.
  { weight: 59, places: ['chat', 'palette'], offers: (s) => (s.parameters === 0 && s.bodies.some((body) => body.kind === 'imported') ? [{ kind: 'ask', ask: 'parameters' }] : []) },
  {
    weight: 50,
    places: ['chat', 'status', 'palette'],
    offers: (s) => (s.status === 'ready' && s.bodies.length > 0 ? [...(s.slicer ? [{ kind: 'slicer' as const, ...s.slicer }] : []), { kind: 'export' }] : []),
  },
  { weight: 30, places: ['palette'], offers: (s) => ((s.bodyCount ?? 0) >= 2 && (s.selection ?? 'none') === 'none' ? command('view.explode', 'view.plate') : []) },
];

/** A stable key for an offer (React keys, test ids). */
export function offerKey(offer: Offer): string {
  return offer.kind === 'command' ? offer.id : offer.kind === 'ask' ? offer.ask : offer.kind === 'action' ? `action.${offer.action}` : offer.kind;
}

/**
 * The offers of a place, best first, at most its limit; none that would not help now. `enabled` says whether a
 * command can run now (a locked one is no offer). In the chat the assistant's suggestion keeps the last place.
 */
export function offers(state: OfferState, place: OfferPlace, enabled: (id: CommandId) => boolean = () => true): Offer[] {
  const found: { offer: Offer; priority: number }[] = [];
  for (const rule of RULES) {
    if (!rule.places.includes(place)) continue;
    rule.offers(state).forEach((offer, index) => {
      if (offer.kind === 'command' && !enabled(offer.id)) return;
      if (found.some((entry) => offerKey(entry.offer) === offerKey(offer))) return;
      found.push({ offer, priority: rule.weight - index / 100 });
    });
  }
  const list = found.sort((a, b) => b.priority - a.priority).map((entry) => entry.offer);
  const limit = OFFER_LIMITS[place];
  if (place !== 'chat' || !state.suggestion) return list.slice(0, limit);
  return [...list.slice(0, limit - 1), { kind: 'suggest', text: state.suggestion }];
}
