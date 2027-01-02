import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, realpathSync, statSync } from 'node:fs';
import { named } from '../agents/blockTool';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';

import { strFromU8, unzipSync } from 'fflate';
import { createActor, fromCallback, fromPromise } from 'xstate';

import type { ConnectionStatus, ExportFormat, MirrorRevision } from '../../shared/contract';
import type { UpstreamTools } from '../agents/gateProxy';
import { joinPieces } from '../print/pieces3mf';
import { savedFilaments, writeSlicerFile, type Losses } from '../print/slicerProject';
import { EXPORT_QUALITY } from '../../shared/exportQuality';
import { restMoves } from '../../shared/printPose';
import { layStl } from './layStl';
import { bodyMove } from './bodyMoves';
import type { BodyMove } from '../../shared/scan';
import { ControlClient, ControlError } from './controlClient';
import { execCli } from './execCli';
import { cliBeside, endpointForPort, findExecutable, findRunning, type ControlEndpoint, type Environment } from './discovery';
import type { ClearanceResult, ColourCommand, DesignAction, JointSweep, JointSweepResult, MeasureItem, MeasureResult, PartInsert, PartsLibrary, TimelineCommand, VisibilityCommand, WallResult } from '../../shared/contract';
import { ActionService, flatNormal, type ActionPreview, type ExplodedBody, type FitPiece, type GifStudy, type JointDrive } from './actions';
import { plannedBlock } from '../../shared/intent';
import { watchBuild, type KeepIntent } from '../projects/intent';
import { DimensionService, type DimensionTarget, type ProbeResult } from './dimensions';
import { featureMarks, pointExpressions, resolvePoints, sketchMarks, type RawFeature, type RawParameter, type RawSketch } from './dimensionMarks';
import type { Dependents, DesignParameter, DimensionMark, LogoMoveRequest, LogoSpot } from '../../shared/contract';
import { logoAt, planLogoMove } from './logoMove';
import { DEFAULT_PRINTER, headLimit, limitRefusal, rootFillet, snapRoot, blockBodies, colourLayers, planeAt, type FeatureBlock } from '../../shared/blocks';
import type { ToolPrinter } from '../../shared/toolFit';
import { centring, hostFace, movedPlane, TEXT_PREFIX, uniqueLogoName } from '../../shared/drawingPlacement';
import { boxSize, createdBodies, insertCommand, statesNoUnit, surfacesBesideSolids, warningsOf, type InsertKind } from '../projects/importFile';
import type { MeshUnit, ScanFreeformRequest, ScanInsertRequest, ScanSketchRequest } from '../../shared/scan';
import { scanInsertSteps, scanSketchSteps } from './scanSketch';
import { scanFreeformSteps } from './scanFreeform';
import { resolvePrintFaces, savedPrintFaces } from '../projects/assembly';
import { isVersionCopy, nameInDesign, VERSION_COMPONENT } from '../projects/versionCompare';
import { filamentSlots, readParts, type SlotNeed } from '../projects/parts';
import { freeBodyName, libraryOf } from './standardParts';
import { cliReferences, type PartReferences } from './partReference';
import { ProjectStore, slicerFileOf } from '../projects/projectStore';
import { CHANGED_OUTSIDE, HeadlessEngine, safeDesignFileName } from './headless';
import { MINIMUM_VERSION, readVersion, supportOf } from './engineVersion';
import { supervisorMachine, type DiscoveryResult, type Launched, type SupervisorActor, type SupervisorEvent } from './machine';
import type { DesignHistory } from '../agents/workLog';
import { boughtParts, count, hardwareOf, jointsOf, mirrorActiveDesign, MirrorScheduler, type BatchResult, type BoughtPart, type ControlRequester, type PartChecks } from './mirror';
import { edgesOf, holeLoops } from './holeLoops';

/** How closely `mesh.convert` rebuilds a mesh: SolidCraft's default, said and passed on purpose (audit S-28). */
const MESH_TOLERANCE = '0.05 mm';
/** How far apart a patch's edge and the part's may lie and still be sewn (mm): the hand-patched holes closed at 0.01. */
const STITCH_TOLERANCE = 0.01;
/**
 * The most triangles a mesh is converted with; more are reduced first. SolidCraft takes 50 000 (0.49.0), but a part
 * of that many faces makes every mirror heavy: 50 000 gave 47 345 faces, 13.8 MB of model.faces (26 MB as the engine
 * sends it); 20 000 give 5.6 MB (11.4 MB sent), quick to mirror again after each change, and fine to print.
 * shortcut: one limit per body; converted parts add up in the mirror's one reply, which closes the engine's connection past 64 MiB (headless.ts), about five such parts. Mirror bodies apart if that turns up.
 */
const MESH_CONVERT_MAX = 20_000;
/** The slicers that get PartBuddy's own 3MF at a fixed place in the project; the others get SolidCraft's. */
const OWN_FILE_SLICERS = new Set(['bambu', 'orca']);

export interface SupervisorOptions {
  environment: Environment;
  /** For tests: the standard part references instead of `solidcraft-cli`'s; `built` is to be called when one arrives. */
  partReferences?: (built: () => void) => PartReferences;
  /** Control port used when PartBuddy starts SolidCraft (decided 2026-11-04: 7878). */
  launchPort: number;
  /** Start SolidCraft on the first search when none runs. */
  autoStart: boolean;
  /** Disposable folder for mirrored exports. */
  cacheDir: string;
  /** How long a started SolidCraft may take to open its control channel. */
  startTimeoutMs?: number;
  /**
   * What PartBuddy starts when no SolidCraft runs: the engine without a window (default in the
   * app, ADR 0016) or the SolidCraft window with its control channel. A window the user opened
   * is always used as it is.
   */
  launchMode?: 'headless' | 'window';
  /** Names of the bodies marked as bought-part placeholders; the mirror counts them as standard parts and export and slicer leave them out. */
  placeholders?: () => readonly string[];
  /** Keeps what a block built from the form is for (intent.json). */
  intent?: KeepIntent;
  /** PartBuddy's own folder for the note of the last project; before B2 it held the designs. */
  designsDir?: string;
  /** The name of a new part before it has one of its own, in the user's language ("Teil"). */
  newPartName?: string;
  /**
   * The user's project folder (`Documents\\PartBuddy`): the headless engine may read and write it,
   * and "Open in SolidCraft" saves the design there.
   */
  projectsDir?: string;
  /** Quiet time after a change before the headless design is saved. */
  autosaveDelayMs?: number;
  /**
   * Whether the first start of the engine opens the last project. The app starts on the start
   * page with an empty design instead (B3, decided 2026-11-05); later starts of the engine (after
   * the SolidCraft window closed, after a crash) reopen the design open at that time.
   */
  openLastOnStart?: boolean;
  log(message: string): void;
}

/**
 * The folder in its long form, created when missing. SolidCraft refuses 8.3 short names such as
 * `ADMINI~1`, which `tmpdir()` returns for user names longer than eight characters.
 */
export function longPath(folder: string): string {
  mkdirSync(folder, { recursive: true });
  return realpathSync.native(folder);
}

/** When a file was last written; null when it is not there. */
const writtenAt = (file: string | null): number | null => (file ? (statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? null) : null);

export interface SupervisorListeners {
  status(status: ConnectionStatus): void;
  revision(revision: MirrorRevision): void;
  /** After each save of the headless design to its file, when it went through (not with every status). */
  saved?(): void;
  /** Another program saved the design's file since; keeps that state before PartBuddy saves over it, or throws. */
  changedOutside?(design: string): void;
}

type Mirror = ConnectionStatus['mirror'];
type SaveState = NonNullable<ConnectionStatus['save']>;

/**
 * SolidCraft supervisor (architecture: main process, own glue). Finds or starts SolidCraft,
 * holds one authenticated control connection with `control.subscribe`, and mirrors every new
 * revision to the renderer. It never models geometry itself.
 */
export class SolidCraftSupervisor {
  private readonly actor: SupervisorActor;
  private client: ControlClient | null = null;
  private child: ChildProcess | null = null;
  private engine: HeadlessEngine | null = null;
  private autosaveTimer: NodeJS.Timeout | null = null;
  private autosaving: Promise<void> = Promise.resolve();
  private readonly designs: ProjectStore | null;
  /** Set by switchProject(): the next launch closes the design and opens the project this returns. */
  private reopen: ((current: string | null) => Promise<string | null>) | null = null;
  /** The file the headless design was opened from, when it lies in the project folder. */
  private designFile: string | null = null;
  /** Whether the engine ran before in this session (see `openLastOnStart`). */
  private launchedBefore = false;
  /** When the running headless engine's process started: a project switch keeps it, so a crash soon after the switch still restarts (U-24). */
  private engineLaunchedAt: number | null = null;
  /** The version of the SolidCraft PartBuddy runs; unknown, no mesh of the view is kept (meshCache.ts). */
  private engineVersion: string | undefined;
  /** The file the open design was last opened from or saved to; the chat is kept next to it. */
  private currentFile: string | null = null;
  /** Set by openInSolidCraft(): the next launch opens this file in the SolidCraft window. */
  private handoffFile: string | null = null;
  private mirrorState: Mirror = 'idle';
  private mirrorDetail: string | null = null;
  private latest: MirrorRevision | null = null;
  /** Where the autosave of the headless design stands; none until the first save. */
  private saveState: SaveState | null = null;
  /** The file a new design was named into on its first autosave, until its name is mirrored. */
  private savedAs: { documentId: string; file: string } | null = null;
  /** The name the assistant's plan gave a new design (a body like "Base" names a case badly), until it has a project. */
  private plannedName: string | null = null;
  private readonly scheduler: MirrorScheduler;
  /**
   * How the mirror tells standard parts: the log, and each part as `solidcraft-cli` builds it. The
   * mirror does not wait for a part being built (its body counts as printed until the mirror that
   * follows); what leaves PartBuddy does (`settledChecks`): an export must not go out with a screw in it.
   */
  private readonly partChecks: PartChecks;
  private readonly settledChecks: PartChecks;
  private readonly references: PartReferences;
  private readonly dimensions: DimensionService;
  private readonly actions: ActionService;
  /** Probes run one after another; SolidCraft runs one batch at a time anyway. */
  private probing: Promise<unknown> = Promise.resolve();

  private readonly options: SupervisorOptions;

  constructor(
    options: SupervisorOptions,
    private readonly listeners: SupervisorListeners,
  ) {
    // Every path PartBuddy hands SolidCraft is made from the cache folder (exports, scripts, allow_paths).
    this.options = { ...options, cacheDir: longPath(options.cacheDir) };
    const { cacheDir } = this.options;
    const log = (message: string) => options.log(message);
    const references = options.partReferences?.(() => this.scheduler.refresh()) ?? cliReferences({ cli: () => this.cli(), dir: cacheDir, log, env: options.environment.env, built: () => this.scheduler.refresh() });
    this.references = references;
    const placeholders = () => options.placeholders?.() ?? [];
    this.partChecks = { log, references: references.known, placeholders };
    this.settledChecks = { log, references: references.ready, placeholders };
    this.dimensions = new DimensionService(() => this.requester(), cacheDir, (step) => {
      this.probeLater(step);
    });
    this.actions = new ActionService(() => this.requester(), cacheDir);
    this.designs = options.designsDir && options.projectsDir ? new ProjectStore(options.projectsDir, options.designsDir, options.newPartName) : null;
    this.scheduler = new MirrorScheduler(
      () => {
        if (this.engine?.isOpen) return mirrorActiveDesign(this.engine.requester, cacheDir, this.partChecks, this.engineVersion);
        const client = this.client;
        if (!client?.isOpen) return Promise.reject(new Error('not connected'));
        return mirrorActiveDesign(client, cacheDir, this.partChecks);
      },
      {
        started: () => {
          this.setMirror('rebuilding', null);
        },
        delivered: (revision) => {
          this.latest = revision;
          this.listeners.revision(revision);
          this.scheduleAutosave();
        },
        failed: (error) => {
          this.options.log(`mirror failed: ${error.message}`);
          this.setMirror('failed', error.message);
        },
        idle: () => {
          this.setMirror('idle', null);
        },
      },
    );

    const machine = supervisorMachine.provide({
      actors: {
        discover: fromPromise(() => Promise.resolve(this.discover())),
        launch: fromPromise(() => this.launch()),
        waitForApp: fromPromise(({ input }) => this.waitForApp(input.launchedAt)),
        connect: fromPromise(({ input }) => this.connect(input.endpoint)),
        session: fromCallback<SupervisorEvent>(({ sendBack }) => this.watchSession(sendBack)),
      },
    });
    this.actor = createActor(machine, { input: { autoStart: options.autoStart } });
    this.actor.subscribe(() => {
      this.publish();
    });
  }

  start(): void {
    this.actor.start();
  }

  retry(): void {
    this.actor.send({ type: 'RETRY' });
  }

  startSolidCraft(): void {
    this.actor.send({ type: 'START' });
  }

  /** Control port of the connected SolidCraft window, for tools that bridge to the same app. */
  connectedPort(): number | null {
    const snapshot = this.actor.getSnapshot();
    return snapshot.value === 'connected' ? (snapshot.context.endpoint?.port ?? null) : null;
  }

  /** SolidCraft's tools on the headless engine, while it is connected; null with a window. */
  headlessTools(): UpstreamTools | null {
    return this.actor.getSnapshot().value === 'connected' && this.engine?.isOpen ? this.engine.tools : null;
  }

  currentRevision(): MirrorRevision | null {
    return this.latest;
  }

  /** Names the open design after the assistant's plan, if it has no project yet. */
  nameNewDesign(name: string): void {
    if (!this.designFile) this.plannedName = name;
  }

  /** Undoes SolidCraft's last change (the user's Undo, not the assistant's). */
  undo(): Promise<void> {
    return this.runEdit('edit.undo');
  }

  redo(): Promise<void> {
    return this.runEdit('edit.redo');
  }

