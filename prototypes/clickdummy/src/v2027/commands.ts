import {
  IconAngle,
  IconArrowBackUp,
  IconArrowBarToDown,
  IconArrowForwardUp,
  IconArrowsMove,
  IconArrowsShuffle,
  IconArrowsSplit2,
  IconBorderAll,
  IconBoxAlignBottom,
  IconBoxModel2,
  IconBoxMultiple,
  IconCamera,
  IconCategory,
  IconCircleCheck,
  IconContrast,
  IconCopy,
  IconCube,
  IconDeviceFloppy,
  IconExternalLink,
  IconEye,
  IconEyeOff,
  IconFileExport,
  IconFileImport,
  IconFilePlus,
  IconFlipHorizontal,
  IconFocus2,
  IconFolder,
  IconFolderOpen,
  IconGrid3x3,
  IconHelpCircle,
  IconHierarchy2,
  IconHistory,
  IconHome,
  IconKeyboard,
  IconLayoutBoard,
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarRightCollapse,
  IconLink,
  IconLoader2,
  IconMaximize,
  IconMessagePlus,
  IconMoon,
  IconPalette,
  IconPencil,
  IconPerspective,
  IconPin,
  IconPlayerPlay,
  IconPlayerStopFilled,
  IconPlugConnected,
  IconRefresh,
  IconRestore,
  IconRuler2,
  IconRulerMeasure,
  IconSearch,
  IconSettings,
  IconShape,
  IconSlice,
  IconSparkles,
  IconStack2,
  IconTemplate,
  IconTrash,
  IconWall,
  IconWand,
  IconX,
  IconZoomIn,
  IconZoomOut,
  IconZoomScan,
  type Icon,
} from '@tabler/icons-react';

import de from './i18n/de.json' with { type: 'json' };
import en from './i18n/en.json' with { type: 'json' };

export type Selection = 'none' | 'face' | 'edge' | 'body' | 'bodies' | 'note';

/** Everything a command or an offer may depend on (concept §4/§6). */
export interface Ctx {
  project: boolean;
  bodies: number;
  selection: Selection;
  assistant: 'idle' | 'working' | 'question' | 'quota' | 'signedOut' | 'offline' | 'done';
  check: 'none' | 'ok' | 'warn' | 'block';
  canUndo: boolean;
  canRedo: boolean;
  section: boolean;
  solidcraft: boolean;
  next: boolean;
  changed: boolean;
}

export type Group = 'file' | 'edit' | 'view' | 'analysis' | 'assembly' | 'output' | 'check' | 'assistant' | 'app';

export interface Command {
  id: string;
  group: Group;
  icon: Icon;
  /** Key names as in `key.*` of the texts; one combination. */
  keys?: string[];
  /** Short names that count as an exact hit in the search. */
  alias?: string[];
  /** Visible at all (otherwise it does not exist in this state). */
  when?: (c: Ctx) => boolean;
  /** true, or the text key of the reason why not. */
  enabled?: (c: Ctx) => true | string;
  /** Work for the assistant only fills the chat input (rule of 04.12.2026). */
  assistant?: boolean;
  danger?: boolean;
}

const needProject = (c: Ctx) => c.project || 'reason.noProject';
const needBodies = (c: Ctx) => (!c.project ? 'reason.noProject' : c.bodies > 0 || 'reason.noBody');
const needBody = (c: Ctx) => c.selection === 'body' || c.selection === 'bodies' || 'reason.noBodySelected';
const needSelection = (c: Ctx) => c.selection !== 'none' || 'reason.noSelection';
const needFace = (c: Ctx) => c.selection === 'face' || 'reason.noFace';
const needTwo = (c: Ctx) => c.selection === 'bodies' || 'reason.twoBodies';
const needAssembly = (c: Ctx) => c.bodies >= 2 || 'reason.assembly';
const needSection = (c: Ctx) => c.section || 'reason.noSection';
const idle = (c: Ctx) => c.assistant !== 'working' || 'reason.assistantBusy';

