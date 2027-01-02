import type { DimensionHandle } from '../viewer/dimensionOf';
import type { JointPreview } from '../viewer/jointPose';

/** A drag arrow as the dock places it; `onDrag` takes each value, `done` once the arrow is let go. */
export type DraggedDimension = DimensionHandle & {
  value: number;
  onDrag: (value: number, done: boolean) => void;
  /** A logo's height arrow, not its depth. */
  raised?: boolean;
  /** What dragging does, and the arrow's test id, where the logo's own do not fit (a block's arrows). */
  label?: string;
  testId?: string;
  /** What it sets and the value now, shown beside it, on the left with `captionLeft`. */
  caption?: string;
  captionLeft?: boolean;
  /** Pulled round `about` instead of along a line: `direction` and `up` span the face, the value is in degrees, counter-clockwise. */
  turn?: { about: [number, number, number]; up: [number, number, number] };
  /** The middle of what it changes: the grip keeps clear of it on screen, however small that is. */
  from?: [number, number, number];
  /** Pulled freely over the face, across (`direction`) and up at once, instead of along one line. */
  move?: { up: [number, number, number]; value: [number, number]; onMove: (to: [number, number]) => void };
};
import type { FindingBox, Freeform, InsertWish, PrintCheck, PutBackBox, Restoration, ScanCheck, ScanDeviation, ScanFace, ScanFit, ScanPart, ScanShell, ScanSketch, ToolOutline, ViewerModel } from '@partbuddy/geometry';
import type { BufferGeometry, Matrix4 } from 'three';
import { create } from 'zustand';

import type { SnapKind } from '../viewer/measure';

import type { AssemblyPlan } from '../../../shared/assembly';
import type { FormAsk, ScanControl, ScanFollows } from '../../../shared/scan';
import { apartAccepted, type AcceptedFinding } from '../../../shared/acceptedFindings';
import type { ConnectionStatus, DimensionMark, DisplayMode, ExportFormat, MirroredSketch, Navigation, NotesState, PartPrint, PartsState, Projection, SavedView, SpaceMouseSpeed, Structure, ViewportQuality } from '../../../shared/contract';

/**
 * The ready-to-print check of one revision of one design (M7). `measuring`: SolidCraft still measures gaps and the
 * joints' ways, or a newer revision is on its way; those findings follow. `unmeasured`: what SolidCraft's measure left
 * out, failed or not all of it, `mirror` when the view could not read the newest state, `check` when the check itself
 * broke off: findings may be missing. `unchecked`: mesh bodies it does not measure for gaps. `accepted`: findings the
 * assistant marked as not applicable, left out of `result` and listed apart with their reasons (Manuel, 2026-12-10).
 */
export type StudioPrintCheck = {
  documentId: string;
  revision: number;
  result: PrintCheck;
  measuring?: boolean;
  unmeasured?: Unmeasured[];
  unchecked?: string[];
  accepted?: { finding: PrintCheck['findings'][number]; reasons: AcceptedFinding[] }[];
};

/** The check with the accepted findings apart: out of the light, the count, the marks and the export's question. */
function withoutAccepted(check: StudioPrintCheck | null, accepted: readonly AcceptedFinding[]): StudioPrintCheck | null {
  if (!check) return null;
  const apart = apartAccepted(check.result.findings, accepted);
  return apart.accepted.length === 0 ? check : { ...check, result: { ...check.result, status: apart.status, findings: apart.open }, accepted: apart.accepted };
}
export type Unmeasured = 'clearance' | 'joints' | 'parameters' | 'mirror' | 'check';

/**
 * Faces lit on one body; `tone` and `since` only for a change since a version (W6b): material added (or a new body) or
 * taken away, and the version's name for the note in the view.
 */
export type StepHighlight = { body: string; faces: string[]; tone?: 'added' | 'removed'; since?: string };

/** What goes out: a file format, or a slicer by its id (B8). */
export type ExportTarget = ExportFormat | `slicer:${string}` | 'share';
/** A picture of the view being taken (B13): `factor` times its size, its tiles drawn at `dpr` (`scale` times the view's). */
export type Capture = { factor: number; transparent: boolean; dpr: number; scale: number };

/** A section of the settings (B6). */
export type SettingsSection = 'general' | 'assistant' | 'print' | 'viewport' | 'solidcraft' | 'shortcuts' | 'about';

export interface BodyModel {
  name: string;
  model: ViewerModel;
}

/** A 3D scan of the open project in the view (scan/useScans.ts); `geometry` in millimetres once it is read. */
export interface ScanModel {
  id: string;
  name: string;
  status: 'loading' | 'ready' | 'error';
  geometry: BufferGeometry | null;
  triangles: number;
  /** A model someone designed rather than a scan of a thing: its licence holds for a rebuild. */
  download: boolean;
  /** Cleaned or turned: differs from the scanner's file. */
  edited: boolean;
  /** Whether an edit can be taken back. */
  undo: boolean;
  /** Where what broke off was put back: not scanned. */
  putBack: PutBackBox[];
  /** Undefined until the user checked the scale or went on without. */
  control: ScanControl | undefined;
  /** What it lacks (scanCheck.ts); undefined until that is looked for, null for a designed model. */
  check?: ScanCheck | null | undefined;
  /** Its own name, while it bears that of the whole others were merged into. */
  was?: string | undefined;
  /** The body it goes along with (scan/follow.ts), and where that put it; undefined where its file does. */
  follows?: ScanFollows | undefined;
  pose?: Matrix4 | undefined;
  /** Where the view shows it while it is laid on another scan. */
  placed?: Matrix4 | undefined;
  /** Where the view shows it beside the others until they are joined; its own coordinates stay as they are. */
  aside?: Matrix4 | undefined;
}