  /**
   * Exports every visible, printed body to `destination`, a file the user picked in the save dialog.
   * A 3MF or STL holds each body on its print face (`faces`, by body, as the print check lays it), turned as
   * SolidCraft's slicer export turns it, with every joint as designed (shared/printPose.ts), and follows round faces at `quality: 'fine'` (audit D21, D22, S-23); an STL
   * is one mesh, so it lays its body only when it holds one piece. STEP stays as designed, for other CAD programs.
   * SolidCraft writes into the cache folder only (its allowed folders); PartBuddy copies the file
   * from there, so the user may save anywhere without widening what SolidCraft may write.
   */
  async exportDesign(format: ExportFormat, destination: string, faces: Readonly<Record<string, string>> = {}): Promise<{ unverified: string[]; downs: Record<string, [number, number, number]> }> {
    const { bodies, unverified } = await this.printedBodies();
    if (bodies.length === 0) throw new Error('the design has no body to export');
    // The file keeps the name the user chose: STEP carries it as the part's name, or the design's once that has components (0.77.0).
    const folder = join(this.options.cacheDir, `export-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
    await mkdir(folder, { recursive: true });
    const temp = join(folder, `${safeDesignFileName(basename(destination).replace(/\.[^.]*$/, ''))}.${format}`);
    let downs: Record<string, [number, number, number]>;
    try {
      downs = await this.exportLaid(temp, format, bodies, format === 'step' ? {} : faces);
      // Bodies printed as one piece (a print-in-place hinge) go into the 3MF as one object, so the slicer keeps them together.
      const groups = this.groupsAmong(bodies);
      if (format === '3mf' && (groups.length > 0 || Object.keys(downs).length > 0)) {
        const joined = await joinPieces(await readFile(temp), groups, downs);
        if (joined) await writeFile(temp, joined);
      }
      if (format === 'stl') {
        const piece = groups.find((group) => bodies.every((body) => group.includes(body))) ?? (bodies.length === 1 ? bodies : null);
        const down = piece?.map((body) => downs[body]).find(Boolean);
        if (down) await writeFile(temp, layStl(await readFile(temp), down));
        else if (!piece && Object.keys(downs).length > 0) this.options.log(`the STL holds ${String(bodies.length)} bodies as one mesh, so they are exported as designed, not on their print faces`);
      }
      await mkdir(dirname(destination), { recursive: true });
      await copyFile(temp, destination);
      // Parts printed together lie as one piece, on the first print face among them.
      for (const group of format === '3mf' ? groups : []) {
        const down = group.map((body) => downs[body]).find(Boolean);
        if (down) for (const body of group) downs[body] = down;
      }
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
    return { unverified, downs };
  }

  /**
   * Exports `bodies` to `path` (a file in the cache folder) and reads, in the same batch, the normal of each body's
   * print face among `faces`: by body, the direction that goes down on the bed. A print face that is no flat face of
   * its body any more is left out and logged; the body then lies as designed, as SolidCraft's slicer export lays it.
   * For printing the joints are as designed while it is written, and stand as they stood afterwards; STEP keeps them.
   */
  private async exportLaid(path: string, format: ExportFormat, bodies: readonly string[], faces: Readonly<Record<string, string>>): Promise<Record<string, [number, number, number]>> {
    const laid = bodies.filter((body) => faces[body]);
    const quality = format === 'step' ? {} : { quality: EXPORT_QUALITY };
    const reply = await this.actions.atRest([{ command: 'file.export', params: { path, format, bodies, ...quality } }, ...laid.map((body) => ({ command: 'model.faces', params: { body } }))], format === 'step' ? [] : await this.rest());
    if (reply.failed?.command === 'file.export') throw new Error(`export failed: ${reply.failed.error}`);
    // The file is written; a print face that cannot be read leaves its body (and those after it) as designed.
    if (reply.failed) this.options.log(`the print faces of ${laid.slice(reply.failed.index - 1).join(', ')} could not be read (${reply.failed.error}); exported as designed`);
    const downs: Record<string, [number, number, number]> = {};
    laid.forEach((body, i) => {
      if (reply.failed && i + 1 >= reply.failed.index) return;
      const normal = flatNormal(reply.results?.[i + 1], faces[body] ?? '');
      if (normal) downs[body] = normal;
      else this.options.log(`the print face of "${body}" is no flat face of it any more; it is exported as it lies`);
    });
    return downs;
  }

  /**
   * Inserts a STEP, IGES or mesh file into the open design (B4) as SolidCraft's import feature in
   * a component named after the file. SolidCraft reads only its allowed folders, so the file is
   * copied into the cache first; the design keeps the geometry, not the path, so the copy goes
   * again afterwards. Returns the bodies the file brought and the size of the box around them (an STL or OBJ
   * states no unit, so the size tells whether it was millimetres, audit D44); `units` for one that is not; and what
   * SolidCraft says it left out or put right (`warnings`).
   */
  async insertFile(source: string, kind: InsertKind, units?: MeshUnit): Promise<{ bodies: string[]; size: [number, number, number] | null; warnings: string[] }> {
    await this.probing;
    const folder = join(this.options.cacheDir, `import-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
    await mkdir(folder, { recursive: true });
    const copy = join(folder, basename(source));
    try {
      await copyFile(source, copy);
      const batch = await this.requester().request<BatchResult>(
        'engine.batch',
        { commands: [insertCommand(kind, copy, units), ...(statesNoUnit(source) || kind === 'step' ? [{ command: 'inspect.measure', params: {} }] : [])], rollback: false, allow_paths: [this.options.cacheDir] },
        10 * 60 * 1000,
      );
      // The measure failing after the insert went in leaves the file inserted, without a size.
      if (batch.failed && batch.failed.index === 0) throw new Error(batch.failed.error);
      if (batch.failed) this.options.log(`the inserted file was not measured: ${batch.failed.error}`);
      await this.engine?.changed();
      const bodies = createdBodies(batch.results[0]);
      const surfaces = kind === 'step' ? surfacesBesideSolids(batch.results[1], bodies) : [];
      if (surfaces.length > 0) {
        const hidden = await this.requester().request<BatchResult>('engine.batch', { commands: [hideSurfaces(surfaces)], rollback: false }, 60_000);
        this.options.log(`hid ${String(surfaces.length)} construction surface(s) the file brought beside its part${hidden.failed ? ` – failed: ${hidden.failed.error}` : ''}`);
        await this.engine?.changed();
      }
      return { bodies, size: statesNoUnit(source) ? boxSize(batch.results[1], bodies) : null, warnings: warningsOf(batch.results[0], surfaces) };
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  }

  /**
   * Makes a new design file from a STEP, IGES or mesh file (B4: import as a new project) with
   * `solidcraft-cli run`, without touching the open design; the project opens it afterwards. Returns the size of the
   * box around what it holds and SolidCraft's warnings, as `insertFile`.
   */
  async designFromFile(source: string, kind: InsertKind, target: string, units?: MeshUnit): Promise<{ size: [number, number, number] | null; warnings: string[] }> {
    const [inserted, measured] = await this.designFromSteps([insertCommand(kind, source, units), { command: 'inspect.measure', params: {} }], target, true);
    if (kind === 'step') {
      const surfaces = surfacesBesideSolids(measured);
      if (surfaces.length > 0) {
        await this.designFromSteps([hideSurfaces(surfaces)], target, false, target);
        this.options.log(`hid ${String(surfaces.length)} construction surface(s) the file brought beside its part`);
      }
      return { size: null, warnings: warningsOf(inserted, surfaces) };
    }
    return { size: statesNoUnit(source) ? boxSize(measured) : null, warnings: warningsOf(inserted) };
  }

  /**
   * Makes a new design file from engine steps with `solidcraft-cli run` (B4 import, F3 templates); a
   * target that is no `.sc` is written as that format instead (the tolerance assistant's 3MF). With `results` it
   * gives what each step answered.
   */
  async designFromSteps(steps: { command: string; params: Record<string, unknown> }[], target: string, results = false, from?: string, signal?: AbortSignal): Promise<unknown[]> {
    const cli = this.cli();
    await mkdir(this.options.cacheDir, { recursive: true });
    await mkdir(dirname(target), { recursive: true });
    const script = join(this.options.cacheDir, `script-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.json`);
    await writeFile(script, JSON.stringify(steps));
    try {
      // A mesh file (the test pieces' 3MF) follows round faces as finely as the export (audit D22).
      const design = /\.sc$/i.test(target);
      const printed = await this.runCli(cli, ['run', script, ...(from ? ['--in', from] : []), design ? '--save' : '--out', target, ...(design ? [] : ['--quality', EXPORT_QUALITY]), '--quiet', ...(results ? ['--results'] : [])], signal);
      if (!existsSync(target)) throw new Error('SolidCraft wrote no design');
      if (!results) return [];
      try {
        const answered: unknown = JSON.parse(printed);
        return Array.isArray(answered) ? (answered as unknown[]) : [];
      } catch (error) {
        this.options.log(`solidcraft-cli gave results that do not read: ${(error as Error).message}`);
        return [];
      }
    } finally {
      await rm(script, { force: true });
    }
  }

  /**
   * A picture of a saved design from one of SolidCraft's views (F5), rendered by `solidcraft-cli
   * snapshot` without a window, so the open design and the user's screen stay as they are. `transparent` leaves
   * SolidCraft's light background out, for a picture laid on the app's surface in either theme.
   */
  async snapshot(design: string, view: 'iso' | 'front' | 'top' | 'right', target: string, transparent = false): Promise<void> {
    await mkdir(dirname(target), { recursive: true });
    const args = ['snapshot', '--in', design, '--out', target, '--view', view, '--width', '1600', '--height', '1200', '--no-grid', '--no-axes'];
    try {
      await this.runCli(this.cli(), transparent ? [...args, '--transparent'] : args);
    } catch (error) {
      if (!transparent) throw error;
      // `--transparent` came with SolidCraft 0.48; an older one draws its own background instead.
      this.options.log(`no transparent picture (${(error as Error).message}), drawn with SolidCraft's background`);
      await this.runCli(this.cli(), args);
    }
    if (!existsSync(target)) throw new Error('SolidCraft wrote no picture');
  }

  /** The size of each printed body (F5) as it is exported, from `inspect.measure`; null where SolidCraft gave none. */
  async bodySizes(): Promise<{ name: string; size: [number, number, number] | null }[]> {
    const { bodies } = await this.printedBodies();
    if (bodies.length === 0) return [];
    const reply = await this.actions.atRest([{ command: 'inspect.measure', params: { bodies } }], await this.rest());
    return bodies.map((name) => ({ name, size: reply.failed ? null : boxSize(reply.results?.[0], [name]) }));
  }

  /** Mirrors the open revision once more, e.g. after a body was marked or unmarked as a placeholder. */
  remirror(): void {
    this.scheduler.refresh();
  }

  /** The joints to drive for the print pose, read as they stand now: right after a joint is moved the mirror still has its old value. */
  private async rest(): Promise<JointDrive[]> {
    const reply = await this.requester().request<BatchResult>('engine.batch', { commands: [{ command: 'component.list', params: {} }, { command: 'joint.list', params: {} }], rollback: false }, 60_000);
    if (reply.failed) throw new Error(`the joints could not be read: ${reply.failed.error}`);
    return restMoves(jointsOf(reply.results[1], reply.results[0]));
  }

  /** The latest steps that turned or moved bodies, in their order; null for one that does not say by how much. */
  async bodyMoves(): Promise<(BodyMove | null)[]> {
    const steps = (this.latest?.structure.features ?? []).filter(({ type, suppressed, rolledBack }) => type === 'MoveFeature' && !suppressed && !rolledBack).slice(-50);
    if (steps.length === 0) return [];
    const reply = await this.requester().request<BatchResult>('engine.batch', { commands: steps.map(({ id }) => ({ command: 'timeline.inspect', params: { feature: id } })), rollback: false }, 60_000);
    if (reply.failed) throw new Error(`the moves could not be read: ${reply.failed.error}`);
    return reply.results.map(bodyMove);
  }

  /** Every body of the design as last mirrored, hidden ones included. */
  bodyNames(): string[] {
    return this.latest?.structure.bodies.map((body) => body.name) ?? [];
  }

  /**
   * The parts to buy, counted, for the sharing package: the parts the mirror keeps out of print check
   * and export, read anew by the same recognition, so nothing is listed both to print and to buy and
   * no bought part is missing; then the bodies marked as placeholders for bought parts, without a norm.
   */
  async hardware(): Promise<{ count: number; name: string; standard: string; placeholder?: boolean }[]> {
    const { parts, listing } = await this.standardParts();
    const standard = new Set(parts.map((part) => part.body));
    const marked = new Set(this.options.placeholders?.() ?? []);
    const bought = (this.latest?.bodies ?? []).filter((body) => marked.has(body.name) && !standard.has(body.name)).map((body) => ({ count: 1, name: body.name, standard: '', placeholder: true }));
    return [...hardwareOf(parts, listing), ...bought];
  }

  /**
   * The standard parts as the design stands now, every reference waited for, with the
   * `component.list` they were read from. It fails, naming the bodies, when one could not be
   * checked for now: an export must not go out with a screw in it without a word. Where no part can
   * be checked at all (`solidcraft-cli` is missing) nothing would ever go out, so those bodies count
   * as printed, are exported, and are named in `unverified` for a word to the user.
   */
  private async standardParts(): Promise<{ parts: BoughtPart[]; listing: unknown; unverified: string[] }> {
    const requester = this.requester();
    const reply = await requester.request<BatchResult>('engine.batch', { commands: [{ command: 'component.list', params: {} }], rollback: false }, 60_000);
    if (reply.failed) throw new Error(reply.failed.error);
    const told = await boughtParts(requester, reply.results[0], this.settledChecks);
    const open = [...told.unchecked, ...told.pending.map((body) => `"${body}": its part is still being built`)];
    if (open.length > 0) {
      this.options.log(`not exported: standard parts could not be told from printed bodies (${open.join('; ')})`);
      throw new Error(`nothing was written, because it is not known whether these are bought standard parts: ${open.slice(0, 3).join('; ').slice(0, 130)}`);
    }
    if (told.unverified.length > 0) this.options.log(`exported as printed bodies, not checked as standard parts: ${told.unverified.join(', ')}`);
    return { parts: told.bought, listing: reply.results[0], unverified: told.unverified };
  }

  /**
   * The mirrored bodies that are printed: all but the standard parts (B7), which are counterparts.
   * Read anew rather than from the last mirror, which may still wait for a part's reference.
   */
  private async printedBodies(): Promise<{ bodies: string[]; unverified: string[] }> {
    const { parts, unverified } = await this.standardParts();
    const standard = new Set([...parts.map((part) => part.body), ...(this.options.placeholders?.() ?? [])]);
    return { bodies: this.latest?.bodies.map((body) => body.name).filter((name) => !standard.has(name)) ?? [], unverified };
  }

  /** `solidcraft-cli` beside the SolidCraft PartBuddy uses. */
  private cli(): string {
    const executable = findExecutable(this.options.environment);
    if (!executable) throw new Error('SolidCraft is not installed');
    const cli = cliBeside(executable);
    if (!existsSync(cli)) throw new Error('SolidCraft is installed without solidcraft-cli');
    return cli;
  }

  /** Runs `solidcraft-cli` and gives what it printed. */
  /** `signal` ends the run early (a template build cancelled, HO-060): the process is killed and the promise fails. */
  private runCli(cli: string, args: string[], signal?: AbortSignal): Promise<string> {
    return new Promise<string>((done, fail) => {
      execCli(cli, args, { env: this.options.environment.env, timeout: 10 * 60 * 1000, maxBuffer: 4 * 1024 * 1024, ...(signal ? { signal } : {}) }, (error, stdout, stderr) => {
        if (!error) done(stdout);
        else fail(new Error(stderr.trim().replace(/^error:\s*/i, '').slice(0, 500) || error.message));
      });
    });
  }

  /**
   * Saves the open design now instead of after the quiet time (B5: a version copies the file).
   * Returns the design file, or null while the design has no project yet.
   */
  async saveNow(): Promise<string | null> {
    if (this.autosaveTimer) {
      clearTimeout(this.autosaveTimer);
      this.autosaveTimer = null;
      await this.autosave();
    }
    await this.autosaving;
    // A change not mirrored yet has no timer yet: it is saved too, so what is read or copied from the file holds it.
    if (this.designFile && !(await this.fileIsCurrent())) await this.autosave();
    return this.designFile;
  }

  /**
   * Gives a new design its project although nothing is built in it yet: a scan was loaded into it and needs a folder.
   * Null while SolidCraft runs in its own window, which saves its designs itself.
   */
  async keepAsProject(name: string): Promise<string | null> {
    const saved = await this.saveNow();
    if (saved) return saved;
    this.nameNewDesign(name);
    await this.autosave(true);
    return this.designFile;
  }

  /** Whether the file holds the headless design as it is: its revision has not moved since its last save, and nobody else wrote the file. */
  private async fileIsCurrent(): Promise<boolean> {
    const engine = this.engine;
    if (!engine?.isOpen || this.savedRevision === null || writtenAt(this.currentFile) !== this.savedRevision.written) return false;
    const now = await engine.revision().catch((error: unknown) => {
      this.options.log(`the revision was not read, so the design file counts as older than the design: ${(error as Error).message}`);
      return null;
    });
    return now !== null && now.documentId === this.savedRevision.documentId && now.revision === this.savedRevision.revision;
  }

  /** The revision the headless design had right after its last save (a save moves it too); null before one. */
  private savedRevision: { documentId: string; revision: number; written: number | null } | null = null;

  /**
   * Compares a saved version with the open design (B5). The version's bodies are written as STEP
   * by `solidcraft-cli` (a design cannot be linked into itself), inserted on trial and compared
   * body by body with `inspect.compare`; the trial leaves the design as it was. Bodies are paired
   * by name (`nameInDesign`): SolidCraft names an inserted body that exists already `Name (2)`, and lists only the first
   * placement of a part under `created_bodies`; its other copies are read from the design (0.77.0, 2026-12-30).
   */
  async compareWith(versionFile: string): Promise<{ pairs: { body: string; version: string; result: unknown }[]; onlyInVersion: string[]; onlyNow: string[]; measured: unknown; bought: string[] }> {
    const cli = this.cli();
    const folder = join(this.options.cacheDir, `compare-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
    await mkdir(folder, { recursive: true });
    try {
      const step = join(folder, 'version.step');
      await this.runCli(cli, ['run', '--in', versionFile, '--out', step, '--quiet']);
      const insert = { command: 'file.insert_step', params: { path: step, name: VERSION_COMPONENT, names: 'solid' } };
      const first = await this.trialInCache([insert, { command: 'document.inspect', params: {} }]);
      const created = (first?.[0] as { created_bodies?: unknown } | undefined)?.created_bodies;
      const listed = (first?.[1] as { bodies?: { name?: unknown }[] } | undefined)?.bodies ?? [];
      const isName = (name: unknown): name is string => typeof name === 'string';
      const versionBodies = [...(Array.isArray(created) ? created.filter(isName) : []), ...listed.map((body) => body.name).filter(isName).filter(isVersionCopy)];
      const current = this.latest?.structure.bodies.map((body) => body.name) ?? [];
      const pairs: { version: string; body: string }[] = [];
      const onlyInVersion: string[] = [];
      for (const name of versionBodies) {
        const base = nameInDesign(name);
        if (base !== name && current.includes(base)) pairs.push({ version: name, body: base });
        else onlyInVersion.push(name);
      }
      const paired = new Set(pairs.map((pair) => pair.body));
      const onlyNow = current.filter((name) => !paired.has(name));
      // Volume and area of both sides, for the estimate of the mass.
      const measure = { command: 'inspect.measure', params: { bodies: [...versionBodies, ...current] } };
      const second = await this.trialInCache([insert, ...pairs.map((pair) => ({ command: 'inspect.compare', params: { a: pair.version, b: pair.body } })), measure]);
      if (!second) throw new Error('the versions could not be compared');
      // Bought parts have no printed mass; when they cannot be told apart, no body is given one.
      // shortcut: a standard part removed since the version is weighed as printed; recognise the version's parts when that matters.
      const printed = await this.printedBodies().then((result) => new Set(result.bodies), () => null);
      const bought = [...(this.options.placeholders?.() ?? []), ...current.filter((name) => !printed?.has(name))];
      return { pairs: pairs.map((pair, i) => ({ ...pair, result: second[i + 1] })), onlyInVersion, onlyNow, measured: printed ? second[pairs.length + 1] : undefined, bought };
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  }

  /** Like `trialSteps`, for steps that read files from the cache folder. */
  private trialInCache(steps: { command: string; params: Record<string, unknown> }[]): Promise<unknown[] | null> {
    return this.trial('cached steps', async () => {
      const reply = await this.requester().request<BatchResult & { failed?: { index: number; error: string } }>(
        'engine.batch',
        { commands: [...steps, { command: 'sketch.inspect', params: { sketch: 2147483647 } }], rollback: true, allow_paths: [this.options.cacheDir] },
        10 * 60 * 1000,
      );
      if (reply.failed && reply.failed.index < steps.length) throw new Error(reply.failed.error);
      return reply.failed?.index === steps.length ? reply.results.slice(0, steps.length) : null;
    });
  }

  /** The slicers SolidCraft found on this computer (B8), by id and name. */
  async slicers(): Promise<{ id: string; name: string }[]> {
    return (await this.foundSlicers()).map(({ id, name }) => ({ id, name }));
  }

  /**
   * Opens a 3MF file that is not the open design in a slicer SolidCraft found, by starting the
   * program SolidCraft names for it with the file; PartBuddy does not wait for it.
   */
  async openInSlicer(slicer: string, file: string): Promise<string> {
    const found = (await this.foundSlicers()).find((candidate) => candidate.id === slicer);
    if (!found?.program) throw new Error('this slicer is not installed');
    await startSlicer(found.program, file);
    return found.name;
  }

  /** The groups of bodies printed as one piece (the last mirror's `printGroups`) with two or more of `bodies` in them. */
  private groupsAmong(bodies: readonly string[]): string[][] {
    return (this.latest?.structure.printGroups ?? []).filter((group) => group.filter((name) => bodies.includes(name)).length > 1);
  }

  private async foundSlicers(): Promise<{ id: string; name: string; program: string | null }[]> {
    const reply = await this.requester().request<BatchResult>('engine.batch', { commands: [{ command: 'file.slicers', params: {} }], rollback: false }, 30_000);
    if (reply.failed) throw new Error(reply.failed.error);
    const found = (reply.results[0] as { slicers?: unknown } | undefined)?.slicers;
    return (Array.isArray(found) ? (found as Record<string, unknown>[]) : [])
      .filter((slicer) => typeof slicer.id === 'string' && typeof slicer.name === 'string')
      .slice(0, 20)
      .map((slicer) => ({ id: (slicer.id as string).slice(0, 80), name: (slicer.name as string).slice(0, 120), program: typeof slicer.program === 'string' ? slicer.program : null }));
  }

  /**
   * Opens the printable bodies in a slicer SolidCraft found (B8): standard parts stay out, each body lies on its print
   * face. The slicer is started without waiting for it. Bambu Studio and OrcaSlicer get the project's own file
   * (`slicerFileOf`), written here: SolidCraft names its file after the bodies, so a new body meant a new file and
   * "Reload from disk" found the old one. Other slicers get SolidCraft's (`file.send_to_slicer`), which knows the formats they take.
   * `faces`: the print face of each body by name, as PartBuddy keeps them (SolidCraft does not list its own).
   * `lost`: parts the slicer's project would lose, or their painted surfaces; nothing was written and the slicer not
   * started, unless `discard`. `filaments`: how many the design needs where the slicer's own project has fewer. `needs`: what each slot has to
   * hold, in order; with `saved` the slicer's own project keeps its slots, so the order says nothing there.
   */
  async sendToSlicer(slicer: string, faces: Readonly<Record<string, string>> = {}, discard = false): Promise<{ name: string; unverified: string[]; lost?: Losses; filaments?: number; needs?: SlotNeed[]; saved?: boolean }> {
    const found = (await this.foundSlicers()).find((candidate) => candidate.id === slicer);
    if (!found) throw new Error('this slicer is not installed');
    const { bodies, unverified } = await this.printedBodies();
    if (bodies.length === 0) throw new Error('the design has no body to print');
    // SolidCraft also lays every body on the bed by itself, which takes a print-in-place hinge apart (audit G1): with
    // such a group PartBuddy writes the file for any slicer, the group as one object. So it does with a joint away from
    // as designed: SolidCraft would send the bodies as they stand.
    const groups = this.groupsAmong(bodies);
    if (groups.length > 0 || (found.program && OWN_FILE_SLICERS.has(found.id)) || (await this.rest()).length > 0) {
      if (!found.program) throw new Error(`SolidCraft names no program for ${found.name}, so ${groups.length > 0 ? 'the parts printed together' : 'parts whose joint is moved'} cannot be opened in it`);
      const { needs, saved, ...sent } = await this.openOwnFile(found.program, bodies, groups, faces, discard);
      // The slots stand in the file as Bambu Studio and OrcaSlicer write them; no other slicer reads them, so none is named there.
      return { name: found.name, unverified, ...sent, ...(needs && OWN_FILE_SLICERS.has(found.id) ? { needs, saved } : {}) };
    }
    const reply = await this.requester().request<BatchResult>(
      'engine.batch',
      { commands: [{ command: 'file.send_to_slicer', params: { slicer: found.id, bodies, wait: 'return' } }], rollback: false },
      2 * 60 * 1000,
    );
    if (reply.failed) throw new Error(reply.failed.error);
    return { name: found.name, unverified };
  }

  /**
   * Writes the bodies as a 3MF with each group as one object, every piece laid on its print face as SolidCraft's slicer
   * export lays a body, over the design's slicer file, and opens the slicer on it. A design without a project of its own
   * (none yet) gets a file in the cache, named after it. A project the slicer saved there is kept (`writeSlicerFile`).
   */
  private async openOwnFile(program: string, bodies: string[], groups: string[][], faces: Readonly<Record<string, string>>, discard: boolean): Promise<{ lost?: Losses; filaments?: number; needs?: SlotNeed[]; saved?: boolean }> {
    if (!existsSync(program)) throw new Error('this slicer is not installed');
    const design = this.designFile;
    const name = safeDesignFileName((design ? basename(design, '.sc') : this.latest?.designName) ?? '') || 'design';
    // SolidCraft writes into the cache only; the finished file replaces the project's in one step.
    const cache = join(this.options.cacheDir, 'slicer');
    const temp = join(cache, 'export', `${name}.3mf`);
    const file = design ? slicerFileOf(design) : join(cache, `${name}.3mf`);
    await mkdir(dirname(temp), { recursive: true });
    await mkdir(dirname(file), { recursive: true });
    const downs = await this.exportLaid(temp, '3mf', bodies, faces);
    const exported = await readFile(temp);
    // Filaments from the parts list, colours from the design, a logo's from its fills: another of either is another slot.
    const colours = Object.fromEntries((this.latest?.structure.bodies ?? []).flatMap((body) => (body.colour ? [[body.name, body.colour]] : [])));
    const { slots: filaments, needs } = filamentSlots(bodies, design ? readParts(dirname(design)).parts : {}, this.latest?.structure.sketches.map((sketch) => sketch.name), colours);
    // The cache's file is shared by unsaved designs of one name: nothing is carried over from it.
    if (!design) await rm(file, { force: true });
    const lost = await writeSlicerFile(file, (await joinPieces(exported, groups, downs, filaments)) ?? exported, { groups, filaments, discard });
    if (lost) return { lost };
    const { saved, short } = await savedFilaments(file, filaments).catch((error: unknown) => {
      this.options.log(`the filaments of the slicer's project could not be counted: ${(error as Error).message}`);
      // Its slots are not known, so none is named.
      return { saved: true, short: null };
    });
    await startSlicer(program, file);
    return { ...(short ? { filaments: short } : {}), ...(needs.length > 0 ? { needs, saved } : {}) };
  }

  /**
   * The name of the face a body's print face lies on: SolidCraft keeps print faces but does not list them, so the face
   * is marked once more and the answer read. For print faces a script set (a template), which the plate view needs too.
   */
  async printFaceName(body: string, point: [number, number, number]): Promise<string | null> {
    await this.probing;
    // Right after a project switch the engine is still connecting: wait for it, five seconds at most.
    for (let tries = 0; tries < 20 && this.actor.getSnapshot().value !== 'connected'; tries += 1) await new Promise((resolve) => setTimeout(resolve, 250));
    const reply = await this.requester().request<BatchResult>('engine.batch', { commands: [{ command: 'body.print_face', params: { body, point } }], rollback: false }, 60_000);
    if (reply.failed) throw new Error(reply.failed.error);
    const face = (reply.results[0] as { face?: unknown } | undefined)?.face;
    return typeof face === 'string' ? face : null;
  }

  /**
   * The print faces as SolidCraft holds them, read from the design's saved file (SolidCraft lists them nowhere else),
   * each matched to a face of the mirrored body (`resolvePrintFaces`). Null while the design has no file of its own.
   */
  async savedPrintFaces(): Promise<{ faces: Record<string, string>; lost: string[] } | null> {
    const file = this.designFile;
    // A file older than the design (a print face set or undone since the save) would take back what PartBuddy kept
    // (review of BC-04, B1): it is read only while the design is as saved, and checked again after reading.
    if (!file || !existsSync(file) || !(await this.fileIsCurrent())) return null;
    const [document] = Object.values(unzipSync(await readFile(file), { filter: (entry) => entry.name === 'document.json' }));
    if (!document) throw new Error('the saved design holds no document.json');
    if (!(await this.fileIsCurrent())) return null;
    return resolvePrintFaces(savedPrintFaces(JSON.parse(strFromU8(document))), this.latest?.bodies ?? []);
  }

  /** Marks or clears the body's print face (B8, `body.print_face`), which the slicer export uses. */
  setPrintFace(body: string, point: [number, number, number] | null): Promise<void> {
    return this.run({ command: 'body.print_face', params: { body, ...(point ? { point } : {}) } });
  }

  private library: PartsLibrary | null = null;

  /** SolidCraft's standard parts (B7), read once. */
  async partsLibrary(): Promise<PartsLibrary> {
    if (this.library) return this.library;
    const reply = await this.requester().request<BatchResult>('engine.batch', { commands: [{ command: 'parts.library', params: {} }], rollback: false }, 30_000);
    if (reply.failed) throw new Error(reply.failed.error);
    this.library = libraryOf(reply.results[0]);
    return this.library;
  }

  /**
   * Seats a standard part in the hole at a point of its wall (B7, `parts.insert` with a rigid
   * joint). Its body gets the part's name (`SHCS M3x12`); that it is a standard part the mirror tells
   * from the component SolidCraft made, as for a part the assistant put in. Returns the body name.
   */
  async insertPart(part: PartInsert): Promise<string | null> {
    await this.probing;
    const requester = this.requester();
    const before = new Set(this.latest?.structure.bodies.map((body) => body.name) ?? []);
    const params = { family: part.family, size: part.size, ...(part.length ? { length: part.length } : {}), at: part.point };
    const reply = await requester.request<BatchResult>(
      'engine.batch',
      { commands: [{ command: 'parts.insert', params }, { command: 'document.inspect', params: {} }], rollback: false },
      10 * 60 * 1000,
    );
    if (reply.failed) throw new Error(reply.failed.error);
    const inserted = reply.results[0] as { name?: unknown } | undefined;
    const inspect = reply.results[1] as { bodies?: { name?: unknown }[] } | undefined;
    const names = (inspect?.bodies ?? []).map((body) => body.name).filter((name): name is string => typeof name === 'string');
    const added = names.filter((name) => !before.has(name));
    let body: string | null = added[0] ?? null;
    if (body && added.length === 1 && typeof inserted?.name === 'string') {
      const wanted = freeBodyName(inserted.name, names);
      const naming = await requester.request<BatchResult>('engine.batch', { commands: [{ command: 'body.rename', params: { body, name: wanted } }], rollback: false }, 60_000);
      if (naming.failed) this.options.log(`the standard part was not named: ${naming.failed.error}`);
      else body = wanted;
    }
    await this.engine?.changed();
    return body;
  }

  /**
   * Turns a mesh body into faces (`mesh.convert`), one undoable feature (B4), within MESH_TOLERANCE of the mesh, which
   * the user reads in the text of the action. What it changed is measured before and after and logged (audit S-28):
   * a part SolidCraft does not read as planes and cylinders stays a faceted solid. `closed`: the mesh was open and SolidCraft
   * closed it (`repair`), so its shape is a guess where something was missing, and no volume before tells how far off.
   */
  async convertMesh(body: string): Promise<{ change: number | null; closed?: boolean; reduced?: { from: number; to: number; body: string } }> {
    const measure = (name: string) =>
      this.requester()
        .request<BatchResult>('engine.batch', { commands: [{ command: 'inspect.measure', params: { bodies: [name] } }], rollback: false }, 60_000)
        .then((reply) => (reply.failed ? null : ((reply.results[0] as { bodies?: { volume_mm3?: unknown; face_types?: unknown; faces?: unknown }[] } | undefined)?.bodies?.[0] ?? null)))
        .catch(() => null);
    await this.probing;
    const before = await measure(body);
    // A mesh body's faces are its triangles (inspect.measure, 0.49.0).
    const triangles = typeof before?.faces === 'number' ? before.faces : null;
    let reduced: { from: number; to: number; body: string } | undefined;
    let closed: boolean;
    if (triangles !== null && triangles > MESH_CONVERT_MAX) {
      ({ closed, ...reduced } = await this.reduceAndConvert(body, triangles, MESH_CONVERT_MAX));
    } else {
      try {
        closed = await this.closingMesh((repair) => this.run({ command: 'mesh.convert', params: { body, tolerance: MESH_TOLERANCE, ...repair } }));
      } catch (error) {
        // SolidCraft's own limit, should the measure not have told the triangles: "the mesh has 442898 triangles, more than the 50000 conversion can take" (0.49.0).
        const limit = /the mesh has (\d+) triangles, more than the (\d+) conversion can take/.exec((error as Error).message);
        if (!limit) throw error;
        ({ closed, ...reduced } = await this.reduceAndConvert(body, Number(limit[1]), Math.min(Number(limit[2]), MESH_CONVERT_MAX)));
      }
    }
    const after = await measure(reduced?.body ?? body);
    const [v0, v1] = [before?.volume_mm3, after?.volume_mm3];
    const change = typeof v0 === 'number' && typeof v1 === 'number' && v0 > 0 ? `volume ${v0.toFixed(1)} → ${v1.toFixed(1)} mm³ (${(((v1 - v0) / v0) * 100).toFixed(3)} %)` : 'volume not measured';
    this.options.log(`converted the mesh "${body}"${reduced ? ` as "${reduced.body}"` : ''} within ${MESH_TOLERANCE}${closed ? ', closing it first' : ''}: ${change}, faces ${JSON.stringify(after?.face_types ?? null)}`);
    return { change: typeof v0 === 'number' && typeof v1 === 'number' && v0 > 0 ? ((v1 - v0) / v0) * 100 : null, ...(closed ? { closed } : {}), ...(reduced ? { reduced } : {}) };
  }

  /**
   * Converts with `convert`, and once more with `repair` when SolidCraft refuses the mesh as open: it then fills the holes and
   * puts doubled, flipped and stray triangles right (0.77.0: 11 of 13 small test meshes, not the two lone sheets). True when it had to.
   */
  private async closingMesh(convert: (repair: { repair?: true }) => Promise<void>): Promise<boolean> {
    try {
      await convert({});
      return false;
    } catch (error) {
      if (!(error as Error).message.includes('must be closed')) throw error;
      await convert({ repair: true });
      return true;
    }
  }

  /**
   * A mesh with more triangles than {@link MESH_CONVERT_MAX} is reduced to `to` in its place (mesh.reduce `replace_source`,
   * 0.75) and converted. An older SolidCraft passes over `replace_source` and makes a copy: that is converted and the original
   * removed, in one batch that is taken back whole. If converting fails the reduce is undone too.
   * Measured on a sphere of 443 000 triangles (0.49.0): 3 s to reduce, 6 s to convert, the volume 0.03 % under the mesh's.
   */
  private async reduceAndConvert(body: string, from: number, to: number): Promise<{ from: number; to: number; body: string; closed: boolean }> {
    this.options.log(`the mesh "${body}" has ${String(from)} triangles, more than ${String(to)} PartBuddy converts: reducing it first`);
    const batch = await this.requester().request<BatchResult>('engine.batch', { commands: [{ command: 'mesh.reduce', params: { body, triangle_count: to, replace_source: true } }], rollback: false }, 10 * 60 * 1000);
    if (batch.failed) throw new Error(`mesh.reduce failed: ${batch.failed.error}`);
    const copy = (batch.results[0] as { created_bodies?: unknown } | undefined)?.created_bodies;
    const name = Array.isArray(copy) && typeof copy[0] === 'string' ? copy[0] : body;
    let closed: boolean;
    try {
      closed = await this.closingMesh(async (repair) => {
        const rest = await this.requester().request<BatchResult>(
          'engine.batch',
          { commands: [{ command: 'mesh.convert', params: { body: name, tolerance: MESH_TOLERANCE, ...repair } }, ...(name === body ? [] : [{ command: 'solid.remove', params: { bodies: [body] } }])], rollback: true },
          10 * 60 * 1000,
        );
        if (rest.failed) throw new Error(`mesh.convert failed: ${rest.failed.error}`);
      });
    } catch (error) {
      // The reduced mesh stays out of the user's way: the reduce is taken back as well.
      await this.requester().request('engine.batch', { commands: [{ command: 'edit.undo', params: {} }], rollback: false }, 60_000).catch(() => undefined);
      await this.engine?.changed();
      throw error;
    }
    await this.engine?.changed();
    return { from, to, body: name, closed };
  }


  /**
   * Cuts a closed mesh (the fit hull of a scan, an STL in millimetres) out of a body: inserted, turned into faces, taken
   * off, all in one step of the work log; refused, the design stays as it was. SolidCraft can hang on such a cut (a hull of
   * 46,000 triangles had no answer after 100 s, 0.77.0), and a request it no longer waits for goes on in the engine: past
   * `limit` the engine is ended and starts again with the design as saved before the cut. Answers the revision with the
   * pocket in it, null when it was not cut in time.
   */
  async cutPocket(body: string, stl: Uint8Array, name: string, limit = 4 * 60 * 1000): Promise<number | null> {
    await this.probing;
    await this.saveNow();
    const engine = this.engine;
    const folder = join(this.options.cacheDir, `pocket-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
    await mkdir(folder, { recursive: true });
    // SolidCraft names the body after the file, so the whole pocket is one batch: refused, it is taken back whole, and
    // nothing the user does meanwhile (hiding a body) comes between its steps. The names are read anew: the mirror may
    // not know a hull an undo brought back, and the cut would take that one.
    const { bodies } = await this.requester().request<{ bodies: { name: string }[] }>('document.inspect', {}, 30_000);
    const tool = freeBodyName(name, bodies.map((entry) => entry.name));
    const file = join(folder, `${tool}.stl`);
    const until = Date.now() + limit;
    try {
      await writeFile(file, stl);
      const cut = await this.requester().request<BatchResult>(
        'engine.batch',
        {
          commands: [
            insertCommand('mesh', file),
            { command: 'mesh.convert', params: { body: tool, tolerance: MESH_TOLERANCE } },
            { command: 'solid.combine', params: { target: body, tools: [tool], operation: 'cut', keep_tools: false } },
          ],
          rollback: true,
          allow_paths: [this.options.cacheDir],
        },
        limit,
      );
      await this.engine?.changed();
      if (cut.failed) throw new Error(cut.failed.error);
      return (await this.history()).revision;
    } catch (error) {
      if (Date.now() < until) throw error;
      this.options.log(`a pocket was not cut within ${String(limit / 1000)} s${engine ? ': SolidCraft is ended and started again' : ''}`);
      await engine?.kill();
      return null;
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  }

  /** Keeps a cut through a scan as a sketch named after `name`, and as a body when `request` says so; refused, nothing is left. */
  async addScanSketch(request: ScanSketchRequest, name: string, bodyName: string): Promise<{ sketch: string; body: string | null; profiles: number }> {
    await this.probing;
    const structure = this.latest?.structure;
    // SolidCraft refuses a name another feature has.
    const sketch = freeBodyName(name, [...(structure?.features ?? []), ...(structure?.sketches ?? [])].map((entry) => entry.name));
    const body = request.extrude ? freeBodyName(bodyName, this.bodyNames()) : null;
    const steps = scanSketchSteps(request, sketch, body);
    const reply = await this.requester().request<BatchResult>('engine.batch', { commands: steps, rollback: true }, 2 * 60 * 1000);
    await this.engine?.changed();
    if (reply.failed) throw new Error(reply.failed.error);
    const finished = reply.results[steps.findIndex((step) => step.command === 'sketch.finish')] as { profiles?: unknown } | undefined;
    return { sketch, body, profiles: count(finished?.profiles) };
  }

  /** Builds a drawer insert named after `name`, its sketches after `parts`; refused, nothing is left. */
  async addScanInsert(request: ScanInsertRequest, name: string, parts: { block: string; pocket: string; grip: string }): Promise<{ body: string; revision: number }> {
    await this.probing;
    const structure = this.latest?.structure;
    const taken = [...(structure?.features ?? []), ...(structure?.sketches ?? [])].map((entry) => entry.name);
    const body = freeBodyName(name, this.bodyNames());
    const free = (part: string) => freeBodyName(part, taken);
    const commands = scanInsertSteps(request, body, { block: free(parts.block), pocket: free(parts.pocket), grip: free(parts.grip) });
    const reply = await this.requester().request<BatchResult>('engine.batch', { commands, rollback: true }, 2 * 60 * 1000);
    await this.engine?.changed();
    if (reply.failed) throw new Error(reply.failed.error);
    return { body, revision: (await this.history()).revision };
  }

  /**
   * Lofts a body through the rings of a free form of a scan; refused, nothing is left. Null when SolidCraft did not finish
   * in time (20 rings take 3 to 12 s): it is ended and started again, and the design is as before.
   */
  async addScanFreeform(request: ScanFreeformRequest, name: string, limit = 3 * 60 * 1000): Promise<{ body: string; revision: number } | null> {
    await this.probing;
    await this.saveNow();
    const engine = this.engine;
    const structure = this.latest?.structure;
    const taken = [...(structure?.features ?? []), ...(structure?.sketches ?? [])].map((entry) => entry.name);
    const body = freeBodyName(name, [...taken, ...this.bodyNames()]);
    const sketches = request.rings.reduce<string[]>((all, _, i) => [...all, freeBodyName(`${body} ${String(i + 1)}`, [...taken, ...all])], []);
    const until = Date.now() + limit;
    try {
      const reply = await this.requester().request<BatchResult>('engine.batch', { commands: scanFreeformSteps(request, sketches, body), rollback: true }, limit);
      await this.engine?.changed();
      if (reply.failed) throw new Error(reply.failed.error);
      return { body, revision: (await this.history()).revision };
    } catch (error) {
      if (Date.now() < until) throw error;
      this.options.log(`a free form was not lofted within ${String(limit / 1000)} s${engine ? ': SolidCraft is ended and started again' : ''}`);
      await engine?.kill();
      return null;
    }
  }

  /**
   * Repairs an imported part (`body.repair`, audit S-25): sews free edges within SolidCraft's 0.2 mm and patches the holes
   * left, one undoable feature. True when the part is closed afterwards. SolidCraft refuses, with why, when nothing applies.
   * The gaps are sewn first (refused as "nothing sewn: the free edges bound holes …" when there are only holes), then the
   * holes are patched by hand (patchHoles), and only what is left open goes to SolidCraft's own `patch_holes`: that one domes
   * a flat hole. Measured on the wall holder with one of its 29 faces taken out (30.12.2026, 0.77.0): by hand each at the
   * part's volume (48 587 to 48 590 mm³), `patch_holes` up to 0.8 % more, but it also closes curved holes; together all 29
   * (0.49.0: 25).
   */
  async repairBody(body: string): Promise<boolean> {
    await this.probing;
    const sewn = await this.sewBody(body, false);
    if (sewn.refused !== null && !sewn.refused.includes('bound holes')) throw new Error(`body.repair failed: ${sewn.refused}`);
    if (sewn.closed || (await this.patchHoles(body))) return true;
    const patched = await this.sewBody(body, true);
    // Something was sewn, though not closed: the part is better than it was, and that is no failure.
    if (patched.refused !== null && sewn.refused !== null) throw new Error(`body.repair failed: ${patched.refused}`);
    return patched.closed;
  }

  /** One `body.repair`: whether the part is closed, or why SolidCraft refused. */
  private async sewBody(body: string, patchHoles: boolean): Promise<{ closed: boolean; refused: string | null }> {
    const reply = await this.requester().request<BatchResult>('engine.batch', { commands: [{ command: 'body.repair', params: { body, patch_holes: patchHoles } }], rollback: false }, 10 * 60 * 1000);
    if (reply.failed) return { closed: false, refused: reply.failed.error };
    await this.engine?.changed();
    const repair = (reply.results[0] as { repair?: { closed?: unknown } } | undefined)?.repair;
    this.options.log(`repaired the part "${body}": ${JSON.stringify(repair ?? null).slice(0, 500)}`);
    return { closed: repair?.closed === true, refused: null };
  }

  /**
   * The holes of an open part patched by hand: each closed loop of free edges (holeLoops.ts) gets a face (`surface.patch
   * {edges}`), and the patches are sewn into the part (`surface.stitch`). Tried first and kept only when the part is
   * closed afterwards; else it stays as it was and false comes back.
   */
  private async patchHoles(body: string): Promise<boolean> {
    const long = 10 * 60 * 1000;
    const read = await this.requester().request<BatchResult>('engine.batch', { commands: [{ command: 'model.edges', params: { body } }], rollback: false }, 60_000);
    const loops = read.failed ? [] : holeLoops(edgesOf(read.results[0]));
    if (loops.length === 0) {
      this.options.log(`no closed loop of free edges on "${body}" to patch${read.failed ? `: ${read.failed.error}` : ''}`);
      return false;
    }
    const names = loops.map((_, i) => `${body} patch ${String(i + 1)}`);
    const steps = [
      ...loops.map((edges, i) => ({ command: 'surface.patch', params: { body, edges, body_name: names[i] } })),
      { command: 'surface.stitch', params: { bodies: [body, ...names], tolerance: STITCH_TOLERANCE } },
    ];
    // On trial, ended by a step that fails on purpose, so SolidCraft takes it all back.
    const trial = await this.requester().request<BatchResult>(
      'engine.batch',
      { commands: [...steps, { command: 'inspect.measure', params: { bodies: [body] } }, { command: 'sketch.inspect', params: { sketch: 2147483647 } }], rollback: true },
      long,
    );
    const finished = trial.failed?.index === steps.length + 1;
    const closed = finished && (trial.results[steps.length] as { bodies?: { closed?: unknown }[] } | undefined)?.bodies?.[0]?.closed === true;
    this.options.log(`patching ${String(loops.length)} hole(s) of "${body}" by hand ${closed ? 'closes it' : `leaves it open${finished ? '' : `: ${(trial.failed?.error ?? 'no answer').slice(0, 300)}`}`}`);
    if (!closed) return false;
    const built = await this.requester().request<BatchResult>('engine.batch', { commands: steps, rollback: true }, long);
    if (built.failed) throw new Error(`patching the holes failed: ${built.failed.error}`);
    await this.engine?.changed();
    return true;
  }

  /**
   * Tries a new value for the selected edge length or radius without changing the design (the
   * dimension field, M1b). A probe moves SolidCraft's revision although the design is the same;
   * the headless engine records that quietly, so nothing is mirrored again.
   */
  probeDimension(target: DimensionTarget, current: number, value: number): Promise<ProbeResult> {
    const run = this.probing.then(async () => {
      try {
        return await this.dimensions.probe(target, current, value);
      } finally {
        await this.engine?.unchanged().catch(() => undefined);
      }
    });
    this.probing = run.catch(() => undefined);
    return run;
  }

  /**
   * One step of a dimension search after its answer (DimensionService.probe), queued behind every trial asked for by
   * then, and queued again at the end while it says there is more: previews, the light and joint runs wait at most one
   * try for it (the change and its undo, two rebuilds: 2.3 to 13 s on the housing template, the design read in the same
   * batch). The assistant's calls do not wait for it; each try reads the design in the try's batch (DimensionService.attempt).
   */
  private probeLater(step: () => Promise<boolean>): void {
    const run = this.probing.then(async () => {
      try {
        return await step();
      } finally {
        await this.engine?.unchanged().catch(() => undefined);
      }
    });
    this.probing = run.catch(() => undefined);
    run.then(
      (more) => {
        if (more) this.probeLater(step);
      },
      (error: unknown) => {
        this.options.log(`Warning: the dimension search after its answer stopped: ${(error as Error).message.slice(0, 200)}`);
      },
    );
  }

  /** Sets the parameter the probe found (the user pressed Enter); the change is mirrored as usual. */
  async applyDimension(parameter: string, value: number, factor: 1 | 2, keepFitMark = false): Promise<void> {
    await this.probing;
    await this.dimensions.apply(parameter, value, factor, keepFitMark);
    await this.engine?.changed();
  }

  /** The user confirmed an assumed size: its mark goes, the value stays. */
  async confirmParameter(parameter: string): Promise<void> {
    await this.probing;
    await this.dimensions.confirm(parameter);
    await this.engine?.changed();
  }

  /** The user parameters of the design for the parameter panel; reading changes nothing. */
  async parameters(): Promise<DesignParameter[]> {
    await this.probing;
    return this.dimensions.userParameters();
  }

  /** One trial at a time, like the dimension probes; the headless engine records the moved revision quietly. */
  private trial<T>(what: string, work: () => Promise<T>): Promise<T> {
    const run = this.probing.then(async () => {
      // Everything after a trial waits for it: one that hangs is worth a line in the log.
      const started = performance.now();
      const slow = setTimeout(() => {
        this.options.log(`a trial (${what}) is still running after 20 s`);
      }, 20_000);
      try {
        return await work();
      } finally {
        await this.engine?.unchanged().catch(() => undefined);
        clearTimeout(slow);
        const took = performance.now() - started;
        if (took > 20_000) this.options.log(`a trial (${what}) took ${String(Math.round(took / 1000))} s`);
      }
    });
    this.probing = run.catch(() => undefined);
    return run;
  }

  previewAction(action: DesignAction): Promise<ActionPreview> {
    return this.trial('action preview', () => this.actions.preview(action));
  }

  /** The paper template of a body (ActionService.paperTemplate), written to `target`; the design is left as it was. */
  async paperTemplate(body: string, others: readonly string[], normal: readonly number[], german: boolean, target: string): Promise<void> {
    await this.probing;
    const file = join(this.options.cacheDir, `paper-${Date.now().toString(36)}.pdf`);
    try {
      await this.actions.paperTemplate(body, others, normal, german, file);
      await copyFile(file, target);
    } finally {
      await rm(file, { force: true });
    }
  }

  /**
   * A fit test (ActionService.fitTest) as a 3MF at `target`: the bodies cut to their boxes, each lying as it will in the
   * real print (`faces`: the print faces by body), or the fit would not be the same. Parts printed as one piece stay one
   * object, and so do the pieces of a body that fell apart. Returns the body whose slanted print face rules it out, or
   * null once written; the design is left as it was.
   */
  fitTest(pieces: readonly FitPiece[], faces: Readonly<Record<string, string>>, target: string): Promise<string | null> {
    return this.trial('fit test', async () => {
      const printed: Record<string, { body: string; face: string }> = {};
      for (const { body } of pieces) {
        const group = this.latest?.structure.printGroups?.find((names) => names.includes(body)) ?? [body];
        const on = group.find((name) => faces[name]);
        if (on) printed[body] = { body: on, face: faces[on] ?? '' };
      }
      const file = join(this.options.cacheDir, `fit-${Date.now().toString(36)}.3mf`);
      try {
        const made = await this.actions.fitTest(pieces, printed, file);
        if ('slanted' in made) return made.slanted;
        const bodies = pieces.map((piece) => piece.body);
        const together = this.groupsAmong(bodies);
        const alone = bodies.filter((body) => !together.some((group) => group.includes(body))).map((body) => [body]);
        const groups = [...together, ...alone].map((group) => group.flatMap((body) => made.parts[body] ?? []));
        const exported = await readFile(file);
        await writeFile(target, (await joinPieces(exported, groups, made.downs)) ?? exported);
        return null;
      } finally {
        await rm(file, { force: true });
      }
    });
  }

  /** The assembly sheet of the exploded parts (ActionService.assemblySheet), written to `target`; the design is left as it was. */
  async assemblySheet(moves: readonly ExplodedBody[], german: boolean, target: string, notes: readonly string[] = []): Promise<void> {
    await this.probing;
    const file = join(this.options.cacheDir, `assembly-${Date.now().toString(36)}.pdf`);
    try {
      await this.actions.assemblySheet(moves, german, file, notes);
      await copyFile(file, target);
    } finally {
      await rm(file, { force: true });
    }
  }

  /** A GIF of the joints playing (ActionService.motionGif), written to `target`; the design is left as it was. */
  async motionGif(study: GifStudy, target: string): Promise<void> {
    await this.probing;
    const file = join(this.options.cacheDir, `motion-${Date.now().toString(36)}.gif`);
    try {
      await this.actions.motionGif(study, file);
      await copyFile(file, target);
    } finally {
      await rm(file, { force: true });
    }
  }

  async applyAction(action: DesignAction): Promise<void> {
    await this.probing;
    await this.actions.apply(action);
    await this.engine?.changed();
  }

  /**
   * How a bold text is set in a family (decided 2026-11-09): SolidCraft takes some families with
   * `bold` (Bahnschrift, a variable font, whose "Bahnschrift Bold" it does not know) and others only
   * by their bold face's full name (Segoe Print). Tried once per family, the answer kept.
   */
  private boldFonts = new Map<string, { font: string; bold: boolean }>();

  private async boldFont(font: string | undefined, bold: boolean | undefined, boldFace: string | undefined): Promise<{ font?: string; bold?: boolean }> {
    if (!font || !bold || !boldFace) return { ...(font !== undefined ? { font } : {}), ...(bold !== undefined ? { bold } : {}) };
    const known = this.boldFonts.get(font);
    if (known) return known;
    const tried = await this.trialSteps([
      { command: 'sketch.create', params: { plane: { origin: [0, 0, 0], x_dir: [1, 0, 0], y_dir: [0, 1, 0] }, project_edges: false } },
      { command: 'sketch.text', params: { text: 'A', at: [0, 0], height: 5, font, bold: true } },
    ]);
    const chosen = tried ? { font, bold: true } : { font: boldFace, bold: false };
    this.options.log(`bold text in ${font}: ${tried ? 'the family with bold' : `its face "${boldFace}"`}`);
    this.boldFonts.set(font, chosen);
    return chosen;
  }

  /** A text block with its bold font settled; other blocks as they are. */
  private async boldBlock(block: FeatureBlock): Promise<FeatureBlock> {
    if (block.block !== 'text') return block;
    const { boldFace, ...rest } = block;
    return { ...rest, ...(await this.boldFont(block.font, block.bold, boldFace)) };
  }

  /** A text change with its bold font settled. */
  private async boldMove(move: LogoMoveRequest): Promise<LogoMoveRequest> {
    if (!move.text) return move;
    const { boldFace, ...text } = move.text;
    return { ...move, text: { ...text, ...(await this.boldFont(text.font, text.bold, boldFace)) } };
  }

  /** A function block (F1) on trial for the ghost, like an action. */
  async previewBlock(given: FeatureBlock, printer?: ToolPrinter): Promise<ActionPreview> {
    // Each step's time, said when the whole took more than a second (audit N-nach-5: a text ghost took 30 s, cause not known).
    const times: string[] = [];
    const timed = async <T>(what: string, work: () => Promise<T>): Promise<T> => {
      const started = performance.now();
      try {
        return await work();
      } finally {
        times.push(`${what} ${String(Math.round(performance.now() - started))} ms`);
      }
    };
    const started = performance.now();
    const block = await timed('font', () => this.boldBlock(given));
    return this.trial('block preview', async () => {
      times.push(`queued ${String(Math.round(performance.now() - started))} ms`);
      try {
        return await this.blockPreview(block, timed, printer);
      } finally {
        const took = performance.now() - started;
        if (took > 1000) this.options.log(`${block.block} preview took ${String(Math.round(took))} ms: ${times.join(', ')}`);
      }
    });
  }

  private async blockPreview(block: FeatureBlock, timed: <T>(what: string, work: () => Promise<T>) => Promise<T>, printer?: ToolPrinter): Promise<ActionPreview> {
    const placed = await timed('centre', () => this.centredBlock(block));
    const sketch = await timed('sketch name', () => this.sketchOf(placed));
    const { steps, unmeasured, wall } = await timed('steps', () => this.actions.blockSteps(placed, sketch, (line) => this.options.log(line), printer));
    // Said with the thickness and the way out; SolidCraft's own refusal names neither.
    const thin = headLimit(placed, wall, printer ?? DEFAULT_PRINTER);
    if (thin) return { ok: false, error: limitRefusal(thin) };
    // A snap fit's root radius, tried on its own: the form says when it comes out smaller or not at all (review of BC-17 S4).
    const root = placed.block === 'snapFit' ? { applied: await timed('root', () => this.actions.rootOf(placed, steps)), wanted: snapRoot(placed) } : undefined;
    const preview = await timed('trial', () => this.actions.previewSteps(placed.block === 'snapFit' && root?.applied ? [...steps, ...rootFillet(placed)] : steps, blockBodies(placed)));
    // The panel shows a short reason; the log keeps SolidCraft's own words.
    if (!preview.ok) this.options.log(`${block.block} preview refused: ${preview.error}`);
    // A cut whose reach could not be measured goes through all: the panel says so (audit W2).
    return preview.ok ? { ...preview, ...(unmeasured ? { unmeasured: true as const } : {}), ...(root ? { root } : {}) } : preview;
  }

  /** A logo's or text's sketch name, one no other has: it can be moved on its own later, and SolidCraft 0.44 refuses a name twice. */
  private async sketchOf(block: FeatureBlock): Promise<string | undefined> {
    if (block.block === 'logo') return uniqueLogoName(block.name, await this.actions.sketchNames());
    if (block.block === 'text') return uniqueLogoName(block.text, await this.actions.sketchNames(), TEXT_PREFIX);
    return undefined;
  }

  /** A logo "on the face's middle": its point moved there before it is built, so the ghost shows it there too. */
  private async centredBlock(block: FeatureBlock): Promise<FeatureBlock> {
    if (block.block !== 'logo' || !block.centre) return block;
    const plane = planeAt(block.point, block.normal);
    const [faces, edges] = await this.actions.run([
      { command: 'model.faces', params: { body: block.body } },
      { command: 'model.edges', params: { body: block.body } },
    ]);
    const host = hostFace(plane, [{ body: block.body, faces, edges }]);
    if (!host) throw new Error('no flat face at the point to centre the logo on');
    const [du, dv] = centring(host.extent, 'both');
    return { ...block, point: movedPlane(plane, du, dv).origin };
  }

  /** Builds a function block; for a snap fit whose root stays sharp says so, for the form to tell (second review of BC-17). */
  async applyBlock(given: FeatureBlock, printer?: ToolPrinter, name?: string): Promise<{ rootSharp: true } | null> {
    let block = await this.boldBlock(given);
    await this.probing;
    const sketch = await this.sketchOf(block);
    block = await this.centredBlock(block);
    const { steps: built } = await this.actions.blockSteps(block, sketch, (line) => this.options.log(line), printer);
    // A block from the interface gets readable feature names, as the assistant's do ("Hole1" otherwise; usability U-22).
    const steps = named(built, name);
    // A snap fit's root radius, tried first and built as a step of its own: where SolidCraft refuses it or rounds other edges,
    // the hook stays without it (audit MV-10, review of BC-17 S4); the form said so on its trial.
    const root = block.block === 'snapFit' ? await this.actions.rootOf(block, steps) : null;
    const record = await watchBuild((commands) => this.actions.run(commands), this.options.intent, (line) => this.options.log(line));
    const warned = await this.actions.applySteps(steps);
    let sharp = block.block === 'snapFit' && root === null;
    if (sharp) this.options.log(`snapFit on ${block.body}: root not rounded (SolidCraft refused it on trial, or rounded other edges)`);
    if (block.block === 'snapFit' && root !== null)
      warned.push(
        // Both edges in one batch: refused, SolidCraft rolls back both and the hook stands as built.
        ...(await this.actions.applySteps(rootFillet(block)).catch((cause: unknown) => {
          this.options.log(`snapFit on ${block.body}: root not rounded though its trial was (${(cause as Error).message.slice(0, 200)})`);
          sharp = true;
          return [];
        })),
      );
    for (const warning of warned) this.options.log(`${block.block} on ${block.body}: SolidCraft warns: ${warning}`);
    // A logo in colours: pieces a cut split off get their colour too.
    const layers = block.block === 'logo' ? colourLayers(block) : [];
    if (layers.length > 0) {
      const coloured = await this.actions.colourSplitPieces(layers);
      if (coloured > 0) this.options.log(`coloured the pieces of ${String(coloured)} split logo bodies`);
    }
    await record(plannedBlock(block));
    await this.engine?.changed();
    return sharp ? { rootSharp: true } : null;
  }

  /** The placed logo at a picked point, for the logo controls of the selection dock; reading changes nothing. */
  private logoReads = 0;

  logoAt(point: [number, number, number]): Promise<LogoSpot | null> {
    // In line with the trials: a read between a trial's steps and its undo would see the trial.
    // Only the newest pick is read; picks clicked meanwhile are already gone from the dock.
    const id = ++this.logoReads;
    const read = this.probing.then(async () => {
      if (id !== this.logoReads) return null;
      const started = performance.now();
      let calls = 0;
      const spot = await logoAt((commands) => {
        calls += commands.length;
        return this.actions.run(commands);
      }, point).catch((error: unknown) => {
        this.options.log(`logo read failed after ${String(Math.round(performance.now() - started))} ms: ${(error as Error).message}`);
        throw error;
      });
      this.options.log(`logo read: ${spot ? spot.logo : 'none'}, ${String(calls)} engine commands in ${String(Math.round(performance.now() - started))} ms`);
      return spot && { logo: spot.logo, offset: spot.offset, origin: spot.plane.origin, xDir: spot.plane.x_dir, yDir: spot.plane.y_dir, box: spot.box, depth: spot.depth, angle: spot.angle, outline: spot.outline, text: spot.text };
    });
    this.probing = read.catch(() => undefined);
    return read;
  }

  /** A logo moved on trial: its sketches redefined, the part and its colour bodies exported for the ghost. */
  async previewLogoMove(given: LogoMoveRequest): Promise<ActionPreview> {
    const move = await this.boldMove(given);
    return this.trial('logo preview', async () => {
      const planned = await planLogoMove((commands) => this.actions.run(commands), move.logo, move);
      return this.actions.previewSteps(planned.steps, planned.bodies);
    });
  }

  async moveLogo(given: LogoMoveRequest): Promise<void> {
    const move = await this.boldMove(given);
    await this.probing;
    const planned = await planLogoMove((commands) => this.actions.run(commands), move.logo, move);
    // Already where it should be (centred twice): nothing to do.
    if (planned.steps.length === 0) return;
    await this.actions.applySteps(planned.steps);
    await this.engine?.changed();
  }

  measure(items: MeasureItem[]): Promise<MeasureResult> {
    return this.trial('measure', () => this.actions.measure(items));
  }

  wallAt(body: string, point: [number, number, number]): Promise<WallResult> {
    return this.trial('wall', () => this.actions.wallAt(body, point));
  }

  /** Drives one value of a joint (ADR 0027); SolidCraft clamps it to the limits and the mirror shows where the parts stand. */
  async driveJoint(joint: number, index: number, value: number): Promise<void> {
    // In line with the trials, not only after the one running: a sweep that tries a snap fit poses the joint at its
    // limit and puts it back where it stood, and a drive between its steps would be taken back with it.
    const run = this.probing.then(() => this.actions.applySteps([{ command: 'joint.drive', params: { joint, index, value, quiet: true } }]));
    this.probing = run.then(
      () => undefined,
      () => undefined,
    );
    await run;
    await this.engine?.changed();
  }

  /** Where parts stop each joint value on its way to a limit (ADR 0027, `joint.sweep`), the other joints as designed; the design stays as it is. */
  sweepJoints(sweeps: JointSweep[]): Promise<JointSweepResult> {
    return this.trial('joint sweep', async () => this.actions.sweepJoints(sweeps, (line) => this.options.log(line), await this.rest()));
  }

  /** Overlaps and gaps narrower than `gap` between the bodies as they print (F2, `inspect.clearance`). */
  clearance(bodies: string[], gap: number): Promise<ClearanceResult> {
    return this.trial('clearance', async () => this.actions.clearance(bodies, gap, await this.rest()));
  }

  /**
   * Runs engine steps on trial (ADR 0017): a failing last step makes SolidCraft undo the whole
   * batch, undo history included, and still return the results before it. Null when one of the
   * given steps failed.
   */
  trialSteps(steps: { command: string; params: Record<string, unknown> }[]): Promise<unknown[] | null> {
    return this.trial('steps', async () => {
      const reply = await this.requester().request<BatchResult & { failed?: { index: number } }>(
        'engine.batch',
        { commands: [...steps, { command: 'sketch.inspect', params: { sketch: 2147483647 } }], rollback: true },
        60_000,
      );
      return reply.failed?.index === steps.length ? reply.results.slice(0, steps.length) : null;
    });
  }

  /** The design's document id and `document.metadata`, where the notes live (ADR 0020). */
  async readMetadata(): Promise<{ documentId: string; metadata: unknown }> {
    const batch = await this.requester().request<BatchResult>(
      'engine.batch',
      { commands: [{ command: 'document.revision', params: {} }, { command: 'document.metadata', params: {} }], rollback: false },
      30_000,
    );
    if (batch.failed) throw new Error(`${batch.failed.command} failed: ${batch.failed.error}`);
    const head = batch.results[0] as { document_id?: unknown } | undefined;
    if (typeof head?.document_id !== 'string') throw new Error('document.revision returned no document id');
    return { documentId: head.document_id, metadata: (batch.results[1] as { metadata?: unknown } | undefined)?.metadata ?? {} };
  }

  /** Sets or removes (null) metadata keys in one undo step; mirrored like any change. */
  writeMetadata(values: Record<string, unknown>): Promise<void> {
    return this.run({ command: 'document.metadata.set', params: { values } });
  }

  /** Tries a parameter value for the ghost of a dimension label (M2b-3); the design stays as it is. */
  probeParameter(parameter: string, value: number, body: string | null): ReturnType<DimensionService['previewParameter']> {
    return this.trial('parameter probe', () => this.dimensions.previewParameter(parameter, value, body));
  }

  /**
   * The dimensions of the given features, or of every active one, placed in the view (M2b-3,
   * ADR 0020): their inputs from `timeline.inspect` and, for a sketch or a feature built on one,
   * the sketch's dimensions from `sketch.inspect`.
   */
  async dimensionMarks(features: number[] | 'all'): Promise<DimensionMark[]> {
    const requester = this.requester();
    const head = await requester.request<BatchResult>(
      'engine.batch',
      { commands: [{ command: 'document.inspect', params: {} }, { command: 'parameters.list', params: {} }], rollback: false },
      60_000,
    );
    if (head.failed) throw new Error(`${head.failed.command} failed: ${head.failed.error}`);
    const inspect = (head.results[0] ?? {}) as {
      timeline?: { id?: unknown; name?: unknown; type?: unknown; suppressed?: unknown; rolled_back?: unknown }[];
      sketches?: { id?: unknown; name?: unknown }[];
      bodies?: { name?: unknown; feature?: unknown; visible?: unknown }[];
    };
    const parameters = (((head.results[1] ?? {}) as { parameters?: unknown[] }).parameters ?? []).filter(
      (entry): entry is RawParameter =>
        typeof entry === 'object' && entry !== null && typeof (entry as RawParameter).name === 'string' && typeof (entry as RawParameter).expression === 'string',
    );
    const active = (inspect.timeline ?? []).filter((entry) => Number.isInteger(entry.id) && entry.suppressed !== true && entry.rolled_back !== true);
    const wanted = (features === 'all' ? active : active.filter((entry) => features.includes(entry.id as number))).slice(0, 60);
    if (wanted.length === 0) return [];
    const timeline = await requester.request<BatchResult>(
      'engine.batch',
      { commands: wanted.map((entry) => ({ command: 'timeline.inspect', params: { feature: entry.id } })), rollback: false },
      60_000,
    );
    const inspected: RawFeature[] = wanted.map((entry, i) => {
      const result = (timeline.results[i] ?? {}) as { inputs?: unknown; definition?: unknown };
      return {
        id: entry.id as number,
        name: typeof entry.name === 'string' ? entry.name : `#${String(entry.id)}`,
        type: typeof entry.type === 'string' ? entry.type : '',
        inputs: Array.isArray(result.inputs) ? result.inputs : [],
        definition: typeof result.definition === 'object' && result.definition !== null ? (result.definition as Record<string, unknown>) : {},
      };
    });
    // Points kept as expressions (a box corner at "wall + hook_width") are evaluated by SolidCraft.
    const expressions = pointExpressions(inspected);
    const values = new Map<string, number>();
    if (expressions.length > 0) {
      const evaluated = await requester.request<BatchResult>(
        'engine.batch',
        { commands: expressions.map((expression) => ({ command: 'expr.evaluate', params: { expression, kind: 'length' } })), rollback: false },
        60_000,
      );
      expressions.forEach((expression, i) => {
        const result = (evaluated.results[i] ?? {}) as { ok?: unknown; value?: unknown };
        if (result.ok !== false && typeof result.value === 'number' && Number.isFinite(result.value)) values.set(expression, result.value);
      });
    }
    const raw = inspected.map((feature) => resolvePoints(feature, values));
    // Sketch features name their sketch; features built on a sketch carry its id.
    const sketchIdOf = (feature: RawFeature): number | null => {
      if (feature.type === 'Sketch') {
        const sketch = (inspect.sketches ?? []).find((entry) => entry.name === feature.name);
        return Number.isInteger(sketch?.id) ? (sketch?.id as number) : null;
      }
      return Number.isInteger(feature.definition.sketch) ? (feature.definition.sketch as number) : null;
    };
    const sketchIds = [...new Set(raw.map(sketchIdOf).filter((id): id is number => id !== null))];
    const sketches = new Map<number, RawSketch>();
    if (sketchIds.length > 0) {
      const read = await requester.request<BatchResult>(
        'engine.batch',
        { commands: sketchIds.map((sketch) => ({ command: 'sketch.inspect', params: { sketch } })), rollback: false },
        60_000,
      );
      sketchIds.forEach((id, i) => {
        const result = read.results[i];
        if (typeof result === 'object' && result !== null) sketches.set(id, result);
      });
    }
    const visible = (inspect.bodies ?? []).filter((body) => typeof body.name === 'string' && body.visible !== false);
    const bodyOf = (feature: RawFeature): string | null => {
      const named = feature.definition.body_names;
      if (Array.isArray(named) && typeof named[0] === 'string') return named[0];
      const made = visible.find((body) => body.feature === feature.id);
      if (made) return made.name as string;
      return visible.length === 1 ? (visible[0]?.name as string) : null;
    };
    const marks = new Map<string, DimensionMark>();
    for (const feature of raw) {
      const sketchId = sketchIdOf(feature);
      const sketch = sketchId !== null ? (sketches.get(sketchId) ?? null) : null;
      const body = bodyOf(feature);
      // One mark per parameter: a sketch shown with the feature built on it is listed once.
      const found = [...featureMarks(feature, parameters, sketch, body), ...(sketch ? sketchMarks(sketch, { id: feature.id, name: feature.name }, parameters, body) : [])];
      for (const mark of found) if (!marks.has(mark.parameter)) marks.set(mark.parameter, mark);
    }
    return [...marks.values()].slice(0, 400);
  }

  /** The file of the open design, or null while it has none (a new design before its first save). */
  designPath(): string | null {
    return this.currentFile;
  }

  /** Whether "Open in SolidCraft" is possible: the headless engine runs and holds the design. */
  canOpenInSolidCraft(): boolean {
    return this.actor.getSnapshot().value === 'connected' && this.engine?.isOpen === true && Boolean(this.options.projectsDir);
  }

  /**
   * "Open in SolidCraft": saves the headless design to the project folder, ends the engine and
   * opens that file in the SolidCraft window, which PartBuddy then follows over the control
   * channel. The user owns that window; once it closes, PartBuddy runs the engine again with
   * the file. Returns the file.
   */
  async openInSolidCraft(): Promise<string> {
    const engine = this.engine;
    const projects = this.options.projectsDir;
    if (!this.canOpenInSolidCraft() || !engine || !projects) throw new Error('SolidCraft (headless) is not running');
    if (this.autosaveTimer) {
      clearTimeout(this.autosaveTimer);
      this.autosaveTimer = null;
    }
    await this.autosaving;
    const file = this.designFile ?? this.designs?.newDesignFile(this.latest?.designName ?? '') ?? join(projects, 'Untitled.sc');
    await this.saveTo(engine, file);
    this.designFile = file;
    this.designs?.remember(file);
    this.currentFile = file;
    this.handoffFile = file;
    this.actor.send({ type: 'HANDOFF' });
    return file;
  }

  /**
   * Opens another project (B2): saves the open design, closes it, lets `prepare` work on the files
   * while nothing holds them (rename, copy, trash) and opens the project it returns, or a new empty
   * design for null. Only while PartBuddy runs SolidCraft without a window. When `prepare` fails,
   * the previous project opens again.
   */
  async switchProject(prepare: (current: string | null) => Promise<string | null>): Promise<void> {
    if (this.actor.getSnapshot().value !== 'connected' || !this.engine?.isOpen || !this.designs) {
      throw new Error('projects can be switched only while PartBuddy runs SolidCraft without a window');
    }
    if (this.autosaveTimer) {
      clearTimeout(this.autosaveTimer);
      this.autosaveTimer = null;
      await this.autosave();
    }
    await this.autosaving;
    this.reopen = prepare;
    this.actor.send({ type: 'REOPEN' });
  }

  /** The design file of the open project, once it has one. */
  projectFile(): string | null {
    return this.designFile;
  }

  status(): ConnectionStatus {
    const snapshot = this.actor.getSnapshot();
    const { context } = snapshot;
    // Nested states (starting.launching, starting.waiting) report as their parent.
    const state = typeof snapshot.value === 'string' ? snapshot.value : 'starting';
    const status: ConnectionStatus = { state, owned: context.owned, mirror: this.mirrorState };
    if (state === 'connected') status.engine = this.engine?.isOpen ? 'headless' : 'window';
    if (state === 'connected' && this.engine?.isOpen && this.saveState) status.save = this.saveState;
    if (state === 'connected' && this.engine?.isOpen && this.openWarnings.length > 0) status.openWarnings = this.openWarnings;
    if (state === 'connected' && this.engine?.isOpen && this.elsewhere) status.elsewhere = this.elsewhere;
    if (context.endpoint) status.port = context.endpoint.port;
    if (context.documentId !== null) status.documentId = context.documentId;
    if (context.revision !== null) status.revision = context.revision;
    const detail = state === 'connected' ? this.mirrorDetail : context.detail;
    if (detail) status.detail = detail.slice(0, 500);
    return status;
  }

  /**
   * Closes the connection. A SolidCraft that PartBuddy started is asked to quit (decided
   * 2026-11-04); it still asks the user about unsaved designs. One started elsewhere keeps running.
   */
  async shutdown(): Promise<void> {
    // Builds of standard parts end with PartBuddy, rather than run on without anyone to tell.
    this.references.stop?.();
    const client = this.client;
    const owned = this.actor.getSnapshot().context.owned;
    const engine = this.engine;
    this.actor.stop();
    if (engine) {
      // Keep the last change: save now instead of after the quiet time.
      if (this.autosaveTimer) {
        clearTimeout(this.autosaveTimer);
        this.autosaveTimer = null;
        await this.autosave();
      }
      await this.autosaving;
      await engine.close();
      this.engine = null;
    }
    if (client?.isOpen && owned) {
      try {
        await client.request('app.quit', {}, 5000);
      } catch (error) {
        this.options.log(`app.quit not confirmed: ${(error as Error).message}`);
      }
    }
    client?.close();
    this.client = null;
  }

  /** The connected engine: the headless one, or the SolidCraft window's control channel. */
  private requester(): ControlRequester {
    if (this.actor.getSnapshot().value !== 'connected') throw new Error('SolidCraft is not connected');
    if (this.engine?.isOpen) return this.engine.requester;
    if (this.client?.isOpen) return this.client;
    throw new Error('SolidCraft is not connected');
  }

  private runEdit(command: 'edit.undo' | 'edit.redo'): Promise<void> {
    return this.run({ command, params: {} });
  }

  /** Rolls the timeline back or forward, suppresses, renames or deletes a feature, removes a body (the user's timeline, M1c, A16). */
  timeline(command: TimelineCommand): Promise<void> {
    switch (command.action) {
      case 'rollTo':
        return this.run({ command: 'timeline.roll_to', params: { position: command.position } });
      case 'suppress':
        return this.run({ command: 'timeline.suppress', params: { feature: command.feature, suppressed: command.suppressed } });
      case 'rename':
        return this.run({ command: 'timeline.rename', params: { feature: command.feature, name: command.name } });
      // A sketch takes the features built on it along (SolidCraft 0.5x); Undo brings them back in one step.
      case 'delete':
        return this.run({ command: 'timeline.delete', params: { feature: command.feature } });
      case 'removeBody':
        return this.run({ command: 'solid.remove', params: { bodies: [command.body] } });
    }
  }

  /** What deleting a feature or sketch would take along or break (`timeline.dependents`, W4); read only. */
  async dependents(feature: number): Promise<Dependents> {
    const reply = await this.requester().request<BatchResult>('engine.batch', { commands: [{ command: 'timeline.dependents', params: { feature } }], rollback: false }, 30_000);
    if (reply.failed) throw new Error(reply.failed.error);
    const result = (reply.results[0] ?? {}) as { deleted_with_it?: unknown; would_fail?: unknown };
    const names = (value: unknown) => (Array.isArray(value) ? value.filter((name): name is string => typeof name === 'string').map((name) => name.slice(0, 200)).slice(0, 5000) : []);
    return { deletedWithIt: names(result.deleted_with_it), wouldFail: names(result.would_fail) };
  }

  /** Renames a body (the user's structure tree). */
  renameBody(body: string, name: string): Promise<void> {
    return this.run({ command: 'body.rename', params: { body, name } });
  }

  /** Gives bodies a colour, for null SolidCraft clears theirs (0.79.0), and sets metadata keys along with it: both or neither. */
  async colour({ bodies, colour }: Pick<ColourCommand, 'bodies' | 'colour'>, metadata?: Record<string, object>): Promise<void> {
    if (!metadata && colour === undefined) return;
    await this.probing;
    await this.actions.applySteps([
      ...(metadata ? [{ command: 'document.metadata.set', params: { values: metadata } }] : []),
      ...(colour === undefined ? [] : [{ command: 'appearance.assign', params: { bodies, color: colour } }]),
    ]);
    await this.engine?.changed();
  }

  /** Shows or hides bodies and sketches; the mirror shows only visible ones. */
  visibility(command: VisibilityCommand): Promise<void> {
    return this.run({ command: 'browser.visibility', params: { visible: command.visible, items: [...command.bodies, ...command.sketches] } });
  }

  /** Revision and undo history right now, for the work log (M2a). */
  async history(): Promise<DesignHistory> {
    const batch = await this.requester().request<BatchResult>(
      'engine.batch',
      { commands: [{ command: 'document.revision', params: {} }, { command: 'document.inspect', params: {} }], rollback: false },
      30_000,
    );
    if (batch.failed) throw new Error(`${batch.failed.command} failed: ${batch.failed.error}`);
    const head = batch.results[0] as { document_id?: unknown; revision?: unknown } | undefined;
    const inspect = batch.results[1] as { undo?: unknown; redo?: unknown; marker?: unknown } | undefined;
    if (typeof head?.document_id !== 'string' || typeof head.revision !== 'number') throw new Error('document.revision returned no revision');
    return { documentId: head.document_id, revision: head.revision, undo: count(inspect?.undo), redo: count(inspect?.redo), ...(Number.isInteger(inspect?.marker) ? { marker: inspect?.marker as number } : {}) };
  }

  /** Undo or Redo `count` times in one request ("go back to this state", M2a). */
  async travel(command: 'edit.undo' | 'edit.redo', count: number): Promise<void> {
    if (!Number.isInteger(count) || count < 1) return;
    await this.probing;
    const commands = Array.from({ length: count }, () => ({ command, params: {} }));
    const batch = await this.requester().request<{ failed?: { error: string } }>('engine.batch', { commands, rollback: false }, 10 * 60 * 1000);
    if (batch.failed) throw new Error(`${command} failed: ${batch.failed.error}`);
    await this.engine?.changed();
  }

  /** One engine command of the user, after any running trial; the change is mirrored as usual. */
  private async run(step: { command: string; params: Record<string, unknown> }): Promise<void> {
    await this.probing;
    const batch = await this.requester().request<{ failed?: { error: string } }>('engine.batch', { commands: [step], rollback: false }, 10 * 60 * 1000);
    if (batch.failed) throw new Error(`${step.command} failed: ${batch.failed.error}`);
    // The window reports the change with design.changed; the headless engine is asked.
    await this.engine?.changed();
  }

  private publish(): void {
    this.listeners.status(this.status());
  }

  private setSaveState(state: SaveState): void {
    if (this.saveState === state) return;
    this.saveState = state;
    this.publish();
  }

  private setMirror(state: Mirror, detail: string | null): void {
    this.mirrorState = state;
    this.mirrorDetail = detail;
    this.publish();
  }

  private discover(): DiscoveryResult {
    const running = findRunning(this.options.environment);
    if (running.found) return { kind: 'running', endpoint: running.endpoint };
    // The launch port may hold an app whose discovery file was replaced by a later one.
    const onLaunchPort = endpointForPort(this.options.environment, this.options.launchPort);
    if (onLaunchPort.found) return { kind: 'running', endpoint: onLaunchPort.endpoint };
    if (!findExecutable(this.options.environment)) return { kind: 'notInstalled' };
    return { kind: 'notRunning' };
  }

  private async launchHeadless(executable: string): Promise<Launched> {
    const launchedAt = Date.now();
    const cli = cliBeside(executable);
    if (!existsSync(cli)) throw new Error('SolidCraft is installed without solidcraft-cli');
    // The automatic search may find an old install the settings warn about: it is not run (audit S-24). A version that does
    // not answer goes on as before. shortcut: a SolidCraft window the user opened is connected without this check.
    const version = await readVersion(cli);
    if (supportOf(version) === 'tooOld') throw new Error(`SolidCraft ${version ?? ''} is too old: PartBuddy needs ${MINIMUM_VERSION} or newer (Settings, SolidCraft)`);
    const allowPaths = [this.options.cacheDir, ...(this.options.projectsDir ? [this.options.projectsDir] : [])];
    // Notes from before projects (B2) may name a design in PartBuddy's own folder.
    if (this.options.designsDir) allowPaths.push(this.options.designsDir);
    // The first start opens no project when the app starts on the start page; the note of the last
    // project is cleared, so a restart of the engine before the user chose one stays empty as well.
    if (!this.launchedBefore && this.options.openLastOnStart === false) this.designs?.forget();
    this.launchedBefore = true;
    const design = this.designs?.last();
    const start = (file: string | undefined) => HeadlessEngine.start({ cli, allowPaths, design: file, env: this.options.environment.env, log: (message) => this.options.log(message) });
    let engine: HeadlessEngine;
    try {
      engine = await start(design);
      // A design outside the projects (an earlier one in PartBuddy's folder) becomes a project on its first save.
      this.designFile = design && this.designs?.holds(design) ? design : null;
      this.currentFile = design ?? null;
    } catch (error) {
      if (!design) throw new Error(`SolidCraft (headless) could not be started: ${(error as Error).message}`, { cause: error });
      // The saved design did not open (moved, damaged, newer format): start empty, keep the file.
      this.options.log(`the last design did not open (${(error as Error).message}); starting a new one`);
      this.designs?.forget();
      this.designFile = null;
      this.currentFile = null;
      engine = await start(undefined);
    }
    this.engine = engine;
    this.openWarnings = engine.openWarnings;
    this.options.log(`started SolidCraft headless${design ? ' with the last design' : ''}`);
    this.engineLaunchedAt = launchedAt;
    this.engineVersion = version ?? undefined;
    return { launchedAt, headless: true };
  }

  private scheduleAutosave(): void {
    if (!this.engine?.isOpen || !this.designs) return;
    if (this.autosaveTimer) clearTimeout(this.autosaveTimer);
    this.autosaveTimer = setTimeout(() => {
      this.autosaveTimer = null;
      void this.autosave();
    }, this.options.autosaveDelayMs ?? 1500);
  }

  /** Saves the headless design into its project and notes it for the next start; an empty new design waits, unless `anyway`. */
  private autosave(anyway = false): Promise<void> {
    const engine = this.engine;
    const designs = this.designs;
    if (!engine?.isOpen || !designs) return this.autosaving;
    // A project's design goes back to its own file; a new one gets a project once it has content.
    const latest = this.latest;
    const named = this.savedAs && this.savedAs.documentId === latest?.documentId ? this.savedAs.file : null;
    const hasContent = anyway || (latest?.bodies.length ?? 0) > 0 || (latest?.sketches.length ?? 0) > 0;
    // A bought screw names no project: a new part saved with one in it was called "SHCS M3x12", on the start page and as the product in its STEP.
    const bought = new Set([...(latest?.structure.standardParts ?? []), ...(latest?.structure.pendingParts ?? [])]);
    const bodies = latest?.bodies.map((body) => body.name).filter((name) => !bought.has(name)) ?? [];
    const file = designs.autosaveTarget(this.designFile ?? named, latest?.designName ?? '', bodies, hasContent, this.plannedName);
    if (!file) return this.autosaving;
    // The project is chosen once: saves that follow quickly must not each make a new one.
    if (!this.designFile && designs.holds(file)) {
      this.designFile = file;
      this.plannedName = null;
    }
    // A new design saved under a name of its own: SolidCraft now calls it by the file name.
    const renamed = latest !== null && basename(file, '.sc') !== safeDesignFileName(latest.designName);
    if (renamed) this.savedAs = { documentId: latest.documentId, file };
    this.setSaveState('saving');
    this.autosaving = this.autosaving
      .then(async () => {
        // SolidCraft names a design after the file only when it saves to another path, so a design
        // whose file was renamed, copied or imported (B2) is saved once under its new name in the
        // cache first; it has no command to rename a design.
        if (renamed && resolve(file) === resolve(this.currentFile ?? '')) {
          // First over the file itself: once saved elsewhere SolidCraft no longer notices that a window saved it meanwhile
          // (0.77.0, 2026-12-30), and that state would be lost.
          await this.saveTo(engine, file);
          const scratch = join(this.options.cacheDir, 'rename', basename(file));
          await engine.save(scratch);
          await rm(scratch, { force: true });
        }
        // A change sent while the save ran moves the revision read after it, and may not be in the file: then the
        // file counts as older than the design (review of BC-04, S1).
        const sent = engine.changes;
        await this.saveTo(engine, file);
        const saved = engine.changes === sent ? engine.current() : null;
        this.savedRevision = saved && { ...saved, written: writtenAt(file) };
      })
      .then(async () => {
        designs.remember(file);
        this.currentFile = file;
        this.setSaveState('saved');
        this.listeners.saved?.();
        await this.lookElsewhere();
        // Without a window SolidCraft announces nothing, so the new name is mirrored right away.
        if (renamed) this.scheduler.request(await engine.revision());
      })
      .catch((error: unknown) => {
        this.options.log(`autosave failed: ${(error as Error).message}`);
        this.setSaveState('failed');
      });
    return this.autosaving;
  }

  /** Saves over what another program wrote to the file since only once that state is kept (`changedOutside`). */
  private async saveTo(engine: HeadlessEngine, file: string): Promise<void> {
    try {
      await engine.save(file);
    } catch (error) {
      if (!CHANGED_OUTSIDE.test((error as Error).message) || !this.listeners.changedOutside) throw error;
      this.listeners.changedOutside(file);
      await engine.save(file, true);
      this.options.log('the design file was changed outside PartBuddy; that state is kept as a version');
      this.setElsewhere('saved');
    }
  }

  /** The open design is open in a SolidCraft window as well, or was saved from outside while open here. */
  private elsewhere: ConnectionStatus['elsewhere'];

  private setElsewhere(next: ConnectionStatus['elsewhere']): void {
    if (this.elsewhere === next) return;
    this.elsewhere = next;
    this.publish();
  }

  /**
   * Looks whether a SolidCraft window has the open design too: after opening, after each save and when the user comes back
   * to PartBuddy. `doc.open` says it (`open_elsewhere`) only when the window was first, and an engine without a window
   * leaves no lock itself (0.77.0, 2026-12-30), so the window's lock file is what tells; SolidCraft judges whether it is live.
   */
  async lookElsewhere(): Promise<void> {
    const engine = this.engine;
    const file = this.currentFile;
    if (!engine?.isOpen) return;
    let open = false;
    if (file && existsSync(join(dirname(file), `.~${basename(file)}.lock`))) {
      try {
        const batch = await engine.requester.request<BatchResult>('engine.batch', { commands: [{ command: 'file.locks', params: { folder: dirname(file) } }], rollback: false }, 30_000);
        const locks = (batch.results[0] as { locks?: { design?: unknown; status?: unknown }[] } | undefined)?.locks ?? [];
        open = locks.some((lock) => lock.design === basename(file) && lock.status === 'live');
      } catch (error) {
        this.options.log(`the design's lock was not read: ${(error as Error).message}`);
      }
      // Another project was opened meanwhile.
      if (file !== this.currentFile) return;
    }
    // Once told that the other side saved, being open there as well is no news.
    this.setElsewhere(open ? (this.elsewhere ?? 'open') : undefined);
  }

  /** What SolidCraft said about the open design's file as it opened it: saved by a newer version, parts it does not read. */
  private openWarnings: string[] = [];

  /** One command in the headless engine, with its answer; null (and logged) when SolidCraft refuses it or does not answer. */
  private async inEngine(engine: HeadlessEngine, step: { command: string; params: Record<string, unknown> }): Promise<{ result: unknown } | null> {
    try {
      const batch = await engine.requester.request<BatchResult>('engine.batch', { commands: [step], rollback: false }, 60_000);
      if (!batch.failed) return { result: batch.results[0] };
      this.options.log(`${step.command} failed in the running SolidCraft: ${batch.failed.error}; starting it again`);
    } catch (error) {
      this.options.log(`${step.command} failed in the running SolidCraft: ${(error as Error).message}; starting it again`);
    }
    return null;
  }

  private async launch(): Promise<Launched> {
    const executable = findExecutable(this.options.environment);
    if (!executable) throw new Error('SolidCraft is not installed');
    const reopen = this.reopen;
    this.reopen = null;
    if (reopen) {
      // The design is saved. The running engine takes an empty design, so nothing holds the files
      // while they change, and opens the next project itself: no new process (audit P-02, P-07).
      // Only when that fails does the engine end and start again with the next project.
      const engine = this.engine;
      this.scheduler.reset();
      this.references.forget();
      this.latest = null;
      this.savedAs = null;
      this.plannedName = null;
      this.openWarnings = [];
      this.elsewhere = undefined;
      const kept = engine?.isOpen === true && (await this.inEngine(engine, { command: 'file.new', params: {} })) !== null;
      if (!kept) {
        this.engine = null;
        await engine?.close();
      }
      const previous = this.designFile;
      let next: string | null;
      try {
        next = await reopen(previous);
      } catch (error) {
        this.options.log(`the project could not be switched: ${(error as Error).message}`);
        next = previous;
      }
      if (next) this.designs?.remember(next);
      else this.designs?.forget();
      this.designFile = null;
      this.currentFile = null;
      const opened = kept && next !== null ? await this.inEngine(engine, { command: 'doc.open', params: { path: next } }) : null;
      if (kept && (next === null || opened)) {
        this.openWarnings = warningsOf(opened?.result);
        this.designFile = next && this.designs?.holds(next) ? next : null;
        this.currentFile = next;
        this.options.log(`switched the project in the running SolidCraft${next ? '' : ' to a new design'}`);
        return { launchedAt: this.engineLaunchedAt ?? Date.now(), headless: true };
      }
      if (kept) {
        this.engine = null;
        await engine.close();
      }
      return this.launchHeadless(executable);
    }
    const handoff = this.handoffFile;
    this.handoffFile = null;
    if (handoff) {
      // The design is saved; the engine ends before the window opens the same file.
      const engine = this.engine;
      this.engine = null;
      this.scheduler.reset();
      this.references.forget();
      await engine?.close();
    } else if ((this.options.launchMode ?? 'window') === 'headless') {
      return this.launchHeadless(executable);
    }
    const launchedAt = Date.now();
    const args = ['--control', String(this.options.launchPort), ...(handoff ? [handoff] : [])];
    return new Promise((resolve, reject) => {
      // Argument array, no shell (architecture: security boundaries).
      const child = spawn(executable, args, {
        stdio: 'ignore',
        windowsHide: false,
        shell: false,
      });
      child.once('error', (error) => {
        reject(new Error(`SolidCraft could not be started: ${error.message}`));
      });
      child.once('spawn', () => {
        this.child = child;
        this.options.log(`started SolidCraft (pid ${child.pid ?? '?'}) on port ${this.options.launchPort}`);
        resolve({ launchedAt, headless: false, handoff: handoff !== null });
      });
      child.once('exit', (code) => {
        this.options.log(`SolidCraft exited with code ${code ?? 'null'}`);
        this.child = null;
      });
    });
  }

  private async waitForApp(launchedAt: number): Promise<ControlEndpoint> {
    const deadline = Date.now() + (this.options.startTimeoutMs ?? 90_000);
    // A token file older than the launch belongs to an earlier, force-quit app.
    while (Date.now() < deadline) {
      const lookup = endpointForPort(this.options.environment, this.options.launchPort);
      if (lookup.found && lookup.endpoint.writtenAt >= launchedAt - 1000) return lookup.endpoint;
      if (this.child === null && Date.now() - launchedAt > 2000) {
        throw new Error('SolidCraft closed before its control channel opened');
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new Error('SolidCraft did not open its control channel in time');
  }

  private async connect(endpoint: ControlEndpoint | null): Promise<{ documentId: string; revision: number }> {
    if (!endpoint) {
      const engine = this.engine;
      if (!engine?.isOpen) throw new Error('SolidCraft (headless) is not running');
      const { documentId, revision } = await engine.revision();
      this.options.log('connected to SolidCraft headless');
      void this.lookElsewhere();
      return { documentId, revision };
    }
    this.engine = null;
    this.client?.close();
    const client = await ControlClient.open({ port: endpoint.port, token: endpoint.token });
    try {
      const result = await client.request<{ document_id: string; revision: number }>('control.subscribe', {}, 15_000);
      if (typeof result.document_id !== 'string' || typeof result.revision !== 'number') {
        throw new ControlError('control.subscribe returned no revision', 'protocol');
      }
      this.client = client;
      this.options.log(`connected to SolidCraft on port ${endpoint.port}`);
      return { documentId: result.document_id, revision: result.revision };
    } catch (error) {
      client.close();
      throw error;
    }
  }

  private watchSession(sendBack: (event: SupervisorEvent) => void): () => void {
    const engine = this.engine;
    if (engine?.isOpen) {
      const { documentId, revision } = this.actor.getSnapshot().context;
      if (documentId !== null && revision !== null) this.scheduler.request({ documentId, revision });
      const offChange = engine.onChange((next) => {
        sendBack({ type: 'REVISION', documentId: next.documentId, revision: next.revision });
        this.scheduler.request(next);
      });
      const offClose = engine.onClose((reason) => {
        this.engine = null;
        this.scheduler.reset();
        this.references.forget();
        sendBack({ type: 'LOST', reason });
      });
      return () => {
        offChange();
        offClose();
      };
    }
    const client = this.client;
    if (!client) {
      sendBack({ type: 'LOST', reason: 'no connection' });
      return () => undefined;
    }
    const { documentId, revision } = this.actor.getSnapshot().context;
    if (documentId !== null && revision !== null) this.scheduler.request({ documentId, revision });

    const offEvent = client.onEvent(({ event, params }) => {
      if (event !== 'design.changed') return;
      const p = params as { document_id?: unknown; revision?: unknown } | null;
      if (typeof p?.document_id !== 'string' || typeof p.revision !== 'number') return;
      sendBack({ type: 'REVISION', documentId: p.document_id, revision: p.revision });
      this.scheduler.request({ documentId: p.document_id, revision: p.revision });
    });
    const offClose = client.onClose((reason) => {
      this.client = null;
      this.scheduler.reset();
      this.references.forget();
      sendBack({ type: 'LOST', reason });
    });
    return () => {
      offEvent();
      offClose();
    };
  }
}

/**
 * Starts a slicer's program on a file and lets it run on its own. A program that is not there, or does not start, is an
 * error of the call, not a success the log contradicts (review of PR #366, S3): Node reports a failed start only after
 * the call, so it is awaited.
 */
export async function startSlicer(program: string, file: string): Promise<void> {
  if (!existsSync(program)) throw new Error('this slicer is not installed');
  await new Promise<void>((resolve, reject) => {
    // Argument array, no shell (architecture: security boundaries).
    const child = spawn(program, [file], { detached: true, stdio: 'ignore' });
    child.once('error', (error) => {
      reject(new Error(`the slicer did not start: ${error.message}`));
    });
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });
}

/** Hides construction surfaces an imported file brought beside its part (importFile.ts surfacesBesideSolids). */
function hideSurfaces(bodies: string[]): { command: string; params: Record<string, unknown> } {
  return { command: 'browser.visibility', params: { visible: false, items: bodies } };
}