export const commands: Command[] = [
  // Projekt und Datei
  { id: 'project.new', group: 'file', icon: IconFilePlus, keys: ['Ctrl', 'N'], alias: ['neu', 'new'] },
  { id: 'project.open', group: 'file', icon: IconFolderOpen, keys: ['Ctrl', 'O'] },
  { id: 'project.import', group: 'file', icon: IconFileImport, keys: ['Ctrl', 'I'], alias: ['stl', 'step'] },
  { id: 'project.saveVersion', group: 'file', icon: IconDeviceFloppy, keys: ['Ctrl', 'S'], enabled: needProject },
  { id: 'project.rename', group: 'file', icon: IconPencil, keys: ['F2'], enabled: needProject },
  { id: 'project.versions', group: 'file', icon: IconStack2, keys: ['Ctrl', 'Shift', 'V'], enabled: needProject },
  { id: 'project.showFolder', group: 'file', icon: IconFolder, enabled: needProject },
  { id: 'project.trash', group: 'file', icon: IconTrash, keys: ['Del'], enabled: needProject, danger: true },
  { id: 'project.deleteForever', group: 'file', icon: IconTrash, keys: ['Shift', 'Del'], enabled: needProject, danger: true },
  { id: 'project.export3mf', group: 'output', icon: IconFileExport, keys: ['Ctrl', 'E'], alias: ['3mf'], enabled: needBodies },
  { id: 'project.exportStep', group: 'output', icon: IconFileExport, alias: ['stp'], enabled: needBodies },
  { id: 'project.slicer', group: 'output', icon: IconExternalLink, alias: ['bambu', 'orca'], enabled: needBodies },
  { id: 'template.pick', group: 'file', icon: IconTemplate },
  { id: 'sketch.new', group: 'edit', icon: IconShape, enabled: needProject },
  // Bearbeiten
  { id: 'edit.undo', group: 'edit', icon: IconArrowBackUp, keys: ['Ctrl', 'Z'], alias: ['undo'], enabled: (c) => c.canUndo || 'reason.nothingToUndo' },
  { id: 'edit.redo', group: 'edit', icon: IconArrowForwardUp, keys: ['Ctrl', 'Y'], alias: ['redo'], enabled: (c) => c.canRedo || 'reason.nothingToRedo' },
  { id: 'edit.copy', group: 'edit', icon: IconCopy, keys: ['Ctrl', 'C'], enabled: needBody },
  { id: 'edit.duplicate', group: 'edit', icon: IconBoxMultiple, keys: ['Ctrl', 'D'], enabled: needBody },
  { id: 'edit.rename', group: 'edit', icon: IconPencil, keys: ['F2'], enabled: needBody },
  { id: 'edit.delete', group: 'edit', icon: IconTrash, keys: ['Del'], enabled: needSelection, danger: true },
  { id: 'edit.dimensions', group: 'edit', icon: IconRuler2, enabled: needSelection },
  { id: 'edit.move', group: 'edit', icon: IconArrowsMove, keys: ['G'], enabled: needBody },
  { id: 'edit.material', group: 'edit', icon: IconPalette, enabled: needBody },
  { id: 'edit.pushPull', group: 'edit', icon: IconArrowBarToDown, enabled: needFace, assistant: true },
  { id: 'edit.fillet', group: 'edit', icon: IconWand, enabled: (c) => c.selection === 'edge' || 'reason.noEdge', assistant: true },
  // Ansicht
  { id: 'view.mode.shaded', group: 'view', icon: IconCube, keys: ['1'], enabled: needBodies },
  { id: 'view.mode.edges', group: 'view', icon: IconBoxModel2, keys: ['2'], enabled: needBodies },
  { id: 'view.mode.hidden', group: 'view', icon: IconBorderAll, keys: ['3'], enabled: needBodies },
  { id: 'view.mode.xray', group: 'view', icon: IconEye, keys: ['4'], alias: ['xray'], enabled: needBodies },
  { id: 'view.mode.wire', group: 'view', icon: IconGrid3x3, keys: ['5'], enabled: needBodies },
  { id: 'view.fit', group: 'view', icon: IconMaximize, keys: ['Home'], enabled: needBodies },
  { id: 'view.zoomSelection', group: 'view', icon: IconZoomScan, keys: ['F'], enabled: needSelection },
  { id: 'view.projection', group: 'view', icon: IconPerspective, keys: ['P'], alias: ['ortho'], enabled: needProject },
  { id: 'view.home', group: 'view', icon: IconHome, enabled: needProject },
  { id: 'view.isolate', group: 'view', icon: IconFocus2, keys: ['I'], enabled: needBody },
  { id: 'view.hide', group: 'view', icon: IconEyeOff, keys: ['H'], enabled: needBody },
  { id: 'view.showAll', group: 'view', icon: IconEye, keys: ['Alt', 'H'], enabled: needBodies },
  // Analyse
  { id: 'view.section', group: 'analysis', icon: IconSlice, keys: ['Alt', 'S'], enabled: needBodies },
  { id: 'section.here', group: 'analysis', icon: IconSlice, enabled: needFace },
  { id: 'section.flip', group: 'analysis', icon: IconFlipHorizontal, enabled: needSection },
  { id: 'section.cap', group: 'analysis', icon: IconBorderAll, enabled: needSection },
  { id: 'section.end', group: 'analysis', icon: IconX, enabled: needSection },
  { id: 'view.measure', group: 'analysis', icon: IconRulerMeasure, keys: ['M'], enabled: needBodies },
  { id: 'measure.distance', group: 'analysis', icon: IconRulerMeasure, enabled: needTwo },
  { id: 'view.overhang', group: 'analysis', icon: IconAngle, enabled: needBodies },
  { id: 'view.wall', group: 'analysis', icon: IconWall, enabled: needBodies },
  // Baugruppe
  { id: 'view.explode', group: 'assembly', icon: IconCategory, keys: ['E'], enabled: needAssembly },
  { id: 'assembly.animate', group: 'assembly', icon: IconPlayerPlay, enabled: needAssembly },
  { id: 'assembly.collision', group: 'assembly', icon: IconBoxMultiple, enabled: needAssembly },
  { id: 'assembly.plate', group: 'assembly', icon: IconLayoutBoard, enabled: needBodies },
  { id: 'assembly.group', group: 'assembly', icon: IconHierarchy2, keys: ['Ctrl', 'G'], enabled: needTwo },
  { id: 'assembly.connect', group: 'assembly', icon: IconLink, enabled: needTwo },
  { id: 'assembly.align', group: 'assembly', icon: IconBoxAlignBottom, enabled: needTwo },
  // Ausgabe
  { id: 'view.screenshot', group: 'output', icon: IconCamera, keys: ['Ctrl', 'Shift', 'S'], enabled: needBodies },
  // Druckprüfung
  { id: 'check.open', group: 'check', icon: IconCircleCheck, enabled: needBodies },
  { id: 'check.fix', group: 'check', icon: IconWand, assistant: true, enabled: (c) => c.check === 'warn' || c.check === 'block' || 'reason.checkGreen' },
  { id: 'check.show', group: 'check', icon: IconZoomScan, enabled: (c) => c.check === 'warn' || c.check === 'block' || 'reason.checkGreen' },
  { id: 'check.face', group: 'check', icon: IconBoxAlignBottom, enabled: needBodies },
  { id: 'check.faceHere', group: 'check', icon: IconBoxAlignBottom, enabled: needFace },
  { id: 'note.pin', group: 'edit', icon: IconPin, keys: ['N'], enabled: needSelection },
  // Assistent
  { id: 'assistant.focus', group: 'assistant', icon: IconSparkles, keys: ['Ctrl', 'L'] },
  { id: 'assistant.stop', group: 'assistant', icon: IconPlayerStopFilled, keys: ['Esc'], enabled: (c) => c.assistant === 'working' || 'reason.notWorking' },
  { id: 'assistant.redirect', group: 'assistant', icon: IconArrowsSplit2, keys: ['Ctrl', 'Enter'], enabled: (c) => c.assistant === 'working' || 'reason.notWorking' },
  { id: 'assistant.progress', group: 'assistant', icon: IconLoader2, enabled: (c) => c.assistant === 'working' || 'reason.notWorking' },
  { id: 'assistant.signIn', group: 'assistant', icon: IconPlugConnected, enabled: (c) => c.assistant === 'signedOut' || 'reason.signedIn' },
  { id: 'assistant.switch', group: 'assistant', icon: IconArrowsShuffle },
  { id: 'assistant.status', group: 'assistant', icon: IconExternalLink },
  { id: 'assistant.newChat', group: 'assistant', icon: IconMessagePlus, enabled: idle },
  { id: 'change.show', group: 'assistant', icon: IconHistory, enabled: (c) => c.changed || 'reason.noChange' },
  { id: 'change.revert', group: 'assistant', icon: IconRestore, enabled: (c) => c.changed || 'reason.noChange' },
  // App
  { id: 'app.palette', group: 'app', icon: IconSearch, keys: ['Ctrl', 'K'] },
  { id: 'app.settings', group: 'app', icon: IconSettings, keys: ['Ctrl', ','] },
  { id: 'app.home', group: 'app', icon: IconHome, keys: ['Ctrl', 'Shift', 'H'] },
  { id: 'app.theme', group: 'app', icon: IconMoon, alias: ['dark', 'dunkel'] },
  { id: 'app.contrast', group: 'app', icon: IconContrast },
  { id: 'app.zoomIn', group: 'app', icon: IconZoomIn, keys: ['Ctrl', '='] },
  { id: 'app.zoomOut', group: 'app', icon: IconZoomOut, keys: ['Ctrl', '-'] },
  { id: 'app.zoomReset', group: 'app', icon: IconZoomScan, keys: ['Ctrl', '0'] },
  { id: 'app.layoutReset', group: 'app', icon: IconLayoutBoard, enabled: needProject },
  { id: 'panel.project', group: 'app', icon: IconLayoutSidebarLeftCollapse, keys: ['Ctrl', 'B'], enabled: needProject },
  { id: 'panel.assistant', group: 'app', icon: IconLayoutSidebarRightCollapse, keys: ['Ctrl', 'J'], enabled: needProject },
  { id: 'app.shortcuts', group: 'app', icon: IconKeyboard, keys: ['?'] },
  { id: 'solidcraft.start', group: 'app', icon: IconPlugConnected, when: (c) => !c.solidcraft },
  { id: 'solidcraft.search', group: 'app', icon: IconRefresh, when: (c) => !c.solidcraft },
  { id: 'help.open', group: 'app', icon: IconHelpCircle, keys: ['F1'] },
];

