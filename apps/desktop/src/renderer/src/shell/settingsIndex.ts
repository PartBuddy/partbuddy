import { DESIGN_RULES, PRINT_HINTS, type Navigation } from '../../../shared/contract';
import type { SettingsSection } from '../state/store';
import { COMMANDS, commandKeysText, keyLabel, shownKeys, type Command, type CommandId } from '../commands/registry';

/**
 * Every option of the settings with its section, group and the translation keys of its name and
 * help text. The dialog renders its rows from these keys and the search reads the same ones, so
 * each option is findable and can be opened directly (`setSettingsSection(section, id)`).
 */
export interface SettingEntry {
  id: string;
  section: SettingsSection;
  group: string;
  label: string;
  /** Shortcuts have none. */
  hint?: string;
  /** Takes effect only after a restart of PartBuddy, at the next start or from the next conversation; shown as a note. */
  applies?: 'restart' | 'nextStart' | 'nextChat';
  /** Translation key of more words people search with ("colour" for the theme, audit N-04). */
  keywords?: string;
  /** Commands whose keys the help text names as `{name}`, so the text follows the register (A19b). */
  keys?: Readonly<Record<string, CommandId>>;
}

/** A row of the shortcut overview: a command with keys that no other row stands for (keyless ones live in the command search). */
function inOverview(entry: Command): boolean {
  return !entry.overviewAs && entry.keys.length > 0;
}

export const SETTINGS: readonly SettingEntry[] = [
  { id: 'language', section: 'general', group: 'appearance', label: 'settings.language.title', hint: 'settings.language.hint' },
  { id: 'theme', section: 'general', group: 'appearance', label: 'settings.theme.title', hint: 'settings.theme.hint', keywords: 'settings.keywords.theme' },
  { id: 'zoom', section: 'general', group: 'appearance', label: 'settings.zoom.title', hint: 'settings.zoom.hint', keywords: 'settings.keywords.zoom' },
  { id: 'layout', section: 'general', group: 'appearance', label: 'settings.layout.title', hint: 'settings.layout.hint', keywords: 'settings.keywords.layout' },
  { id: 'startPage', section: 'general', group: 'startup', label: 'settings.startPage.title', hint: 'settings.startPage.hint', applies: 'nextStart' },
  { id: 'projectsFolder', section: 'general', group: 'files', label: 'settings.projects.title', hint: 'settings.projects.hint', applies: 'restart', keywords: 'settings.keywords.projectsFolder' },
  { id: 'assistant', section: 'assistant', group: 'route', label: 'settings.route.title', hint: 'settings.route.hint' },
  { id: 'research', section: 'assistant', group: 'work', label: 'settings.research.label', hint: 'settings.research.hint', applies: 'nextChat' },
  ...DESIGN_RULES.map((rule) => ({ id: `design.${rule}`, section: 'assistant' as const, group: 'rules', label: `print.design.${rule}.label`, hint: `print.design.${rule}.hint` })),
  { id: 'printerInUse', section: 'print', group: 'inUse', label: 'print.printerInUse', hint: 'settings.profiles.printerInUse', keywords: 'settings.keywords.printerInUse' },
  { id: 'defaultMaterial', section: 'print', group: 'inUse', label: 'print.defaultMaterial', hint: 'settings.profiles.defaultMaterial' },
  { id: 'printers', section: 'print', group: 'profiles', label: 'print.printers', hint: 'settings.profiles.printers' },
  { id: 'materials', section: 'print', group: 'profiles', label: 'print.materials', hint: 'settings.profiles.materials' },
  // The tolerance assistant is no option of its own, but found by its name it opens the materials it starts from (A17 review).
  { id: 'tolerance', section: 'print', group: 'profiles', label: 'print.tolerance.title', hint: 'settings.profiles.tolerance', keywords: 'settings.keywords.tolerance' },
  ...PRINT_HINTS.map((hint) => ({ id: `hints.${hint}`, section: 'print' as const, group: 'checks', label: `print.hints.${hint}.label`, hint: `print.hints.${hint}.hint` })),
  { id: 'viewportQuality', section: 'viewport', group: 'display', label: 'settings.viewportQuality.title', hint: 'settings.viewportQuality.hint', keywords: 'settings.keywords.viewportQuality' },
  { id: 'projection', section: 'viewport', group: 'display', label: 'settings.projection.title', hint: 'settings.projection.hint', keys: { keys: 'view.projection' }, keywords: 'settings.keywords.projection' },
  { id: 'displayMode', section: 'viewport', group: 'display', label: 'settings.displayMode.title', hint: 'settings.displayMode.hint', keys: { first: 'view.display.shadedEdges', last: 'view.display.wireframe' }, keywords: 'settings.keywords.displayMode' },
  { id: 'navigation', section: 'viewport', group: 'navigation', label: 'settings.navigation.title', hint: 'settings.navigation.hint', keywords: 'settings.keywords.navigation' },
  { id: 'touchpadGestures', section: 'viewport', group: 'navigation', label: 'settings.touchpadGestures.title', hint: 'settings.touchpadGestures.hint', keywords: 'settings.keywords.touchpadGestures' },
  { id: 'spaceMouse', section: 'viewport', group: 'navigation', label: 'settings.spaceMouse.title', hint: 'settings.spaceMouse.hint', keywords: 'settings.keywords.spaceMouse' },
  { id: 'spaceMouseSpeed', section: 'viewport', group: 'navigation', label: 'settings.spaceMouseSpeed.title', keywords: 'settings.keywords.spaceMouse' },
  { id: 'spaceMouseInvertRotate', section: 'viewport', group: 'navigation', label: 'settings.spaceMouseInvertRotate.title', hint: 'settings.spaceMouseInvertRotate.hint', keywords: 'settings.keywords.spaceMouse' },
  { id: 'spaceMouseInvertPan', section: 'viewport', group: 'navigation', label: 'settings.spaceMouseInvertPan.title', hint: 'settings.spaceMouseInvertPan.hint', keywords: 'settings.keywords.spaceMouse' },
  { id: 'viewportStats', section: 'viewport', group: 'display', label: 'settings.viewportStats.title', hint: 'settings.viewportStats.hint', keywords: 'settings.keywords.viewportStats' },
  { id: 'gpuPreference', section: 'viewport', group: 'graphics', label: 'settings.gpuPreference.title', hint: 'settings.gpuPreference.hint', applies: 'restart', keywords: 'settings.keywords.graphics' },
  { id: 'softwareRendering', section: 'viewport', group: 'graphics', label: 'settings.softwareRendering.title', hint: 'settings.softwareRendering.hint', applies: 'restart', keywords: 'settings.keywords.graphics' },
  { id: 'graphics', section: 'viewport', group: 'graphics', label: 'settings.graphics.title', hint: 'settings.graphics.hint', keywords: 'settings.keywords.graphics' },
  { id: 'engine', section: 'solidcraft', group: 'program', label: 'settings.engine.title', hint: 'settings.engine.hint', applies: 'restart' },
  { id: 'updates', section: 'about', group: 'app', label: 'updates.title', hint: 'settings.about.updatesHint' },
  { id: 'checkUpdates', section: 'about', group: 'app', label: 'settings.checkUpdates.title', hint: 'settings.checkUpdates.hint', applies: 'nextStart' },
  { id: 'log', section: 'about', group: 'help', label: 'settings.about.revealLog', hint: 'settings.about.revealLogHint' },
  { id: 'resetAll', section: 'about', group: 'help', label: 'settings.reset.allTitle', hint: 'settings.reset.what.all' },
  { id: 'licence', section: 'about', group: 'app', label: 'settings.about.licenceTitle', hint: 'settings.about.licence' },
  ...COMMANDS.filter(inOverview).map(({ id, group, label, keywords }) => ({ id: `key.${id}`, section: 'shortcuts' as const, group: `keys.${group}`, label, keywords })),
];

