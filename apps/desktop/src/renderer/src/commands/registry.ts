import type { Navigation } from '../../../shared/contract';
import { navigationKeys, type DragAction } from '../viewer/navigation';

/**
 * Every command of PartBuddy that has a key or a mouse gesture (UI 2027, A2): the one list the key handler,
 * the shortcut overview in the settings and later the command search (A8) read. Name and search words are
 * translation keys, `commands.<id>.label` and `commands.<id>.keywords`.
 *
 * `keys` are alternatives; each is a list of tokens, modifiers first: `ctrl` (also Cmd), `shift`, `alt`, then
 * one key: a lower-case letter, a digit (by physical key, so it works on every layout), a sign such as `,`
 * or `?` (as the layout types it), a named key (`NAMED_KEYS`), or a mouse token (`click`, `doubleClick`, `drag`, `middleDrag`, `rightDrag`, `wheel`).
 *
 * `scope` says where a key applies; the handler (`commands/keys.ts`) tries the scopes the focus is in first,
 * then `home`, `note` and `viewport` (only while no dialog, menu or popover is open), then `global` (under an
 * open overlay only with Ctrl or Alt).
 *
 * `via`: absent, the command runs through `useCommand` in the component that owns it; `local`, an
 * `onKeyDown` of the field or control it acts on handles it (arrows in the tree, Enter in a field), and
 * `mouse`, it is a gesture. Both are rows of the overview only.
 *
 * `fields`: in a text field keys without Ctrl or Alt stay with the field. `never` leaves even Ctrl keys to it
 * (its own undo); `always` runs a plain key the field let through (Esc in an empty search closes the start page).
 */
export type CommandScope =
  | 'global'
  | 'viewport'
  | 'home'
  | 'note'
  | 'sketch'
  | 'tree'
  | 'composer'
  | 'field'
  | 'dialog'
  | 'search'
  | 'timeline'
  | 'resizer'
  | 'panel'
  | 'present';

export type CommandGroup = 'app' | 'design' | 'view' | 'selection' | 'structure' | 'chat' | 'sketch' | 'home' | 'settings' | 'forms';

export interface Command<I extends string = string> {
  id: I;
  group: CommandGroup;
  scope: CommandScope;
  label: string;
  keywords: string;
  keys: readonly (readonly string[])[];
  via?: 'local' | 'mouse';
  fields?: 'never' | 'always';
  /** Shown in the overview as part of that command's row (the Esc keys that close what is open). */
  overviewAs?: string;
}

function command<const I extends string>(
  id: I,
  group: CommandGroup,
  scope: CommandScope,
  keys: readonly (readonly string[])[],
  extra: Pick<Command, 'via' | 'fields' | 'overviewAs'> = {},
): Command<I> {
  return { id, group, scope, label: `commands.${id}.label`, keywords: `commands.${id}.keywords`, keys, ...extra };
}

const local = { via: 'local' } as const;
const mouse = { via: 'mouse' } as const;
/** Esc that closes what is open: one row in the overview. */
const closes = { overviewAs: 'app.closeOverlay' } as const;