/** What a step on a scan does, for the line that says so while it runs (scan/ScanReading.tsx). */
export type ScanDoing = 'mark' | 'cut' | 'shrink' | 'save' | 'fill' | 'undo' | 'stand' | 'face' | 'size' | 'hull' | 'section' | 'restore' | 'complete' | 'piece' | 'sketch' | 'form' | 'build' | 'compare' | 'pocket' | 'outline' | 'insert' | 'shell' | 'smooth' | 'merge' | 'seat';

/** What the guided scan panel leads through; after them the scan is ready to be used. */
export const SCAN_STEPS = ['clean', 'merge', 'fill', 'stand'] as const;
export type ScanStep = (typeof SCAN_STEPS)[number];
/** The scan tools with settings of their own. */
export type ScanToolView = 'smooth' | 'merge' | 'face' | 'compare' | 'section' | 'form' | 'restore' | 'shell' | 'pocket' | 'insert' | 'export';
/** The guided scan panel: the step it is at (null: still to be found, 4: all done), what was done last and to which scans, and whether it lists all tools or shows one. */
export interface ScanGuideState {
  open: boolean;
  at: number | null;
  done: ScanStep[];
  skipped: ScanStep[];
  did: { step: ScanStep; ids: string[] } | null;
  tools: boolean;
  tool: ScanToolView | null;
}
export const GUIDE_START: ScanGuideState = { open: false, at: null, done: [], skipped: [], did: null, tools: false, tool: null };

/** What a drag or click in the view does to the selected scan: draw a loop round what goes, or pick the face to stand on, to turn to the front, to measure or to cut through, the place where something broke off, one to smooth, or a free form to rebuild. */
export type ScanTool = 'lasso' | 'loose' | 'down' | 'front' | 'face' | 'cut' | 'break' | 'pairs' | 'smooth' | 'smoothLasso' | 'form';
/** Proposals for what broke off at `at`, `gap` mm away from the break; `chosen` is shown. */
export interface ScanRestore {
  at: Vec3;
  gap: number;
  chosen: number;
  proposals: { source: Restoration['source']; join: Restoration['join']; geometry: BufferGeometry; stl: Uint8Array }[];
}
/** How the second scan lies on the first, and how well (geometry's Alignment, as a worker can send it). */
export interface ScanLaid {
  motion: number[];
  fit: ScanFit;
}
/** Another scan of the same part, to join with the selected one. */
export interface ScanMerge {
  other: string;
  /** Null while it is worked out; more than one when the part fits on itself in several ways. */
  laid: ScanLaid[] | null;
  /** The places clicked in turn on the selected and on the other scan, each in its own scan's coordinates; null while none are asked for. */
  clicks: Vec3[] | null;
  joining: boolean;
  /** All shown scans at once: where each lies, null for one that finds no place or several; empty while it is worked out. */
  all?: { id: string; laid: ScanLaid | null }[];
}
/** A drawer insert laid out round the outlines of the selected scan and others; a height or size left null follows from the rest. */
export interface ScanInsert extends InsertWish {
  room: number;
  tools: (ToolOutline & { scan: string })[];
  /** Where the selected scan's underside is: the pocket's floor. */
  bottom: number;
  height: number | null;
  depth: number;
  gripDepth: number | null;
}
/** A cut through the selected scan as lines and arcs; `used`: which of its loops become the sketch. */
export interface ScanCut {
  axis: 0 | 1 | 2;
  at: number;
  sketch: ScanSketch;
  used: boolean[];
}
/** A free form followed from a clicked place: the stretch of it to build, the surface to expect and how far the scan lies from it. */
export interface ScanForm {
  scan: string;
  ask: FormAsk;
  form: { rings: Freeform['rings']; length: number; from: number; to: number; ends: Freeform['ends']; bridged: Freeform['bridged']; usual: number; worst: ScanDeviation['worst'] };
  geometry: BufferGeometry;
}
/** A 3MF with several parts, whose template is still to be chosen. */
export interface ScanChoice {
  scan: string;
  name: string;
  parts: ScanPart[];
  done: (part: number | 'all') => void;
}
/** Triangles marked to be taken away, by scan; `guided`: the guided panel asks about them. */
export interface ScanMark {
  parts: { scan: string; geometry: BufferGeometry }[];
  guided?: true;
  what: 'table' | 'loose' | 'lasso' | 'others';
  pieces: number | null;
}

/** The measured room while the design is the one it was measured in. */
export const currentRoom = ({ scanRoom, model }: StudioState) => (model.status === 'ready' && scanRoom?.revision === model.revision ? scanRoom : null);

/** How far a scan lies from `body`, while the design is the one it was measured in; `scale`: the distance with the full colour, in mm. */
export interface ScanCompared {
  scan: string;
  body: string;
  revision: number;
  scale: number;
  deviation: ScanDeviation;
}
export const currentDeviation = ({ scanCompared, model }: StudioState) => (model.status === 'ready' && scanCompared?.revision === model.revision ? scanCompared : null);

/** The scans the view draws: read and not hidden. */
export function shownScans({ scans, scanHidden }: { scans: ScanModel[]; scanHidden: string[] }): (ScanModel & { geometry: BufferGeometry })[] {
  return scans.filter((scan): scan is ScanModel & { geometry: BufferGeometry } => scan.geometry !== null && !scanHidden.includes(scan.id));
}

export type ModelState =
  | { status: 'waiting' }
  | { status: 'ready'; documentId: string; revision: number; designName: string; bodies: BodyModel[]; sketches: MirroredSketch[]; structure: Structure }
  | { status: 'error'; message: string };

/** Faces that changed in the latest revision of one body (indices in the new face table). */
export interface BodyChanges {
  body: number;
  faces: number[];
}

/** Curves that the latest revision added or moved in one sketch (#21), by curve id. */
export interface SketchChanges {
  sketch: number;
  curves: string[];
}

