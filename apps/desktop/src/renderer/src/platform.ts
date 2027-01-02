import type { PartBuddyApi } from '../../shared/api';
import { waiting, type Wait } from './ui/waiting';

declare global {
  interface Window {
    /** Exposed by the preload bridge (ADR 0013); the renderer uses no Electron API directly. */
    partbuddy?: PartBuddyApi;
  }
}

/** Per call of a group what is said while it runs (ui/waiting.ts); null: quick, in the background, or its place says it itself. */
type Waits<Group> = { [Call in keyof Group as Group[Call] extends (...args: never[]) => Promise<unknown> ? Call : never]: Wait | null };

/**
 * Every call that may keep the user waiting says so here, once for all buttons, keys and menus that make it. A new call
 * to the project or the design does not compile before it is decided. The scans show their steps themselves (scan/).
 */
const WAITS: { project: Waits<PartBuddyApi['project']>; design: Waits<PartBuddyApi['design']>; notes: Partial<Waits<PartBuddyApi['notes']>>; chat: Partial<Waits<PartBuddyApi['chat']>>; agent: Partial<Waits<PartBuddyApi['agent']>> } = {
  project: {
    create: 'create',
    open: 'open',
    openFolder: 'open',
    import: 'import',
    fromTemplate: 'template',
    duplicate: 'duplicate',
    trash: 'delete',
    // Their buttons and dialogs show it.
    rename: null,
    saveVersion: null,
    restoreVersion: null,
    compareVersion: null,
    nameVersion: null,
    versionAsProject: null,
    versions: null,
    exportPackage: null,
    restoreTrashed: null,
    emptyTrash: null,
    // Small files, read or written in the background.
    info: null,
    list: null,
    trashList: null,
    parts: null,
    setPart: null,
    views: null,
    setViews: null,
    setMeta: null,
    savePreview: null,
    reveal: null,
    cancelTemplate: null,
  },
  design: {
    undo: 'undo',
    redo: 'redo',
    applyDimension: 'change',
    confirmParameter: 'change',
    applyAction: 'change',
    applyBlock: 'change',
    moveLogo: 'change',
    timeline: 'change',
    visibility: 'change',
    renameBody: 'change',
    colour: 'change',
    setPrintFace: 'change',
    setPlaceholder: 'change',
    goToStep: 'change',
    // Read before the question what a deletion takes along.
    dependents: 'dependents',
    insert: 'import',
    insertPart: 'insertPart',
    convertMesh: 'convert',
    repairBody: 'repair',
    openInSolidCraft: 'solidcraft',
    dimensions: 'dimensions',
    // The export, the pictures and the sheets say it with their own words.
    export: null,
    share: null,
    sendToSlicer: null,
    saveVideo: null,
    saveImage: null,
    copyImage: null,
    paperTemplate: null,
    fitTest: null,
    assemblySheet: null,
    revealExport: null,
    // Several in a row for one press: the panel of the moving parts says it.
    driveJoint: null,
    // Trials while typing or dragging; their fields say "trying".
    probeDimension: null,
    probeParameter: null,
    previewAction: null,
    previewBlock: null,
    previewLogoMove: null,
    // Read in the background or with a placeholder in their place.
    slicers: null,
    printFaces: null,
    logoAt: null,
    partsLibrary: null,
    measure: null,
    wallAt: null,
    clearance: null,
    sweepJoints: null,
    parameters: null,
  },
  notes: { accept: 'note', reattach: 'note', delete: 'note', restore: 'note', dismiss: 'note' },
  chat: { startNew: 'chat', reopen: 'chat' },
  agent: { select: 'assistant', signOut: 'assistant', chooseModel: 'assistant', allowApiBilling: 'assistant', stop: 'stop' },
};

/** Without a path these ask for the file first. */
const ASKS_FILE: readonly string[] = ['project.open', 'project.import', 'design.insert'];

/** Runs `then` once a file or a place is chosen in the dialog of `work`; never when it is cancelled. */
export function onceFilePicked<T>(work: Promise<T>, then: () => void, api = platform()): Promise<T> {
  const stop = api.project.onFilePicked(then);
  work.then(stop, stop);
  return work;
}

/** The bridge with its slow calls announced. */
function announced(api: PartBuddyApi): PartBuddyApi {
  const groups = Object.entries(WAITS).map(([name, waits]) => {
    const group = { ...api[name as keyof typeof WAITS] } as Record<string, (...args: unknown[]) => Promise<unknown>>;
    for (const [call, what] of Object.entries<Wait | null>(waits)) {
      const run = group[call];
      if (what && run)
        group[call] = (...args) => {
          const work = run(...args);
          return waiting(work, what, args[0] === undefined && ASKS_FILE.includes(`${name}.${call}`) ? new Promise<void>((picked) => void onceFilePicked(work, picked, api).catch(() => undefined)) : undefined);
        };
    }
    return [name, group] as const;
  });
  return { ...api, ...(Object.fromEntries(groups) as Partial<PartBuddyApi>) };
}

let bridge: { of: PartBuddyApi; api: PartBuddyApi } | null = null;

/**
 * The renderer's only access to the main process (ADR 0002: a thin platform adapter, so a later
 * move away from Electron changes the main-process layer only).
 */
export function platform(): PartBuddyApi {
  const api = window.partbuddy;
  if (!api) throw new Error('PartBuddy bridge is missing; the renderer runs outside the app');
  if (bridge?.of !== api) bridge = { of: api, api: announced(api) };
  return bridge.api;
}

/** On a Mac, Cmd is the key that adds to a selection; elsewhere the same flag is the Windows key. */
export const onMac = navigator.userAgent.includes('Macintosh');

/** "Show in Finder" on a Mac, "Show in Explorer" elsewhere: the file manager by its own name (A14). */
export const revealKey = onMac ? 'project.revealFinder' : 'project.reveal';