type Text = (key: string, values: Record<string, string>) => string;

/** An option's help text, with the keys it names spelled from the command register. */
export function hintText(entry: SettingEntry, text: Text): string {
  if (!entry.hint) return '';
  const keys = Object.entries(entry.keys ?? {}).map(([name, id]): [string, string] => [name, commandKeysText(id, (key, options) => text(key, options))]);
  return text(entry.hint, Object.fromEntries(keys));
}

export function settingById(id: string): SettingEntry | undefined {
  return SETTINGS.find((entry) => entry.id === id);
}

/** Lower case without accents, so "Uber" finds "Über" and "farbe" finds "Farbe". */
function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
}

/**
 * The options whose name, help text, section or group contain every word of the query; options
 * whose name matches come first. `text` turns a translation key into the shown text.
 */
export function searchSettings(query: string, text: (key: string, values?: Record<string, string>) => string): SettingEntry[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const scored: { entry: SettingEntry; score: number }[] = [];
  for (const entry of SETTINGS) {
    const label = fold(text(entry.label));
    const all = `${label} ${fold(hintText(entry, text))} ${entry.keywords ? fold(text(entry.keywords)) : ''} ${fold(text(`settings.section.${entry.section}`))} ${fold(text(`settings.group.${entry.group}`))}`;
    if (!words.every((word) => all.includes(word))) continue;
    scored.push({ entry, score: words.filter((word) => label.includes(word)).length });
  }
  return scored.sort((a, b) => b.score - a.score).map(({ entry }) => entry);
}

/**
 * The rows of the shortcut overview a filter keeps (UI 2027, A2): a single character finds the keys with it ("F" finds F
 * and Shift+F, not every name with an f), longer words find by name, search words and key names ("strg z").
 */
export function filterShortcuts(query: string, text: (key: string, options?: { defaultValue: string }) => string, navigation: Navigation = 'partbuddy'): Command[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const rows: Command[] = COMMANDS.filter(inOverview);
  if (words.length === 0) return rows;
  return rows.filter((entry) => {
    const keys = shownKeys(entry, navigation)
      .flat()
      .map((key) => fold(keyLabel(key, text)));
    const all = `${fold(text(entry.label))} ${fold(text(entry.keywords))} ${keys.join(' ')}`;
    return words.every((word) => (word.length === 1 ? keys.includes(word) : all.includes(word)));
  });
}
