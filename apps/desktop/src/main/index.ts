import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, readdirSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { writeFile } from 'node:fs/promises';
import { copyFileSync, existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

import { app, BrowserWindow, clipboard, ClipboardItem, dialog, ipcMain, nativeImage, nativeTheme, net, protocol, screen, session, shell } from 'electron';

import { invokeChannels, eventChannels } from '../shared/channels';
import type { AssemblyPlan } from '../shared/assembly';
import { DESIGN_DEFAULTS, HINT_DEFAULTS, type AgentEvent, type ExportFormat, type PartPrint, type PrintCheckReport, type PrintSettings, type ViewState } from '../shared/contract';
import { refit, withoutAssumed, withoutFitMark } from '../shared/designFit';
import { withoutGroup } from '../shared/parameterGroup';
import { AgentService } from './agents/agentService';
import { AppearanceSettings } from './appearance';
import { GeneralSettings } from './generalSettings';
import { SettingsStore } from './settingsStore';
import { RESET_KEYS } from '../shared/settings';
import { spaceMouseOf } from '../shared/spaceMouse';
import { Updates } from './updates';
import { applyWindowsGpuPreference, gpuAdapters, macGpuSwitch, type GpuDevice } from './gpuPreference';
import { Assistant } from './agents/assistant';
import { commonSignatures, withSignatures } from './agents/signatures';
import { SolidCraftTools } from './agents/solidcraftTools';
import type { UpstreamTools } from './agents/gateProxy';
import { guardNotes } from './agents/noteGuard';
import { withViewTool } from './agents/viewContext';
import { releaseHoverOverDragRegion } from './titleBarHover';
import { withAssemblyTool } from './agents/assemblyTool';
import { withDesignTool } from './agents/designTool';
import { PrintFaceKeeper, readAssembly, readPlaceholders, resolvePrintFaces, withPlaceholders, writeAssembly, writePlaceholders } from './projects/assembly';
import { IntentKeeper, insertPocketsOf, layerLoadsOf, type KeepIntent } from './projects/intent';
import { withPlaceholderTool } from './agents/placeholderTool';
import { withPrintFaces } from './agents/printFaceWatch';
import { Questions, type MeasuredSize } from './agents/questions';
import { Review } from './agents/review';
import { AcceptedKeeper, withAcceptTool } from './print/acceptedFindings';
import { apartAccepted, findingId, type AcceptedFinding } from '../shared/acceptedFindings';
import { WorkLog } from './agents/workLog';
import { withBlockTool } from './agents/blockTool';
import { DEFAULT_PRINTER, blockLimit, limitRefusal, limitSaid } from './../shared/blocks';
import { DEFAULT_MATERIAL, DEFAULT_OVERHANG, type ToolPrinter } from '../shared/toolFit';
import { withStandardTool } from './agents/standardTool';
import { withRangeCheck } from './agents/rangeCheck';
import { withResizeCheck } from './agents/resizeCheck';
import { withMechanismTool } from './agents/mechanismTool';
import { blockPhrase, describeCommands, describeUserAction } from '../shared/stepPhrases';
import { ChatGptAccount } from './chatgpt/account';
import { ChatGptAgent } from './chatgpt/chatgptAgent';
import { LocalAgent } from './local/localAgent';
import { OpenCodeAgent } from './agents/openCode';
import { hostId } from './chatgpt/oauth';
import { SecretStore } from './credentials/secretStore';
import { loadNoteKey } from './notes/noteRecord';
import { NotesService } from './notes/notesService';
import { Bridge, trustedSender } from './bridge';
import { commandOf } from './solidcraft/actions';
import { findExecutable, programInBundle, systemEnvironment } from './solidcraft/discovery';
import { EngineChoice } from './solidcraft/engineChoice';
import { AssistantSettings } from './agents/assistantSettings';
import { asksForUnit, checkImportFile, createdBodies, insertCommand, insertIsLast, IMPORT_EXTENSIONS, importName, maybeScan, SCAN_REACH, warningsOf, type ImportKind } from './projects/importFile';
import { addScan, changeScan, findScan, keepEdited, readScanFile, readScans, removeScan, renameScan } from './projects/scans';
import { MESH_UNITS, SCAN_EXTENSIONS, type MeshUnit, type ScanFreeformRequest, type ScanSketchRequest } from '../shared/scan';
import { migrateDesigns, ProjectStore, whenFree } from './projects/projectStore';
import { FilamentSteps } from './projects/filamentSteps';
import { readParts, writePart } from './projects/parts';
import { readViews, writeViews } from './projects/views';
import { writeMeta } from './projects/projectMeta';
import { exportPackage, importPackage, PACKAGE_EXTENSION } from './projects/projectPackage';
import { ProjectTrash } from './projects/trash';
import { LogFile } from './logFile';
import { keepSketch, listSketches, loadSketch } from './projects/sketches';
import { summarizeComparison } from './projects/versionCompare';
import { gramsOf } from '../shared/mass';
import { filamentOf } from '../shared/partNotes';
import { VersionStore, type VersionReason } from './projects/versionStore';
import { readVersion } from './solidcraft/engineVersion';
import { safeDesignFileName } from './solidcraft/headless';
import { sectionName } from './solidcraft/scanSketch';
import { longPath, SolidCraftSupervisor } from './solidcraft/supervisor';
import { ChatArchive } from './chat/chatArchive';
import { withFactsTool } from './agents/factsTool';
import { ScanDesk, withScanTool } from './agents/scanTool';
import { withSlowCalls } from './agents/slowCalls';
import { Standing } from './agents/standing';
import { withTippingTool } from './agents/tippingTool';
import { CHECK_PENDING, CHECK_PENDING_VIEW, CheckTold, findingLine, printCheckNote, settledCheck, withCheckOfChange } from './print/printCheckNote';
import { templateAssembly, templatePrintFaces, templateSteps } from '../shared/templates';
import { pictureFrame, testPieceSteps } from '../shared/testPieces';
import { sketchNote } from './agents/sketchNote';
import { photoNote, writePhoto } from './agents/photoNote';
import { drawingNote, Drawings, withDrawings } from './agents/drawingTool';
import { playbackOrder } from '../shared/assembly';
import { parseDrawing } from '../shared/svgDrawing';
import { insertLines, insertSteps } from './print/insertList';
import { partsListCsv, partsListMarkdown, shareDescription, type ShareFacts } from './share/description';
import { freeFolder } from './share/freeFolder';
import { modelPage } from './share/modelPage';
import { PrintProfiles, ProfileNote, printNote } from './print/printProfiles';
import { logoTitle } from '../shared/drawingPlacement';
import type { FeatureBlock } from '../shared/blocks';

/** The name a block from the interface gives its features in the timeline, in the interface's language (usability U-22). */
const BLOCK_NAMES: Partial<Record<FeatureBlock['block'], [string, string]>> = {
  screwHole: ['Schraubenloch', 'Screw hole'],
  tappedHole: ['Gewindeloch', 'Tapped hole'],
  insertSeat: ['Gewindeeinsatz', 'Heat-set insert'],
  nutTrap: ['Muttertasche', 'Nut trap'],
  slot: ['Langloch', 'Slot'],
};
function blockFeatureName(block: FeatureBlock, german: boolean): string | undefined {
  const names = BLOCK_NAMES[block.block];
  return names ? `${names[german ? 0 : 1]} ${block.size}` : undefined;
}

app.setName('PartBuddy');
// Windows counts a window beside all displays, or behind other windows, as covered and stops painting it: a test
// window then stays black, also one shown on purpose (PARTBUDDY_WINDOW_DISPLAY=leftmost, Manuel 2026-11-15). Every test
// run keeps it painting.
/** Test runs and screenshot runs (any PARTBUDDY_WINDOW_DISPLAY) never open Explorer windows. */
const testRun = process.env.PARTBUDDY_WINDOW_DISPLAY !== undefined;
if (testRun) app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

/**
 * Builds are served from a privileged custom scheme instead of file:// (Electron security
 * checklist): one origin for the bridge's sender check, module workers allowed, and only files
 * inside the renderer folder can be read.
 */
const APP_SCHEME = 'partbuddy';
const APP_HOST = 'app';
protocol.registerSchemesAsPrivileged([
  { scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);
const rendererRoot = resolve(__dirname, '../renderer');

function serveRenderer(request: Request): Response | Promise<Response> {
  const url = new URL(request.url);
  const file = resolve(rendererRoot, `.${decodeURIComponent(url.pathname)}`);
  if (url.host !== APP_HOST || !file.startsWith(rendererRoot + sep)) {
    return new Response('not found', { status: 404 });
  }
  return net.fetch(pathToFileURL(file).href);
}

const EXPORT_FILTERS: Record<ExportFormat, { name: string; extensions: string[] }> = {
  '3mf': { name: '3MF', extensions: ['3mf'] },
  stl: { name: 'STL', extensions: ['stl'] },
  step: { name: 'STEP', extensions: ['step', 'stp'] },
};

const devServerUrl = !app.isPackaged ? process.env.ELECTRON_RENDERER_URL : undefined;
const rendererOrigin = devServerUrl ? new URL(devServerUrl).origin : `${APP_SCHEME}://${APP_HOST}`;

let mainWindow: BrowserWindow | null = null;

// In the profile's logs folder (a test profile keeps its own); PARTBUDDY_LOG_FILE points it elsewhere for tests.
const logFile = new LogFile(process.env.PARTBUDDY_LOG_FILE ?? join(app.getPath('userData'), 'logs', 'partbuddy.log'));

function log(message: string): void {
  // Logs carry no prompts, tokens or personal data (architecture: user data at runtime).
  console.log(`[partbuddy] ${message}`);
  logFile.write(message);
}

// Crashes and forgotten promise errors land in the log too; the monitor leaves Electron's own handling as it is.
process.on('uncaughtExceptionMonitor', (error) => {
  log(`uncaught: ${error.stack ?? error.message}`);
});
process.on('unhandledRejection', (reason) => {
  log(`unhandled rejection: ${reason instanceof Error ? (reason.stack ?? reason.message) : String(reason)}`);
});

function cacheDirectory(): string {
  if (process.env.PARTBUDDY_CACHE_DIR) return process.env.PARTBUDDY_CACHE_DIR;
  const local = process.platform === 'win32' ? process.env.LOCALAPPDATA : undefined;
  return local ? join(local, 'PartBuddy', 'cache', 'mirror') : join(app.getPath('userData'), 'cache', 'mirror');
}

function launchPort(): number {
  const value = Number.parseInt(process.env.PARTBUDDY_SOLIDCRAFT_PORT ?? '', 10);
  return Number.isInteger(value) && value > 0 && value < 65536 ? value : 7878;
}

/** Height of the integrated title bar; the renderer's token `--cs-titlebar-height` confirms it. */
const TITLE_BAR_HEIGHT = 40;
/** The view answers at once; a body still being mirrored may take a moment. The question must not wait longer. */
const PLACES_WAIT_MS = 10_000;
/** The system window buttons grow with the interface size, so they stay as high as the title bar. */
const titleBarHeight = (zoom: number) => Math.round(TITLE_BAR_HEIGHT * zoom);

const WINDOW_WIDTH = 1440;
const WINDOW_HEIGHT = 900;
/** How far left of all displays a test window opens: wider than any size a spec gives it (2600 px) plus a margin. */
const OFFSCREEN_ROOM = 4000;

/**
 * Test runs must not disturb the developer (rule of 2026-11-04): PARTBUDDY_WINDOW_DISPLAY=offscreen
 * (the E2E launcher's default) opens the window beside all displays, without focus and without a
 * taskbar button, so nothing of it is seen; `leftmost` puts it on the leftmost display, still
 * without focus, for watching a test on purpose. The app itself opens where the system puts it.
 */
type TestPlacement = { x: number; y: number; hidden: boolean };
function testPlacement(): TestPlacement | null {
  const mode = process.env.PARTBUDDY_WINDOW_DISPLAY;
  const displays = [...screen.getAllDisplays()].sort((a, b) => a.bounds.x - b.bounds.x);
  const [leftmost] = displays;
  if (!leftmost) return null;
  if (mode === 'offscreen') {
    const top = Math.min(...displays.map((display) => display.bounds.y));
    // Room for the widest photo size (setSize grows to the right before the resize handler below can move it back:
    // 2400 px from 1840 px left of the display reached 560 px into it, window guard 2026-12-06).
    return { x: leftmost.bounds.x - OFFSCREEN_ROOM, y: top, hidden: true };
  }
  if (mode === 'leftmost') return { x: leftmost.workArea.x + 24, y: leftmost.workArea.y + 24, hidden: false };
  return null;
}

function createWindow(): BrowserWindow {
  const placement = testPlacement();
  const window = new BrowserWindow({
    ...(placement ? { x: placement.x, y: placement.y, skipTaskbar: placement.hidden } : {}),
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    // UI 2027 concept, section 9: below this the view would lose its 480 px beside a panel.
    minWidth: 1024,
    minHeight: 640,
    show: false,
    title: 'PartBuddy',
    autoHideMenuBar: true,
    // Integrated title bar: the app draws logo, wordmark and design name, the system keeps its
    // own window buttons (Snap layouts on Windows 11, traffic lights on macOS). The renderer
    // colours the buttons from the design tokens (window:title-bar).
    titleBarStyle: 'hidden',
    titleBarOverlay: process.platform === 'darwin' ? true : { height: titleBarHeight(settingsStore.get('zoom')) },
    ...(process.platform === 'darwin' ? { trafficLightPosition: { x: 12, y: 12 } } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: false,
      // The interface size the user chose (2026-11-07); changed later with setZoomFactor.
      zoomFactor: settingsStore.get('zoom'),
      // A test window keeps rendering off screen and behind other windows, or it and its 3D view stay empty.
      ...(placement ? { backgroundThrottling: false } : {}),
    },
  });
  window.once('ready-to-show', () => {
    if (placement) window.showInactive();
    else window.show();
  });
  if (placement?.hidden) {
    // A test may make the window larger (photos at 1920 px): it stays beside all displays and never reaches into one.
    window.on('resize', () => {
      const { x, y, width } = window.getBounds();
      const left = Math.min(...screen.getAllDisplays().map((display) => display.bounds.x));
      // Back with the full room, so the next growth cannot reach a display either.
      if (x + width > left - 400) window.setPosition(left - width - OFFSCREEN_ROOM, y);
    });
  }
  // No remote content and no new windows in the privileged window (architecture: security).
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  // Errors of the interface land in the log too, or a white window leaves nothing to go on.
  window.webContents.on('console-message', ({ level, message }) => {
    if (level === 'error') log(`interface error: ${message.slice(0, 4000)}`);
  });
  // The window stays, but shows nothing until it is loaded again; not on and on when the start itself ends it.
  let gone: number[] = [];
  window.webContents.on('render-process-gone', (_event, details) => {
    log(`interface process gone: ${details.reason} (exit code ${String(details.exitCode)})`);
    if (details.reason === 'clean-exit') return;
    const now = Date.now();
    gone = [...gone.filter((at) => now - at < 60_000), now];
    if (gone.length > 2) {
      log('interface not loaded again: it stopped three times within a minute');
      return;
    }
    // Not from within the event: the ended process is still being put away.
    setImmediate(() => {
      if (!window.isDestroyed()) window.webContents.reload();
    });
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(rendererOrigin)) event.preventDefault();
  });
  releaseHoverOverDragRegion(window);
  if (devServerUrl) void window.loadURL(devServerUrl);
  else void window.loadURL(`${rendererOrigin}/index.html`);
  return window;
}

// The language the user chose (B6) is Chromium's locale, set before the app is ready; a `--lang`
// on the command line (tests) wins.
// All settings in one file, read through the shared schema; the files of earlier versions are taken over once.
const settingsStore = new SettingsStore(join(app.getPath('userData'), 'settings.json'), log);
const general = new GeneralSettings(settingsStore);
const chosenLanguage = general.language();
if (chosenLanguage !== 'system' && !process.argv.some((arg) => arg.startsWith('--lang'))) {
  app.commandLine.appendSwitch('lang', chosenLanguage === 'de' ? 'de-DE' : 'en-US');
}

// The graphics (issue #484) are fixed when the GPU process starts, so a change applies at the next start.
const startGraphics = { gpu: settingsStore.get('gpuPreference'), software: settingsStore.get('softwareRendering') || process.env.PARTBUDDY_SOFTWARE_RENDERING === '1' };
if (startGraphics.software) {
  if (process.platform === 'linux') {
    // Disabling acceleration alone leaves WebGL unavailable on Linux when no GPU driver works.
    // The user's software-rendering choice opts into Chromium's software WebGL implementation.
    app.commandLine.appendSwitch('use-angle', 'swiftshader');
    app.commandLine.appendSwitch('enable-unsafe-swiftshader');
  } else app.disableHardwareAcceleration();
}
const macSwitch = process.platform === 'darwin' ? macGpuSwitch(startGraphics.gpu) : null;
if (macSwitch) app.commandLine.appendSwitch(macSwitch);
// On Windows the preference is Windows' own entry for the program; only the installed app writes it (not
// a development build, whose program is electron.exe, nor a test run). Written again at the start, for an
// update that moved the program.
const ownsGpuEntry = process.platform === 'win32' && app.isPackaged && !testRun;
if (ownsGpuEntry && startGraphics.gpu !== 'auto') void applyWindowsGpuPreference(process.execPath, startGraphics.gpu, log);

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow?.isMinimized()) mainWindow.restore();
    mainWindow?.focus();
  });

  void app.whenReady().then(() => {
    protocol.handle(APP_SCHEME, serveRenderer);
    // Only the installed fonts' names, for the font of a text block; every other permission is refused.
    session.defaultSession.setPermissionRequestHandler((contents, permission, callback) => {
      callback(permission === 'local-fonts' && contents.id === mainWindow?.webContents.id);
    });
    // WebHID (UI 2027, B15) only for the app's own page and only for 3Dconnexion's 3D mice; every other device stays
    // closed. Every other check keeps Electron's answer without a handler (electron_permission_manager.cc).
    const ownPage = (url: string) => url === rendererOrigin || url.startsWith(`${rendererOrigin}/`);
    session.defaultSession.setPermissionCheckHandler((contents, permission, origin) =>
      permission === 'hid' ? contents !== null && contents.id === mainWindow?.webContents.id && ownPage(origin) : permission !== 'deprecated-sync-clipboard-read',
    );
    session.defaultSession.setDevicePermissionHandler((details) => details.deviceType === 'hid' && ownPage(details.origin) && spaceMouseOf(details.device as Electron.HIDDevice) !== undefined);
    session.defaultSession.on('select-hid-device', (event, details, callback) => {
      event.preventDefault();
      const device = details.frame && ownPage(details.frame.url) ? details.deviceList.find((entry) => spaceMouseOf(entry)) : undefined;
      log(device ? `3D mouse chosen: ${device.name}` : `no 3D mouse among ${String(details.deviceList.length)} HID devices offered`);
      callback(device?.deviceId ?? null);
    });

    const appearance = new AppearanceSettings(settingsStore);
    nativeTheme.themeSource = appearance.theme();

    const bridge = new Bridge(ipcMain, trustedSender(() => mainWindow?.webContents.id, rendererOrigin), !app.isPackaged, log);
    // The user's project folder: the only place the assistant's SolidCraft may read and write.
    // PARTBUDDY_PROJECTS_DIR: tests keep the user's documents untouched.
    const defaultProjects = join(app.getPath('documents'), 'PartBuddy');
    const projects = longPath(process.env.PARTBUDDY_PROJECTS_DIR ?? general.projectsFolder() ?? defaultProjects);
    // Projects (B2): one folder per part; designs kept in PartBuddy's own folder before become projects once.
    const designsDir = join(app.getPath('userData'), 'designs');
    let german = app.getLocale().toLowerCase().startsWith('de');
    const projectStore = new ProjectStore(projects, designsDir, german ? 'Teil' : 'Part');
    const migrated = migrateDesigns(designsDir, projectStore, log);
    if (migrated > 0) log(`${String(migrated)} earlier designs became projects`);
    // The recycle bin (P2): entries older than 30 days go on to the Windows recycle bin at start.
    const projectTrash = new ProjectTrash(projectStore, (folder) => shell.trashItem(folder));
    void projectTrash
      .empty(true)
      .then((handed) => {
        if (handed > 0) log(`${String(handed)} deleted projects went on to the Windows recycle bin`);
      })
      .catch((error: unknown) => {
        log(`the recycle bin could not be tidied: ${(error as Error).message}`);
      });
    // The first-start setup (B9) shows once; not for installations that have projects already and
    // not in tests that start without it (PARTBUDDY_FIRST_START=0).
    const setupNeeded = process.env.PARTBUDDY_FIRST_START !== '0' && !general.setupDone() && projectStore.list().length === 0;
    // The work log of the conversation (M2a); made once the supervisor exists.
    let workLog: WorkLog | null = null;
    // Notes on the model (M2b, ADR 0020); made once the supervisor exists.
    let notes: NotesService | null = null;
    let chats: ChatArchive | null = null;
    let prints: PrintProfiles | null = null;
    // Reads the print faces SolidCraft saved with the design after each save (audit D20); set once the supervisor exists.
    let syncPrintFaces: (() => void) | null = null;
    // What each built feature is for (intent.json); set once the supervisor exists.
    let intent: IntentKeeper | null = null;
    // Bodies marked as placeholders for bought parts (placeholders.json); kept in memory while the design has no folder.
    let placeholderFolder: () => string | null = () => null;
    let loosePlaceholders: { documentId: string | null; names: string[] } = { documentId: null, names: [] };
    const placeholdersNow = (): string[] => {
      const folder = placeholderFolder();
      if (folder) return readPlaceholders(folder);
      return loosePlaceholders.documentId === (supervisor.currentRevision()?.documentId ?? null) ? loosePlaceholders.names : [];
    };
    // Which SolidCraft runs (R0, ADR 0024): the automatic search or the program the user chose.
    const engineChoice = new EngineChoice({
      file: join(app.getPath('userData'), 'solidcraft-settings.json'),
      environment: systemEnvironment,
      readVersion,
    });
    const engineEnvironment = engineChoice.environment();
    void engineChoice.info().then((engine) => {
      log(`SolidCraft ${engine.version ?? 'version unknown'} (${engine.source}, ${engine.support})`);
    });
    // The start page or the last project, as the user chose (2026-11-07); tests set PARTBUDDY_START_PAGE.
    const startEnv = process.env.PARTBUDDY_START_PAGE;
    const startOnHome = startEnv === undefined ? settingsStore.get('startPage') === 'home' : startEnv !== '0';
    const supervisor = new SolidCraftSupervisor(
      {
        environment: engineEnvironment,
        launchPort: launchPort(),
        autoStart: process.env.PARTBUDDY_SOLIDCRAFT_AUTOSTART !== '0',
        cacheDir: cacheDirectory(),
        // SolidCraft without a window by default (ADR 0016); the window only on purpose.
        launchMode: process.env.PARTBUDDY_SOLIDCRAFT_WINDOW === '1' ? 'window' : 'headless',
        designsDir,
        newPartName: german ? 'Teil' : 'Part',
        projectsDir: projects,
        // PartBuddy starts on the start page and opens no project on its own (B3, Manuel 2026-11-05).
        openLastOnStart: !startOnHome,
        placeholders: () => placeholdersNow(),
        intent: (entries) => intent?.add(entries),
        log,
      },
      {
        status: (status) => {
          bridge.emit(mainWindow?.webContents ?? null, eventChannels.solidcraftStatus, status);
          // A conversation held before the design had a file goes next to it after the first save.
          if (status.state === 'connected' && status.save === 'saved') {
            chats?.flush();
            prints?.flush();
          }
        },
        saved: () => {
          syncPrintFaces?.();
        },
        changedOutside: (design) => {
          if (!projectStore.holds(design)) throw new Error('the design file was changed by another program and has no project to keep that state in');
          new VersionStore().save(design, 'outside', german ? 'Außerhalb von PartBuddy gespeichert' : 'Saved outside PartBuddy', true);
        },
        revision: (revision) => {
          bridge.emit(mainWindow?.webContents ?? null, eventChannels.mirrorRevision, revision);
          workLog?.observe({ documentId: revision.documentId, revision: revision.revision, ...revision.history });
          intent?.follow(revision.bodies.map((body) => ({ name: body.name, faces: body.faces.faces })));
          notes?.refresh().catch((error: unknown) => {
            log(`notes could not be read: ${(error as Error).message}`);
          });
        },
      },
    );

    bridge.handle(invokeChannels.appInfo, () => ({
      name: app.getName(),
      version: app.getVersion(),
      locale: app.getLocale(),
      platform: process.platform === 'win32' || process.platform === 'darwin' ? process.platform : 'linux',
      startOnHome,
    }));
    bridge.handle(invokeChannels.solidcraftStatus, () => supervisor.status());
    bridge.handle(invokeChannels.solidcraftEngine, () => engineChoice.info());
    bridge.handle(invokeChannels.solidcraftChooseEngine, async ({ automatic }) => {
      if (automatic) return { ...(await engineChoice.choose(null)), cancelled: false };
      const current = (await engineChoice.info()).path;
      const options: Electron.OpenDialogOptions = {
        title: 'SolidCraft',
        properties: ['openFile'],
        filters: process.platform === 'win32' ? [{ name: 'SolidCraft', extensions: ['exe'] }] : process.platform === 'darwin' ? [{ name: 'SolidCraft', extensions: ['app'] }] : [],
        ...(current ? { defaultPath: current } : {}),
      };
      const picked = mainWindow ? await dialog.showOpenDialog(mainWindow, options) : await dialog.showOpenDialog(options);
      const [file] = picked.filePaths;
      if (picked.canceled || !file) return { info: await engineChoice.info(), error: null, cancelled: true };
      // On macOS the dialog hands over the bundle "SolidCraft.app"; the program lies inside it.
      return { ...(await engineChoice.choose(programInBundle(file))), cancelled: false };
    });
    bridge.handle(invokeChannels.appRelaunch, () => {
      app.relaunch();
      app.quit();
      return undefined;
    });
    bridge.handle(invokeChannels.solidcraftRetry, () => {
      supervisor.retry();
      return undefined;
    });
    bridge.handle(invokeChannels.solidcraftStart, () => {
      supervisor.startSolidCraft();
      return undefined;
    });
    bridge.handle(invokeChannels.mirrorCurrent, () => supervisor.currentRevision());

    // The language the interface shows, as the renderer picks it: the choice, else the window's own (navigator.language).
    // The starting printer read "My printer" in an interface switched to German (target picture review, A11).
    const interfaceGerman = () => {
      const language = general.language();
      return (language === 'system' ? app.getLocale() : language).toLowerCase().startsWith('de');
    };
    // Printer and material profiles (M7); the part's material lives next to its design file.
    const printProfiles = new PrintProfiles({ file: join(app.getPath('userData'), 'print-profiles.json'), designFile: () => supervisor.designPath(), log, printerName: () => (interfaceGerman() ? 'Mein Drucker' : 'My printer') });
    prints = printProfiles;
    const profileNote = new ProfileNote();
    // The ready-to-print check (M7), as the renderer last reported it.
    const checkNote = new ProfileNote();
    let printCheck: PrintCheckReport | null = null;
    // The check as the renderer reported it, before the findings marked as not applicable are left out (Manuel, 2026-12-10).
    let reportedCheck: PrintCheckReport | null = null;
    let acceptedNow: () => AcceptedFinding[] = () => [];
    const withoutAccepted = (report: PrintCheckReport): PrintCheckReport => {
      const { open, status, accepted } = apartAccepted(report.findings, acceptedNow());
      const { density } = printProfiles.part().material;
      const weighed = density ? { ...report, density } : report;
      return accepted.length === 0 ? weighed : { ...weighed, findings: open, status, accepted: accepted.length };
    };
    // Hidden bodies are not mirrored, so neither checked nor exported: the check says so (audit D24, N-normteile-policy-6).
    const withHidden = (note: string) => {
      const structure = supervisor.currentRevision()?.structure;
      const hidden = (structure?.bodies ?? []).filter((body) => !body.visible && !structure?.standardParts?.includes(body.name)).map((body) => `"${body.name}"`);
      if (hidden.length === 0) return note;
      return `${note}\n[PartBuddy: hidden, so not checked, not exported and not sent to the slicer: ${hidden.slice(0, 20).join(', ')}${hidden.length > 20 ? ` and ${String(hidden.length - 20)} more` : ''}. Show a body (browser.visibility) to have it checked and printed.]`;
    };
    // The check as partbuddy_view shows it: a check of an older revision is still catching up.
    const checkForView = async () => {
      // A model told "still running" gave up and left the part unfinished (practice run 2026-11-22): wait for it here.
      await settledCheck(() => ({ report: printCheck, revision: supervisor.currentRevision()?.revision }));
      if (!printCheck) return null;
      if (printCheck.revision !== supervisor.currentRevision()?.revision) return CHECK_PENDING_VIEW;
      return withHidden(printCheckNote(printCheck, true));
    };
    // What the tool answers of this turn already said of the check: the same verdict is not told in full again.
    const checkTold = new CheckTold();
    bridge.handle(invokeChannels.printReportCheck, (report) => {
      if (report.problem) log(`print check of revision ${String(report.revision)}: ${report.problem}`);
      reportedCheck = report;
      printCheck = withoutAccepted(report);
      return undefined;
    });
    const printChanged = () => {
      bridge.emit(mainWindow?.webContents ?? null, eventChannels.printChanged, printProfiles.part());
    };
    bridge.handle(invokeChannels.printSettings, () => printProfiles.settings());
    // Another printer or nozzle: the sizes the assistant snapped ("[auto 3×line]") follow, the user's stay (decided 2026-11-07).
    const refitSizes = async (before: PartPrint) => {
      const { printer, design } = printProfiles.part();
      if (!design.snap || (printer.nozzle === before.printer.nozzle && printer.layer === before.printer.layer)) return;
      if (!supervisor.currentRevision()) return;
      if (agent.state().agents.some((status) => status.state === 'busy')) {
        steps.mention('changed the printer while you worked; fit the sizes marked [auto …] to the new nozzle and layer height');
        log('printer changed while the assistant works; it fits the snapped sizes itself');
        return;
      }
      const changes = refit((await supervisor.parameters()).filter((parameter) => parameter.editable), printer);
      for (const change of changes)
        await steps.recordUser(describeUserAction({ kind: 'dimension', parameter: change.name, value: change.value }), () => supervisor.applyDimension(change.name, change.value, 1, true));
      if (changes.length > 0) log(`fitted ${String(changes.length)} snapped sizes to the printer`);
    };
    const savePrint = (settings: PrintSettings) => {
      const before = printProfiles.part();
      const saved = printProfiles.save(settings);
      printChanged();
      void refitSizes(before).catch((error: unknown) => {
        log(`the snapped sizes were not fitted to the printer: ${(error as Error).message}`);
      });
      return saved;
    };
    bridge.handle(invokeChannels.printSaveSettings, savePrint);
    bridge.handle(invokeChannels.printPart, () => printProfiles.part());
    bridge.handle(invokeChannels.printSetMaterial, ({ material }) => {
      const part = printProfiles.setMaterial(material);
      printChanged();
      return part;
    });

    const secrets = new SecretStore();
    let noteKey: Buffer;
    try {
      noteKey = loadNoteKey(secrets);
    } catch (error) {
      // Without the credential store the key lasts for this run; notes count as foreign after a restart.
      log(`the note key could not be kept: ${(error as Error).message}`);
      noteKey = randomBytes(32);
    }
    const filamentSteps = new FilamentSteps({
      folder: () => {
        const file = supervisor.projectFile();
        return file && projectStore.holds(file) ? dirname(file) : null;
      },
      read: () => supervisor.readMetadata(),
      changed: (state) => {
        bridge.emit(mainWindow?.webContents ?? null, eventChannels.partsChanged, state);
      },
    });
    const notesService = new NotesService({
      design: {
        // Read after every revision, so the filaments follow Undo and Redo from the same answer.
        read: async () => {
          const design = await supervisor.readMetadata();
          try {
            filamentSteps.follow(design.documentId, design.metadata);
          } catch (error) {
            log(`the parts list did not follow the design: ${(error as Error).message}`);
          }
          return design;
        },
        write: (values) => supervisor.writeMetadata(values),
        tables: () => supervisor.currentRevision()?.bodies.map((body) => body.faces) ?? [],
        designName: () => supervisor.currentRevision()?.designName ?? '',
      },
      key: noteKey,
      restoreFile: join(app.getPath('userData'), 'notes-restore.json'),
      emit: (state) => {
        bridge.emit(mainWindow?.webContents ?? null, eventChannels.notesChanged, state);
      },
      mention: (text) => workLog?.mention(text),
    });
    notes = notesService;
    bridge.handle(invokeChannels.notesCurrent, () => notesService.state());

    // SolidCraft's MCP tools for the assistant, bridged to the app the supervisor is connected to.
    // What the 3D view shows, as the renderer last reported it (for `partbuddy_view`).
    let viewState: ViewState | null = null;
    bridge.handle(invokeChannels.windowTitleBar, (colors) => {
      if (process.platform !== 'darwin') mainWindow?.setTitleBarOverlay({ ...colors, height: titleBarHeight(settingsStore.get('zoom')) });
      return undefined;
    });
    // The presentation fills the screen and gives back the window as it was (W5). A test window beside all displays
    // stays there: full screen would move it onto one (rule of 2026-11-04); it only answers as if.
    let fullBefore = false;
    bridge.handle(invokeChannels.windowFullScreen, ({ on }) => {
      if (!mainWindow) return false;
      if (process.env.PARTBUDDY_WINDOW_DISPLAY === 'offscreen') return on;
      if (on) {
        fullBefore = mainWindow.isFullScreen();
        mainWindow.setFullScreen(true);
      } else if (!fullBefore) mainWindow.setFullScreen(false);
      return mainWindow.isFullScreen();
    });
    // The chosen theme drives Chromium's colour scheme, so the tokens and the window buttons follow.
    bridge.handle(invokeChannels.windowTheme, () => appearance.theme());
    bridge.handle(invokeChannels.windowSetTheme, ({ theme }) => {
      appearance.setTheme(theme);
      nativeTheme.themeSource = theme;
      return theme;
    });
    // General settings (B6): the language applies at once in the window and fully after a restart;
    // the project folder after a restart (SolidCraft gets its allowed folders when it starts).
    const generalInfo = () => {
      const chosen = general.projectsFolder();
      const override = process.env.PARTBUDDY_PROJECTS_DIR;
      const folder = override ?? chosen ?? defaultProjects;
      return {
        language: general.language(),
        systemLocale: app.getSystemLocale().slice(0, 40),
        projectsFolder: folder,
        projectsSource: override ? ('override' as const) : chosen ? ('setting' as const) : ('default' as const),
        // Both as long paths: a short 8.3 path (ADMINI~1) of the same folder needs no restart (audit A-26).
        restartNeeded: resolve(longPath(folder)) !== resolve(projects),
        setupDone: !setupNeeded || general.setupDone(),
      };
    };
    bridge.handle(invokeChannels.settingsGeneral, generalInfo);
    bridge.handle(invokeChannels.settingsRevealLog, () => {
      log('log file shown in Explorer');
      if (!testRun) shell.showItemInFolder(logFile.file);
      return undefined;
    });
    // The folder the settings show: the chosen one, also while it waits for a restart.
    bridge.handle(invokeChannels.settingsRevealProjects, async () => {
      const folder = generalInfo().projectsFolder;
      log('project folder shown in Explorer');
      if (testRun) return undefined;
      mkdirSync(folder, { recursive: true });
      const failed = await shell.openPath(folder);
      if (failed) throw new Error(failed);
      return undefined;
    });
    bridge.handle(invokeChannels.settingsSetLanguage, ({ language }) => {
      general.setLanguage(language);
      german = (language === 'system' ? app.getSystemLocale() : language).toLowerCase().startsWith('de');
      log(`the interface language is now ${language}`);
      // The starting printer's name follows the language: the part's print profile is sent again.
      try {
        printChanged();
      } catch (error) {
        log(`the print profile was not sent again after the language change: ${(error as Error).message}`);
      }
      return generalInfo();
    });
    bridge.handle(invokeChannels.settingsChooseProjectsFolder, async () => {
      const options: Electron.OpenDialogOptions = {
        title: german ? 'Projektordner wählen' : 'Choose the project folder',
        defaultPath: generalInfo().projectsFolder,
        properties: ['openDirectory', 'createDirectory'],
      };
      const picked = mainWindow ? await dialog.showOpenDialog(mainWindow, options) : await dialog.showOpenDialog(options);
      const [folder] = picked.filePaths;
      if (!picked.canceled && folder && existsSync(folder) && statSync(folder).isDirectory()) {
        general.setProjectsFolder(resolve(folder) === resolve(defaultProjects) ? null : folder);
        log('chose another project folder');
      }
      return generalInfo();
    });
    // Updates (B10): one quiet look after the start; download and install only on the user's word.
    const updates = new Updates(log);
    updates.onChange((state) => {
      bridge.emit(mainWindow?.webContents ?? null, eventChannels.updatesState, state);
    });
    bridge.handle(invokeChannels.updatesState, () => updates.current());
    bridge.handle(invokeChannels.updatesCheck, () => updates.check());
    bridge.handle(invokeChannels.updatesDownload, async () => {
      await updates.download();
      return undefined;
    });
    bridge.handle(invokeChannels.updatesInstall, () => {
      updates.install();
      return undefined;
    });
    if (updates.enabled && settingsStore.get('checkUpdates')) setTimeout(() => void updates.check(), 10_000);
    // Interface size, start behaviour and update check (2026-11-07): the size applies at once, the rest at the next start.
    // The cards to choose one by one; only Windows takes a particular card.
    const gpuCards =
      process.platform === 'win32'
        ? app
            .getGPUInfo('complete')
            .then((info) => gpuAdapters((info as { gpuDevice?: GpuDevice[] }).gpuDevice ?? []))
            .catch((error: unknown) => {
              log(`warning: the graphics cards could not be listed (${String(error)})`);
              return [];
            })
        : Promise.resolve([]);
    const appSettings = async () => ({
      zoom: settingsStore.get('zoom'),
      startPage: settingsStore.get('startPage'),
      checkUpdates: settingsStore.get('checkUpdates'),
      viewportStats: settingsStore.get('viewportStats'),
      viewportQuality: settingsStore.get('viewportQuality'),
      projection: settingsStore.get('projection'),
      displayMode: settingsStore.get('displayMode'),
      navigation: settingsStore.get('navigation'),
      touchpadGestures: settingsStore.get('touchpadGestures'),
      spaceMouseSpeed: settingsStore.get('spaceMouseSpeed'),
      spaceMouseInvertRotate: settingsStore.get('spaceMouseInvertRotate'),
      spaceMouseInvertPan: settingsStore.get('spaceMouseInvertPan'),
      gpuPreference: settingsStore.get('gpuPreference'),
      softwareRendering: settingsStore.get('softwareRendering'),
      gpuAdapters: await gpuCards,
      graphicsRestart: settingsStore.get('gpuPreference') !== startGraphics.gpu || settingsStore.get('softwareRendering') !== startGraphics.software,
    });
    const applyZoom = () => {
      const zoom = settingsStore.get('zoom');
      mainWindow?.webContents.setZoomFactor(zoom);
      if (process.platform !== 'darwin') mainWindow?.setTitleBarOverlay({ height: titleBarHeight(zoom) });
    };
    bridge.handle(invokeChannels.settingsApp, appSettings);
    bridge.handle(invokeChannels.settingsSetApp, async ({ key, value }) => {
      settingsStore.set(key, value);
      if (key === 'zoom') applyZoom();
      if (key === 'gpuPreference' && ownsGpuEntry) await applyWindowsGpuPreference(process.execPath, value, log);
      log(`setting ${key} is now ${String(value)}`);
      return appSettings();
    });
    bridge.handle(invokeChannels.settingsFinishSetup, () => {
      general.finishSetup();
      log('the first-start setup is done');
      return generalInfo();
    });
    bridge.handle(invokeChannels.settingsResetProjectsFolder, () => {
      general.setProjectsFolder(null);
      return generalInfo();
    });
    bridge.handle(invokeChannels.viewerState, (state) => {
      viewState = state;
      return undefined;
    });
    const emitEvent = (event: AgentEvent) => {
      // A failed turn and its reason go to the log file too, where the chat points for details.
      if (event.type === 'done' && !event.ok) log(`assistant turn ended: ${event.detail ?? 'failed'}`);
      if (event.type === 'error') log(`assistant error: ${event.message.slice(0, 300)}`);
      bridge.emit(mainWindow?.webContents ?? null, eventChannels.agentEvent, event);
    };
    // The review before "done": pictures only where the route shows them (Claude Code; the own loops drop them) and only
    // headless, since `screenshot {view}` would turn the camera of a connected SolidCraft window.
    // The send-back only when the check of the current design has findings or has not caught up yet (issue #446).
    // The assistant's last change; until it is mirrored, the check at hand is still the one of the part before it.
    let lastChange: { documentId: string; revision: number } | null = null;
    const mirrorBehind = () => {
      const now = supervisor.currentRevision();
      return lastChange !== null && now?.documentId === lastChange.documentId && now.revision < lastChange.revision;
    };
    const checkHasFindings = () => mirrorBehind() || printCheck === null || printCheck.revision !== supervisor.currentRevision()?.revision || printCheck.status !== 'ready' || printCheck.findings.length > 0;
    // The open findings of the settled check of the design as it is now, for the turn to work off (review.ts).
    const openFindings = () => {
      const current = printCheck;
      if (!current || mirrorBehind() || current.revision !== supervisor.currentRevision()?.revision || current.measuring) return null;
      return current.findings.map((finding) => ({ id: findingId(finding), text: findingLine(finding, current.nozzle), ...(finding.kind === 'assumed' ? { assumed: finding.parameters.map(({ name }) => name) } : {}) }));
    };
    // The own loops drop the pictures of a tool's answer (loop.ts).
    const showsPictures = () => assistant?.conversation().route === 'claude-code';
    const review: Review = new Review(log, () => showsPictures() && supervisor.headlessTools() !== null, undefined, emitEvent, checkHasFindings, openFindings, () => standing.finish(), () => questions.known());
    const steps = new WorkLog({
      history: () => supervisor.history(),
      travel: (command, count) => supervisor.travel(command, count),
      emit: emitEvent,
      // The check of each change goes back with the tool's answer, so no turn ends on a part the model never saw checked.
      changed: (result, after, name) => {
        // The review before "done" counts what the work log tells as a change, never a read through execute.
        review.changed(name);
        lastChange = after;
        return withCheckOfChange(result, after, () => ({ mirrored: supervisor.currentRevision(), report: printCheck }), (report) => withHidden(checkTold.note(report)));
      },
      log,
    });
    workLog = steps;
    // Questions and plans as cards (M2a); changes wait until the user answered.
    const questions = new Questions(emitEvent, (name) => supervisor.nameNewDesign(name), undefined, async (wishes) => {
      const places = async () => scanDesk.ask({ ask: 'places', wishes, revision: (await supervisor.history()).revision });
      const late = new Promise<never>((_, fail) => setTimeout(() => fail(new Error('the view did not answer in time')), PLACES_WAIT_MS).unref());
      return Promise.race([places(), late]).catch((error: unknown) => {
        log(`measuring sheet without lines on the model: ${(error as Error).message}`);
        throw error;
      });
    }, () => review.again);
    // The assembly order (ADR 0026) lives in the open project's folder, next to the design.
    const assemblyFolder = (): string | null => {
      const project = supervisor.projectFile();
      return project && projectStore.holds(project) ? dirname(project) : null;
    };
    bridge.handle(invokeChannels.assemblyGet, () => {
      const folder = assemblyFolder();
      return folder ? readAssembly(folder, log) : null;
    });
    const saveAssembly = (plan: AssemblyPlan) => {
      const folder = assemblyFolder();
      if (!folder) throw new Error('no project is open, so there is nowhere to keep it');
      writeAssembly(folder, plan);
      log(`kept the assembly order: ${String(plan.steps.length)} steps`);
      bridge.emit(mainWindow?.webContents ?? null, eventChannels.assemblyChanged, plan);
    };
    // The printer in use with the part's material, for the blocks of the assistant and of the form and for templates
    // (audit BC-16: holes drawn with the material's hole allowance, fits from its profile, gaps from the nozzle).
    const toolPrinter = (): ToolPrinter => {
      try {
        const { printer, material } = printProfiles.part();
        return { ...printer, material };
      } catch (cause) {
        log(`no print profile: blocks and templates are built for a ${String(DEFAULT_PRINTER.nozzle)} mm nozzle in PLA (${(cause as Error).message.slice(0, 200)})`);
        return DEFAULT_PRINTER;
      }
    };
    // The print faces, kept for the plate view, the check, the export and the slicer (audit D20, H-13).
    const printFaces = new PrintFaceKeeper({
      folder: assemblyFolder,
      documentId: () => supervisor.currentRevision()?.documentId ?? null,
      changed: (faces) => {
        bridge.emit(mainWindow?.webContents ?? null, eventChannels.printFacesChanged, faces);
      },
    });
    const printFacesNow = () => printFaces.now();
    const keeper = new IntentKeeper({ folder: assemblyFolder, documentId: () => supervisor.currentRevision()?.documentId ?? null, log });
    intent = keeper;
    const keepIntent: KeepIntent = (entries) => {
      keeper.add(entries);
      log(`intent recorded: ${entries.map((entry) => `${entry.kind} on ${entry.body} (${entry.role.load})`).join(', ') || 'none'}`);
    };
    placeholderFolder = assemblyFolder;
    // Marks or unmarks bodies, then mirrors again so the structure, check and plate follow.
    const setPlaceholders = (bodies: string[], on: boolean): string => {
      const names = withPlaceholders(placeholdersNow(), bodies, on);
      const folder = placeholderFolder();
      if (folder) writePlaceholders(folder, names);
      else loosePlaceholders = { documentId: supervisor.currentRevision()?.documentId ?? null, names };
      supervisor.remirror();
      log(`${on ? 'marked' : 'unmarked'} ${String(bodies.length)} placeholder(s) for bought parts`);
      return `${on ? 'Marked as placeholders for bought parts' : 'Printed again'}: ${bodies.join(', ')}.`;
    };
    // Findings marked as not applicable, kept with the project: the check leaves them out for the light and the assistant.
    const acceptedFindings = new AcceptedKeeper({
      folder: assemblyFolder,
      documentId: () => supervisor.currentRevision()?.documentId ?? null,
      changed: (list) => {
        if (reportedCheck) printCheck = withoutAccepted(reportedCheck);
        bridge.emit(mainWindow?.webContents ?? null, eventChannels.printAcceptedChanged, list);
      },
      log,
    });
    acceptedNow = () => acceptedFindings.now();
    bridge.handle(invokeChannels.printAccepted, () => acceptedFindings.now());
    bridge.handle(invokeChannels.printUnaccept, (entry) => {
      log(`the user took back a finding marked as not applicable: ${entry.kind}/${entry.severity}: ${entry.subjects.join(', ')}`);
      return acceptedFindings.take(entry);
    });
    const openOfSettled = async () => {
      await settledCheck(() => ({ report: printCheck, revision: supervisor.currentRevision()?.revision }));
      return printCheck && printCheck.revision === supervisor.currentRevision()?.revision ? printCheck.findings : null;
    };
    // A mechanism that lays its part down (a screw lid on its top) says so here, so the plate view turns it as the slicer will.
    const keepMechanismFace = (body: string, face: string | null, point?: [number, number, number]) => {
      // SolidCraft may answer with a name its face list does not use (a shell's top: "F3:shell:outer:box:+z" for "F1:+z",
      // 0.54): the face of the mirrored body under the point set is the one the check and the export find (Rollwagen, 11.12.2026).
      const listed = face && point ? resolvePrintFaces({ [body]: { name: face, point } }, supervisor.currentRevision()?.bodies ?? []).faces[body] : undefined;
      printFaces.keep(body, listed ?? face);
    };
    // After a save the kept faces follow SolidCraft's: an undone, renamed or split print face reads as SolidCraft holds it.
    // A face that is on no flat face of its body any more is logged and told to the assistant once.
    const readSavedFaces = async () => {
      const lost = printFaces.takeSaved(await supervisor.savedPrintFaces());
      if (lost.length === 0) return;
      log(`print faces on no flat face of their body any more, laid as designed: ${lost.join(', ')}`);
      steps.mention(`the print face of ${lost.map((body) => `"${body}"`).join(', ')} is on no flat face of it any more, so it is checked and exported as designed; set it again (body.print_face) where it should lie`);
    };
    syncPrintFaces = () => {
      void readSavedFaces().catch((error: unknown) => {
        log(`print faces not read from the saved design: ${(error as Error).message}`);
      });
    };
    // SVG drawings sent along; the model names them and PartBuddy puts the exact contours in (drawingTool.ts).
    const drawings = new Drawings();
    // The model reads notes only through PartBuddy; results lose the note data, undo may not take a note (ADR 0020).
    // The key facts the assistant keeps go with the project's chat and along to every fresh conversation.
    const keepFacts = (facts: string[], use?: string) => {
      chats?.keepFacts(facts, use);
      log(`key facts kept: ${String(facts.length)}`);
    };
    const scanDesk = new ScanDesk((id, ask) => bridge.emit(mainWindow?.webContents ?? null, eventChannels.scanAsk, { id, ask }));
    bridge.handle(invokeChannels.scanAnswer, ({ id, answer }) => {
      scanDesk.answer(id, answer);
      return undefined;
    });
    // A finished holder stands on the table by itself, as one more step of the assistant's (standing.ts).
    const standing: Standing = new Standing({
      design: async () => {
        await scanDesk.ask({ ask: 'settled', revision: (await supervisor.history()).revision });
        return supervisor.currentRevision();
      },
      now: () => supervisor.currentRevision(),
      reach: async (bodies, ways) => scanDesk.ask({ ask: 'reach', bodies, ways, revision: (await supervisor.history()).revision }),
      move: async (params) => {
        const upstream = await tools();
        if (!upstream) throw new Error('SolidCraft is not connected');
        const moved = await upstream.callTool('execute', { command: 'solid.move', params });
        // The model never reads this answer, so the check in it is told with the next message.
        checkTold.forget();
        return moved;
      },
      waiting: () => questions.open !== null,
      tell: (text) => steps.tell(text),
      log,
    });
    const scanTools = {
      scans: () => {
        const folder = assemblyFolder();
        return folder ? readScans(folder) : [];
      },
      desk: scanDesk,
      printer: () => toolPrinter(),
      bodies: () => supervisor.bodyNames(),
      cut: (body: string, stl: Uint8Array) => supervisor.cutPocket(body, stl, german ? 'Scan-Hülle' : 'Scan hull'),
      sketch: (request: ScanSketchRequest) => supervisor.addScanSketch(request, sectionName(request, german), german ? 'Nachbau' : 'Rebuild'),
      freeform: (request: ScanFreeformRequest, name: string) => supervisor.addScanFreeform(request, name),
      revision: async () => (await supervisor.history()).revision,
      pictures: showsPictures,
      standing,
    };
    const tippingTools = {
      desk: scanDesk,
      bodies: scanTools.bodies,
      revision: scanTools.revision,
      print: () => ({ nozzle: toolPrinter().nozzle, density: printProfiles.part().material.density }),
    };
    const track = (upstream: UpstreamTools) =>
      review.tools(withAcceptTool(questions.tools(
        steps.tools(
          withDesignTool(
            withAssemblyTool(
              withViewTool(guardNotes(withStandardTool(withPlaceholderTool(withPrintFaces(withBlockTool(withMechanismTool(withDrawings(withResizeCheck(withRangeCheck(withFactsTool(withTippingTool(withScanTool(withSlowCalls(upstream, log), scanTools), tippingTools), keepFacts), log), log), drawings, () => printProfiles.part().printer, log, keepIntent), () => toolPrinter().nozzle, keepMechanismFace, () => toolPrinter().material?.overhang ?? DEFAULT_OVERHANG, () => toolPrinter().layer, () => toolPrinter().material ?? DEFAULT_MATERIAL, log, keepIntent), keepMechanismFace, log, toolPrinter, keepIntent), keepMechanismFace), (bodies, on) => {
              const known = new Set(viewState?.bodies.map((body) => body.name));
              const unknown = bodies.filter((body) => !known.has(body));
              if (unknown.length > 0) throw new Error(`No such body: ${unknown.join(', ')}`);
              return setPlaceholders(bodies, on);
            })), (trial) => supervisor.trialSteps(trial)), () => viewState, () => notesService.forView(), checkForView),
              () => viewState?.bodies.map((body) => body.name) ?? [],
              saveAssembly,
            ),
            (change) => {
              const part = printProfiles.setDesign(change);
              log(`design rules of the project: ${JSON.stringify(change)}`);
              printChanged();
              return part.design;
            },
          ),
        ),
      ), openOfSettled, acceptedFindings, log));
    let toolsCache: { port: number; tools: UpstreamTools; close(): Promise<void> } | null = null;
    const tools = async () => {
      const headless = supervisor.headlessTools();
      if (headless) return track(withSignatures(headless, await commonSignatures(headless, log)));
      const port = supervisor.connectedPort();
      const executable = findExecutable(engineEnvironment);
      if (port === null || !executable) return null;
      if (toolsCache?.port !== port) {
        await toolsCache?.close();
        const next = new SolidCraftTools({ solidcraftExe: executable, port, allowPath: projects, env: process.env });
        await next.connect();
        toolsCache = { port, tools: track(withSignatures(next, await commonSignatures(next, log))), close: () => next.close() };
      }
      return toolsCache.tools;
    };
    let assistant: Assistant | null = null;
    const changed = () => assistant?.changed();
    // The user's choice to allow API billing for Claude Code (off by default), kept per installation.
    // API billing for Claude Code and the model and effort per route for new chats (B1).
    const assistantSettings = new AssistantSettings(settingsStore);
    const apiBilling = {
      get: () => assistantSettings.apiBilling(),
      set: (allow: boolean) => {
        assistantSettings.setApiBilling(allow);
      },
    };
    const claude = new AgentService(
      { env: process.env, home: homedir(), workDir: join(app.getPath('userData'), 'agent'), apiBilling, log, tools, choices: assistantSettings, phases: assistantSettings, research: () => assistantSettings.webResearch(), review },
      { status: changed, event: emitEvent },
    );
    // ChatGPT tokens live only in the Windows credential store (ADR 0011, ADR 0015).
    const account = new ChatGptAccount({
      store: secrets,
      hostId: () => hostId(join(app.getPath('userData'), 'chatgpt-host-id')),
      openBrowser: async (url) => {
        if (!url.startsWith('https://auth.openai.com/')) throw new Error('refused to open an unexpected sign-in address');
        await shell.openExternal(url);
      },
      onStatus: changed,
      log,
    });
    account.load();
    const chatgpt = new ChatGptAgent({ account, tools, event: emitEvent, changed, log, choices: assistantSettings, phases: assistantSettings, research: () => assistantSettings.webResearch(), review });
    // Local models (F8): Ollama and Strata on this machine; PARTBUDDY_OLLAMA_URL and PARTBUDDY_STRATA_URL point tests elsewhere.
    const local = new LocalAgent({
      tools,
      review,
      event: emitEvent,
      changed,
      log,
      choices: assistantSettings,
      ...(process.env.PARTBUDDY_OLLAMA_URL ? { url: process.env.PARTBUDDY_OLLAMA_URL } : {}),
      ...(process.env.PARTBUDDY_STRATA_URL ? { strataUrl: process.env.PARTBUDDY_STRATA_URL } : {}),
    });
    // OpenCode (issue #489): its own folder beside Claude Code's; PARTBUDDY_OPENCODE_COMMAND points tests at a double.
    const opencode = new OpenCodeAgent(
      { env: process.env, home: homedir(), workDir: join(app.getPath('userData'), 'agent'), tools, choices: assistantSettings, phases: assistantSettings, research: () => assistantSettings.webResearch(), review, log },
      { status: changed, event: emitEvent },
    );
    assistant = new Assistant({ 'claude-code': claude, chatgpt, local, opencode }, (state) => {
      bridge.emit(mainWindow?.webContents ?? null, eventChannels.agentStatus, state);
    });
    const agent = assistant;
    bridge.handle(invokeChannels.agentStatus, () => agent.state());
    bridge.handle(invokeChannels.agentRefresh, () => agent.refresh());
    bridge.handle(invokeChannels.agentSelect, ({ agent: kind }) => {
      // The other route starts its own conversation, without the open question.
      if (questions.open) emitEvent({ type: 'answered', id: questions.open.id, choice: null });
      questions.clear();
      review.clear();
      return agent.select(kind);
    });
    bridge.handle(invokeChannels.agentChooseModel, ({ choice, asDefault }) => agent.chooseModel(choice, asDefault));
    bridge.handle(invokeChannels.agentPhaseModel, ({ phase, choice }) => agent.phaseModel(phase, choice));
    bridge.handle(invokeChannels.agentAutomatic, () => agent.automatic());
    bridge.handle(invokeChannels.agentAllowApiBilling, async ({ allow }) => {
      await claude.allowApiBilling(allow);
      return agent.state();
    });
    // Versions (B5): a copy of the saved design in the project, by the user, at an export and
    // before a request to the assistant (automatic ones only when the design changed since).
    const versions = new VersionStore();
    const keepVersion = async (reason: VersionReason, label: string, skipUnchanged: boolean): Promise<string | null> => {
      const file = await supervisor.saveNow();
      if (!file || !projectStore.holds(file) || !existsSync(file)) return null;
      return versions.save(file, reason, label, skipUnchanged);
    };
    // A photo (F6) is kept in the project's "photos" folder, so SolidCraft can use it by path.
    const keepPhoto = (png: Uint8Array, when: Date, index: number): string | null => {
      const project = supervisor.projectFile();
      if (!project || !projectStore.holds(project)) return null;
      try {
        return writePhoto(dirname(project), when, index, png);
      } catch (error) {
        log(`photo not kept: ${(error as Error).message}`);
        return null;
      }
    };
    // Sketches (F10) live in the open project's folder; without a project there is nowhere to keep them.
    const projectFolder = (): string | null => {
      const project = supervisor.projectFile();
      return project && projectStore.holds(project) ? dirname(project) : null;
    };
    bridge.handle(invokeChannels.sketchList, () => {
      const folder = projectFolder();
      return folder ? listSketches(folder, log) : [];
    });
    bridge.handle(invokeChannels.sketchLoad, ({ id }) => {
      const folder = projectFolder();
      return folder ? loadSketch(folder, id, log) : null;
    });
    bridge.handle(invokeChannels.agentSend, async ({ text, selections, answer, sketch, sketchElements, sketchState, photos, drawing }) => {
      // The drawing's text is untrusted: read here again, and only its clean form is kept.
      const read = drawing ? parseDrawing(drawing.svg) : null;
      if (read && !read.ok) {
        log(`drawing refused: ${read.detail}`);
        throw new Error(`the drawing cannot be used: ${read.detail}`);
      }
      let drawingLine: string | null = null;
      if (drawing && read?.ok) {
        const kept = { name: drawing.name, drawing: read.drawing, width: drawing.width };
        const id = drawings.keep(kept);
        log(`drawing ${id} kept: ${String(read.drawing.shapes.length)} shapes, ${String(drawing.width)} mm wide`);
        drawingLine = drawingNote(id, kept, read.drawing.skipped);
      }
      const folder = projectFolder();
      if (sketch && sketchState && folder) {
        try {
          keepSketch(folder, sketchState, sketch);
        } catch (error) {
          log(`sketch not kept: ${(error as Error).message}`);
        }
      }
      // The design as it was before the assistant changes it; a failure never stops the request.
      await keepVersion('assistant', text.replace(/\s+/g, ' ').slice(0, 120), true).catch((error: unknown) => {
        log(`no version before the request: ${(error as Error).message}`);
      });
      // Sizes measured on the sheet go into their parameters before the assistant hears of them; it never does so while one works.
      const busy = agent.state().agents.some((status) => status.state === 'busy');
      const measured: MeasuredSize[] = [];
      for (const size of questions.measured(answer)) {
        try {
          if (busy) throw new Error('the assistant was still working');
          await steps.recordUser(describeUserAction({ kind: 'dimension', parameter: size.label, value: size.value }), () => supervisor.applyDimension(size.parameter, size.value, 1));
          measured.push(size);
        } catch (error) {
          log(`measured size not set: ${(error as Error).message}`);
          measured.push({ ...size, error: (error as Error).message });
        }
      }
      const conversation = agent.conversation();
      const sentAt = new Date();
      // The check as the last turn's tool answers told it goes not again in full with this message (issue #446); it is still
      // recorded as sent, so a later change of it is told.
      // A check of an older revision is no check of the part "as it is now": the model is sent for the new one (audit H-06).
      const current = printCheck !== null && printCheck.revision === supervisor.currentRevision()?.revision ? printCheck : null;
      const checkLine = current ? checkNote.take(conversation.route, conversation.fresh, printCheckNote(current)) : printCheck ? CHECK_PENDING : null;
      const checkKnown = current !== null && !conversation.fresh && checkTold.knows(current);
      checkTold.forget();
      review.newTurn();
      standing.newTurn();
      const lines = [
        // Once after a restart: what the earlier conversation about this design was about.
        // A fresh conversation (after a restart, another route, a compacted one) goes on from a summary of this chat (issue #446).
        conversation.fresh ? (chats?.handover() ?? null) : (chats?.takeDigest() ?? null),
        // The printer and material (M7), once per conversation and again after a change.
        profileNote.take(conversation.route, conversation.fresh, printNote(printProfiles.part(), printProfiles.settings().materials)),
        checkKnown ? null : checkLine,
        questions.answer(answer, measured, text),
        steps.takeNote(),
        notesService.selectionNote(selections ?? []),
        sketch ? sketchNote(sketchElements) : null,
        photos ? photoNote(photos.map((png, i) => keepPhoto(png, sentAt, i))) : null,
        drawingLine,
      ].filter((line): line is string => line !== null);
      try {
        // Asking and planning a new part, before its plan got Go, runs as the plan step; everything else builds (issue #446).
        const phase = questions.planning && (supervisor.currentRevision()?.structure.bodies.length ?? 0) === 0 ? 'plan' : 'build';
        await agent.send(text, selections, lines.length > 0 ? lines.join('\n') : null, photos ?? (drawing ? [drawing.png] : sketch ? [sketch] : []), photos ? 'photo' : drawing ? 'drawing' : 'sketch', phase);
      } catch (error) {
        profileNote.forget();
        checkNote.forget();
        throw error;
      }
      return undefined;
    });
    bridge.handle(invokeChannels.agentStop, async () => {
      questions.stopped();
      await agent.stop();
      return undefined;
    });
    // Research on the web (B7): Claude Code reads the switch when a conversation starts, ChatGPT per request.
    bridge.handle(invokeChannels.agentResearch, () => assistantSettings.webResearch());
    bridge.handle(invokeChannels.agentSetResearch, ({ allow }) => {
      assistantSettings.setWebResearch(allow);
      log(`web research ${allow ? 'allowed' : 'turned off'}`);
      return assistantSettings.webResearch();
    });
    // Reset per section of the settings, or all of them; the print profiles are the user's data and stay.
    bridge.handle(invokeChannels.settingsReset, async ({ section }) => {
      if (section === 'general' || section === 'all') {
        settingsStore.reset(RESET_KEYS.general);
        nativeTheme.themeSource = appearance.theme();
        applyZoom();
        german = app.getSystemLocale().toLowerCase().startsWith('de');
      }
      if (section === 'viewport' || section === 'all') settingsStore.reset(RESET_KEYS.viewport);
      // The update check stands under About: only "reset everything" puts it back.
      if (section === 'all') settingsStore.reset(['checkUpdates']);
      if (section === 'assistant' || section === 'all') {
        settingsStore.reset(RESET_KEYS.assistant);
        printProfiles.save({ ...printProfiles.settings(), design: DESIGN_DEFAULTS });
        changed();
      }
      if (section === 'solidcraft' || section === 'all') await engineChoice.choose(null);
      if (section === 'print') savePrint(printProfiles.startingProfiles());
      // The print check's hints (BC-24) are settings, not profiles: all of them on again; the profiles stay.
      if (section === 'all') savePrint({ ...printProfiles.settings(), hints: HINT_DEFAULTS });
      log(`settings reset: ${section}`);
      return generalInfo();
    });
    bridge.handle(invokeChannels.agentSignIn, () => {
      agent.signIn();
      return undefined;
    });
    bridge.handle(invokeChannels.agentSignOut, async () => {
      await agent.signOut();
      return undefined;
    });
    void agent.refresh();

    // The user's own actions on the design (ADR 0016). They wait while the assistant works, so
    // the two never change the design at the same time.
    const assistantIdle = () => {
      if (agent.state().agents.some((status) => status.state === 'busy')) throw new Error('the assistant is working on the design');
    };
    bridge.handle(invokeChannels.designUndo, async () => {
      assistantIdle();
      await steps.userHistory('undo', () => supervisor.undo());
      standing.drop();
      return undefined;
    });
    bridge.handle(invokeChannels.designRedo, async () => {
      assistantIdle();
      await steps.userHistory('redo', () => supervisor.redo());
      standing.drop();
      return undefined;
    });
    /** The view says what runs only from here on, not behind the open dialog. */
    const filePicked = () => {
      bridge.emit(mainWindow?.webContents ?? null, eventChannels.filePicked, null);
    };
    // The file of the last export, for "Show in folder" in the notice (usability U-07); only a path PartBuddy wrote itself.
    let lastExport: string | null = null;
    bridge.handle(invokeChannels.designRevealExport, () => {
      if (lastExport && !testRun) shell.showItemInFolder(lastExport);
      return undefined;
    });
    bridge.handle(invokeChannels.designExport, async ({ format }) => {
      // What the file holds must not change under it, nor the design halfway through a turn (audit D23).
      assistantIdle();
      const name = safeDesignFileName(supervisor.currentRevision()?.designName ?? '');
      // Exports go to the project's own "exports" folder (B2).
      const project = supervisor.projectFile();
      const folder = project ? join(dirname(project), 'exports') : projects;
      mkdirSync(folder, { recursive: true });
      const options = { title: german ? 'Exportieren' : 'Export', defaultPath: join(folder, `${name}.${format}`), filters: [EXPORT_FILTERS[format]] };
      const choice = mainWindow ? await dialog.showSaveDialog(mainWindow, options) : await dialog.showSaveDialog(options);
      if (choice.canceled || !choice.filePath) return null;
      filePicked();
      // Saved first when the design moved since its last save, so the faces read are the design's as it is now.
      await supervisor.saveNow();
      await readSavedFaces().catch((error: unknown) => {
        log(`print faces not read from the saved design before the export: ${(error as Error).message}`);
      });
      const { unverified } = await supervisor.exportDesign(format, choice.filePath, printFacesNow());
      log(`exported the design as ${format}`);
      lastExport = choice.filePath;
      await keepVersion('export', basename(choice.filePath), true).catch((error: unknown) => {
        log(`no version at the export: ${(error as Error).message}`);
      });
      return { file: basename(choice.filePath), ...(unverified.length > 0 ? { unverified } : {}) };
    });
    // A recording of the joints playing: the bytes come from the view, the user says where they go.
    // A GIF as the other choice (2026-12-12): SolidCraft renders the same playback as a motion study.
    bridge.handle(invokeChannels.designSaveVideo, async ({ bytes, format, gif }) => {
      const name = safeDesignFileName(supervisor.currentRevision()?.designName ?? '');
      const project = supervisor.projectFile();
      const folder = project ? join(dirname(project), 'exports') : projects;
      mkdirSync(folder, { recursive: true });
      const filters = [{ name: format.toUpperCase(), extensions: [format] }, ...(gif ? [{ name: 'GIF', extensions: ['gif'] }] : [])];
      const options = { title: 'Video', defaultPath: join(folder, `${name}.${format}`), filters };
      const choice = mainWindow ? await dialog.showSaveDialog(mainWindow, options) : await dialog.showSaveDialog(options);
      if (choice.canceled || !choice.filePath) return null;
      filePicked();
      if (gif && choice.filePath.toLowerCase().endsWith('.gif')) {
        await supervisor.motionGif(gif, choice.filePath);
        log(`saved the joints' playback as a GIF of ${String(gif.steps + 1)} frames`);
        return { file: basename(choice.filePath) };
      }
      writeFileSync(choice.filePath, bytes);
      log(`saved a recording of the view as ${format}, ${String(bytes.length)} bytes`);
      return { file: basename(choice.filePath) };
    });
    // A picture of the view (UI 2027 B13): the PNG comes from the view, checked by the contract (signature, size).
    bridge.handle(invokeChannels.designSaveImage, async ({ png }) => {
      const name = safeDesignFileName(supervisor.currentRevision()?.designName ?? '');
      const project = supervisor.projectFile();
      const folder = project ? join(dirname(project), 'exports') : projects;
      mkdirSync(folder, { recursive: true });
      const options = { title: german ? 'Bildschirmfoto speichern' : 'Save picture', defaultPath: join(folder, `${name}.png`), filters: [{ name: 'PNG', extensions: ['png'] }] };
      const choice = mainWindow ? await dialog.showSaveDialog(mainWindow, options) : await dialog.showSaveDialog(options);
      if (choice.canceled || !choice.filePath) return null;
      filePicked();
      writeFileSync(choice.filePath, png);
      log(`saved a picture of the view, ${String(png.length)} bytes`);
      return { file: basename(choice.filePath) };
    });
    // In the main process, not the page's clipboard: that one refuses while the window is not focused, and a 4× picture
    // takes long enough to switch windows meanwhile.
    bridge.handle(invokeChannels.designCopyImage, async ({ png }) => {
      await clipboard.write([new ClipboardItem({ 'image/png': new Blob([png], { type: 'image/png' }) })]);
      log(`copied a picture of the view, ${String(png.length)} bytes`);
      return undefined;
    });
    // The sharing package (F5): everything Printables or MakerWorld asks for, in one new folder.
    bridge.handle(invokeChannels.designShare, async () => {
      assistantIdle();
      const design = await supervisor.saveNow();
      if (!design || !projectStore.holds(design)) throw new Error('the design has no project yet');
      const name = safeDesignFileName(supervisor.currentRevision()?.designName ?? basename(design, '.sc'));
      const day = new Date().toISOString().slice(0, 10);
      const folder = freeFolder(join(dirname(design), 'exports'), `${name} ${german ? 'Teilen' : 'share'} ${day}`);
      mkdirSync(folder, { recursive: true });
      let shared: string[];
      try {
        const model = `${name}.3mf`;
        const step = `${name}.step`;
        await readSavedFaces().catch((error: unknown) => {
          log(`print faces not read from the saved design before sharing: ${(error as Error).message}`);
        });
        const { unverified, downs } = await supervisor.exportDesign('3mf', join(folder, model), printFacesNow());
        shared = unverified;
        await supervisor.exportDesign('step', join(folder, step));
        log('sharing package: 3MF and STEP written');
        // Each picture is its own SolidCraft run that rebuilds the design (about 20 s for a housing), so
        // the four run side by side.
        const pictures = await Promise.all(
          (['iso', 'front', 'top', 'right'] as const).map(async (view) => {
            const picture = `${name}-${view}.png`;
            await supervisor.snapshot(design, view, join(folder, picture));
            return picture;
          }),
        );
        log('sharing package: pictures written');
        const print = printProfiles.part();
        const parameters = (await supervisor.parameters().catch(() => [])).filter((parameter) => parameter.editable);
        // Copies and filament from the parts list (P6), where the user noted them.
        const { parts } = readParts(dirname(design));
        const listName = german ? 'Stückliste' : 'parts list';
        const lists: [string, string] = [`${listName}.md`, `${listName}.csv`];
        const facts: ShareFacts = {
          name: supervisor.currentRevision()?.designName ?? name,
          language: german ? 'de' : 'en',
          bodies: await supervisor
            .bodySizes()
            .then((sizes) =>
              sizes.map((body) => {
                // The mass from the ready-to-print check's shell estimate, when the check is of this revision.
                const measured = printCheck?.revision === supervisor.currentRevision()?.revision ? printCheck?.bodies?.find((entry) => entry.name === body.name) : undefined;
                const grams = measured && print.material.density ? gramsOf(measured.shell, print.material.density) : undefined;
                return { ...body, quantity: parts[body.name]?.quantity ?? 1, filament: filamentOf(parts, body.name), down: downs[body.name], grams };
              }),
            )
            .catch(() => []),
          hardware: await supervisor
            .hardware()
            // A placeholder is one body; how many of it the build needs is in the parts list.
            .then((rows) => rows.map((row) => (row.placeholder ? { ...row, count: parts[row.name]?.quantity ?? 1 } : row)))
            .catch((error: unknown) => {
              log(`no bought parts in the sharing package: ${(error as Error).message}`);
              return [];
            }),
          parameters: parameters.map((parameter) => ({ name: parameter.name, value: parameter.value, unit: parameter.unit, comment: withoutAssumed(withoutFitMark(withoutGroup(parameter.comment).replace(/\s*\[[^\]]*\.\.[^\]]*\]\s*/, ' '))) || null })),
          use: chats?.partUse() ?? '',
          material: print.material.name,
          layer: print.printer.layer,
          nozzle: print.printer.nozzle,
          // A check of an older revision says nothing about the design that is shared.
          check: printCheck && printCheck.revision === supervisor.currentRevision()?.revision ? { status: printCheck.status, overhang: printCheck.findings.some((finding) => finding.kind === 'overhang') } : null,
          // The pockets as the check of this revision saw them lie; without that check the list is left out.
          inserts: printCheck && printCheck.revision === supervisor.currentRevision()?.revision ? printCheck.inserts : undefined,
          files: { model, step, pictures, lists },
        };
        writeFileSync(join(folder, german ? 'Beschreibung.md' : 'description.md'), shareDescription(facts), 'utf8');
        writeFileSync(join(folder, lists[0]), partsListMarkdown(facts), 'utf8');
        writeFileSync(join(folder, lists[1]), partsListCsv(facts), 'utf8');
        // An order that names a body the design no longer has is left out whole: the page then asks for it.
        const order = readAssembly(dirname(design), log);
        const known = new Set(supervisor.bodyNames());
        const fits = order && playbackOrder(order).every((step) => step.bodies.every((body) => known.has(body)));
        writeFileSync(join(folder, german ? 'Modellseite.md' : 'model page.md'), modelPage(facts, fits ? order : null), 'utf8');
      } catch (error) {
        rmSync(folder, { recursive: true, force: true });
        log(`no sharing package: ${(error as Error).message}`);
        throw error;
      }
      log('saved a sharing package');
      // Explorer opens on the folder, except in tests, which run without disturbing the screen.
      if (!testRun) void shell.openPath(folder);
      return { folder: basename(folder), ...(shared.length > 0 ? { unverified: shared } : {}) };
    });
    bridge.handle(invokeChannels.designProbeDimension, ({ target, current, value }) => {
      assistantIdle();
      return supervisor.probeDimension(target, current, value);
    });
    bridge.handle(invokeChannels.designApplyDimension, async ({ parameter, value, factor, label }) => {
      assistantIdle();
      await steps.recordUser(describeUserAction({ kind: 'dimension', parameter: label ?? parameter, value: value * factor }), () => supervisor.applyDimension(parameter, value, factor));
      log('changed a dimension directly');
      return undefined;
    });
    bridge.handle(invokeChannels.designConfirmParameter, async ({ parameter, label }) => {
      assistantIdle();
      await steps.recordUser(describeUserAction({ kind: 'confirmSize', parameter: label ?? parameter }), () => supervisor.confirmParameter(parameter));
      log('the user confirmed an assumed size');
      return undefined;
    });
    bridge.handle(invokeChannels.designPreviewAction, async (action) => {
      assistantIdle();
      const result = await supervisor.previewAction(action);
      // The user sees only the kind of refusal; SolidCraft's own words go to the log.
      if (!result.ok) log(`preview of ${action.action} refused: ${result.error}`);
      return result;
    });
    // A paper template 1:1 (2026-12-12): into the project's exports, then opened in the system's PDF viewer to print.
    bridge.handle(invokeChannels.designPaperTemplate, async ({ body, others, normal }) => {
      assistantIdle();
      const project = supervisor.projectFile();
      const folder = project ? join(dirname(project), 'exports') : projects;
      mkdirSync(folder, { recursive: true });
      const target = join(folder, `${safeDesignFileName(body)} ${german ? 'Papierprobe' : 'paper template'}.pdf`);
      await supervisor.paperTemplate(body, others, normal, german, target);
      log(`made a paper template of ${body}`);
      const failed = await shell.openPath(target);
      if (failed) log(`the paper template did not open: ${failed}`);
      return { file: basename(target) };
    });
    // A fit test (2026-12-30): the picked places cut out of their bodies, into the project's exports, then opened in the slicer.
    bridge.handle(invokeChannels.designFitTest, async ({ pieces }) => {
      assistantIdle();
      // The lay on the bed decides how a fit prints: the print faces as the design holds them now, as for the slicer.
      await supervisor.saveNow();
      await readSavedFaces().catch((error: unknown) => {
        log(`print faces not read from the saved design before the fit test: ${(error as Error).message}`);
      });
      const project = supervisor.projectFile();
      const folder = project ? join(dirname(project), 'exports') : projects;
      mkdirSync(folder, { recursive: true });
      const target = join(folder, `${safeDesignFileName(supervisor.currentRevision()?.designName ?? '')} ${german ? 'Passprobe' : 'fit test'}.3mf`);
      const slanted = await supervisor.fitTest(pieces, printFacesNow(), target);
      if (slanted !== null) {
        log(`no fit test: the print face of ${slanted} is slanted`);
        return { slanted };
      }
      log(`made a fit test of ${String(pieces.length)} bodies`);
      // The file is there either way; a slicer that does not start only leaves it to the user.
      const slicer = testRun
        ? null
        : await supervisor
            .slicers()
            .then(([first]) => (first ? supervisor.openInSlicer(first.id, target) : null))
            .catch((error: unknown) => {
              log(`the fit test did not open in a slicer: ${(error as Error).message}`);
              return null;
            });
      return { file: basename(target), slicer };
    });
    // An assembly sheet of the exploded parts with a parts list (2026-12-12): into the exports, then opened to print.
    bridge.handle(invokeChannels.designAssemblySheet, async ({ moves }) => {
      assistantIdle();
      const project = supervisor.projectFile();
      const folder = project ? join(dirname(project), 'exports') : projects;
      mkdirSync(folder, { recursive: true });
      const target = join(folder, `${safeDesignFileName(supervisor.currentRevision()?.designName ?? '')} ${german ? 'Montageblatt' : 'assembly sheet'}.pdf`);
      // What goes into pockets and when, as the check of this revision saw them lie.
      const { printer } = printProfiles.part();
      const inserts = insertLines(insertSteps(printCheck && printCheck.revision === supervisor.currentRevision()?.revision ? (printCheck.inserts ?? []) : [], printer), printer, german ? 'de' : 'en');
      await supervisor.assemblySheet(moves, german, target, inserts ? [`${inserts.heading}:`, ...inserts.lines] : []);
      log(`made an assembly sheet of ${String(moves.length)} parts`);
      const failed = await shell.openPath(target);
      if (failed) log(`the assembly sheet did not open: ${failed}`);
      return { file: basename(target) };
    });
    bridge.handle(invokeChannels.designApplyAction, async (action) => {
      assistantIdle();
      const phrase =
        action.action === 'move' || action.action === 'layFlat' || action.action === 'alignFace' || action.action === 'combineJoin' || action.action === 'combineCut' || action.action === 'combineIntersect' || action.action === 'combineSplit' || action.action === 'openings'
          ? (describeCommands([commandOf(action)])[0] ?? describeUserAction({ kind: 'mirror' }))
          : action.action === 'mirror' || action.action === 'mirrorCopy'
          ? describeUserAction({ kind: 'mirror' })
          : action.action === 'patternLinear' || action.action === 'patternCircular' || action.action === 'repeat'
            ? describeUserAction({ kind: 'pattern', count: action.count })
            : describeUserAction({
              kind: 'action',
              action: action.action,
              size: action.size,
              count: action.points.length,
              depth: action.action === 'hole' ? action.depth : undefined,
            });
      await steps.recordUser(phrase, () => supervisor.applyAction(action));
      const placed = action.action === 'alignFace' ? action.tool : action.action === 'move' || action.action === 'layFlat' ? action.body : null;
      const open = supervisor.currentRevision()?.documentId;
      if (placed && open) standing.placedByUser(open, placed);
      log(`applied ${action.action} directly`);
      return undefined;
    });
    bridge.handle(invokeChannels.designMeasure, ({ items }) => supervisor.measure(items));
    bridge.handle(invokeChannels.designWallAt, ({ body, point }) => supervisor.wallAt(body, point));
    bridge.handle(invokeChannels.designClearance, async ({ bodies, gap }) => {
      const measured = await supervisor.clearance(bodies, gap);
      // With the measures go the loads PartBuddy wrote down as it built, for the check of loads across the layers.
      const { entries } = keeper.now();
      const loads = layerLoadsOf(entries, bodies);
      // And the pockets for bought parts, for the list of what to put in and when.
      const inserts = insertPocketsOf(entries, bodies);
      return { ...measured, ...(loads.length > 0 ? { loads } : {}), ...(inserts.length > 0 ? { inserts } : {}) };
    });
    bridge.handle(invokeChannels.designSweepJoints, ({ sweeps }) => supervisor.sweepJoints(sweeps));
    bridge.handle(invokeChannels.designDriveJoint, async ({ joint, index, value, unit, name }) => {
      assistantIdle();
      await steps.recordUser(describeUserAction({ kind: 'jointMove', name, value, unit }), () => supervisor.driveJoint(joint, index, value));
      log('moved a joint directly');
      return undefined;
    });
    bridge.handle(invokeChannels.designTimeline, async (command) => {
      assistantIdle();
      // A new name is no step of the work log, as a body's is not.
      if (command.action === 'rename') {
        await supervisor.timeline(command);
        log('renamed a step');
        return undefined;
      }
      const phrase =
        command.action === 'rollTo'
          ? describeUserAction({ kind: 'rollTo', position: command.position })
          : command.action === 'suppress'
            ? describeUserAction({ kind: 'suppress', suppressed: command.suppressed })
            : command.action === 'delete'
              ? describeUserAction({ kind: 'deleteFeature' })
              : describeUserAction({ kind: 'removeBody', body: command.body });
      await steps.recordUser(phrase, () => supervisor.timeline(command));
      return undefined;
    });
    bridge.handle(invokeChannels.designGoToStep, async ({ step }) => {
      assistantIdle();
      await steps.goTo(step);
      standing.drop();
      log('went back to a step of the work log');
      return undefined;
    });
    bridge.handle(invokeChannels.designDimensions, ({ features }) => supervisor.dimensionMarks(features));
    bridge.handle(invokeChannels.designDependents, ({ feature }) => supervisor.dependents(feature));
    bridge.handle(invokeChannels.designParameters, () => supervisor.parameters());
    const chatArchive = new ChatArchive({ designFile: () => supervisor.designPath(), conversationId: () => agent.keptConversation(), log });
    chats = chatArchive;
    bridge.handle(invokeChannels.chatLoad, () => {
      const chat = chatArchive.load();
      questions.restore(chat?.items ?? []);
      // Claude Code goes on with the chat's own conversation: the summary for a fresh one is not needed then.
      if (agent.resumeKept(chat?.claude ?? null)) chatArchive.takeDigest();
      return chat;
    });
    // "New conversation" and the history (A15a): the Claude Code conversation ends (it is kept with the chat put away),
    // the notes go again with the next message.
    const endConversation = async () => {
      chatArchive.flush();
      await agent.newConversation();
      questions.clear();
      review.clear();
      profileNote.forget();
      checkNote.forget();
    };
    bridge.handle(invokeChannels.chatNew, async () => {
      await endConversation();
      return chatArchive.startNew();
    });
    bridge.handle(invokeChannels.chatEarlier, () => chatArchive.earlier());
    bridge.handle(invokeChannels.chatReopen, async ({ id }) => {
      await endConversation();
      const chat = chatArchive.reopen(id);
      questions.restore(chat?.items ?? []);
      if (agent.resumeKept(chat?.claude ?? null)) chatArchive.takeDigest();
      return chat;
    });

    // Projects (B2): switching saves the design, the conversation and the print settings first;
    // the next project starts a new conversation with the assistant.
    const switchProject = async (prepare: (current: string | null) => Promise<string | null>) => {
      printProfiles.flush();
      await endConversation();
      await supervisor.switchProject(prepare);
    };
    const openProject = () => {
      const file = supervisor.projectFile();
      return file && projectStore.holds(file) ? file : null;
    };
    /** A start page project by its folder (P1), or the open one; `open` tells whether it is open now. */
    const targetOf = (folder: string | undefined): { design: string | null; open: boolean } => {
      const current = openProject();
      if (folder === undefined) return { design: current, open: true };
      const design = projectStore.designOfFolder(folder);
      if (!design) throw new Error('not a project in the project folder');
      return { design, open: current !== null && resolve(current) === resolve(design) };
    };
    bridge.handle(invokeChannels.projectInfo, () => {
      const file = openProject();
      return file ? { name: basename(file, '.sc'), folder: dirname(file) } : null;
    });
    bridge.handle(invokeChannels.projectNew, async () => {
      await switchProject(() => Promise.resolve(null));
      log('started a new project');
      return undefined;
    });
    bridge.handle(invokeChannels.projectOpen, async () => {
      const options: Electron.OpenDialogOptions = {
        title: german ? 'Projekt öffnen' : 'Open project',
        defaultPath: projects,
        properties: ['openFile'],
        filters: [{ name: 'SolidCraft', extensions: ['sc'] }],
      };
      const picked = mainWindow ? await dialog.showOpenDialog(mainWindow, options) : await dialog.showOpenDialog(options);
      const [file] = picked.filePaths;
      if (picked.canceled || !file) return { opened: false, imported: false };
      filePicked();
      if (!file.toLowerCase().endsWith('.sc') || !existsSync(file) || !statSync(file).isFile()) throw new Error('not a SolidCraft design');
      // A design from elsewhere is copied into a project of its own; the original stays untouched.
      const imported = !projectStore.holds(file);
      await switchProject(() => Promise.resolve(imported ? projectStore.importDesign(file) : file));
      log(imported ? 'copied a design into a new project and opened it' : 'opened a project');
      return { opened: true, imported };
    });
    bridge.handle(invokeChannels.projectRename, async ({ name, folder }) => {
      const target = targetOf(folder);
      const file = target.design;
      if (!file) return { ok: false, reason: 'noProject' };
      const usable = projectStore.usableName(name, file);
      if (!usable.ok) return { ok: false, reason: usable.reason };
      if (usable.name === basename(file, '.sc')) return { ok: true };
      if (!target.open) {
        await projectStore.rename(file, usable.name);
        log('renamed a project of the start page');
        return { ok: true };
      }
      await switchProject((current) => (current ? projectStore.rename(current, usable.name) : Promise.resolve(null)));
      log('renamed the project');
      return { ok: true };
    });
    bridge.handle(invokeChannels.projectDuplicate, async ({ folder }) => {
      const target = targetOf(folder);
      if (!target.design) throw new Error('the design has no project yet');
      if (folder !== undefined) {
        // From the start page a project is only copied; the open one stays open.
        projectStore.duplicate(target.design, german ? 'Kopie' : 'copy');
        log('duplicated a project of the start page');
        return undefined;
      }
      await switchProject((current) => Promise.resolve(current ? projectStore.duplicate(current, german ? 'Kopie' : 'copy') : null));
      log('duplicated the project');
      return undefined;
    });
    bridge.handle(invokeChannels.projectReveal, ({ folder }) => {
      const file = targetOf(folder).design;
      if (testRun) return undefined;
      if (file) shell.showItemInFolder(file);
      else void shell.openPath(projects);
      return undefined;
    });
    bridge.handle(invokeChannels.projectTrash, async ({ folder }) => {
      const target = targetOf(folder);
      if (!target.design) throw new Error('the design has no project yet');
      if (!target.open) {
        await projectTrash.put(target.design);
        log('moved a project of the start page to the recycle bin');
        return undefined;
      }
      await switchProject(async (current) => {
        // Only a project folder inside the project folder goes to the recycle bin.
        if (current && projectStore.holds(current)) await projectTrash.put(current);
        return null;
      });
      log('moved the project to the recycle bin');
      return undefined;
    });
    // The project as one file (P3); the open project is saved first, so the package holds its newest state.
    bridge.handle(invokeChannels.projectExportPackage, async ({ folder }) => {
      const target = targetOf(folder);
      if (!target.design) throw new Error('the design has no project yet');
      const name = basename(target.design, '.sc');
      const options: Electron.SaveDialogOptions = {
        title: german ? 'Projekt exportieren' : 'Export project',
        defaultPath: join(app.getPath('documents'), `${name}.${PACKAGE_EXTENSION}`),
        filters: [{ name: german ? 'PartBuddy-Projekt' : 'PartBuddy project', extensions: [PACKAGE_EXTENSION] }],
      };
      const picked = mainWindow ? await dialog.showSaveDialog(mainWindow, options) : await dialog.showSaveDialog(options);
      if (picked.canceled || !picked.filePath) return { saved: false };
      filePicked();
      if (target.open) {
        chatArchive.flush();
        printProfiles.flush();
        await supervisor.saveNow();
      }
      await exportPackage(target.design, picked.filePath, app.getVersion());
      log('exported a project package');
      return { saved: true };
    });
    bridge.handle(invokeChannels.projectSetMeta, ({ folder, favorite, tags }) => {
      const design = projectStore.designOfFolder(folder);
      if (!design) throw new Error('not a project in the project folder');
      writeMeta(dirname(design), { ...(favorite === undefined ? {} : { favorite }), ...(tags === undefined ? {} : { tags }) });
      return undefined;
    });
    bridge.handle(invokeChannels.projectParts, () => {
      const file = openProject();
      return file ? readParts(dirname(file)) : { parts: {}, bodies: [] };
    });
    bridge.handle(invokeChannels.projectSetPart, ({ body, note, bodies }) => {
      const file = openProject();
      if (!file) throw new Error('the design has no project yet');
      return writePart(dirname(file), body, note, bodies);
    });
    bridge.handle(invokeChannels.projectViews, () => {
      const file = openProject();
      return file ? readViews(dirname(file)) : [];
    });
    bridge.handle(invokeChannels.projectSetViews, (views) => {
      const file = openProject();
      // A design outside a project keeps its views while it is open: there is no folder to write them to.
      return file ? writeViews(dirname(file), views) : views;
    });
    bridge.handle(invokeChannels.projectTrashList, () => projectTrash.list());
    bridge.handle(invokeChannels.projectTrashRestore, async ({ id }) => {
      await projectTrash.restore(id);
      log('restored a project from the recycle bin');
      return undefined;
    });
    bridge.handle(invokeChannels.projectTrashEmpty, async () => {
      log(`handed ${String(await projectTrash.empty())} deleted projects to the Windows recycle bin`);
      return undefined;
    });
    // The start page (B3): the projects with preview and light, opening one, importing a design.
    bridge.handle(invokeChannels.projectList, () => projectStore.list());
    bridge.handle(invokeChannels.projectOpenFolder, async ({ folder }) => {
      const design = projectStore.designOfFolder(folder);
      if (!design) throw new Error('not a project in the project folder');
      if (supervisor.projectFile() === design) return { opened: true, imported: false };
      await switchProject(() => Promise.resolve(design));
      log('opened a project from the start page');
      return { opened: true, imported: false };
    });
    // Import (B4): the open dialog offers every kind PartBuddy reads, or only files to insert.
    const pickImport = async (insert: boolean): Promise<string | null> => {
      const kinds: ImportKind[] = insert ? ['step', 'mesh', 'board', 'scan'] : ['package', 'design', 'step', 'mesh', 'board', 'scan'];
      const names: Record<ImportKind, string> = {
        package: german ? 'PartBuddy-Projekt' : 'PartBuddy project',
        design: 'SolidCraft',
        step: 'STEP, IGES',
        mesh: 'STL, 3MF, OBJ',
        board: german ? 'Platine (KiCad, Gerber-Zip)' : 'Circuit board (KiCad, Gerber zip)',
        scan: german ? '3D-Scan (PLY)' : '3D scan (PLY)',
      };
      const options: Electron.OpenDialogOptions = {
        title: insert ? (german ? 'Datei einfügen' : 'Insert file') : german ? 'Importieren' : 'Import',
        defaultPath: app.getPath('documents'),
        properties: ['openFile'],
        filters: [
          { name: german ? 'Alle unterstützten Dateien' : 'All supported files', extensions: kinds.flatMap((kind) => [...IMPORT_EXTENSIONS[kind]]) },
          ...kinds.map((kind) => ({ name: names[kind], extensions: [...IMPORT_EXTENSIONS[kind]] })),
        ],
      };
      const picked = mainWindow ? await dialog.showOpenDialog(mainWindow, options) : await dialog.showOpenDialog(options);
      const [file] = picked.filePaths;
      if (picked.canceled || !file) return null;
      filePicked();
      return file;
    };
    // Several files come in one after the other. An answer the user gives for all of them holds for those named with the question.
    const answered = new Map<string, { response: number; files: Set<string> }>();
    const askOnce = async (question: string, file: string, others: readonly string[], options: Electron.MessageBoxOptions): Promise<number> => {
      const before = answered.get(question);
      if (before?.files.delete(file)) return before.response;
      const all: Electron.MessageBoxOptions = others.length > 0 ? { ...options, checkboxLabel: german ? 'Gilt für alle übrigen Dateien' : 'The same for all other files' } : options;
      const { response, checkboxChecked } = mainWindow ? await dialog.showMessageBox(mainWindow, all) : await dialog.showMessageBox(all);
      if (others.length > 0 && checkboxChecked) answered.set(question, { response, files: new Set(others) });
      return response;
    };
    // An STL or OBJ states no unit and SolidCraft reads millimetres: one of an unlikely size is asked about (audit D44).
    const askUnit = async (file: string, size: [number, number, number] | null, others: readonly string[], scan?: string): Promise<MeshUnit | null> => {
      let bed: [number, number, number] = [256, 256, 256];
      try {
        bed = printProfiles.part().printer.bed;
      } catch (error) {
        log(`unit of an import checked against a 256 mm bed: ${(error as Error).message}`);
      }
      if (!size || !asksForUnit(file, size, scan ? SCAN_REACH : bed)) return null;
      const shown = size.map((value) => new Intl.NumberFormat(german ? 'de' : 'en', { maximumFractionDigits: 3 }).format(value)).join(' × ');
      const options: Electron.MessageBoxOptions = {
        type: 'question',
        title: german ? 'Einheit der Datei' : 'Unit of the file',
        message: german ? `„${basename(file)}“ ist in Millimetern gelesen ${shown} mm groß.` : `Read in millimetres, "${basename(file)}" is ${shown} mm.`,
        detail: scan
          ? german
            ? 'Scan-Dateien sagen nicht, in welcher Einheit sie sind, und diese Größe ist für einen Scan ungewöhnlich. In welcher Einheit sind die Maße?'
            : 'Scan files do not say which unit they are in, and this size is unusual for a scan. Which unit are its sizes in?'
          : german
          ? 'STL- und OBJ-Dateien sagen nicht, in welcher Einheit sie gezeichnet sind, und diese Größe wirkt für ein Druckteil zu klein oder zu groß. In welcher Einheit sind die Maße?'
          : 'STL and OBJ files do not say which unit they were drawn in, and this size looks too small or too large for a printed part. Which unit are its sizes in?',
        buttons: german ? ['Millimeter (so lassen)', 'Zoll', 'Zentimeter', 'Meter'] : ['Millimetres (keep)', 'Inches', 'Centimetres', 'Metres'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      };
      const unit = MESH_UNITS[await askOnce(scan === undefined ? 'unit' : 'scan-unit', scan ?? file, others, options)] ?? 'mm';
      log(`an imported mesh measured ${shown} mm; the user said it is in ${unit}`);
      return unit === 'mm' ? null : unit;
    };
    // A large STL or OBJ may be a part or a 3D scan, and only the user knows which.
    const isScan = async (file: string, kind: ImportKind, others: readonly string[]): Promise<boolean> => {
      if (kind !== 'mesh' || !maybeScan(file)) return kind === 'scan';
      const options: Electron.MessageBoxOptions = {
        type: 'question',
        title: german ? 'Bauteil oder Scan?' : 'Part or scan?',
        message: german ? `Ist „${basename(file)}“ ein 3D-Scan?` : `Is "${basename(file)}" a 3D scan?`,
        detail: german
          ? 'Ein Bauteil wird gedruckt und bearbeitet. Ein Scan ist eine Vorlage: Du misst daran und baust passende Teile dazu, gedruckt wird er nicht.'
          : 'A part is printed and edited. A scan is a template: you measure it and build parts that fit it, and it is not printed.',
        buttons: german ? ['Bauteil', '3D-Scan'] : ['Part', '3D scan'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      };
      return (await askOnce('scan', file, others, options)) === 1;
    };
    // The scans of the open project: files beside the design, shown and measured by the view, unknown to SolidCraft.
    const scanFolder = (): string => {
      const folder = assemblyFolder();
      if (!folder) throw new Error('no project is open, so there are no scans');
      return folder;
    };
    /** Where each scan the view was told of lies: an edit still being written when another project is opened belongs to the one before. */
    const scanHomes = new Map<string, string>();
    const listScans = () => {
      const folder = assemblyFolder();
      const scans = folder ? readScans(folder) : [];
      for (const { id } of scans) if (folder) scanHomes.set(id, folder);
      return scans;
    };
    const scansChanged = () => {
      bridge.emit(mainWindow?.webContents ?? null, eventChannels.scansChanged, listScans());
    };
    const loadScan = async (file: string) => {
      if (!assemblyFolder()) await supervisor.keepAsProject(importName(file));
      const { name } = await addScan(scanFolder(), file);
      steps.mention(`loaded the 3D scan "${name}" into the project; partbuddy_scan reads it`);
      log('loaded a scan into the project');
      scansChanged();
    };
    bridge.handle(invokeChannels.scanList, () => {
      // Asked for once the view listens to the scan questions (useScans.ts).
      scanDesk.viewReady();
      return listScans();
    });
    bridge.handle(invokeChannels.scanLoad, async ({ path }) => {
      let files = path ? [path] : [];
      if (!path) {
        const options: Electron.OpenDialogOptions = {
          title: german ? 'Scans oder Modelle als Vorlage laden' : 'Load scans or models as templates',
          defaultPath: app.getPath('documents'),
          properties: ['openFile', 'multiSelections'],
          filters: [{ name: german ? '3D-Scan oder Modell (PLY, STL, OBJ, 3MF)' : '3D scan or model (PLY, STL, OBJ, 3MF)', extensions: [...SCAN_EXTENSIONS] }],
        };
        const picked = mainWindow ? await dialog.showOpenDialog(mainWindow, options) : await dialog.showOpenDialog(options);
        if (picked.canceled || picked.filePaths.length === 0) return { loaded: false, refused: [] };
        files = picked.filePaths;
      }
      const refused: { name: string; why: string }[] = [];
      for (const file of files) {
        try {
          if (!['scan', 'mesh'].includes(checkImportFile(file))) throw new Error('not a scan: PartBuddy reads PLY, STL, OBJ and 3MF');
          await loadScan(file);
        } catch (error) {
          if (files.length === 1) throw error;
          // The others are still loaded.
          refused.push({ name: basename(file).slice(0, 255), why: (error as Error).message.slice(0, 500) });
        }
      }
      return { loaded: refused.length < files.length, refused: refused.slice(0, 100) };
    });
    bridge.handle(invokeChannels.scanRead, ({ id }) => readScanFile(scanFolder(), id));
    // One question after the other: the answer to the first may hold for all scans loaded with it.
    let settled = Promise.resolve();
    bridge.handle(invokeChannels.scanSettleUnit, async ({ id, size, part }) => {
      const folder = scanFolder();
      const settle = settled.then(async () => {
        const scan = findScan(folder, id);
        // The question stays open for as long as the user takes: the folder is the one it was asked for.
        if (scan.unit === null) changeScan(folder, id, { unit: (await askUnit(`${scan.name}.${scan.format}`, size, readScans(folder).flatMap((other) => (other.unit === null && other.id !== id ? [other.id] : [])), id)) ?? 'mm', ...(part === undefined ? {} : { part }) });
      });
      settled = settle.catch(() => undefined);
      await settle;
      return findScan(folder, id);
    });
    bridge.handle(invokeChannels.scanRename, ({ id, name, as }) => {
      renameScan(scanHome(id), id, name, as);
      scansChanged();
      return undefined;
    });
    const scanHome = (id: string): string => {
      const here = assemblyFolder();
      return (here && readScans(here).some((scan) => scan.id === id) ? here : scanHomes.get(id)) ?? scanFolder();
    };
    bridge.handle(invokeChannels.scanShow, ({ id, shown }) => {
      changeScan(scanHome(id), id, { hidden: !shown });
      return undefined;
    });
    bridge.handle(invokeChannels.scanKeep, async ({ id, ply }) => {
      await keepEdited(scanHome(id), id, ply);
      log(ply ? 'kept a cleaned or turned scan' : 'a scan is back as it was scanned');
      scansChanged();
      return undefined;
    });
    bridge.handle(invokeChannels.scanSave, async ({ id, format, bytes }) => {
      const { name } = findScan(scanFolder(), id);
      const project = supervisor.projectFile();
      const folder = project ? join(dirname(project), 'exports') : projects;
      mkdirSync(folder, { recursive: true });
      const options = { title: german ? 'Scan ausgeben' : 'Save a copy of the scan', defaultPath: join(folder, `${safeDesignFileName(name)}.${format}`), filters: [{ name: format.toUpperCase(), extensions: [format] }] };
      const choice = mainWindow ? await dialog.showSaveDialog(mainWindow, options) : await dialog.showSaveDialog(options);
      if (choice.canceled || !choice.filePath) return null;
      await writeFile(choice.filePath, bytes);
      log(`saved a scan as ${format}, ${String(bytes.length)} bytes`);
      return { file: basename(choice.filePath) };
    });
    bridge.handle(invokeChannels.scanControl, ({ id, control }) => {
      changeScan(scanFolder(), id, { control });
      scansChanged();
      return undefined;
    });
    bridge.handle(invokeChannels.scanFollow, ({ id, follows }) => {
      changeScan(scanFolder(), id, { follows: follows ?? undefined });
      scansChanged();
      return undefined;
    });
    bridge.handle(invokeChannels.scanMoves, () => supervisor.bodyMoves());
    const keepScanSketch = async (request: ScanSketchRequest) => {
      const name = sectionName(request, german);
      const kept: { made: { sketch: string; body: string | null; profiles: number } } = { made: { sketch: name, body: null, profiles: 0 } };
      await steps.recordUser(describeUserAction({ kind: 'scanSketch', name }), async () => {
        kept.made = await supervisor.addScanSketch(request, name, german ? 'Nachbau' : 'Rebuild');
      }, true);
      return kept.made;
    };
    bridge.handle(invokeChannels.scanPocket, async ({ body, stl }) => {
      assistantIdle();
      try {
        const cut: { revision: number | null } = { revision: null };
        await steps.recordUser(describeUserAction({ kind: 'scanPocket', body }), async () => {
          cut.revision = await supervisor.cutPocket(body, stl, german ? 'Scan-Hülle' : 'Scan hull');
        }, true);
        log(`cut a pocket for a scan${cut.revision === null ? ': not in time' : ''}`);
        return cut.revision !== null ? { ok: true, revision: cut.revision } : { ok: false, reason: 'timeout', detail: '' };
      } catch (error) {
        const detail = (error as Error).message.slice(0, 500);
        log(`the pocket for a scan was refused: ${detail}`);
        return { ok: false, reason: 'refused', detail };
      }
    });
    bridge.handle(invokeChannels.scanSketch, async (request) => {
      assistantIdle();
      try {
        const kept = await keepScanSketch(request);
        log(`kept a cut through a scan as a sketch of ${String(kept.profiles)} profile(s)${kept.body === null ? '' : ' and a body'}`);
        return { ok: true, ...kept };
      } catch (error) {
        const detail = (error as Error).message.slice(0, 500);
        log(`the cut through a scan was refused: ${detail}`);
        return { ok: false, detail };
      }
    });
    bridge.handle(invokeChannels.scanInsert, async (request) => {
      assistantIdle();
      const name = german ? 'Einlage' : 'Insert';
      try {
        let made = { body: name, revision: 0 };
        await steps.recordUser(describeUserAction({ kind: 'scanInsert', name }), async () => {
          made = await supervisor.addScanInsert(request, name, german ? { block: 'Einlage Block', pocket: 'Einlage Umriss', grip: 'Einlage Griffmulde' } : { block: 'Insert block', pocket: 'Insert outline', grip: 'Insert finger trough' });
        }, true);
        log(`built a drawer insert for ${String(request.pockets.length)} scan(s)`);
        return { ok: true, ...made };
      } catch (error) {
        const detail = (error as Error).message.slice(0, 500);
        log(`the drawer insert was refused: ${detail}`);
        return { ok: false, detail };
      }
    });
    bridge.handle(invokeChannels.scanFreeform, async (request) => {
      assistantIdle();
      try {
        const name = german ? 'Freiform' : 'Free form';
        const built: { made: { body: string; revision: number } | null } = { made: null };
        await steps.recordUser(describeUserAction({ kind: 'scanFreeform', name }), async () => {
          built.made = await supervisor.addScanFreeform(request, name);
        }, true);
        log(`lofted a free form of a scan through ${String(request.rings.length)} rings${built.made === null ? ': not in time' : ''}`);
        return built.made ? { ok: true, ...built.made } : { ok: false, reason: 'timeout', detail: '' };
      } catch (error) {
        const detail = (error as Error).message.slice(0, 500);
        log(`the free form of a scan was refused: ${detail}`);
        return { ok: false, reason: 'refused', detail };
      }
    });
    bridge.handle(invokeChannels.scanPiece, async ({ stl }) => {
      assistantIdle();
      const name = german ? 'Klebestück' : 'Glue-on piece';
      const folder = mkdtempSync(join(tmpdir(), 'partbuddy-piece-'));
      try {
        const file = join(folder, `${name}.stl`);
        writeFileSync(file, stl);
        let bodies: string[] = [];
        await steps.recordUser(describeUserAction({ kind: 'scanPiece', name }), async () => {
          ({ bodies } = await supervisor.insertFile(file, 'mesh'));
        }, true);
        log('took the missing piece of a scan into the design');
        return { ok: true, body: bodies[0] ?? name };
      } catch (error) {
        const detail = (error as Error).message.slice(0, 500);
        log(`the missing piece of a scan was refused: ${detail}`);
        return { ok: false, detail };
      } finally {
        rmSync(folder, { recursive: true, force: true });
      }
    });
    bridge.handle(invokeChannels.scanRemove, async ({ id }) => {
      await removeScan(scanFolder(), id, (file) => shell.trashItem(file));
      log('took a scan out of the project');
      scansChanged();
      return undefined;
    });
    bridge.handle(invokeChannels.projectImport, async ({ path, others = [] }) => {
      const file = path ?? (await pickImport(false));
      if (!file) return { opened: false, imported: false };
      const kind = checkImportFile(file);
      // Always a copy, also of a design inside the project folder: importing never moves the original.
      let target: string;
      let size: [number, number, number] | null = null;
      let warnings: string[] = [];
      const scan = await isScan(file, kind, others);
      if (kind === 'design') target = projectStore.importDesign(file);
      else if (kind === 'package') target = await importPackage(file, projectStore);
      else {
        // The new design is made before the switch, so a file SolidCraft cannot read leaves the open project as it is.
        target = projectStore.newDesignFile(importName(file));
        try {
          if (scan || kind === 'scan') {
            await supervisor.designFromSteps([], target);
            await addScan(dirname(target), file);
          } else if (kind === 'board') {
            // A board is bought, not printed: its bodies are placeholders from the start.
            const [inserted] = await supervisor.designFromSteps([insertCommand(kind, file)], target, true);
            writePlaceholders(dirname(target), createdBodies(inserted));
            warnings = warningsOf(inserted);
          } else ({ size, warnings } = await supervisor.designFromFile(file, kind, target));
          const unit = kind === 'mesh' && !scan ? await askUnit(file, size, others) : null;
          if (unit && kind === 'mesh') ({ size, warnings } = await supervisor.designFromFile(file, kind, target, unit));
        } catch (error) {
          rmSync(dirname(target), { recursive: true, force: true });
          throw error;
        }
      }
      await switchProject(() => Promise.resolve(target));
      log(kind === 'design' ? 'imported a design into a new project' : `made a new project from a ${scan ? 'scan' : kind} file`);
      if (scan) return { opened: true, imported: true, scan: true as const };
      return { opened: true, imported: true, ...(kind === 'mesh' ? { mesh: true as const, ...(size ? { size } : {}) } : {}), ...(warnings.length > 0 ? { warnings } : {}) };
    });
    // Tolerance assistant: test pieces for the printer in the settings draft, built beside the open design.
    const testPiecesDesign = async ({ nozzle, layer, holeShrink }: { nozzle: number; layer: number; holeShrink?: number | undefined }) => {
      const steps = testPieceSteps({ nozzle, layer, holeShrink });
      // Named after the steps as well, so pieces changed by an update are built and pictured anew (audit D43).
      const made = createHash('sha256').update(JSON.stringify(steps)).digest('hex').slice(0, 12);
      const folder = join(cacheDirectory(), 'test-pieces');
      const name = `test-pieces-${String(nozzle)}-${String(layer)}`;
      const design = join(folder, `${name}-${made}.sc`);
      if (!existsSync(design)) {
        // The pieces of earlier steps for this printer go: they are not shown again.
        for (const old of existsSync(folder) ? readdirSync(folder) : []) {
          if (old.startsWith(name) && /^(-[0-9a-f]{12})?(-clear)?\.(sc|png)$/.test(old.slice(name.length)) && !old.startsWith(`${name}-${made}.`) && !old.startsWith(`${name}-${made}-`)) rmSync(join(folder, old), { force: true });
        }
        await supervisor.designFromSteps(steps, design);
      }
      return design;
    };
    bridge.handle(invokeChannels.printTestPiecesPicture, async (printer) => {
      try {
        const design = await testPiecesDesign(printer);
        // Without a background, so the pieces stand on the dialog's surface in the dark theme too (A17); a new name, so a
        // picture cached with SolidCraft's light background is not shown again.
        const picture = design.replace(/\.sc$/, '-clear.png');
        if (!existsSync(picture)) await supervisor.snapshot(design, 'iso', picture, true);
        // Cut to the pieces with a little room (re-review A17): the iso view leaves most of the picture empty. One drawn
        // with SolidCraft's background (before 0.48) has nothing see-through and stays whole.
        const image = nativeImage.createFromPath(picture);
        const { width, height } = image.getSize();
        const frame = pictureFrame(image.toBitmap(), width, height);
        if (!frame) log('the picture of the test pieces is empty');
        return { picture: (frame ? image.crop(frame) : image).toDataURL() };
      } catch (error) {
        log(`no picture of the test pieces: ${(error as Error).message}`);
        return { picture: null };
      }
    });
    bridge.handle(invokeChannels.printTestPiecesExport, async ({ nozzle, layer, holeShrink, slicer }) => {
      const steps = testPieceSteps({ nozzle, layer, holeShrink });
      const name = german ? 'Prüfkörper' : 'Test pieces';
      if (slicer) {
        const file = join(cacheDirectory(), 'test-pieces', `${name}.3mf`);
        await supervisor.designFromSteps(steps, file);
        const opened = await supervisor.openInSlicer(slicer, file);
        log(`opened the test pieces in ${opened}`);
        return { file: null, slicer: opened };
      }
      const options = { title: name, defaultPath: join(projects, `${name}.3mf`), filters: [EXPORT_FILTERS['3mf']] };
      const choice = mainWindow ? await dialog.showSaveDialog(mainWindow, options) : await dialog.showSaveDialog(options);
      if (choice.canceled || !choice.filePath) return null;
      filePicked();
      await supervisor.designFromSteps(steps, choice.filePath);
      log('saved the test pieces as 3MF');
      return { file: basename(choice.filePath), slicer: null };
    });
    // Templates (F3): the template's script becomes the design of a new project, then it opens. The build (some 18 s on
    // a slow machine) can be cancelled from the start page until the design is written (HO-060).
    let templateBuild: AbortController | null = null;
    bridge.handle(invokeChannels.projectCancelTemplate, () => {
      if (templateBuild) log('the template build was cancelled');
      templateBuild?.abort();
      return undefined;
    });
    bridge.handle(invokeChannels.projectFromTemplate, async ({ template, name }) => {
      const target = projectStore.newDesignFile(name);
      const build = new AbortController();
      templateBuild = build;
      try {
        await supervisor.designFromSteps(templateSteps(template, german, toolPrinter()), target, false, undefined, build.signal);
      } catch (error) {
        // A killed run may hold the file a moment longer on Windows: removing it retries.
        rmSync(dirname(target), { recursive: true, force: true, maxRetries: 5 });
        if (build.signal.aborted) return { opened: false, imported: false };
        throw error;
      } finally {
        if (templateBuild === build) templateBuild = null;
      }
      const order = templateAssembly(template, german);
      if (order) writeAssembly(dirname(target), order);
      await switchProject(() => Promise.resolve(target));
      // A part the template lays down for printing (the stop on its top) lies so on the plate as well.
      for (const { body, point } of templatePrintFaces(template, german, toolPrinter())) {
        const face = await supervisor.printFaceName(body, point).catch((error: unknown) => {
          log(`print face of ${body} not read: ${(error as Error).message}`);
          return null;
        });
        if (face) keepMechanismFace(body, face, point);
        else log(`the template's print face of ${body} is not kept for the plate view`);
      }
      log(`made a new project from the template ${template}`);
      return { opened: true, imported: false };
    });
    bridge.handle(invokeChannels.designInsert, async ({ path, others = [] }) => {
      assistantIdle();
      const file = path ?? (await pickImport(true));
      if (!file) return { inserted: false, name: null, bodies: [] };
      const kind = checkImportFile(file);
      if (kind === 'design' || kind === 'package') throw new Error('a SolidCraft design or project package opens as a project of its own');
      const name = basename(file).slice(0, 255);
      if ((await isScan(file, kind, others)) || kind === 'scan') {
        await loadScan(file);
        return { inserted: true, name, bodies: [], scan: true as const };
      }
      let bodies: string[] = [];
      let warnings: string[] = [];
      await steps.recordUser(describeUserAction({ kind: 'insertFile', name }), async () => {
        let inserted = await supervisor.insertFile(file, kind);
        const after = await supervisor.history();
        const unit = kind === 'mesh' ? await askUnit(file, inserted.size, others) : null;
        if (unit) {
          // The design keeps the millimetre mesh and not the unit, so the file goes in again in the unit the user named.
          // Only the insert is taken back: while the question was open the assistant or the user may have changed the design.
          assistantIdle();
          const now = await supervisor.history();
          if (!insertIsLast(after, now)) {
            log(`the unit of ${name} was not applied: the design changed while the question was open`);
            throw new Error(`the design changed while PartBuddy asked for the unit, so ${name} stays in millimetres; take it back and insert it again`);
          }
          await supervisor.undo();
          const back = await supervisor.history();
          // One step back, also at SolidCraft's undo depth of 200, where the insert pushed the oldest step out.
          if (back.redo !== 1 || back.undo !== after.undo - 1) throw new Error(`${name} was not taken back as one step, so it was not inserted again in ${unit}`);
          inserted = await supervisor.insertFile(file, kind, unit);
        }
        ({ bodies, warnings } = inserted);
      });
      // A board is bought, not printed: the check, plate and export leave it out, and the case is built round it.
      if (kind === 'board' && bodies.length > 0) setPlaceholders(bodies, true);
      log(`inserted a ${kind} file into the design`);
      return { inserted: true, name, bodies: bodies.slice(0, 500), ...(warnings.length > 0 ? { warnings } : {}) };
    });
    // Function blocks (F1): previewed like actions, built as one step of the work log.
    // The same limits for the nozzle in use as the assistant's blocks; the form says which size and why (refusal.ts).
    // The panel checks first with the printer it shows; this is the same check with the profile as it is now.
    // The form's blocks are built for the printer in use, as the assistant's (bridge layers, a boss's fillet: audit BC-12).
    bridge.handle(invokeChannels.designPreviewBlock, (block) => {
      assistantIdle();
      const printer = toolPrinter();
      const limit = blockLimit(block, printer);
      return limit ? { ok: false as const, error: limitRefusal(limit).slice(0, 300) } : supervisor.previewBlock(block, printer);
    });
    bridge.handle(invokeChannels.designApplyBlock, async (block) => {
      assistantIdle();
      const printer = toolPrinter();
      const limit = blockLimit(block, printer);
      if (limit) throw new Error(limitSaid(limit));
      let built: { rootSharp: true } | null = null;
      await steps.recordUser(blockPhrase(block), async () => {
        built = await supervisor.applyBlock(block, printer, blockFeatureName(block, german));
      });
      log(`built the function block ${block.block}`);
      return built;
    });
    // Moving a placed logo from the selection dock: read, previewed, applied as one step of the work log.
    bridge.handle(invokeChannels.designLogoAt, ({ point }) => supervisor.logoAt(point));
    bridge.handle(invokeChannels.designPreviewLogoMove, (move) => {
      assistantIdle();
      return supervisor.previewLogoMove(move);
    });
    bridge.handle(invokeChannels.designMoveLogo, async (move) => {
      assistantIdle();
      const name = logoTitle(move.logo).slice(0, 40);
      const only = move.by === null && move.centre === null;
      const phrase =
        only && move.depth
          ? { key: 'logoDepth' as const, values: { name, depth: move.depth } }
          : only && move.rotate
            ? { key: 'logoRotated' as const, values: { name, angle: move.rotate } }
            : only && move.width
              ? { key: 'logoResized' as const, values: { name, width: move.width } }
              : { key: 'logoMoved' as const, values: { name } };
      await steps.recordUser(phrase, () => supervisor.moveLogo(move));
      log('moved a logo');
      return undefined;
    });
    // To the slicer (B8): through SolidCraft's slicer detection. Bodies lie on their print faces, which PartBuddy keeps
    // too: with parts printed as one piece PartBuddy writes the file and lays them itself (audit G1).
    bridge.handle(invokeChannels.designSlicers, () => supervisor.slicers());
    bridge.handle(invokeChannels.designSendToSlicer, async ({ slicer, discard }) => {
      assistantIdle();
      // As the export: the faces read from the design as it is now (review of BC-04, K1).
      await supervisor.saveNow();
      await readSavedFaces().catch((error: unknown) => {
        log(`print faces not read from the saved design before the slicer: ${(error as Error).message}`);
      });
      const { name, unverified, lost, filaments, needs, saved } = await supervisor.sendToSlicer(slicer, printFacesNow(), discard);
      log(lost ? `asked before parts or painted surfaces are lost in ${name}` : `opened the design in ${name}`);
      return { name, ...(unverified.length > 0 ? { unverified } : {}), ...(lost ? { lost } : {}), ...(filaments ? { filaments } : {}), ...(needs ? { needs: needs.slice(0, 500), saved } : {}) };
    });
    bridge.handle(invokeChannels.designPrintFaces, () => printFacesNow());
    bridge.handle(invokeChannels.designPlaceholder, ({ body, placeholder }) => {
      assistantIdle();
      setPlaceholders([body], placeholder);
      return undefined;
    });
    bridge.handle(invokeChannels.designPrintFace, async ({ body, point, face }) => {
      assistantIdle();
      await steps.recordUser(describeUserAction({ kind: 'printFace', cleared: point === null }), () => supervisor.setPrintFace(body, point));
      try {
        keepMechanismFace(body, point === null ? null : (face ?? null));
      } catch (error) {
        log(`print face not kept for the plate view: ${(error as Error).message}`);
      }
      log(point ? 'set a print face' : 'cleared a print face');
      return undefined;
    });
    // Standard parts (B7): seated in a hole as counterparts, one step of the work log.
    bridge.handle(invokeChannels.designPartsLibrary, () => supervisor.partsLibrary());
    bridge.handle(invokeChannels.designInsertPart, async (part) => {
      assistantIdle();
      let body: string | null = null;
      const name = `${part.size}${part.length ? `×${String(part.length)}` : ''}`;
      await steps.recordUser(describeUserAction({ kind: 'standardPart', name }), async () => {
        body = await supervisor.insertPart(part);
      });
      log('seated a standard part');
      return { body };
    });
    bridge.handle(invokeChannels.designRepairBody, async ({ body }) => {
      assistantIdle();
      try {
        let closed = false;
        await steps.recordUser(describeUserAction({ kind: 'repairBody', body }), async () => {
          closed = await supervisor.repairBody(body);
        });
        log(`repaired an imported part, closed: ${String(closed)}`);
        return { ok: true, closed };
      } catch (error) {
        const detail = (error as Error).message.replace(/^\S+ failed: /, '').slice(0, 500);
        log(`repair of an imported part refused: ${detail}`);
        return { ok: false, detail };
      }
    });
    bridge.handle(invokeChannels.designRepair, async ({ body }) => {
      assistantIdle();
      try {
        let result: Awaited<ReturnType<typeof supervisor.convertMesh>> = { change: null };
        await steps.recordUser(describeUserAction({ kind: 'convertMesh', body }), async () => {
          result = await supervisor.convertMesh(body);
        });
        log('converted a mesh body to faces');
        return { ok: true, ...(result.change === null ? {} : { change: result.change }), ...(result.closed ? { closed: true as const } : {}), ...(result.reduced ? { reduced: result.reduced } : {}) };
      } catch (error) {
        const detail = (error as Error).message.replace(/^\S+ failed: /, '').slice(0, 500);
        if (/must be closed|could not close the mesh/i.test(detail)) return { ok: false, reason: 'openMesh', detail };
        return { ok: false, reason: 'other', detail };
      }
    });
    bridge.handle(invokeChannels.projectVersions, () => {
      const file = openProject();
      return file ? versions.list(file) : [];
    });
    bridge.handle(invokeChannels.projectSaveVersion, async ({ label }) => {
      if (!openProject()) throw new Error('the design has no project yet');
      if (!(await keepVersion('manual', label, false))) throw new Error('the design could not be saved');
      log('saved a version');
      return undefined;
    });
    bridge.handle(invokeChannels.projectRestoreVersion, async ({ id }) => {
      assistantIdle();
      const design = openProject();
      const file = design ? versions.fileOf(design, id) : null;
      if (!design || !file) throw new Error('not a version of the open project');
      // The state before stays as a version, so a restore can be taken back.
      await keepVersion('restore', german ? 'Vor dem Wiederherstellen' : 'Before restoring', true);
      await switchProject(async (current) => {
        if (current) await whenFree(() => copyFileSync(file, current));
        return current;
      });
      log('restored a version');
      return undefined;
    });
    bridge.handle(invokeChannels.projectNameVersion, ({ id, label }) => {
      const design = openProject();
      if (!design) throw new Error('not a version of the open project');
      versions.name(design, id, label);
      log('named a version');
      return undefined;
    });
    bridge.handle(invokeChannels.projectVersionAsProject, async ({ id }) => {
      const design = openProject();
      const file = design ? versions.fileOf(design, id) : null;
      if (!design || !file) throw new Error('not a version of the open project');
      const label = versions.list(design).find((version) => version.id === id)?.label || (german ? 'Version' : 'version');
      const target = projectStore.fromVersion(design, file, label);
      await switchProject(() => Promise.resolve(target));
      log('opened a version as a new project');
      return undefined;
    });
    bridge.handle(invokeChannels.projectCompareVersion, async ({ id }) => {
      const design = openProject();
      const file = design ? versions.fileOf(design, id) : null;
      if (!design || !file) throw new Error('not a version of the open project');
      const { material, printer } = printProfiles.part();
      return summarizeComparison(await supervisor.compareWith(file), material.density ? { density: material.density, nozzle: printer.nozzle } : undefined);
    });
    bridge.handle(invokeChannels.projectSavePreview, ({ documentId, revision, png, check }) => {
      // Only a picture of the design that is open now goes into its project, never one that
      // arrives after a switch.
      const current = supervisor.currentRevision();
      const file = openProject();
      if (!file || !current || current.documentId !== documentId || revision > current.revision) return undefined;
      if (!projectStore.writePreview(file, Buffer.from(png, 'base64'), check)) log('a preview picture was refused');
      return undefined;
    });
    bridge.handle(invokeChannels.chatSave, ({ items }) => {
      chatArchive.save(items);
      return undefined;
    });
    bridge.handle(invokeChannels.designProbeParameter, ({ parameter, value, body }) => {
      assistantIdle();
      return supervisor.probeParameter(parameter, value, body);
    });
    bridge.handle(invokeChannels.designRenameBody, async ({ body, name }) => {
      assistantIdle();
      await supervisor.renameBody(body, name);
      log('renamed a body');
      return undefined;
    });
    bridge.handle(invokeChannels.designColour, async (command) => {
      assistantIdle();
      const { bodies, colour, filament } = command;
      if (filament) await steps.recordUser(describeUserAction({ kind: 'filament', filament: filament.text }), () => filamentSteps.choose(bodies, filament.text, filament.printed, (mark) => supervisor.colour({ bodies, colour }, mark)), true);
      // In the same queue: a colour chosen after a filament must not overtake it.
      else await steps.serial(() => supervisor.colour({ bodies, colour }));
      log(filament ? 'chose a filament' : 'coloured bodies');
      return (await supervisor.history()).revision;
    });
    bridge.handle(invokeChannels.designVisibility, async (command) => {
      // Visibility decides what is mirrored, checked and exported, like a change of the design (audit G7).
      assistantIdle();
      await supervisor.visibility(command);
      return undefined;
    });
    // The user's notes (M2b); like every change of the design they wait while the assistant works.
    bridge.handle(invokeChannels.notesAdd, async ({ selection, text }) => {
      assistantIdle();
      await notesService.add(selection, text);
      return undefined;
    });
    bridge.handle(invokeChannels.notesEdit, async ({ id, text }) => {
      assistantIdle();
      await notesService.edit(id, text);
      return undefined;
    });
    bridge.handle(invokeChannels.notesDelete, async ({ id }) => {
      assistantIdle();
      await notesService.remove(id);
      return undefined;
    });
    bridge.handle(invokeChannels.notesAccept, async ({ id }) => {
      assistantIdle();
      await notesService.accept(id);
      return undefined;
    });
    bridge.handle(invokeChannels.notesReattach, async ({ id, selection }) => {
      assistantIdle();
      await notesService.reattach(id, selection);
      return undefined;
    });
    bridge.handle(invokeChannels.notesRestore, async ({ id }) => {
      assistantIdle();
      await notesService.restoreNote(id);
      return undefined;
    });
    bridge.handle(invokeChannels.notesDismiss, async ({ id }) => {
      await notesService.dismiss(id);
      return undefined;
    });
    bridge.handle(invokeChannels.designOpenInSolidCraft, async () => {
      assistantIdle();
      await supervisor.openInSolidCraft();
      return undefined;
    });

    mainWindow = createWindow();
    // Back from another window, perhaps SolidCraft with the same design.
    mainWindow.on('focus', () => void supervisor.lookElsewhere());
    mainWindow.webContents.on('render-process-gone', () => scanDesk.viewGone());
    mainWindow.on('closed', () => {
      mainWindow = null;
    });
    supervisor.start();

    let quitting = false;
    app.on('before-quit', (event) => {
      if (quitting) return;
      quitting = true;
      event.preventDefault();
      void Promise.allSettled([agent.dispose(), toolsCache?.close()])
        .then(() => supervisor.shutdown())
        .finally(() => {
          app.quit();
        });
    });
  });

  app.on('window-all-closed', () => {
    app.quit();
  });
}
