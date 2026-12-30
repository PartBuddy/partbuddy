import { promisify } from 'node:util';

import { strToU8, unzip, zip, type Unzipped } from 'fflate';
import { Matrix4, Quaternion, Vector3 } from 'three';

type Vec3 = [number, number, number];

const MODEL = '3D/3dmodel.model';
/** Bambu Studio's and OrcaSlicer's settings of the objects and their parts, where they read the parts' names. */
const SETTINGS = 'Metadata/model_settings.config';
const ENTITIES: Record<string, string> = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' };
export const unescape = (text: string) =>
  text.replace(/&(?:(lt|gt|quot|apos|amp)|#(\d{1,7})|#x([0-9a-fA-F]{1,6}));/g, (all, name: string | undefined, dec: string | undefined, hex: string | undefined) => {
    if (name !== undefined) return ENTITIES[name] ?? all;
    const code = dec === undefined ? Number.parseInt(hex ?? '', 16) : Number(dec);
    return code <= 0x10ffff ? String.fromCodePoint(code) : all;
  });
export const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const VERTEX = /<vertex\s+x="([^"]+)"\s+y="([^"]+)"\s+z="([^"]+)"/g;
export const number = (value: number) => String(Math.round(value * 1e6) / 1e6);
export const unzipping = promisify(unzip);
// The fastest deflate: a 193 MB model zips in 3 s instead of 7.6 s, 10 % larger (review of PR #366, K3).
export const zipping = (files: Unzipped) => new Promise<Uint8Array>((resolve, reject) => {
  zip(files, { level: 1 }, (error, data) => {
    if (error) reject(error);
    else resolve(data);
  });
});

/** A mesh object of the model: its id, its name and where it lies in the model's bytes. */
interface MeshObject {
  id: number;
  name: string | null;
  start: number;
  end: number;
  /** Its colour reference (`pid`, `pindex`), as written. */
  colour: string;
}

/** The objects of the model's resources that have an id. */
function objectsOf(model: Buffer): MeshObject[] {
  const objects: MeshObject[] = [];
  const resourcesEnd = model.lastIndexOf('</resources>');
  for (let at = model.indexOf('<object'); at >= 0 && at < resourcesEnd; at = model.indexOf('<object', at + 7)) {
    const close = model.indexOf('>', at);
    const head = model.toString('utf8', at, close);
    const id = /\bid="(\d+)"/.exec(head)?.[1];
    const name = /\bname="([^"]*)"/.exec(head)?.[1];
    const end = model.indexOf('</object>', close);
    if (id && end > 0) objects.push({ id: Number(id), name: name === undefined ? null : unescape(name), start: close, end, colour: (head.match(/ (?:pid|pindex)="\d+"/g) ?? []).join('') });
  }
  return objects;
}

/** An object that shows another one's mesh at a second place, and nothing else. */
const COPY = /^>\s*<components>\s*<component\s+objectid="(\d+)"(?:\s+transform="([^"]*)")?\s*\/>\s*<\/components>\s*$/;

/**
 * SolidCraft 0.77 writes a part placed more than once a single time, its other placements as a component with a transform.
 * Each gets a mesh of its own again, where it lies: the lay on the print face, the names and filaments of parts printed
 * together and the slicer's project (`slicerProject.ts`) all go by one mesh per body. The model itself when it has none.
 */
function ownMeshes(model: Buffer): Buffer {
  const objects = objectsOf(model);
  const chunks: Buffer[] = [];
  let done = 0;
  for (const object of objects) {
    const copy = object.end - object.start < 1000 ? COPY.exec(model.toString('latin1', object.start, object.end)) : null;
    const source = copy && objects.find((candidate) => candidate.id === Number(copy[1]));
    if (!copy || !source) continue;
    const m = (copy[2] ?? '1 0 0 0 1 0 0 0 1 0 0 0').trim().split(/\s+/).map(Number);
    const row = (x: number, y: number, z: number, i: number) => number(x * (m[i] ?? 0) + y * (m[i + 3] ?? 0) + z * (m[i + 6] ?? 0) + (m[i + 9] ?? 0));
    const mesh = model.toString('latin1', source.start, source.end).replace(VERTEX, (_, x: string, y: string, z: string) => {
      const [a, b, c] = [Number(x), Number(y), Number(z)];
      return `<vertex x="${row(a, b, c, 0)}" y="${row(a, b, c, 1)}" z="${row(a, b, c, 2)}"`;
    });
    chunks.push(model.subarray(done, object.start), Buffer.from(`${object.colour || source.colour}${mesh}`, 'latin1'));
    done = object.end;
  }
  return done === 0 ? model : Buffer.concat([...chunks, model.subarray(done)]);
}