export const COMMANDS = [
  // App
  command('app.newProject', 'app', 'global', [['ctrl', 'n']]),
  command('app.openProject', 'app', 'global', [['ctrl', 'o']]),
  command('app.settings', 'app', 'global', [['ctrl', ',']]),
  command('app.closeOverlay', 'app', 'dialog', [['esc']], local),
  command('app.shortcuts', 'app', 'global', [['?']]),
  command('app.commandSearch', 'app', 'global', [['ctrl', 'k'], ['ctrl', 'shift', 'p']]),
  // Commands without a key: the command search finds and runs them (UI 2027, A8).
  command('project.import', 'app', 'global', []),
  command('project.insert', 'app', 'global', []),
  command('project.loadScan', 'app', 'global', []),
  command('project.fromTemplate', 'app', 'global', []),
  command('settings.solidcraft', 'settings', 'global', []),
  command('settings.assistant', 'settings', 'global', []),
  command('settings.print', 'settings', 'global', []),
  command('settings.viewport', 'settings', 'global', []),
  command('settings.about', 'settings', 'global', []),
  // Layout (UI 2027, A10): fold the panels, go round the regions, back to the standard layout
  command('layout.toggleProject', 'app', 'global', [['ctrl', 'b']]),
  command('layout.toggleAssistant', 'app', 'global', [['ctrl', 'j']]),
  command('layout.nextRegion', 'app', 'global', [['f6']], { fields: 'always' }),
  command('layout.previousRegion', 'app', 'global', [['shift', 'f6']], { fields: 'always' }),
  command('layout.reset', 'app', 'global', []),
  // Design
  command('design.undo', 'design', 'global', [['ctrl', 'z']], { fields: 'never' }),
  command('design.redo', 'design', 'global', [['ctrl', 'y'], ['ctrl', 'shift', 'z']], { fields: 'never' }),
  command('design.versions', 'design', 'global', [['ctrl', 'h']]),
  command('design.openInSolidCraft', 'design', 'global', []),
  command('export.3mf', 'design', 'global', []),
  command('export.stl', 'design', 'global', []),
  command('export.step', 'design', 'global', []),
  command('export.share', 'design', 'global', []),
  command('print.check', 'design', 'global', []),
  command('timeline.step', 'design', 'timeline', [['up'], ['down']], local),
  command('timeline.ends', 'design', 'timeline', [['home'], ['end']], local),
  command('timeline.apply', 'design', 'timeline', [['enter']], local),
  command('timeline.cancel', 'design', 'timeline', [['esc']], local),
  // View
  command('view.fit', 'view', 'viewport', [['f']]),
  command('view.selection', 'view', 'viewport', [['shift', 'f']]),
  command('view.front', 'view', 'viewport', [['1']]),
  command('view.right', 'view', 'viewport', [['3']]),
  command('view.top', 'view', 'viewport', [['7']]),
  command('view.iso', 'view', 'viewport', [['0']]),
  command('view.back', 'view', 'viewport', [['ctrl', '1']]),
  command('view.left', 'view', 'viewport', [['ctrl', '3']]),
  command('view.bottom', 'view', 'viewport', [['ctrl', '7']]),
  command('view.projection', 'view', 'viewport', [['5']]),
  command('view.dimensions', 'view', 'viewport', [['m']]),
  command('view.display.shadedEdges', 'view', 'viewport', [['shift', '1']]),
  command('view.display.shaded', 'view', 'viewport', [['shift', '2']]),
  command('view.display.hiddenEdges', 'view', 'viewport', [['shift', '3']]),
  command('view.display.xray', 'view', 'viewport', [['shift', '4']]),
  command('view.display.wireframe', 'view', 'viewport', [['shift', '5']]),
  command('view.display.printed', 'view', 'viewport', [['shift', '6']]),
  // Hidden in the view only, as in Onshape (UI 2027 B8); not printing a body is the structure tree's.
  command('view.hide', 'view', 'viewport', [['h']]),
  command('view.isolate', 'view', 'viewport', [['i']]),
  command('view.showAll', 'view', 'viewport', [['alt', 'h']]),
  // Named views of the project (UI 2027 B9); Alt with a digit, as Ctrl with 1, 3 and 7 looks from the other side.
  command('view.saveView', 'view', 'viewport', []),
  command('view.editViews', 'view', 'viewport', []),
  command('view.recall1', 'view', 'viewport', [['alt', '1']]),
  command('view.recall2', 'view', 'viewport', [['alt', '2']]),
  command('view.recall3', 'view', 'viewport', [['alt', '3']]),
  command('view.recall4', 'view', 'viewport', [['alt', '4']]),
  command('view.recall5', 'view', 'viewport', [['alt', '5']]),
  command('view.recall6', 'view', 'viewport', [['alt', '6']]),
  command('view.recall7', 'view', 'viewport', [['alt', '7']]),
  command('view.recall8', 'view', 'viewport', [['alt', '8']]),
  command('view.recall9', 'view', 'viewport', [['alt', '9']]),
  // The measure tool (UI 2027 B11): D for distance.
  command('view.measure', 'view', 'viewport', [['d']]),
  // The same tool, set to the wall under a click: W for wall.
  command('view.wall', 'view', 'viewport', [['w']]),
  // Measures stay in the view after the tool (W5) until removed.
  command('view.measureClear', 'view', 'viewport', []),
  // Printability colours on the model (B12): O for overhang.
  command('view.printability', 'view', 'viewport', [['o']]),
  // Output (B13): S copies a picture of the view with the size and background chosen last; P presents the model.
  command('view.screenshot', 'view', 'viewport', [['s']]),
  command('view.screenshotSave', 'view', 'viewport', []),
  command('view.present', 'view', 'viewport', [['p']]),
  // While presenting, the presentation itself takes Esc and Space before the view's keys.
  command('view.presentEnd', 'view', 'present', [['esc']], { ...local, ...closes }),
  command('view.presentPause', 'view', 'present', [['space']], local),
  command('view.section', 'view', 'viewport', []),
  command('view.explode', 'view', 'viewport', []),
  command('view.plate', 'view', 'viewport', []),
  // The 3D view's context menu and the bar at the selection (UI 2027, B6).
  command('view.sectionHere', 'view', 'viewport', []),
  command('view.menu', 'view', 'viewport', [['menu'], ['shift', 'f10']], local),
  // The navigation PartBuddy starts with; the overview shows the chosen one (`shownKeys`, B14).
  command('view.rotate', 'view', 'viewport', navigationKeys('partbuddy', 'rotate'), mouse),
  command('view.pan', 'view', 'viewport', navigationKeys('partbuddy', 'pan'), mouse),
  command('view.zoom', 'view', 'viewport', navigationKeys('partbuddy', 'zoom'), mouse),
  command('note.close', 'view', 'note', [['esc']], closes),
  // Selection
  command('selection.clear', 'selection', 'viewport', [['esc']]),
  command('selection.toggle', 'selection', 'viewport', [['ctrl', 'click'], ['shift', 'click']], mouse),
  command('selection.exact', 'selection', 'viewport', [['alt', 'click']], mouse),
  command('selection.moveBody', 'selection', 'viewport', []),
  // A paper template 1:1 of the body seen onto the picked flat face, as a PDF to print (2026-12-12).
  command('selection.paperTemplate', 'selection', 'viewport', []),
  // Only the picked places of the bodies as a 3MF, to print and try the fit before the whole part (2026-12-30).
  command('selection.fitTest', 'selection', 'viewport', []),
  command('move.fine', 'selection', 'viewport', [['alt', 'drag']], mouse),
  // What is marked on a 3D scan goes.
  command('scan.cut', 'selection', 'viewport', [['del']]),
  // Structure
  command('tree.move', 'structure', 'tree', [['up'], ['down']], local),
  command('tree.ends', 'structure', 'tree', [['home'], ['end']], local),
  command('tree.expand', 'structure', 'tree', [['right'], ['left']], local),
  command('tree.select', 'structure', 'tree', [['enter']], local),
  command('tree.toggle', 'structure', 'tree', [['space']], local),
  command('tree.rename', 'structure', 'tree', [['f2']], local),
  command('tree.delete', 'structure', 'tree', [['del']], local),
  command('tree.menu', 'structure', 'tree', [['menu'], ['shift', 'f10']], local),
  command('tree.frame', 'structure', 'tree', [['doubleClick']], mouse),
  // Chat
  command('assistant.describe', 'chat', 'global', []),
  command('assistant.sketch', 'chat', 'global', []),
  command('assistant.menu', 'chat', 'global', []),
  command('assistant.newChat', 'chat', 'global', []),
  command('composer.send', 'chat', 'composer', [['enter']], local),
  command('composer.newline', 'chat', 'composer', [['shift', 'enter']], local),
  command('composer.stop', 'chat', 'composer', [['esc']], local),
  command('composer.paste', 'chat', 'composer', [['ctrl', 'v']], local),
  command('layout.chatWidth', 'chat', 'resizer', [['left'], ['right']], local),
  command('layout.chatWidthFast', 'chat', 'resizer', [['shift', 'left'], ['shift', 'right']], local),
  command('layout.chatWidthEnds', 'chat', 'resizer', [['home'], ['end']], local),
  command('layout.chatWidthReset', 'chat', 'resizer', [['enter'], ['doubleClick']], local),
  // Sketch
  command('sketch.select', 'sketch', 'sketch', [['v']]),
  command('sketch.pen', 'sketch', 'sketch', [['p']]),
  command('sketch.line', 'sketch', 'sketch', [['l']]),
  command('sketch.rect', 'sketch', 'sketch', [['r']]),
  command('sketch.circle', 'sketch', 'sketch', [['c']]),
  command('sketch.arc', 'sketch', 'sketch', [['a']]),
  command('sketch.dimension', 'sketch', 'sketch', [['m']]),
  command('sketch.text', 'sketch', 'sketch', [['t']]),
  command('sketch.eraser', 'sketch', 'sketch', [['e']]),
  command('sketch.delete', 'sketch', 'sketch', [['del'], ['backspace']]),
  command('sketch.undo', 'sketch', 'sketch', [['ctrl', 'z']], { fields: 'never' }),
  command('sketch.redo', 'sketch', 'sketch', [['ctrl', 'y'], ['ctrl', 'shift', 'z']], { fields: 'never' }),
  command('sketch.cancel', 'sketch', 'sketch', [['esc']], local),
  command('sketch.nudge', 'sketch', 'sketch', [['up'], ['down'], ['left'], ['right']], local),
  command('sketch.editValue', 'sketch', 'sketch', [['doubleClick']], mouse),
  // Start page
  command('home.close', 'home', 'home', [['esc']], { fields: 'always', ...closes }),
  command('home.find', 'home', 'home', [['ctrl', 'f']], { fields: 'always' }),
  command('home.rename', 'home', 'home', [['f2']], local),
  command('home.duplicate', 'home', 'home', [['ctrl', 'd']], local),
  command('home.trash', 'home', 'home', [['del']], local),
  command('home.menu', 'home', 'home', [['menu'], ['shift', 'f10']], local),
  // Settings
  command('settings.find', 'settings', 'dialog', [['ctrl', 'f']], local),
  command('settings.searchResults', 'settings', 'search', [['down']], local),
  command('settings.searchOpen', 'settings', 'search', [['enter']], local),
  command('settings.searchClear', 'settings', 'search', [['esc']], { ...local, ...closes }),
  // Forms and docks
  command('field.commit', 'forms', 'field', [['enter']], local),
  command('field.revert', 'forms', 'field', [['esc']], local),
  command('field.step', 'forms', 'field', [['up'], ['down']], local),
  command('field.stepLarge', 'forms', 'field', [['shift', 'up'], ['shift', 'down']], local),
  command('field.stepFine', 'forms', 'field', [['alt', 'up'], ['alt', 'down']], local),
  command('field.keepNote', 'forms', 'field', [['ctrl', 'enter']], local),
  command('panel.back', 'forms', 'panel', [['esc']], { ...local, ...closes }),
];

