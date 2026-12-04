import type { BodyKind } from '../shell/bodyKinds';

/**
 * A next step offered above the chat's input, from what PartBuddy knows for sure about the part (Manuel, 2026-12-04):
 * the app's own functions run at once and are undone like any step; work for the assistant only fills the input.
 */
export type ContextButton =
  | { kind: 'repair'; body: string }
  | { kind: 'convert'; body: string }
  | { kind: 'ask'; ask: 'fixFindings' | 'parameters' }
  | { kind: 'slicer'; id: string; name: string }
  | { kind: 'export' };

export interface ContextState {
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
}

/** At most three, the most pressing first; none that would not help now. */
export function contextButtons(state: ContextState): ContextButton[] {
  const buttons: ContextButton[] = [];
  const open = state.bodies.find((body) => body.kind === 'imported' && state.open.has(body.name));
  if (open) buttons.push({ kind: 'repair', body: open.name });
  // Only a mesh the check measured closed: SolidCraft refuses an open one, and nothing in PartBuddy closes a mesh.
  const mesh = state.status === null ? undefined : state.bodies.find((body) => body.kind === 'mesh' && !state.open.has(body.name));
  if (mesh) buttons.push({ kind: 'convert', body: mesh.name });
  if ((state.status === 'warn' || state.status === 'block') && state.findings > 0) buttons.push({ kind: 'ask', ask: 'fixFindings' });
  // Only an imported solid gets sizes to name: a mesh has none until it is converted, a modelled part has them already.
  if (state.parameters === 0 && state.bodies.some((body) => body.kind === 'imported')) buttons.push({ kind: 'ask', ask: 'parameters' });
  if (state.status === 'ready' && state.bodies.length > 0) {
    if (state.slicer) buttons.push({ kind: 'slicer', ...state.slicer });
    buttons.push({ kind: 'export' });
  }
  return buttons.slice(0, 3);
}
