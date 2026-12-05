import { useEffect, useRef, useSyncExternalStore } from 'react';

import { COMMANDS, commandFor, type CommandId, type CommandScope } from './registry';

interface Handler {
  run: () => void;
  /** `true`, or why not: `false` or the translation key of the reason. */
  enabled: boolean | string;
}

const handlers = new Map<CommandId, { current: Handler }>();

// Whether commands can run changes after their owners render; places that show it in the same render (the 3D view's
// bar and menu, UI 2027 B6) follow these changes.
const listeners = new Set<() => void>();
let version = 0;
function changed(): void {
  version += 1;
  for (const listener of listeners) listener();
}
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Renders again when a command starts or stops being able to run; read `commandState` then. */
export function useCommandStates(): number {
  return useSyncExternalStore(subscribe, () => version);
}

/**
 * Runs a command of the register (`commands/registry.ts`) from the component that owns it. The key comes from
 * the register, the one key handler (`useCommandKeys`) calls `run`. While `enabled` is not `true` the key does
 * nothing, and no other command with the same key steps in.
 */
export function useCommand(id: CommandId, run: () => void, options: { enabled?: boolean | string } = {}): void {
  const latest = useRef<Handler>({ run, enabled: options.enabled ?? true });
  useEffect(() => {
    const before = latest.current.enabled;
    latest.current = { run, enabled: options.enabled ?? true };
    if (before !== latest.current.enabled) changed();
  });
  useEffect(() => {
    if (handlers.has(id)) console.warn(`PartBuddy: the command ${id} has a second handler; the newer one runs`);
    handlers.set(id, latest);
    changed();
    return () => {
      if (handlers.get(id) === latest) handlers.delete(id);
      changed();
    };
  }, [id]);
}

/**
 * Whether a command can run now (UI 2027, A8): `true`, or the translation key of why not. A command whose owner is
 * not on screen has no handler; the reason then says where it works.
 */
export function commandState(id: CommandId): true | string {
  const handler = handlers.get(id)?.current;
  if (!handler) {
    const scope = COMMANDS.find((entry) => entry.id === id)?.scope;
    return scope === 'sketch' ? 'reasons.onlyInSketch' : scope === 'home' ? 'reasons.onlyOnStartPage' : 'reasons.notHere';
  }
  if (handler.enabled === true) return true;
  return handler.enabled === false ? 'reasons.notNow' : handler.enabled;
}

/** Runs a command as its key would, if it can run now. */
export function runCommand(id: CommandId): boolean {
  const handler = handlers.get(id)?.current;
  if (!handler || handler.enabled !== true) return false;
  handler.run();
  return true;
}

/** Text the user types into: keys without Ctrl or Alt belong to it. Switches and sliders are inputs too, but not typed in. */
function typing(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.closest('textarea, select, input:not([type=checkbox], [type=radio], [type=range], [type=button], [type=submit], [type=reset], [type=color], [type=file])') !== null)
  );
}

/**
 * A React Aria dialog, menu or popover is open: it hides the rest of the app from assistive technology
 * (`aria-hidden`/`inert` on `#root`), and the focus is in its portal outside `#root`.
 */
function overlayOpen(target: EventTarget | null): boolean {
  const root = document.getElementById('root');
  if (!root) return false;
  if (root.getAttribute('aria-hidden') === 'true' || root.inert) return true;
  return target instanceof Node && target !== document.body && target !== document.documentElement && !root.contains(target);
}

/** The scopes around the focus, innermost first, marked with `data-command-scope`. */
function focusScopes(target: EventTarget | null): CommandScope[] {
  const scopes: CommandScope[] = [];
  for (let node = target instanceof Element ? target.closest('[data-command-scope]') : null; node; node = node.parentElement?.closest('[data-command-scope]') ?? null) {
    scopes.push(node.getAttribute('data-command-scope') as CommandScope);
  }
  return scopes;
}

/**
 * The one key handler of the app, mounted once in `App`. It notes before anything else sees the key whether an
 * overlay is open (Esc closes it before the key reaches the window), and runs a command after the focused
 * control had its say: a key it handled (`preventDefault`) or stopped never runs a command too.
 */
export function useCommandKeys(): void {
  useEffect(() => {
    let seen: KeyboardEvent | null = null;
    let overlay = false;
    const run = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const context = { focusScopes: focusScopes(event.target), overlay: seen === event ? overlay : overlayOpen(event.target), typing: typing(event.target) };
      const command = commandFor(event, context, (id) => handlers.has(id));
      const handler = command ? handlers.get(command.id)?.current : undefined;
      if (!handler || handler.enabled !== true) return;
      event.preventDefault();
      handler.run();
    };
    const note = (event: KeyboardEvent) => {
      seen = event;
      overlay = overlayOpen(event.target);
      // React Aria's tooltip takes Escape on the document before the window hears it (usability U-03): with one
      // showing, the command runs now, so Esc after a closed menu (focus back on its button) clears the selection.
      if (event.key === 'Escape' && document.querySelector('[role="tooltip"]')) run(event);
    };
    window.addEventListener('keydown', note, true);
    window.addEventListener('keydown', run);
    return () => {
      window.removeEventListener('keydown', note, true);
      window.removeEventListener('keydown', run);
    };
  }, []);
}