/**
 * Rewrites a 3MF of SolidCraft (`file.export`, one object and one build item per body, in the design's frame) so
 * that each group of bodies printed as one piece (`printGroups`, a print-in-place hinge, audit G1) is one object: an
 * object of components that point at the bodies' meshes, without moving them, so the bodies keep their place to each
 * other to the micron and a slicer drops the piece onto the bed as one (3MF core, 2015/02: an object holds a mesh or
 * components). Its parts keep their bodies' names for Bambu Studio and OrcaSlicer (`model_settings.config`). With
 * `downs` (the normal of a body's print face, by name) each piece is also laid down as the slicer export lays a body:
 * turned so the first print face among its bodies, in the order of the group, points down, its lowest point at Z 0.
 * Build items it does not change stay as they are. Null when there is nothing to change.
 * With `filaments` (the slicer's filament slot by body name, `filamentSlots`) each body carries its slot in
 * `model_settings.config`, as object or as part, and the file loses its colour references: with colours Bambu Studio
 * asks how to paint them and drops the slots (`standard_3mf_to_textured_meshes`, 02.09).
 * The model is cut and joined as bytes and (un)zipped off the main thread: a 193 MB model as one string took 13 s
 * and 1 GB on it, and from 512 MB a string is too long (review of PR #366, K3); now 3 s, the main thread free.
 * shortcut: one body's mesh laid on a print face is still read as one string, so a single body over 512 MB of 3MF text
 * cannot be laid; parse its vertices from the bytes when such bodies turn up.
 */