export interface LiveChanges {
  bodies: BodyChanges[];
  /** Changed faces over all bodies. */
  count: number;
  sketches: SketchChanges[];
  /** Changed sketch curves over all sketches. */
  sketchCurves: number;
  /** Bounds of the changed faces and sketch curves, for the camera to follow. */
  box: { min: [number, number, number]; max: [number, number, number] } | null;
  /** Increases with every revision that brought changes. */
  serial: number;
}

/** Time from asking SolidCraft for the export to the new model being on screen. */
export interface MirrorLatency {
  mirrorMs: number;
  parseMs: number;
}

type Vec3 = [number, number, number];

/** What the pointer is over or the user selected: a face, a B-rep edge or a vertex of one body. */
export type Pick = (
  | { kind: 'face'; body: number; face: number; point: Vec3; normal: Vec3 }
  | { kind: 'edge'; body: number; edge: number; point: Vec3 }
  | { kind: 'vertex'; body: number; vertex: number; point: Vec3 }
) & {
  /** Alt+click: exactly this face, edge or vertex, also where it belongs to a logo. */
  exact?: true;
};

/** The index of the picked face, edge or vertex within its body. */
export function pickIndex(pick: Pick): number {
  return pick.kind === 'face' ? pick.face : pick.kind === 'edge' ? pick.edge : pick.vertex;
}

/**
 * What the structure tree selected: a body by name (names survive a rebuild) or a sketch by id; or several whole bodies a
 * frame took in the view (B14); or a scan by id.
 */
export type TreeSelection = { kind: 'body'; name: string } | { kind: 'bodies'; names: string[] } | { kind: 'sketch'; id: number } | { kind: 'scan'; id: string };

/** The whole bodies the tree or a frame selected, by name. */
export function treeBodies(selection: TreeSelection | null): string[] {
  return selection?.kind === 'body' ? [selection.name] : selection?.kind === 'bodies' ? selection.names : [];
}

/** How many steps SolidCraft can undo and redo, from the newest mirrored revision. */
export interface History {
  undo: number;
  redo: number;
}

/** A short message about the user's own action (export saved, undo failed), read by screen readers. */
export interface Notice {
  /** `progress` runs until replaced (an export); `danger` and `warning` stay until closed. */
  tone: 'success' | 'info' | 'warning' | 'danger' | 'progress';
  /** What happened and what to do; never a raw message from the main process or SolidCraft. */
  text: string;
  /** One way on, as a button in the notice (usability U-07, U-16); an undo keeps the notice 10 s. */
  action?: { label: string; run: () => void; testId?: string };
  /** The raw message behind a failure, folded away under "Details" (UI 2027 concept, section 11). */
  detail?: string;
  /** What the slicer's filament slots have to hold, as a list under the text; `slot` is null where the slicer numbers them itself. */
  slots?: { slot: number | null; colour: string | null; title: string; bodies: string }[];
  /** Stays until closed although it is no failure (a new version to download). */
  sticky?: boolean;
}

export type { DisplayMode, Projection };
/** Fit everything, fit the selection, or look from one of the standard directions (viewer/camera.ts). */
export type StandardView = 'fit' | 'selection' | 'iso' | 'front' | 'back' | 'right' | 'left' | 'top' | 'bottom';
/** The tabs of the printer and material dialog (M7). */
export type ProfilesTab = 'printer' | 'material';

/**
 * A section through the design along one axis: `position` from 0 to 1 across the bodies' box,
 * `flip` keeps the other side. Picks never reach the part that is cut away.
 */
/** A measure point and what it snapped to (UI 2027 B11). */
export interface MeasureEnd {
  point: Vec3;
  kind: SnapKind;
}
export type MeasureMode = 'distance' | 'angle' | 'wall';
/** A finished measure: a distance from the first point to the second, or the angle at the second of three (W5), or a wall. */
export interface Measurement {
  kind: MeasureMode;
  points: MeasureEnd[];
  /** Of a wall (from its surface to the other side): its thickness in mm, `exact` once SolidCraft measured it. */
  wall?: { value: number; exact: boolean };
}

/** At most three section planes: `section` and two more. */
export const MAX_EXTRA_SECTIONS = 2;

export interface Section {
  axis: 'x' | 'y' | 'z';
  position: number;
  flip: boolean;
  /**
   * A section aligned to a picked flat face (viewport CAD round): the plane through `origin` with
   * `normal`, moved `position` mm along the normal; the axis is then not used.
   */
  face?: { origin: Vec3; normal: Vec3 } | undefined;
}

/** How several printed parts are shown: assembled as designed, or laid out on the printer's bed. */
export type ViewMode = 'assembled' | 'plate';

/** The assembly playback: `position` runs from 0 (nothing placed) to the number of steps. */
export interface Playback {
  position: number;
  playing: boolean;
}