export const byId = new Map(commands.map((c) => [c.id, c]));

export function command(id: string): Command {
  const found = byId.get(id);
  if (!found) throw new Error(`unknown command ${id}`);
  return found;
}

export function visible(cmd: Command, c: Ctx): boolean {
  return cmd.when?.(c) ?? true;
}

/** true, or the text key of the reason. */
export function enabled(cmd: Command, c: Ctx): true | string {
  return cmd.enabled?.(c) ?? true;
}

// ——— Search (concept §5) ————————————————————————————————————————————————————————

type Texts = Record<string, string>;
const texts: Record<'de' | 'en', Texts> = { de, en };

export interface Entry {
  /** Command id, `setting:<id>`, `project:<name>`, `model:<name>` or `help:<id>`. */
  id: string;
  kind: 'command' | 'setting' | 'project' | 'model' | 'help';
  de: string;
  en: string;
  keywords: string[];
  alias: string[];
}

export function norm(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

export function commandEntries(c: Ctx): Entry[] {
  return commands
    .filter((cmd) => visible(cmd, c))
    .map((cmd) => ({
      id: cmd.id,
      kind: 'command' as const,
      de: texts.de[`cmd.${cmd.id}`] ?? cmd.id,
      en: texts.en[`cmd.${cmd.id}`] ?? cmd.id,
      keywords: [texts.de[`kw.${cmd.id}`], texts.en[`kw.${cmd.id}`]]
        .filter((k): k is string => Boolean(k))
        .flatMap((k) => k.split(','))
        .map(norm),
      alias: (cmd.alias ?? []).map(norm),
    }));
}

/** Subsequence match; 0 = none, up to 1 = all letters adjacent. */
function fuzzy(text: string, q: string): number {
  let at = -1;
  let first = -1;
  for (const ch of q) {
    at = text.indexOf(ch, at + 1);
    if (at < 0) return 0;
    if (first < 0) first = at;
  }
  return q.length / (at - first + 1);
}

/**
 * Tier: exact alias or name 5 > name prefix 4 > word prefix 3.5 > fuzzy name 3–3.5 > synonym 2;
 * frequency/recency only breaks ties inside a tier (Raycast).
 */
export function score(entry: Entry, query: string, recent: readonly string[]): number {
  const q = norm(query);
  const names = [norm(entry.de), norm(entry.en)];
  const r = recent.indexOf(entry.id);
  const bonus = r < 0 ? 0 : (50 - r) / 1000;
  if (!q) return 1 + bonus;
  let tier = 0;
  if (entry.alias.includes(q) || names.includes(q)) tier = 5;
  else if (names.some((n) => n.startsWith(q))) tier = 4;
  else if (names.some((n) => n.split(/[\s\-/(),]+/).some((w) => w.startsWith(q)))) tier = 3.5;
  else {
    // Fuzzy only from a word start (Raycast): "schn" finds "Schnittkappe", not "löschen".
    const words = names.flatMap((n) => n.split(/[\s\-/(),]+/));
    const f = words.some((w) => w.startsWith(q.charAt(0))) ? Math.max(...names.map((n) => fuzzy(n, q))) : 0;
    if (f > 0.5 && q.length > 1) tier = 3 + f / 2.5;
    else if (entry.keywords.some((k) => k.startsWith(q) || (q.length > 2 && k.includes(q)))) tier = 2;
  }
  return tier === 0 ? 0 : tier + bonus;
}

export function rank(entries: Entry[], query: string, recent: readonly string[]): Entry[] {
  return entries
    .map((entry) => ({ entry, s: score(entry, query, recent) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.entry);
}
