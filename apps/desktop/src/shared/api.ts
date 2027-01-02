import type { BodyMove, PieceResult, PocketResult, ScanAsk, ScanControl, ScanEntry, ScanFollows, ScanFreeformRequest, ScanFreeformResult, ScanInsertRequest, ScanInsertResult, ScanSketchRequest, ScanSketchResult } from './scan';
import type { AcceptedFinding } from './acceptedFindings';
import type { AssemblyPlan } from './assembly';
import type {
  AgentEvent,
  AgentKind,
  AppInfo,
  SettingsReset,
  AppSettings,
  AppSettingRequest,
  EngineChoiceResult,
  EngineInfo,
  ProjectInfo,
  ProjectEntry,
  ProjectOpenResult,
  InsertResult,
  PartInsert,
  Slicer,
  PartsLibrary,
  GeneralSettingsInfo,
  UpdateState,
  Language,
  PartNote,
  PartsState,
  SavedView,
  TrashEntry,
  VersionComparison,
  VersionEntry,
  RepairResult, RepairBodyResult,
  ProjectPreview,
  ProjectRenameResult,
  AssistantState,
  ActionPreviewResult,
  DesignParameter,
  ConnectionStatus,
  DesignAction,
  DimensionApply,
  Dependents,
  DimensionMark,
  DimensionProbe,
  DimensionProbeResult,
  LogoMoveRequest,
  LogoSpot,
  ExportFormat,
  ExportResult,
  VideoSave,
  ShareResult,
  MeasureItem,
  MeasureResult,
  WallResult,
  ClearanceResult,
  JointDrive,
  JointSweep,
  JointSweepResult,
  MessageAnswer,
  TimelineCommand,
  VisibilityCommand,
  ColourCommand,
  Selection,
  EarlierChat,
  StoredChat,
  StoredChatItem,
  MirrorRevision,
  ModelChoice,
  Phase,
  NotesState,
  PartPrint,
  PrintCheckReport,
  PrintSettings,
  TitleBarColors,
  Theme,
  ViewState,
} from './contract';

import type { FeatureBlock } from './blocks';
import type { KeptSketch, SketchState } from './sketch';
import type { TemplateId } from './templates';

/** An SVG drawing going with a message: the file's text (read again in the main process), the width in mm and its picture. */
export interface OutgoingDrawingMessage {
  svg: string;
  width: number;
  name: string;
  png: Uint8Array;
}

/** A sketch going with a message: its picture, its elements as text (F9) and the whole sketch to keep (F10). */
export interface OutgoingSketch {
  png: Uint8Array;
  elements?: string;
  state?: SketchState;
}

/**
 * What the preload exposes as `window.partbuddy`. Each member is bound to one channel of the
 * contract; there is no generic invoke (ADR 0013).
 */
