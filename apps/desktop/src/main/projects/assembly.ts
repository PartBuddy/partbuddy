import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { z } from 'zod';

import { assemblyPlanSchema, type AssemblyPlan } from '../../shared/assembly';
import { printFacesSchema } from '../../shared/contract';

/**
 * The assembly order of a project (ADR 0026), kept as `assembly.json` next to its design. A project
 * without the file, or with one that does not pass the schema, has none; the view then proposes an
 * order from the geometry. Older projects have no file and open as before.
 */

export const ASSEMBLY_FILE = 'assembly.json';

export function readAssembly(folder: string, log: (message: string) => void = () => undefined): AssemblyPlan | null {
  let text: string;
  try {
    text = readFileSync(join(folder, ASSEMBLY_FILE), 'utf8');
  } catch {
    return null;
  }
  try {
    const parsed = assemblyPlanSchema.safeParse(JSON.parse(text));
    if (parsed.success) return parsed.data;
    log(`assembly order not read: ${parsed.error.issues[0]?.message ?? 'does not match the schema'}`);
  } catch (error) {
    log(`assembly order not read: ${(error as Error).message}`);
  }
  return null;
}

/** Writes the plan through a temporary file, so a crash never leaves half a file. */
export function writeAssembly(folder: string, plan: AssemblyPlan): void {
  const file = join(folder, ASSEMBLY_FILE);
  writeFileSync(`${file}.tmp`, `${JSON.stringify(assemblyPlanSchema.parse(plan), null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
}

/**
 * Print faces (B8), by body, kept as `print-faces.json` so the plate view, the print check and the export lay each
 * part on its face. SolidCraft keeps the faces in the design and lists them nowhere but in its saved file
 * (`print_faces` of `document.json`), so the file follows that after every save (`resolvePrintFaces`): an undone,
 * renamed or rebuilt print face reads as SolidCraft holds it (audit D20). Between two saves a mechanism, a template,
 * the user and the assistant (printFaceWatch.ts) say theirs when they set it.
 */
export const PRINT_FACES_FILE = 'print-faces.json';

export function readPrintFaces(folder: string): Record<string, string> {
  try {
    const parsed = printFacesSchema.safeParse(JSON.parse(readFileSync(join(folder, PRINT_FACES_FILE), 'utf8')));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

/** Writes all print faces at once, through a temporary file like the assembly order. */
export function writePrintFaces(folder: string, faces: Readonly<Record<string, string>>): void {
  const file = join(folder, PRINT_FACES_FILE);
  writeFileSync(`${file}.tmp`, `${JSON.stringify(printFacesSchema.parse(faces), null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
}

/** Keeps or clears (null) one body's print face. */
export function keepPrintFace(folder: string, body: string, face: string | null): void {
  writePrintFaces(folder, withPrintFace(readPrintFaces(folder), body, face));
}

/** The print faces with one body's set or cleared (null). */
export function withPrintFace(faces: Readonly<Record<string, string>>, body: string, face: string | null): Record<string, string> {
  const next = Object.fromEntries(Object.entries(faces).filter(([name]) => name !== body));
  if (face) next[body] = face;
  return next;
}

/**
 * The print faces of the open design, the one place that keeps and reads them: in `print-faces.json` of its project
 * folder, or, while the design has none, here for that design (audit H-13); SolidCraft keeps them in the design, so
 * the first save brings them into the folder. After a save the kept faces become SolidCraft's (`takeSaved`).
 */
export class PrintFaceKeeper {
  private loose: { documentId: string | null; faces: Record<string, string> } = { documentId: null, faces: {} };
  /** Bodies already said to have lost their print face, so a lost face is said once, not after every save. */
  private told = new Set<string>();

  constructor(
    private readonly options: {
      folder: () => string | null;
      documentId: () => string | null;
      /** Every change of the kept faces, for the plate view and the print check. */
      changed: (faces: Record<string, string>) => void;
    },
  ) {}

  now(): Record<string, string> {
    const folder = this.options.folder();
    const loose = this.loose.documentId === this.options.documentId() ? this.loose.faces : {};
    // A design that just got its folder has no file there until its first save is read: until then the faces kept
    // without a folder hold (review of BC-04, K2).
    if (folder && existsSync(join(folder, PRINT_FACES_FILE))) return readPrintFaces(folder);
    return loose;
  }

  /** Keeps or clears (null) one body's print face, as it is set: by the user, the assistant, a mechanism or a template. */
  keep(body: string, face: string | null): void {
    // Set anew and lost again: said again.
    this.told.delete(body);
    this.set(withPrintFace(this.now(), body, face));
  }

  /**
   * Takes the print faces SolidCraft saved, matched to the mirrored faces (`resolvePrintFaces`); null (the file is
   * older than the design, or there is none) leaves the kept faces as they are. Gives the bodies whose print face
   * lies on no flat face of them any more and that were not said before: they now lie as designed.
   */
  takeSaved(saved: { faces: Record<string, string>; lost: string[] } | null): string[] {
    const folder = this.options.folder();
    if (!saved || !folder) return [];
    const kept = this.now();
    const same = Object.keys(kept).length === Object.keys(saved.faces).length && Object.entries(saved.faces).every(([body, face]) => kept[body] === face);
    // The first save of a design in its folder writes the file even when the faces are those kept without one.
    if (!same || !existsSync(join(folder, PRINT_FACES_FILE))) this.set(saved.faces);
    const news = saved.lost.filter((body) => !this.told.has(body));
    this.told = new Set(saved.lost);
    return news;
  }

  private set(faces: Record<string, string>): void {
    const folder = this.options.folder();
    if (folder) writePrintFaces(folder, faces);
    else this.loose = { documentId: this.options.documentId(), faces };
    this.options.changed(faces);
  }
}

type Vec3 = [number, number, number];

/** A print face as SolidCraft saves it: the name the face had when it was set, and a point on its plane. */
export interface SavedPrintFace {
  name: string;
  point: Vec3;
  /** The face's outward normal where SolidCraft's certificate says it (a box face: `axis` and `high`). */
  normal?: Vec3;
  /** The feature the face came from before a shell took it over (`source_producer`). */
  from?: number;
}

const vec3 = (value: unknown): value is Vec3 => Array.isArray(value) && value.length === 3 && value.every((entry) => typeof entry === 'number' && Number.isFinite(entry));

/**
 * The normal a box face's certificate names (`{kind: 'box', axis: 0…2, high}`, SolidCraft 0.40.1), also through a
 * shell's wall (`{kind: 'shell_planar', inner, source}`, 0.54: the inner wall faces the other way); none for other kinds.
 * A shelled tower's top was saved with a point on its edge, also on the side's plane: without the normal it read as lost (Rollwagen, 11.12.2026).
 */
function certifiedNormal(certificate: unknown): Vec3 | undefined {
  const { kind, axis, high, inner, source } = (certificate ?? {}) as { kind?: unknown; axis?: unknown; high?: unknown; inner?: unknown; source?: unknown };
  if (kind === 'shell_planar' && typeof inner === 'boolean') {
    const outer = certifiedNormal(source);
    return outer && inner ? (outer.map((value) => 0 - value) as Vec3) : outer;
  }
  if (kind !== 'box' || typeof high !== 'boolean' || (axis !== 0 && axis !== 1 && axis !== 2)) return undefined;
  const normal: Vec3 = [0, 0, 0];
  normal[axis] = high ? 1 : -1;
  return normal;
}

/** The print faces in a saved design's `document.json` (`print_faces`, by body); an entry that reads oddly is left out. */
export function savedPrintFaces(document: unknown): Record<string, SavedPrintFace> {
  const entries = (document as { print_faces?: unknown } | null | undefined)?.print_faces;
  const faces: Record<string, SavedPrintFace> = {};
  if (typeof entries !== 'object' || entries === null) return faces;
  for (const [body, entry] of Object.entries(entries as Record<string, { name?: unknown; point?: unknown; certificate?: unknown }>)) {
    if (typeof entry.name !== 'string' || entry.name === '' || !vec3(entry.point)) continue;
    const normal = certifiedNormal(entry.certificate);
    const from = (entry.certificate as { source_producer?: unknown } | null | undefined)?.source_producer;
    faces[body] = { name: entry.name, point: entry.point, ...(normal ? { normal } : {}), ...(typeof from === 'number' ? { from } : {}) };
  }
  return faces;
}

/**
 * The names `model.faces` may use for a face SolidCraft saves under a name of its own (measured with 0.79.0): an extrude's
 * ends are saved as "F2:cap:low:<hash>" and listed as "F2:bottom", "F2:start" or "F2:top", depending on the way it went; a
 * shell's walls are saved as "F3:shell:outer:side:l3" and "F3:shell:inner:side:l3" and listed as "F2:side:l3" and "F3:inner(F2:side:l3)".
 */
function listedNames(name: string, from?: number): string[] {
  const [, shell, wall, source] = /^(F\d+):shell:(outer|inner):(.+)$/.exec(name) ?? [];
  if (shell && source && from !== undefined) {
    const outer = listedNames(`F${String(from)}:${source}`);
    return wall === 'inner' ? outer.map((entry) => `${shell}:inner(${entry})`) : outer;
  }
  const [, extrude] = /^(F\d+):cap:(?:low|high):/.exec(name) ?? [];
  return extrude ? ['top', 'bottom', 'start'].map((end) => `${extrude}:${end}`) : [name];
}

/** How far a point may lie off a face's plane and still be on it, and two normals apart and still alike. */
const ON_PLANE_MM = 0.01;
const SAME_NORMAL = 1e-6;

type TableFace = { name: string; centroid: Vec3; planeNormal?: Vec3 | undefined };
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const alike = (a: Vec3, b: Vec3) => Math.abs(dot(a, b) - 1) <= SAME_NORMAL;

/**
 * The face of each saved print face in the mirrored bodies (`tables`, the face table of each body), so the check lays
 * the body as SolidCraft's slicer export does:
 * 1. the face of that name;
 * 2. when SolidCraft kept a name the body no longer has because a cut split the face ("F1:+z" became
 *    "F1:+z#[F1:-x,F2:-x]" and "F1:+z#[F1:+x,F2:+x]", measured with 0.40.1), the piece nearest the saved point:
 *    pieces of one face share its normal;
 * 3. a face under the name `listedNames` gives it, on a plane that holds the saved point, which tells an extrude's ends apart;
 * 4. else a flat face whose plane holds the saved point, with the certified normal where SolidCraft saved one (a box
 *    face), and only when all such faces point the same way: a face on the same plane facing the other way (a step's
 *    underside) would turn the body over.
 * `lost` names the bodies none of this finds: they lie as designed, as SolidCraft's slicer export lays them when the
 * face is gone. A body that is not mirrored (hidden) keeps its saved name.
 * shortcut: the point is taken in the body's frame as `model.faces` gives it; a print face of a body in a moved
 * component may then read as lost, which says so rather than lays it wrong; compare in the component's frame if it shows.
 * shortcut: which piece of a split face SolidCraft's own slicer export lays on is not measured; all pieces share the
 * normal, so the turn is the same and only the place on the bed may differ.
 */
export function resolvePrintFaces(saved: Readonly<Record<string, SavedPrintFace>>, tables: readonly { name: string; faces: { faces: readonly TableFace[] } }[]): { faces: Record<string, string>; lost: string[] } {
  const faces: Record<string, string> = {};
  const lost: string[] = [];
  for (const [body, print] of Object.entries(saved)) {
    const table = tables.find((entry) => entry.name === body)?.faces.faces;
    if (!table) {
      faces[body] = print.name;
      continue;
    }
    const flat = table.filter((face): face is TableFace & { planeNormal: Vec3 } => Boolean(face.planeNormal));
    const nearest = (candidates: typeof flat) => [...candidates].sort((a, b) => dot(minus(a.centroid, print.point), minus(a.centroid, print.point)) - dot(minus(b.centroid, print.point), minus(b.centroid, print.point)))[0];
    const named = flat.find((face) => face.name === print.name);
    const pieces = flat.filter((face) => face.name.startsWith(`${print.name}#`));
    const names = listedNames(print.name, print.from);
    const onPlane = flat.filter((face) => Math.abs(dot(minus(print.point, face.centroid), face.planeNormal)) <= ON_PLANE_MM && (!print.normal || alike(face.planeNormal, print.normal)));
    const oneWay = onPlane.every((face) => alike(face.planeNormal, onPlane[0]?.planeNormal ?? face.planeNormal));
    const listed = onPlane.filter((face) => names.some((name) => face.name === name || face.name.startsWith(`${name}#`)));
    const face = named ?? nearest(pieces) ?? nearest(listed) ?? (oneWay ? nearest(onPlane) : undefined);
    if (face) faces[body] = face.name;
    else lost.push(body);
  }
  return { faces, lost };
}

/**
 * Bodies marked as placeholders for bought parts (castors, motors): modelled to look at, not printed. SolidCraft 0.54 has
 * no mark for it, so the names are kept as `placeholders.json` like the print faces; a name the design no longer has is ignored.
 */
export const PLACEHOLDERS_FILE = 'placeholders.json';
const placeholdersSchema = z.array(z.string().min(1).max(200)).max(500);

export function readPlaceholders(folder: string): string[] {
  try {
    const parsed = placeholdersSchema.safeParse(JSON.parse(readFileSync(join(folder, PLACEHOLDERS_FILE), 'utf8')));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

export function writePlaceholders(folder: string, names: readonly string[]): void {
  const file = join(folder, PLACEHOLDERS_FILE);
  writeFileSync(`${file}.tmp`, `${JSON.stringify(placeholdersSchema.parse([...new Set(names)]), null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
}

/** The placeholders with `bodies` added or taken out. */
export function withPlaceholders(names: readonly string[], bodies: readonly string[], on: boolean): string[] {
  const rest = names.filter((name) => !bodies.includes(name));
  return on ? [...rest, ...bodies.filter((body, i) => bodies.indexOf(body) === i)] : rest;
}