export interface StudioState {
  projection: Projection;
  /** The last standard view the user asked for; `serial` repeats the same view on request. */
  viewRequest: { view: StandardView; serial: number } | null;
  setProjection: (projection: Projection) => void;
  displayMode: DisplayMode;
  setDisplayMode: (mode: DisplayMode) => void;
  /**
   * Bodies hidden in the view only (UI 2027 B8, as in Onshape): no new revision, still checked, printed and exported.
   * A body SolidCraft hides is not printed and not mirrored at all (shell/visibility.ts). Another design starts with all shown.
   */
  viewHidden: readonly string[];
  /** The design `viewHidden` belongs to. */
  viewHiddenIn: string | null;
  setViewHidden: (names: readonly string[]) => void;
  section: Section | null;
  setSection: (section: Section | null) => void;
  /** Up to two more planes beside `section` (UI 2027 B10b): together they cut away the corner on their sides. */
  extraSections: Section[];
  setExtraSections: (sections: Section[]) => void;
  /**
   * The measure tool (UI 2027 B11): while on, a click sets a point (snapped: corner, a round edge's centre, a straight
   * edge's middle, a face) instead of picking; two points close a distance, three an angle (at the middle one). Off
   * drops a started measure; the finished ones stay in the view until removed (W5).
   */
  measuring: boolean;
  setMeasuring: (on: boolean) => void;
  measureMode: MeasureMode;
  setMeasureMode: (mode: MeasureMode) => void;
  /** Printability colours on the model (UI 2027 B12): overhang by angle as printed, thin walls. */
  printability: boolean;
  setPrintability: (on: boolean) => void;
  /**
   * A picture of the view is being taken (UI 2027 B13): its tiles are drawn without highlights and the axis triad, lines
   * as wide as on screen; transparent also without the grid and the background.
   */
  capture: Capture | null;
  setCapture: (capture: Capture | null) => void;
  /** The presentation view (B13): panels and tools away, the camera turns around the model until paused. */
  presenting: { paused: boolean } | null;
  setPresenting: (presenting: { paused: boolean } | null) => void;
  /** The points of the measure being set. */
  measurePoints: MeasureEnd[];
  measurements: Measurement[];
  measureAt: (end: MeasureEnd) => void;
  /** Drops the last started point, or a measurement by its index. */
  dropMeasure: (index?: number) => void;
  clearMeasurements: () => void;
  /** The measures of a named view (W5), in place of those on screen. */
  setMeasurements: (measurements: Measurement[]) => void;
  /** Exploded view (F7): 0 assembled to 1 fully apart, null while closed; it and a section exclude each other. */
  explode: number | null;
  setExplode: (explode: number | null) => void;
  requestView: (view: StandardView) => void;
  /** Joint values as their sliders are dragged or as they play (ADR 0027, G4): the view moves the joints' bodies there until the mirror shows them there. */
  jointPreview: JointPreview[] | null;
  setJointPreview: (preview: JointPreview[] | null) => void;
  /** A body pulled by the move handle (plan step 3b): where the view shows it until the mirror shows it moved. */
  moveDrag: { body: string; position: [number, number, number]; quaternion: [number, number, number, number] } | null;
  /** The pointer went down on the move handle: the view's click that ends this gesture picks nothing (it reads and clears it). */
  handleDown: boolean;
  /** The section plane (0 the first) whose handle or panel row the pointer is over: plane, handle and row light up together (B10). */
  sectionHover: number | null;
  setMoveDrag: (drag: { body: string; position: [number, number, number]; quaternion: [number, number, number, number] } | null) => void;
  /** The moving-parts panel is open (ADR 0027). It shows the assembled part: the plate, the exploded view and the assembly playback close it, and it closes them. */
  jointsOpen: boolean;
  setJointsOpen: (open: boolean) => void;
  /** The joint values that play, by key (`joint-index`); null when none does. Playing moves the parts in the view only. */
  jointPlay: string[] | null;
  setJointPlay: (keys: string[] | null) => void;
  /** Assembled or on the plate; the plate, the exploded view, the playback and a section exclude each other. */
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  /** The plate shown in the plate view (0 first). */
  plate: number;
  setPlate: (plate: number) => void;
  /** The assembly playback, null while closed. */
  playback: Playback | null;
  setPlayback: (playback: Playback | null) => void;
  /** The assembly order the assistant set for the open project (ADR 0026); null: proposed from the geometry. */
  assembly: AssemblyPlan | null;
  setAssembly: (plan: AssemblyPlan | null) => void;
  /** The print face of each body, by face name, as PartBuddy set it (B8); bodies without one lie as designed. */
  printFaces: Record<string, string>;
  /** The parts list of the open project by body (P6): copies, filament, note. */
  parts: PartsState['parts'];
  setPrintFaces: (faces: Record<string, string>) => void;
  connection: ConnectionStatus;
  history: History;
  notice: Notice | null;
  setHistory: (history: History) => void;
  setNotice: (notice: Notice | null) => void;
  /** Ghost of a value typed into the parameter panel: the body with the new value (face-tagged 3MF). */
  parameterGhost: Uint8Array | null;
  setParameterGhost: (ghost: Uint8Array | null) => void;
  /** The printer in use and the open part's material (M7); null until the main process answered. */
  print: PartPrint | null;
  setPrint: (print: PartPrint | null) => void;
  /** The start page with the project tiles (B3), over the work area; the logo opens it. */
  homeOpen: boolean;
  setHomeOpen: (open: boolean) => void;
  /** The command search (A8): null closed, else the text it opens with (`>` for commands only). */
  commandSearch: string | null;
  setCommandSearch: (query: string | null) => void;
  /** Counts changes to the project list made outside the start page (an undone move to the bin), so it reads it again. */
  projectsChanged: number;
  noteProjectsChanged: () => void;
  /** The settings (B6) at this section, or null while they are closed. */
  settingsSection: SettingsSection | null;
  /** The option the settings were opened at (a `SETTINGS` id); it is scrolled to and highlighted once. */
  settingsOption: string | null;
  setSettingsSection: (section: SettingsSection | null, option?: string | null) => void;
  /** The frame counters over the 3D view (issue #484), mirrored from the app settings. */
  viewportStats: boolean;
  /** The quality profile of the 3D view (issue #484), mirrored from the app settings. */
  viewportQuality: ViewportQuality;
  /** Mouse navigation and touchpad gestures of the 3D view (B14), mirrored from the app settings. */
  navigation: Navigation;
  touchpadGestures: boolean;
  /** The 3D mouse (B15): the name of the one connected, or null; its feel mirrored from the app settings. */
  spaceMouse: string | null;
  spaceMouseSpeed: SpaceMouseSpeed;
  spaceMouseInvertRotate: boolean;
  spaceMouseInvertPan: boolean;
  /** Which tab of the printer and material profiles shows. */
  profilesTab: ProfilesTab;
  setProfilesTab: (tab: ProfilesTab) => void;
  /** The ready-to-print check of the bodies on screen (M7); null until it ran. */
  printCheck: StudioPrintCheck | null;
  setPrintCheck: (check: StudioPrintCheck | null) => void;
  /** The check as it ran, before the accepted findings are left out. */
  printCheckAll: StudioPrintCheck | null;
  /** Findings of the open project marked as not applicable (main/print/acceptedFindings.ts). */
  acceptedFindings: AcceptedFinding[];
  setAcceptedFindings: (accepted: AcceptedFinding[]) => void;
  /** A newer check is on its way (a revision being read, another printer): the one there counts as still measuring (audit X-1). */
  checkPending: () => void;
  /** Counts "Check again": the check runs once more on the same revision. */
  printCheckRuns: number;
  recheckPrint: () => void;
  /** The check's popover is open: its findings stand as numbered marks on the model (W6). */
  checkOpen: boolean;
  setCheckOpen: (open: boolean) => void;
  /** A place the camera should move to (a finding of the check), with a serial to repeat it. */
  focusRequest: { box: FindingBox; serial: number; keepView: boolean } | null;
  /** `keepView` frames the place from where the user looks instead of turning to the nearest side. */
  requestFocus: (box: FindingBox, keepView?: boolean) => void;
  /** Where a saved view puts the camera (UI 2027 B9), with a serial to repeat it. */
  cameraRequest: { position: Vec3; target: Vec3; serial: number } | null;
  requestCamera: (position: Vec3, target: Vec3) => void;
  /** The open project's named views (UI 2027 B9), as `views.json` has them. */
  savedViews: SavedView[];
  setSavedViews: (views: SavedView[]) => void;
  /**
   * An empty state of the structure tree asks the chat for something: a draft about parameters, or the sketch pad;
   * with `text`, a message that goes to the assistant as soon as it can take one (the start page's question, A12).
   */
  assistantRequest: { what: 'parameters' | 'sketch' | 'describe'; serial: number; text?: string } | null;
  requestAssistant: (what: 'parameters' | 'sketch' | 'describe', text?: string) => void;
  /** An export waiting for the user to confirm it despite a red check. */
  exportConfirm: ExportTarget | null;
  setExportConfirm: (target: ExportTarget | null) => void;
  /** The ghost of a value or action typed into the selection dock (UI upgrade step 11). */
  selectionGhost: Uint8Array | null;
  /** The body that action uses up, which the ghost stands for beside the ones it shows. */
  ghostUsesUp: string | null;
  setSelectionGhost: (ghost: Uint8Array | null, usedUp?: string | null) => void;
  /** The drag arrow of the dock's dimension field: the value it starts from, and what a drag tells the dock. */
  dimensionHandle: DraggedDimension | null;
  setDimensionHandle: (handle: DraggedDimension | null) => void;
  /** The two drag arrows of a picked logo (across, up), or none. */
  logoHandles: DraggedDimension[];
  setLogoHandles: (handles: DraggedDimension[]) => void;
  /** The picked logo's contours, two world points per segment, drawn in the selection colour. */
  logoOutline: Float32Array | null;
  setLogoOutline: (outline: Float32Array | null) => void;
  model: ModelState;
  scans: ScanModel[];
  /** Scans hidden in the view, by id. */
  scanHidden: string[];
  /** Asked about one after the other. */
  scanChoices: ScanChoice[];
  setScanShown: (id: string, shown: boolean) => void;
  /** Where the pointer is on a scan while nothing of a body lies before it. */
  scanHover: { scan: string; point: Vec3; normal: Vec3 } | null;
  setScanHover: (hover: StudioState['scanHover']) => void;
  scanTool: ScanTool | null;
  scanMark: ScanMark | null;
  scanGuide: ScanGuideState;
  /** The scan that goes with the next message to the assistant. */
  scanForChat: string | null;
  /** Which of how many scans what is marked is being taken off. */
  scanCutting: { n: number; count: number } | null;
  scanCut: ScanCut | null;
  scanRestore: ScanRestore | null;
  scanForm: ScanForm | null;
  scanMerge: ScanMerge | null;
  /** Up to two measured faces of the selected scan. */
  scanFaces: { face: Omit<ScanFace, 'triangles'>; geometry: BufferGeometry }[];
  /** The fit hull of the selected scan, to look at before it is cut: what follows the scan, and what was closed or filled. */
  scanHull: { clearance: number; step: number; triangles: number; stl: Uint8Array; near: BufferGeometry; filled: BufferGeometry | null } | null;
  /** The room the scan has in the pocket cut last; `tight` marks where there is too little. Holds for the design of that `revision` only. */
  scanRoom: { revision: number; least: number; low: number; clearance: number; tight: BufferGeometry | null; /** Of a drawer insert, not of a pocket cut into a body. */ insert?: true } | null;
  scanCompared: ScanCompared | null;
  scanInsert: ScanInsert | null;
  /** How far round a click the scan is smoothed, in mm. */
  scanSmooth: number;
  /** The thinnest place of the wall just given to the selected scan: mm, and where. */
  scanWall: ScanShell['least'] | null;
  /** A scan is being worked on: its tools wait. */
  scanBusy: boolean;
  /** What is done to it, or was last: the words of `scan.working`. */
  scanDoing: ScanDoing;
  hover: Pick | null;
  /** The latest picked element; the dimension field and the HUD belong to it. */
  selection: Pick | null;
  /** Everything selected, in picking order (Ctrl- or Shift-click adds and removes, M1b-2). */
  selections: Pick[];
  /** A whole body (by name) or sketch (by id) picked in the structure tree, or bodies a frame took; lit in the view. */
  treeSelection: TreeSelection | null;
  selectInTree: (item: TreeSelection | null) => void;
  /** A colour being tried on bodies (null: none of their own), shown until the design has it or refused it. */
  colourTrial: { bodies: string[]; colour: string | null; /** Kept: shown until this revision is here, as the one before may still arrive. */ until?: number } | null;
  changes: LiveChanges | null;
  /**
   * How strongly the faces the latest step changed are tinted, 0 to 1: a short glow after each
   * change that fades out, and again while the pointer is on the change chip that names them.
   */
  changeGlow: number;
  setChangeGlow: (glow: number) => void;
  /**
   * Faces of the work-log step under the pointer (M2a), by body and face name. A change since a version carries the
   * side of its material (W6b): taken away lights in its own colour, and the view names both.
   */
  stepHighlight: StepHighlight[] | null;
  setStepHighlight: (highlight: StepHighlight[] | null) => void;
  followChanges: boolean;
  latency: MirrorLatency | null;
  setConnection: (status: ConnectionStatus) => void;
  setModel: (model: ModelState) => void;
  showRevision: (model: ModelState, changes: LiveChanges | null, unchanged: boolean, latency: MirrorLatency) => void;
  /** The ghost of a value typed into a dimension label's field. */
  markGhost: Uint8Array | null;
  setMarkGhost: (ghost: Uint8Array | null) => void;
  clearChanges: () => void;
  setFollowChanges: (follow: boolean) => void;
  setHover: (pick: Pick | null) => void;
  select: (pick: Pick | null) => void;
  /** Adds the pick to the selection, or removes it when it is selected already. */
  toggle: (pick: Pick) => void;
  deselect: (pick: Pick) => void;
  /** The notes of the open design (M2b, ADR 0020), as the main process reports them. */
  notes: NotesState;
  setNotes: (notes: NotesState) => void;
  /** The note whose card is open at its pin, or null. */
  openNote: string | null;
  setOpenNote: (id: string | null) => void;
  /** Whether the note pins show in the 3D view (UI 2027, A18); hidden, no card is open. */
  notePins: boolean;
  setNotePins: (shown: boolean) => void;
  /** Dimensions in the view (M2b-3): off, those of the selected feature, or all. */
  dimensions: 'off' | 'feature' | 'all';
  setDimensions: (dimensions: 'off' | 'feature' | 'all') => void;
  /** The dimensions shown, as the main process placed them. */
  marks: DimensionMark[];
  setMarks: (marks: DimensionMark[]) => void;
  /** The dimension whose field is open, by mark id. */
  openMark: string | null;
  setOpenMark: (id: string | null) => void;
}

