import { useStudio } from '../state/store';

/** The bodies picked in the view or the structure tree, by name. */
export function pickedBodies(): string[] {
  const { model, selections, treeSelection } = useStudio.getState();
  if (model.status !== 'ready') return [];
  const names = selections.map((pick) => model.bodies[pick.body]?.name ?? '');
  if (treeSelection?.kind === 'body') names.push(treeSelection.name);
  return [...new Set(names.filter(Boolean))];
}

/** Hides `names` in the view only (UI 2027 B8): no revision, printed and exported as before. */
export function hideInView(names: readonly string[]): void {
  const { viewHidden, setViewHidden } = useStudio.getState();
  setViewHidden([...new Set([...viewHidden, ...names])]);
}

/** Shows `names` again, or every body hidden in the view. */
export function showInView(names?: readonly string[]): void {
  const { viewHidden, setViewHidden } = useStudio.getState();
  setViewHidden(names ? viewHidden.filter((name) => !names.includes(name)) : []);
}

/** Only `names` stay in the view; a hidden one among them comes back. */
export function isolateInView(names: readonly string[]): void {
  const { model, setViewHidden } = useStudio.getState();
  if (model.status !== 'ready') return;
  setViewHidden(model.structure.bodies.map((body) => body.name).filter((name) => !names.includes(name)));
}