export async function joinPieces(file: Uint8Array, groups: readonly (readonly string[])[], downs: Readonly<Record<string, Vec3>> = {}, filaments: Readonly<Record<string, number>> = {}): Promise<Uint8Array | null> {
  const files: Unzipped = await unzipping(file);
  const source = files[MODEL];
  if (!source) throw new Error(`the 3MF has no ${MODEL}`);
  const filed = Object.keys(filaments).length > 0;
  const written = Buffer.from(source.buffer, source.byteOffset, source.byteLength);
  let model = ownMeshes(written);
  const copied = model !== written;
  // latin1 keeps every byte of the UTF-8 text as it is.
  if (filed && model.includes(' pid="')) model = Buffer.from(model.toString('latin1').replace(/ (?:pid|pindex|p[123])="\d+"/g, ''), 'latin1');
  const resourcesEnd = model.lastIndexOf('</resources>');
  const buildStart = model.indexOf('<build', resourcesEnd);
  const buildEnd = model.indexOf('</build>', buildStart);
  if (resourcesEnd < 0 || buildStart < 0 || buildEnd < 0) throw new Error('the 3MF model has no resources or no build');

  const objects = objectsOf(model);
  let maxId = 0;
  for (let at = model.indexOf(' id="'); at >= 0 && at < resourcesEnd; at = model.indexOf(' id="', at + 5)) {
    maxId = Math.max(maxId, Number.parseInt(model.toString('latin1', at + 5, at + 16), 10) || 0);
  }
  const build = model.toString('utf8', buildStart, buildEnd);
  const open = build.slice(0, build.indexOf('>') + 1);
  const items = [...build.matchAll(/<item\b[^>]*\/>/g)].map((match) => ({ text: match[0], id: Number(/\bobjectid="(\d+)"/.exec(match[0])?.[1]) }));
  const built = new Map(objects.filter((object) => object.name !== null && items.some((item) => item.id === object.id)).map((object) => [object.name ?? '', object]));

  const grouped = new Set<string>();
  const pieces = groups
    .map((group) => group.filter((name) => built.has(name) && !grouped.has(name)))
    .filter((group) => group.length > 1);
  for (const piece of pieces) for (const name of piece) grouped.add(name);
  const laid = [...built.keys()].filter((name) => !grouped.has(name) && downs[name]);
  if (pieces.length === 0 && laid.length === 0 && !filed && !copied) return null;

  let next = maxId + 1;
  const added: string[] = [];
  const parts: string[] = [];
  const changed = new Map<number, string>();
  const drop = new Set<number>();
  const slot = (name: string) => (filaments[name] ? `<metadata key="extruder" value="${String(filaments[name])}"/>` : '');
  for (const [name, object] of built) {
    if (filed && !grouped.has(name)) parts.push(`<object id="${String(object.id)}"><metadata key="name" value="${escape(name)}"/>${slot(name)}</object>`);
  }
  for (const piece of [...pieces, ...laid.map((name) => [name])]) {
    const members = piece.flatMap((name) => built.get(name) ?? []);
    const down = piece.map((name) => downs[name]).find(Boolean);
    const transform = down ? ` transform="${laying(down, members.map((member) => model.toString('latin1', member.start, member.end)))}"` : '';
    if (members.length === 1 && members[0]) {
      changed.set(members[0].id, `<item objectid="${String(members[0].id)}"${transform}/>`);
      continue;
    }
    const id = next;
    next += 1;
    const name = escape(piece.join(' + '));
    added.push(`<object id="${String(id)}" type="model" name="${name}"><components>${members.map((member) => `<component objectid="${String(member.id)}"/>`).join('')}</components></object>`);
    parts.push(`<object id="${String(id)}"><metadata key="name" value="${name}"/>${slot(piece[0] ?? '')}${members.map((member) => `<part id="${String(member.id)}" subtype="normal_part"><metadata key="name" value="${escape(member.name ?? '')}"/>${slot(member.name ?? '')}</part>`).join('')}</object>`);
    for (const member of members) drop.add(member.id);
    changed.set(members[0]?.id ?? id, `<item objectid="${String(id)}"${transform}/>`);
  }
  // Each item in its place; the group's item where its first body's was.
  const kept = items.flatMap((item) => (changed.has(item.id) ? [changed.get(item.id) ?? ''] : drop.has(item.id) ? [] : [item.text]));
  files[MODEL] = Buffer.concat([
    model.subarray(0, resourcesEnd),
    Buffer.from(`${added.join('\n')}\n`, 'utf8'),
    model.subarray(resourcesEnd, buildStart),
    Buffer.from(`${open}\n${kept.join('\n')}\n`, 'utf8'),
    model.subarray(buildEnd),
  ]);
  // A settings file of the slicer's own is left alone: it would not know the new object.
  if (parts.length > 0 && !files[SETTINGS]) files[SETTINGS] = strToU8(`<?xml version="1.0" encoding="UTF-8"?>\n<config>\n${parts.join('\n')}\n</config>\n`);
  return zipping(files);
}

/** The 3MF transform (m00 … m32, points as rows) that turns `down` to -Z and lifts the lowest vertex of the meshes to Z 0. */
function laying(down: Vec3, meshes: readonly string[]): string {
  const turn = new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(...down).normalize(), new Vector3(0, 0, -1)));
  const v = new Vector3();
  let low = Infinity;
  for (const mesh of meshes) {
    for (const match of mesh.matchAll(VERTEX)) {
      low = Math.min(low, v.set(Number(match[1]), Number(match[2]), Number(match[3])).applyMatrix4(turn).z);
    }
  }
  const e = turn.elements;
  // three.js keeps columns; a 3MF row of the matrix is a column of the turn.
  return [e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10], 0, 0, Number.isFinite(low) ? -low : 0].map(number).join(' ');
}