/** As many as one message to the assistant may carry (contract: 20). */
const MAX_SELECTIONS = 20;

/** The moving-parts panel closed: nothing plays, and the parts stand where the mirror has them. */
const JOINTS_CLOSED = { jointsOpen: false, jointPlay: null, jointPreview: null };

/** A preview stands in the part's place, so one made for an older state of the design must not outlive it. */
const NO_PREVIEW = { selectionGhost: null, ghostUsesUp: null, markGhost: null, parameterGhost: null };

export const useStudio = create<StudioState>()((set, get) => ({
  connection: { state: 'searching', owned: false, mirror: 'idle' },
  model: { status: 'waiting' },
  projection: 'perspective',
  viewRequest: null,
  setProjection: (projection) => {
    set({ projection });
  },
  displayMode: 'shadedEdges',
  setDisplayMode: (displayMode) => {
    set({ displayMode });
  },
  viewHidden: [],
  viewHiddenIn: null,
  setViewHidden: (viewHidden) => {
    const { model, selections } = useStudio.getState();
    if (model.status !== 'ready') return;
    // What is hidden cannot stay picked or under the pointer.
    const kept = selections.filter((pick) => !viewHidden.includes(model.bodies[pick.body]?.name ?? ''));
    const hidden = { viewHidden, viewHiddenIn: model.documentId };
    set(kept.length === selections.length ? hidden : { ...hidden, selections: kept, selection: kept.at(-1) ?? null, hover: null });
  },
  section: null,
  setSection: (section) => {
    set(section ? { section, explode: null, viewMode: 'assembled', playback: null } : { section, extraSections: [] });
  },
  printability: false,
  setPrintability: (printability) => {
    set({ printability });
  },
  capture: null,
  setCapture: (capture) => {
    set({ capture });
  },
  presenting: null,
  setPresenting: (presenting) => {
    set({ presenting });
  },
  measuring: false,
  setMeasuring: (measuring) => {
    // The wall has a key of its own; the measure tool opens with the way it was last used for.
    set((state) => (measuring ? { measuring, selection: null, selections: [], treeSelection: null } : { measuring, measurePoints: [], measureMode: state.measureMode === 'wall' ? 'distance' : state.measureMode }));
  },
  measureMode: 'distance',
  setMeasureMode: (measureMode) => {
    set({ measureMode, measurePoints: [] });
  },
  measurePoints: [],
  measurements: [],
  measureAt: (end) => {
    const { measurePoints, measurements, measureMode } = useStudio.getState();
    const points = [...measurePoints, end];
    if (points.length < (measureMode === 'angle' ? 3 : 2)) set({ measurePoints: points });
    else set({ measurePoints: [], measurements: [...measurements, { kind: measureMode, points }] });
  },
  dropMeasure: (index) => {
    set((state) => (index === undefined ? { measurePoints: state.measurePoints.slice(0, -1) } : { measurements: state.measurements.filter((_, i) => i !== index) }));
  },
  clearMeasurements: () => {
    set({ measurePoints: [], measurements: [] });
  },
  setMeasurements: (measurements) => {
    set({ measurePoints: [], measurements });
  },
  extraSections: [],
  setExtraSections: (extraSections) => {
    set({ extraSections: extraSections.slice(0, MAX_EXTRA_SECTIONS) });
  },
  explode: null,
  setExplode: (explode) => {
    set(explode === null ? { explode } : { explode, section: null, extraSections: [], viewMode: 'assembled', playback: null, ...JOINTS_CLOSED });
  },
  handleDown: false,
  sectionHover: null,
  moveDrag: null,
  setMoveDrag: (moveDrag) => {
    set({ moveDrag });
  },
  jointPreview: null,
  setJointPreview: (jointPreview) => {
    set({ jointPreview });
  },
  jointsOpen: false,
  setJointsOpen: (jointsOpen) => {
    set(jointsOpen ? { jointsOpen, explode: null, viewMode: 'assembled', playback: null } : JOINTS_CLOSED);
  },
  jointPlay: null,
  setJointPlay: (jointPlay) => {
    set({ jointPlay });
  },
  viewMode: 'assembled',
  setViewMode: (viewMode) => {
    set(viewMode === 'plate' ? { viewMode, plate: 0, section: null, extraSections: [], explode: null, playback: null, ...JOINTS_CLOSED } : { viewMode });
  },
  plate: 0,
  setPlate: (plate) => {
    set({ plate });
  },
  playback: null,
  setPlayback: (playback) => {
    set(playback ? { playback, section: null, extraSections: [], explode: null, viewMode: 'assembled', ...JOINTS_CLOSED } : { playback });
  },
  assembly: null,
  setAssembly: (assembly) => {
    set({ assembly });
  },
  printFaces: {},
  parts: {},
  setPrintFaces: (printFaces) => {
    set({ printFaces });
  },
  requestView: (view) => {
    set((state) => ({ viewRequest: { view, serial: (state.viewRequest?.serial ?? 0) + 1 } }));
  },
  history: { undo: 0, redo: 0 },
  notice: null,
  setHistory: (history) => {
    set({ history });
  },
  setNotice: (notice) => {
    set({ notice });
  },
  print: null,
  setPrint: (print) => {
    set({ print });
  },
  // PartBuddy starts on the start page (B3); tests that start in the work area turn it off.
  homeOpen: true,
  commandSearch: null,
  setCommandSearch: (commandSearch) => {
    set({ commandSearch });
  },
  setHomeOpen: (homeOpen) => {
    set({ homeOpen });
  },
  projectsChanged: 0,
  noteProjectsChanged: () => {
    set((state) => ({ projectsChanged: state.projectsChanged + 1 }));
  },
  settingsSection: null,
  settingsOption: null,
  viewportStats: false,
  viewportQuality: 'auto',
  navigation: 'partbuddy',
  touchpadGestures: true,
  spaceMouse: null,
  spaceMouseSpeed: 'normal',
  spaceMouseInvertRotate: false,
  spaceMouseInvertPan: false,
  setSettingsSection: (settingsSection, settingsOption = null) => {
    set({ settingsSection, settingsOption });
  },
  profilesTab: 'printer',
  setProfilesTab: (profilesTab) => {
    set({ profilesTab });
  },
  printCheck: null,
  setPrintCheck: (printCheck) => {
    set({ printCheckAll: printCheck, printCheck: withoutAccepted(printCheck, get().acceptedFindings) });
  },
  printCheckAll: null,
  acceptedFindings: [],
  setAcceptedFindings: (acceptedFindings) => {
    set({ acceptedFindings, printCheck: withoutAccepted(get().printCheckAll, acceptedFindings) });
  },
  checkPending: () => {
    const { printCheck: check, printCheckAll: all } = get();
    if (check && !check.measuring) set({ printCheck: { ...check, measuring: true }, ...(all ? { printCheckAll: { ...all, measuring: true } } : {}) });
  },
  printCheckRuns: 0,
  recheckPrint: () => {
    set((state) => ({ printCheckRuns: state.printCheckRuns + 1 }));
  },
  checkOpen: false,
  setCheckOpen: (checkOpen) => {
    set({ checkOpen });
  },
  focusRequest: null,
  requestFocus: (box, keepView = false) => {
    set((state) => ({ focusRequest: { box, serial: (state.focusRequest?.serial ?? 0) + 1, keepView } }));
  },
  cameraRequest: null,
  requestCamera: (position, target) => {
    set((state) => ({ cameraRequest: { position, target, serial: (state.cameraRequest?.serial ?? 0) + 1 } }));
  },
  savedViews: [],
  setSavedViews: (savedViews) => {
    // The same list read again (another mount of the bar) draws nothing.
    if (JSON.stringify(savedViews) !== JSON.stringify(useStudio.getState().savedViews)) set({ savedViews });
  },
  assistantRequest: null,
  requestAssistant: (what, text) => {
    set((state) => ({ assistantRequest: { what, serial: (state.assistantRequest?.serial ?? 0) + 1, ...(text ? { text } : {}) } }));
  },
  exportConfirm: null,
  setExportConfirm: (exportConfirm) => {
    set({ exportConfirm });
  },
  selectionGhost: null,
  ghostUsesUp: null,
  setSelectionGhost: (selectionGhost, ghostUsesUp = null) => {
    set({ selectionGhost, ghostUsesUp });
  },
  logoHandles: [],
  setLogoHandles: (logoHandles) => {
    set({ logoHandles });
  },
  logoOutline: null,
  setLogoOutline: (logoOutline) => {
    set({ logoOutline });
  },
  dimensionHandle: null,
  setDimensionHandle: (dimensionHandle) => {
    set({ dimensionHandle });
  },
  parameterGhost: null,
  setParameterGhost: (parameterGhost) => {
    set({ parameterGhost });
  },
  scans: [],
  scanHidden: [],
  scanChoices: [],
  setScanShown: (id, shown) => {
    const { scanHidden } = useStudio.getState();
    set({ scanHidden: shown ? scanHidden.filter((entry) => entry !== id) : [...scanHidden, id], scanHover: null });
  },
  scanHover: null,
  setScanHover: (scanHover) => {
    if (scanHover !== useStudio.getState().scanHover) set({ scanHover });
  },
  scanTool: null,
  scanMark: null,
  scanGuide: GUIDE_START,
  scanForChat: null,
  scanCutting: null,
  scanCut: null,
  scanRestore: null,
  scanForm: null,
  scanMerge: null,
  scanFaces: [],
  scanHull: null,
  scanRoom: null,
  scanInsert: null,
  scanSmooth: 4,
  scanWall: null,
  scanCompared: null,
  scanBusy: false,
  scanDoing: 'mark',
  hover: null,
  selection: null,
  selections: [],
  treeSelection: null,
  selectInTree: (treeSelection) => {
    // The tree picks whole parts; a face selection from before would point elsewhere.
    // A scan picked is one to work on: its panel opens.
    set(({ scanGuide }) => ({ treeSelection, selection: null, selections: [], ...(treeSelection?.kind === 'scan' && !scanGuide.open ? { scanGuide: { ...scanGuide, open: true } } : {}) }));
  },
  colourTrial: null,
  changes: null,
  changeGlow: 0,
  setChangeGlow: (changeGlow) => {
    set({ changeGlow });
  },
  stepHighlight: null,
  setStepHighlight: (stepHighlight) => {
    set({ stepHighlight });
  },
  followChanges: false,
  latency: null,
  setConnection: (connection) => {
    set({ connection });
  },
  setModel: (model) => {
    // Face indices change on every rebuild (ADR 0004), so a selection does not survive one.
    set((state) => ({ model, ...NO_PREVIEW, colourTrial: trialAfter(state.colourTrial, state.model, model), hover: null, selection: null, selections: [], ...(sameDesign(model) ? withoutWalls(state.measurements) : { viewHidden: [], measurePoints: [], measurements: [] }) }));
  },
  showRevision: (model, changes, unchanged, latency) => {
    // A save that only names the design (B2) or a note changes nothing on the part and keeps what the user selected;
    // anything else starts without a selection.
    const hidden = sameDesign(model) ? (unchanged ? {} : withoutWalls(useStudio.getState().measurements)) : { viewHidden: [], measurePoints: [], measurements: [] };
    set((state) => {
      const colourTrial = trialAfter(state.colourTrial, state.model, model);
      return unchanged ? { model, changes, latency, colourTrial, ...hidden } : { model, ...NO_PREVIEW, changes, colourTrial, latency, hover: null, selection: null, selections: [], ...hidden };
    });
  },
  markGhost: null,
  setMarkGhost: (markGhost) => {
    set({ markGhost });
  },
  clearChanges: () => {
    set({ changes: null });
  },
  setFollowChanges: (followChanges) => {
    set({ followChanges });
  },
  setHover: (hover) => {
    // Pointer moves report the same pick many times; only a different one re-renders. While measuring the point counts too: its mark stands there.
    const { hover: shown, measuring } = useStudio.getState();
    const stays = !measuring || hover?.kind !== 'face' || shown?.kind !== 'face' || hover.point.every((value, i) => value === shown.point[i]);
    if (!samePick(hover, shown) || !stays) set({ hover });
  },
  select: (selection) => {
    set({ selection, selections: selection ? [selection] : [], treeSelection: null });
  },
  toggle: (pick) => {
    const current = useStudio.getState().selections;
    const selections = current.some((entry) => samePick(entry, pick))
      ? current.filter((entry) => !samePick(entry, pick))
      : [...current, pick].slice(-MAX_SELECTIONS);
    set({ selections, selection: selections.at(-1) ?? null, treeSelection: null });
  },
  deselect: (pick) => {
    const selections = useStudio.getState().selections.filter((entry) => !samePick(entry, pick));
    set({ selections, selection: selections.at(-1) ?? null });
  },
  notes: { documentId: null, notes: [], restorable: [], unreadable: 0 },
  setNotes: (notes) => {
    const open = useStudio.getState().openNote;
    set({ notes, openNote: open && notes.notes.some((note) => note.id === open) ? open : null });
  },
  openNote: null,
  setOpenNote: (openNote) => {
    set({ openNote });
  },
  notePins: true,
  setNotePins: (notePins) => {
    set(notePins ? { notePins } : { notePins, openNote: null });
  },
  dimensions: 'off',
  setDimensions: (dimensions) => {
    set(dimensions === 'off' ? { dimensions, marks: [], openMark: null } : { dimensions });
  },
  marks: [],
  setMarks: (marks) => {
    const open = useStudio.getState().openMark;
    set({ marks, openMark: open && marks.some((mark) => mark.id === open) ? open : null });
  },
  openMark: null,
  setOpenMark: (openMark) => {
    set({ openMark });
  },
}));


export function samePick(a: Pick | null, b: Pick | null): boolean {
  if (a === null || b === null) return a === b;
  return a.kind === b.kind && a.body === b.body && pickIndex(a) === pickIndex(b);
}

/** The colour shown before SolidCraft has it, once `model` follows `before`: kept while its revision is still to come. */
export const trialAfter = (trial: StudioState['colourTrial'], before: ModelState, model: ModelState): StudioState['colourTrial'] =>
  trial?.until !== undefined && before.status === 'ready' && model.status === 'ready' && before.documentId === model.documentId && trial.until > model.revision ? trial : null;
/** A wall measured before a change may no longer be that thick: it goes, the other measures stay where they are. */
const withoutWalls = (measurements: Measurement[]) => ({ measurements: measurements.filter(({ kind }) => kind !== 'wall') });

/** Whether what is hidden in the view stays with `model`: it does for the same design, another one shows every body. */
function sameDesign(model: ModelState): boolean {
  return model.status !== 'ready' || model.documentId === useStudio.getState().viewHiddenIn;
}