export type CommandId = (typeof COMMANDS)[number]['id'];

/** The groups of the overview, the most used first. */
export const COMMAND_GROUPS: readonly CommandGroup[] = ['app', 'design', 'view', 'selection', 'structure', 'chat', 'sketch', 'home', 'settings', 'forms'];

/** Named keys and the `KeyboardEvent.key` they stand for. */
export const NAMED_KEYS: Readonly<Record<string, string>> = {
  esc: 'Escape',
  del: 'Delete',
  backspace: 'Backspace',
  enter: 'Enter',
  space: ' ',
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
  home: 'Home',
  end: 'End',
  menu: 'ContextMenu',
  f2: 'F2',
  f6: 'F6',
  f10: 'F10',
};

/** The parts of a key event a combination is matched on. */
export interface KeyPress {
  key: string;
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

function hasModifier(combo: readonly string[]): boolean {
  return combo.includes('ctrl') || combo.includes('alt');
}

/** Whether a key press is this combination: exactly its modifiers (Cmd counts as Ctrl), then its key. */
export function matches(combo: readonly string[], press: KeyPress): boolean {
  const key = combo.at(-1) ?? '';
  if ((press.ctrlKey || press.metaKey) !== combo.includes('ctrl') || press.altKey !== combo.includes('alt')) return false;
  const shift = press.shiftKey === combo.includes('shift');
  if (/^\d$/.test(key)) return shift && (press.code === `Digit${key}` || press.code === `Numpad${key}`);
  if (/^[a-z]$/.test(key)) return shift && press.key.toLowerCase() === key;
  const named = NAMED_KEYS[key];
  if (named) return shift && press.key === named;
  // A sign such as "?" or ",": the keyboard layout decides whether it needs Shift.
  return press.key === key;
}

/** Where a key press happens: the scopes around the focus (innermost first), an open overlay, a text field. */
export interface KeyContext {
  focusScopes: readonly CommandScope[];
  overlay: boolean;
  typing: boolean;
}

/**
 * The command a key press runs among those with a handler, the most specific scope first. Under an open dialog,
 * menu or popover only the scopes the focus is in and `global` with Ctrl or Alt are asked (UI 2027, A2).
 */
export function commandFor(press: KeyPress, context: KeyContext, registered: (id: CommandId) => boolean): Command<CommandId> | null {
  const scopes: CommandScope[] = [...context.focusScopes, ...(context.overlay ? [] : (['home', 'note', 'viewport'] as const)), 'global'];
  for (const scope of scopes) {
    for (const entry of COMMANDS) {
      if (entry.scope !== scope || entry.via || !registered(entry.id)) continue;
      const combo = entry.keys.find((candidate) => matches(candidate, press));
      if (!combo) continue;
      const modifier = hasModifier(combo);
      if (scope === 'global' && context.overlay && !modifier) continue;
      if (context.typing && (entry.fields === 'never' || (!modifier && entry.fields !== 'always'))) continue;
      return entry;
    }
  }
  return null;
}

/** A key as the overview shows it: letters in capitals, named keys and mouse tokens translated (`settings.keys.token`). */
export function keyLabel(key: string, t: (key: string, options: { defaultValue: string }) => string): string {
  return key.length === 1 ? key.toUpperCase() : t(`settings.keys.token.${key}`, { defaultValue: key.toUpperCase() });
}

const NAVIGATION_ROWS: Readonly<Record<string, DragAction>> = { 'view.rotate': 'rotate', 'view.pan': 'pan', 'view.zoom': 'zoom' };

/** The keys the shortcut overview shows: the view's mouse gestures follow the chosen navigation (B14). */
export function shownKeys(entry: Command, navigation: Navigation): readonly (readonly string[])[] {
  const action = NAVIGATION_ROWS[entry.id];
  return action ? navigationKeys(navigation, action) : entry.keys;
}

/** The keys a command is shown with in tooltips and menus: its first combination, or none (mouse-only and unknown ids). */
export function commandKeys(id: CommandId): readonly string[] | undefined {
  const entry = COMMANDS.find((candidate) => candidate.id === id);
  return entry && entry.via !== 'mouse' ? entry.keys[0] : undefined;
}

/** A command's first combination as running text ("Strg+Enter"), for hints that name the key in a sentence (UI 2027, section 11). */
export function commandKeysText(id: CommandId, t: (key: string, options: { defaultValue: string }) => string): string {
  return (commandKeys(id) ?? []).map((key) => keyLabel(key, t)).join('+');
}

/** A field's Enter and Esc as running text, for hints that name them ("Enter übernimmt, Esc bricht ab", A19b). */
export function fieldKeysText(t: (key: string, options: { defaultValue: string }) => string): { enter: string; esc: string } {
  return { enter: commandKeysText('field.commit', t), esc: commandKeysText('field.revert', t) };
}

const ARIA_MODIFIERS: Readonly<Record<string, string>> = { ctrl: 'Control', shift: 'Shift', alt: 'Alt' };

/** A combination as `aria-keyshortcuts` spells it ("Control+Shift+Z", "Escape"). */
export function ariaKeys(combo: readonly string[]): string {
  return combo.map((key) => ARIA_MODIFIERS[key] ?? (NAMED_KEYS[key] === ' ' ? 'Space' : NAMED_KEYS[key]) ?? key.toUpperCase()).join('+');
}