export interface PartBuddyApi {
  appInfo(): Promise<AppInfo>;
  /** Restarts PartBuddy (after choosing another SolidCraft); the design is saved first. */
  relaunch(): Promise<void>;
  /** General settings (B6): language and project folder. */
  settings: {
    general(): Promise<GeneralSettingsInfo>;
    setLanguage(language: Language): Promise<GeneralSettingsInfo>;
    /** Asks for another project folder; it applies after a restart. */
    chooseProjectsFolder(): Promise<GeneralSettingsInfo>;
    /** Back to Documents\PartBuddy after a restart. */
    resetProjectsFolder(): Promise<GeneralSettingsInfo>;
    /** Marks the first-start setup (B9) as finished or skipped. */
    finishSetup(): Promise<GeneralSettingsInfo>;
    /** Puts a section of the settings, or all of them, back to the defaults; the print profiles stay. */
    reset(section: SettingsReset): Promise<GeneralSettingsInfo>;
    /** Interface size, start behaviour and the update check. */
    app(): Promise<AppSettings>;
    setApp(request: AppSettingRequest): Promise<AppSettings>;
    /** Shows PartBuddy's log file in Explorer, for a problem report. */
    revealLog(): Promise<void>;
    /** Opens the project folder the settings show in Explorer. */
    revealProjects(): Promise<void>;
  };
  /** Updates of the installed app through GitHub releases (B10); "unavailable" in development. */
  updates: {
    state(): Promise<UpdateState>;
    check(): Promise<UpdateState>;
    download(): Promise<void>;
    /** Quits, installs the downloaded version and starts it. */
    install(): Promise<void>;
    onState(listener: (state: UpdateState) => void): () => void;
  };
  /** Projects (B2): one folder per part in the project folder. Switching saves the open design first. */
  project: {
    info(): Promise<ProjectInfo>;
    /** Closes the open project and starts a new, empty design. */
    create(): Promise<void>;
    /** Asks for a project folder or a design file; a design from elsewhere is copied into a new project. */
    open(): Promise<ProjectOpenResult>;
    /** Renames the open project, or the start page's project in `folder` (P1). */
    rename(name: string, folder?: string): Promise<ProjectRenameResult>;
    /** Copies the open project and opens the copy; a project of the start page is only copied. */
    duplicate(folder?: string): Promise<void>;
    /** Shows the project folder in Explorer. */
    reveal(folder?: string): Promise<void>;
    /** Moves a project to PartBuddy's recycle bin (P2); for the open one a new, empty design starts. */
    trash(folder?: string): Promise<void>;
    /** The projects in the project folder, newest first, for the start page (B3). */
    list(): Promise<ProjectEntry[]>;
    /** Opens a project of the start page by its folder. */
    openFolder(folder: string): Promise<ProjectOpenResult>;
    /**
     * Makes a new project from a file (B4): a SolidCraft design is copied, a STEP, IGES, STL, 3MF
     * or OBJ file is inserted into a new design. Asks with the open dialog when no path is given.
     */
    /** `others`: the files that are inserted after it. */
    import(path?: string, others?: string[]): Promise<ProjectOpenResult>;
    /** A file or a place to save was chosen in the dialog of a call (`import`, `design.export` …): only now is there something to wait for. */
    onFilePicked(listener: () => void): () => void;
    /** A new project from a template (F3), opened; `name` is the template's name in the user's language. */
    fromTemplate(template: TemplateId, name: string): Promise<ProjectOpenResult>;
    /** Stops the template being built (HO-060): `fromTemplate` then answers `opened: false` and leaves no project behind. */
    cancelTemplate(): Promise<void>;
    /** The path of a file dropped onto the window, for import (B4); empty for a file without one. */
    pathOfFile(file: File): string;
    /** The saved versions of the open project, newest first (B5). */
    versions(): Promise<VersionEntry[]>;
    /** Saves the open design as a version with the user's name. */
    saveVersion(label: string): Promise<void>;
    /** Opens a version in place of the design; the state before is kept as a version first. */
    restoreVersion(id: string): Promise<void>;
    /** What changed between a version and the open design. */
    compareVersion(id: string): Promise<VersionComparison>;
    /** Names a version; an automatic one becomes a milestone that is no longer pruned (P4). */
    nameVersion(id: string, label: string): Promise<void>;
    /** Opens a version as a new project of its own, with the print settings (P4). */
    versionAsProject(id: string): Promise<void>;
    /** Writes a project as one `.partbuddy` file where the user chooses (P3); the open one without `folder`. */
    exportPackage(folder?: string): Promise<{ saved: boolean }>;
    /** Pins a start page project to the top or changes its tags (P5). */
    setMeta(folder: string, change: { favorite?: boolean; tags?: string[] }): Promise<void>;
    /** The parts list of the open project (P6); empty without one. */
    parts(): Promise<PartsState>;
    /** Keeps one body's note in the open project's parts list, with the printed bodies of now. */
    setPart(body: string, note: PartNote, bodies: string[]): Promise<PartsState>;
    /** The parts list after a filament was chosen, undone or redone. */
    onPartsChanged(listener: (state: PartsState) => void): () => void;
    /** The open project's named views (UI 2027 B9); none without a project. */
    views(): Promise<SavedView[]>;
    /** Replaces the open project's named views. */
    setViews(views: SavedView[]): Promise<SavedView[]>;
    /** The deleted projects in PartBuddy's recycle bin, newest first (P2). */
    trashList(): Promise<TrashEntry[]>;
    /** Puts a deleted project back into the project folder, under the next free name if needed. */
    restoreTrashed(id: string): Promise<void>;
    /** Hands every deleted project on to the Windows recycle bin. */
    emptyTrash(): Promise<void>;
    /** Keeps the preview picture of the open project (base64 PNG) and its ready-to-print light. */
    savePreview(preview: ProjectPreview): Promise<void>;
  };
  solidcraft: {
    /** The SolidCraft program in use and its version. */
    engine(): Promise<EngineInfo>;
    /** Asks for the SolidCraft program and keeps it, or goes back to the automatic search. */
    chooseEngine(automatic: boolean): Promise<EngineChoiceResult>;
    status(): Promise<ConnectionStatus>;
    /** Look for SolidCraft again now instead of waiting for the next poll. */
    retry(): Promise<void>;
    /** Start SolidCraft with the control channel (the user pressed "Start SolidCraft"). */
    start(): Promise<void>;
    onStatus(listener: (status: ConnectionStatus) => void): () => void;
  };
  mirror: {
    current(): Promise<MirrorRevision | null>;
    onRevision(listener: (revision: MirrorRevision) => void): () => void;
  };
  /** The user's own actions on the design, without the assistant (ADR 0016). */
  design: {
    undo(): Promise<void>;
    redo(): Promise<void>;
    /** Asks where to save, then exports all bodies; null when the user cancelled. */
    export(format: ExportFormat): Promise<ExportResult>;
    /** Shows the file of the last export in Explorer (usability U-07). */
    revealExport(): Promise<void>;
    /** Asks where to save a recording of the view, then writes it; null when the user cancelled. */
    saveVideo(video: VideoSave): Promise<ExportResult>;
    /** Asks where to save a picture of the view (UI 2027 B13), then writes the PNG; null when the user cancelled. */
    saveImage(png: Uint8Array): Promise<ExportResult>;
    /** Puts a picture of the view on the clipboard (B13). */
    copyImage(png: Uint8Array): Promise<void>;
    /** The sharing package (F5): 3MF, STEP, pictures and a description in a folder of the project's exports. */
    share(): Promise<ShareResult>;
    /** Saves the design to the project folder and opens it in the SolidCraft window. */
    openInSolidCraft(): Promise<void>;
    /** Tries a new edge length or radius without changing the design (the dimension field, M1b). */
    probeDimension(probe: DimensionProbe): Promise<DimensionProbeResult>;
    /** Sets the parameter a probe found. */
    applyDimension(apply: DimensionApply): Promise<void>;
    /** The user says an assumed size is right as it is: it loses its mark, the value stays (2026-12-31). */
    confirmParameter(request: { parameter: string; label?: string | undefined }): Promise<void>;
    /** Builds an action (fillet, chamfer, extrude, hole, shell) on trial for the ghost preview. */
    previewAction(action: DesignAction): Promise<ActionPreviewResult>;
    applyAction(action: DesignAction): Promise<void>;
    /** A PDF to print at actual size of the body seen onto a flat face, kept in the project's exports and opened (2026-12-12). */
    paperTemplate(request: { body: string; others: string[]; normal: [number, number, number] }): Promise<{ file: string }>;
    /** A 3MF of only the picked places, each body cut to its box, kept in the project's exports and opened in the slicer; `slanted`: the body whose print face rules it out (2026-12-30). */
    fitTest(request: { pieces: { body: string; min: [number, number, number]; max: [number, number, number] }[] }): Promise<{ file: string; slicer: string | null } | { slanted: string }>;
    /** A PDF of the parts pulled apart as the exploded view shows them, with a parts list, kept in the exports and opened (2026-12-12). */
    assemblySheet(request: { moves: { body: string; offset: [number, number, number] }[] }): Promise<{ file: string }>;
    /** The slicers SolidCraft found (B8): Bambu Studio, OrcaSlicer and others. */
    slicers(): Promise<Slicer[]>;
    /** Opens the printable bodies in a slicer, laid on their print face; returns the slicer's name. */
    /** `lost`: parts the slicer's project would lose, or their painted surfaces; nothing was written, `discard` sends anyway. `filaments`: how many the design needs where the slicer's project has fewer. `needs`: what each filament slot has to hold, in order; with `saved` the slicer's project keeps slots of its own. */
    sendToSlicer(slicer: string, discard?: boolean): Promise<{ name: string; unverified?: string[] | undefined; lost?: { painted: string[]; dropped: string[] } | undefined; filaments?: number | undefined; needs?: { colour: string | null; filament: string; bodies: string[] }[] | undefined; saved?: boolean | undefined }>;
    /** Marks the flat face at a point as the body's print face, or clears it (null). */
    setPrintFace(body: string, point: [number, number, number] | null, face?: string): Promise<void>;
    /** Marks a body as a placeholder for a bought part (not printed), or takes the mark back. */
    setPlaceholder(body: string, placeholder: boolean): Promise<void>;
    /** The print faces PartBuddy set in the open project, by body (for the plate view). */
    printFaces(): Promise<Record<string, string>>;
    /** The print faces changed without the window doing it: a mechanism of the assistant laid its part down. */
    onPrintFaces(listener: (faces: Record<string, string>) => void): () => void;
    /** Builds a function block (F1) on trial for the ghost preview. */
    previewBlock(block: FeatureBlock): Promise<ActionPreviewResult>;
    /** Builds a function block for real; one step of the work log. */
    /** A snap fit whose root stays sharp answers `{ rootSharp: true }`. */
    applyBlock(block: FeatureBlock): Promise<{ rootSharp: true } | null>;
    /** The placed logo at a picked point, or null. */
    logoAt(point: [number, number, number]): Promise<LogoSpot | null>;
    /** Moves a logo on trial for the ghost preview. */
    previewLogoMove(move: LogoMoveRequest): Promise<ActionPreviewResult>;
    /** Moves a logo for real; one step of the work log. */
    moveLogo(move: LogoMoveRequest): Promise<void>;
    /** SolidCraft's standard parts (B7): screws, nuts, washers, pins, bearings, with sizes. */
    partsLibrary(): Promise<PartsLibrary>;
    /** Seats a standard part in a hole as a counterpart; returns its body's name. */
    insertPart(part: PartInsert): Promise<{ body: string | null }>;
    /** Distance and angle between two selections. */
    measure(items: MeasureItem[]): Promise<MeasureResult>;
    /** The exact wall under a point on a body; null where SolidCraft has none to tell. */
    wallAt(body: string, point: [number, number, number]): Promise<WallResult>;
    /** Overlaps and narrow gaps between printed bodies (F2), measured by SolidCraft. */
    clearance(bodies: string[], gap: number): Promise<ClearanceResult>;
    /** Moves a joint to a value (ADR 0027); SolidCraft keeps it within its limits. */
    driveJoint(drive: JointDrive): Promise<void>;
    /** Runs joint values to their limits on a copy and says where parts stop them (ADR 0027). */
    sweepJoints(sweeps: JointSweep[]): Promise<JointSweepResult>;
    /** Rolls the timeline back or forward, or suppresses a feature (M1c). */
    timeline(command: TimelineCommand): Promise<void>;
    /** Shows or hides bodies and sketches. */
    visibility(command: VisibilityCommand): Promise<void>;
    /** Renames a body (structure tree); SolidCraft refuses a name another body has. */
    renameBody(body: string, name: string): Promise<void>;
    /** Gives bodies a colour, a filament or both, or takes them away (structure tree); Undo takes it back as one. Answers the revision that has it. */
    colour(command: ColourCommand): Promise<number>;
    /** Inserts a STEP, IGES, STL, 3MF or OBJ file into the open design (B4); asks when no path is given. */
    insert(path?: string, others?: string[]): Promise<InsertResult>;
    /** Converts a mesh body to faces (B4). */
    convertMesh(body: string): Promise<RepairResult>;
    /** Repairs an imported part that is open (`body.repair`, audit S-25). */
    repairBody(body: string): Promise<RepairBodyResult>;
    /** "Go back to this state": undoes or redoes to a step of the work log (M2a). */
    goToStep(step: string): Promise<void>;
    /** The dimensions of these features, or of all, placed in the view (M2b-3). */
    dimensions(features: number[] | 'all'): Promise<DimensionMark[]>;
    /** The later steps deleting this feature or sketch would take along or break (W4); nothing is changed. */
    dependents(feature: number): Promise<Dependents>;
    /** Tries a value of a parameter for the ghost preview, without changing the design. */
    probeParameter(parameter: string, value: number, body: string | null): Promise<ActionPreviewResult>;
    /** The user parameters of the design (parameter panel); favourites first. */
    parameters(): Promise<DesignParameter[]>;
  };
  /** The conversation about the open design, kept next to its file. */
  chat: {
    /** The conversation saved with the design, or null when there is none. */
    load(): Promise<StoredChat | null>;
    save(items: StoredChatItem[]): Promise<void>;
    /** Puts the conversation away and starts an empty one; the id of the one put away, null when it was empty. */
    startNew(): Promise<string | null>;
    /** The earlier conversations of the project, newest first. */
    earlier(): Promise<EarlierChat[]>;
    /** Brings back an earlier conversation in place of the open one, which is put away. */
    reopen(id: string): Promise<StoredChat | null>;
  };
  /** Sketches kept in the open project (F10), newest first, and one of them to draw on again. */
  sketches: {
    list(): Promise<KeptSketch[]>;
    load(id: string): Promise<SketchState | null>;
  };
  /** Notes on the model (M2b, ADR 0020), stored in the design file. */
  notes: {
    current(): Promise<NotesState>;
    /** Pins a note to the selected face, edge or vertex. */
    add(selection: Selection, text: string): Promise<void>;
    edit(id: string, text: string): Promise<void>;
    delete(id: string): Promise<void>;
    /** Accepts a foreign note from the design file, so the assistant may read it. */
    accept(id: string): Promise<void>;
    /** Pins a note to a new place. */
    reattach(id: string, selection: Selection): Promise<void>;
    /** Puts a note that undo or "go back" removed back into the design. */
    restore(id: string): Promise<void>;
    /** Removes a note from the restore list for good. */
    dismiss(id: string): Promise<void>;
    onChange(listener: (state: NotesState) => void): () => void;
  };
  /** Printer and material profiles (M7): the printer in use, and the material per part. */
  print: {
    settings(): Promise<PrintSettings>;
    saveSettings(settings: PrintSettings): Promise<PrintSettings>;
    /** The printer in use and the material of the open part. */
    part(): Promise<PartPrint>;
    /** Chooses the material of the open part; kept next to its design file. */
    setMaterial(material: string): Promise<PartPrint>;
    onChange(listener: (part: PartPrint) => void): () => void;
    /** The latest ready-to-print check, for the assistant's next message. */
    reportCheck(report: PrintCheckReport): Promise<void>;
    /** The findings the assistant marked as not applicable for the open project, with their reasons. */
    accepted(): Promise<AcceptedFinding[]>;
    /** Takes one back: the finding counts again. */
    unaccept(entry: Omit<AcceptedFinding, 'reason'>): Promise<AcceptedFinding[]>;
    onAccepted(listener: (accepted: AcceptedFinding[]) => void): () => void;
    /** A picture of the tolerance assistant's test pieces for this nozzle and layer, rendered by SolidCraft; null when it cannot. */
    testPiecesPicture(printer: { nozzle: number; layer: number; holeShrink?: number | undefined }): Promise<{ picture: string | null }>;
    /** The test pieces as a 3MF the user saves (slicer null) or opened in a slicer; null when the save was cancelled. */
    exportTestPieces(request: { nozzle: number; layer: number; holeShrink?: number | undefined; slicer: string | null }): Promise<{ file: string | null; slicer: string | null } | null>;
  };
  /** The 3D scans of the open project: files beside the design, never bodies of it. */
  scans: {
    list(): Promise<ScanEntry[]>;
    /** Loads a scan (PLY, STL, OBJ, 3MF) into the open project; asks with the open dialog without a path. */
    load(path?: string): Promise<{ loaded: boolean; refused: { name: string; why: string }[] }>;
    read(id: string): Promise<Uint8Array>;
    /** Keeps the chosen `part` and the unit of a new scan: millimetres, or what the user says when `size` in them is an unlikely one. */
    settleUnit(id: string, size: [number, number, number], part?: ScanEntry['part']): Promise<ScanEntry>;
    /** `whole`: others were merged into it, and its own name is kept beside the new one; `part`: they were taken apart again. */
    rename(id: string, name: string, as?: 'whole' | 'part'): Promise<void>;
    /** Notes whether the view shows the scan, for the next time the project is opened. */
    show(id: string, shown: boolean): Promise<void>;
    /** Takes a scan out of the project; its file goes to the recycle bin. */
    remove(id: string): Promise<void>;
    /** Keeps the cleaned or turned scan as a PLY in millimetres, beside the scanner's file; null drops it again. */
    keep(id: string, ply: Uint8Array | null): Promise<void>;
    /** Saves the scan as a file of its own where the user says; null when they think better of it. */
    save(id: string, format: 'stl' | '3mf', bytes: Uint8Array): Promise<ExportResult>;
    /** Notes the control measure of a scan, or that there is none any more. */
    control(id: string, control: ScanControl | null): Promise<void>;
    /** Notes the body a scan goes along with from now on. */
    follow(id: string, follows: ScanFollows | null): Promise<void>;
    /** The steps of the timeline that turned or moved bodies, in their order. */
    moves(): Promise<(BodyMove | null)[]>;
    /** Cuts the fit hull of a scan (an STL in millimetres) out of a body, one undoable step. */
    pocket(body: string, stl: Uint8Array): Promise<PocketResult>;
    /** Keeps a cut through a scan as a sketch of the design, or as a body too, one undoable step. */
    sketch(request: ScanSketchRequest): Promise<ScanSketchResult>;
    /** Lofts a body through the rings of a free form of a scan, one undoable step. */
    freeform(request: ScanFreeformRequest): Promise<ScanFreeformResult>;
    /** Takes the missing piece of a scanned part (an STL in millimetres) into the design as a body, one undoable step. */
    piece(stl: Uint8Array): Promise<PieceResult>;
    /** Builds a flat drawer insert round the outlines of scanned tools, one undoable step. */
    insert(request: ScanInsertRequest): Promise<ScanInsertResult>;
    onChange(listener: (scans: ScanEntry[]) => void): () => void;
    /** What the assistant's tool asks of a scan; the view holds the triangles and answers with `answer`. */
    onAsk(listener: (question: { id: number; ask: ScanAsk }) => void): () => void;
    answer(id: number, answer: { ok: true; result: unknown } | { ok: false; message: string }): Promise<void>;
  };
  /** The assembly order of the open project (ADR 0026): set by the assistant, null without one. */
  assembly: {
    get(): Promise<AssemblyPlan | null>;
    onChange(listener: (plan: AssemblyPlan | null) => void): () => void;
  };
  viewer: {
    /** Reports what the 3D view shows, for the assistant's `partbuddy_view` tool. */
    report(state: ViewState): Promise<void>;
  };
  window: {
    /** Colours the native window buttons in the integrated title bar like the theme. */
    setTitleBarColors(colors: TitleBarColors): Promise<void>;
    /** The colour theme the user chose; `system` follows Windows. */
    theme(): Promise<Theme>;
    /** Sets and keeps the colour theme; the whole window, its buttons included, follows. */
    setTheme(theme: Theme): Promise<Theme>;
    /** The presentation (B13, W5) fills the screen: true on, false back to the window as it was. Says whether it is full. */
    setFullScreen(on: boolean): Promise<boolean>;
  };
  /** The assistant: the user's Claude Code or ChatGPT plan usage (ADR 0015). */
  agent: {
    status(): Promise<AssistantState>;
    /** Check installation and sign-in again, for example after signing in. */
    refresh(): Promise<AssistantState>;
    select(agent: AgentKind): Promise<AssistantState>;
    /** Let Claude Code run with an API key, billed separately; off by default. */
    allowApiBilling(allow: boolean): Promise<AssistantState>;
    /** The model and effort of the selected route, from now on; with `asDefault` also for new chats (B1). */
    chooseModel(choice: ModelChoice, asDefault: boolean): Promise<AssistantState>;
    /** The model of one step for new chats (issue #446); null: PartBuddy's standard. */
    phaseModel(phase: Phase, choice: ModelChoice | null): Promise<AssistantState>;
    /** Ends the pin of this chat: each step takes its own model again. */
    automatic(): Promise<AssistantState>;
    /** Whether the assistant may search the web and read pages (B7); applies from the next conversation. */
    research(): Promise<boolean>;
    setResearch(allow: boolean): Promise<boolean>;
    /** Sends a message; what is selected in the view goes with it as a short note. */
    send(text: string, selections?: Selection[], answer?: MessageAnswer, sketch?: OutgoingSketch, photos?: Uint8Array[], drawing?: OutgoingDrawingMessage): Promise<void>;
    stop(): Promise<void>;
    /** Start the selected route's sign-in flow; it opens the browser. */
    signIn(): Promise<void>;
    /** Sign out of ChatGPT in PartBuddy; Claude Code keeps its own sign-in. */
    signOut(): Promise<void>;
    onStatus(listener: (state: AssistantState) => void): () => void;
    onEvent(listener: (event: AgentEvent) => void): () => void;
  };
}
