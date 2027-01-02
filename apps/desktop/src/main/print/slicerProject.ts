import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { copyFile, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

import { strFromU8, strToU8, type Unzipped } from 'fflate';
import { Matrix4, Vector3 } from 'three';

import { whenFree } from '../projects/projectStore';
import { escape, number, unescape, unzipping, zipping } from './pieces3mf';

/**
 * Keeping the slicer's project (plan "beweisen oder beenden", point 5): once the user has saved PartBuddy's file from
 * Bambu Studio or OrcaSlicer, it is their project (printer, filaments, settings per object and part, plates, places on
 * them, pictures). The next send keeps that file and replaces only the meshes of the parts that changed, by name.
 *
 * A part's mesh in such a project is the design's, moved: Bambu Studio and OrcaSlicer centre each mesh and keep the
 * shift in the transforms (checked with Bambu Studio 02.09 on the command line). So PartBuddy notes of each body it
 * wrote where its middle lay in the design, how it was turned onto its print face and how big it was (`<name>.sent.json`):
 * the new mesh is moved by the same shift (their `source_offset` stays as it was when a mesh is centred again), a
 * changed print face turns the object, and a body that only got another name is known again.
 */

const ROOT = '3D/3dmodel.model';
const ROOT_RELS = '3D/_rels/3dmodel.model.rels';
const SETTINGS = 'Metadata/model_settings.config';
/** Only a slicer's own project holds it. */
const PROJECT = 'Metadata/project_settings.config';
const IDENTITY = '1 0 0 0 1 0 0 0 1 0 0 0';
/** How far apart two vertices may lie and still be the same (mm): the slicers keep single floats. */
const SAME = 1e-3;

type Vec3 = [number, number, number];
/** What PartBuddy wrote of a body: its middle in the design, the turn onto its print face (3MF 3 × 3), its mesh's counts and size. */
export interface SentBody {
  centre: Vec3;
  turn: number[];
  shape: number[];
}
export type Sent = Record<string, SentBody>;
interface Mesh {
  vertices: number[];
  triangles: number[];
}
/** An element of the XML: its opening tag and the whole of it. */
interface Element {
  head: string;
  text: string;
}

function elements(xml: string, tag: string): Element[] {
  const found: Element[] = [];
  const open = new RegExp(`<${tag}(?=[\\s/>])[^>]*?(/?)>`, 'g');
  for (let match = open.exec(xml); match; match = open.exec(xml)) {
    let end = open.lastIndex;
    if (!match[1]) {
      const close = xml.indexOf(`</${tag}>`, end);
      if (close < 0) throw new Error(`the 3MF has an unclosed <${tag}>`);
      end = close + tag.length + 3;
      open.lastIndex = end;
    }
    found.push({ head: match[0], text: xml.slice(match.index, end) });
  }
  return found;
}

const attribute = (head: string, name: string) => {
  const value = new RegExp(`\\s${name}="([^"]*)"`).exec(head)?.[1];
  return value === undefined ? null : unescape(value);
};
const metadata = (xml: string, key: string) => {
  const value = new RegExp(`<metadata key="${key}" value="([^"]*)"`).exec(xml)?.[1];
  return value === undefined ? null : unescape(value);
};

function meshOf(object: string): Mesh {
  const vertices: number[] = [];
  const triangles: number[] = [];
  for (const match of object.matchAll(/<vertex\s+x="([^"]+)"\s+y="([^"]+)"\s+z="([^"]+)"/g)) vertices.push(Number(match[1]), Number(match[2]), Number(match[3]));
  for (const match of object.matchAll(/<triangle\s+v1="(\d+)"\s+v2="(\d+)"\s+v3="(\d+)"/g)) triangles.push(Number(match[1]), Number(match[2]), Number(match[3]));
  return { vertices, triangles };
}

function boxOf(vertices: readonly number[]): { centre: Vec3; size: Vec3 } {
  const low: Vec3 = [Infinity, Infinity, Infinity];
  const high: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vertices.length; i += 1) {
    const axis = (i % 3) as 0 | 1 | 2;
    low[axis] = Math.min(low[axis], vertices[i] ?? 0);
    high[axis] = Math.max(high[axis], vertices[i] ?? 0);
  }
  return { centre: [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2], size: [high[0] - low[0], high[1] - low[1], high[2] - low[2]] };
}

const close = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((value, i) => Math.abs(value - (b[i] ?? 0)) <= SAME);
const turnOf = (transform: string) => transform.trim().split(/\s+/).slice(0, 9).map(Number);
const sentOf = ({ mesh, at }: { mesh: Mesh; at: string }): SentBody => {
  const { centre, size } = boxOf(mesh.vertices);
  return { centre, turn: turnOf(at), shape: [mesh.vertices.length / 3, mesh.triangles.length / 3, ...size] };
};
/** The linear part of a 3MF turn, and of any matrix. */
const linear = (of: Matrix4) => new Matrix4().extractBasis(new Vector3().setFromMatrixColumn(of, 0), new Vector3().setFromMatrixColumn(of, 1), new Vector3().setFromMatrixColumn(of, 2));
const turnMatrix = (turn: readonly number[]) => matrix(`${turn.join(' ')} 0 0 0`);
/** A matrix as a 3MF transform's twelve figures. */
const figures = (of: Matrix4) => [0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14].map((i) => number(of.elements[i] ?? 0));

const moved = (mesh: Mesh, by: Vec3): Mesh => ({ vertices: mesh.vertices.map((value, i) => value - by[(i % 3) as 0 | 1 | 2]), triangles: mesh.triangles });
const sameMesh = (a: Mesh, b: Mesh) =>
  a.vertices.length === b.vertices.length &&
  a.triangles.length === b.triangles.length &&
  a.triangles.every((value, i) => value === b.triangles[i]) &&
  a.vertices.every((value, i) => Math.abs(value - (b.vertices[i] ?? 0)) <= SAME);

function meshXml({ vertices, triangles }: Mesh): string {
  const points: string[] = [];
  const faces: string[] = [];
  for (let i = 0; i < vertices.length; i += 3) points.push(`     <vertex x="${number(vertices[i] ?? 0)}" y="${number(vertices[i + 1] ?? 0)}" z="${number(vertices[i + 2] ?? 0)}"/>`);
  for (let i = 0; i < triangles.length; i += 3) faces.push(`     <triangle v1="${String(triangles[i])}" v2="${String(triangles[i + 1])}" v3="${String(triangles[i + 2])}"/>`);
  return `<mesh>\n    <vertices>\n${points.join('\n')}\n    </vertices>\n    <triangles>\n${faces.join('\n')}\n    </triangles>\n   </mesh>`;
}

/** A 3MF transform (rows of points, m00 … m32) as a matrix; none is no transform. */
function matrix(transform: string | null): Matrix4 {
  const m = (transform ?? IDENTITY).trim().split(/\s+/).map(Number);
  const at = (i: number) => m[i] ?? 0;
  return new Matrix4().set(at(0), at(3), at(6), at(9), at(1), at(4), at(7), at(10), at(2), at(5), at(8), at(11), 0, 0, 0, 1);
}

/** The lowest and highest corner of meshes as they lie, each under its transform. */
function bounds(placed: readonly { mesh: Mesh; at: Matrix4 }[]): { low: Vector3; high: Vector3 } {
  const low = new Vector3(Infinity, Infinity, Infinity);
  const high = new Vector3(-Infinity, -Infinity, -Infinity);
  const v = new Vector3();
  for (const { mesh, at } of placed) {
    for (let i = 0; i < mesh.vertices.length; i += 3) {
      v.set(mesh.vertices[i] ?? 0, mesh.vertices[i + 1] ?? 0, mesh.vertices[i + 2] ?? 0).applyMatrix4(at);
      low.min(v);
      high.max(v);
    }
  }
  return { low, high };
}

const modelText = (files: Unzipped, path: string) => {
  const data = files[path];
  if (!data) throw new Error(`the 3MF has no ${path}`);
  // shortcut: a model file is read as one string (512 MB at most); the slicers write one per object.
  return strFromU8(data);
};

/** The bodies of the file PartBuddy wrote for the slicer: each mesh by name, the transform it is laid with, and the middles. */
function designBodies(files: Unzipped): Map<string, { mesh: Mesh; at: string }> {
  const root = modelText(files, ROOT);
  const items = new Map(elements(root, 'item').map((item) => [attribute(item.head, 'objectid') ?? '', attribute(item.head, 'transform') ?? IDENTITY]));
  const objects = elements(root, 'object');
  for (const object of objects) {
    const laid = items.get(attribute(object.head, 'id') ?? '');
    if (laid === undefined) continue;
    for (const component of elements(object.text, 'component')) items.set(attribute(component.head, 'objectid') ?? '', laid);
  }
  const bodies = new Map<string, { mesh: Mesh; at: string }>();
  for (const object of objects) {
    const name = attribute(object.head, 'name');
    const at = items.get(attribute(object.head, 'id') ?? '');
    if (name !== null && at !== undefined && object.text.includes('<mesh')) bodies.set(name, { mesh: meshOf(object.text), at });
  }
  return bodies;
}

export async function sentBodies(file: Uint8Array): Promise<Sent> {
  return Object.fromEntries([...designBodies(await unzipping(file))].map(([name, body]) => [name, sentOf(body)]));
}

interface BasePart {
  object: string;
  id: string;
  name: string;
  /** Where its mesh lies. */
  path: string;
  mesh: string;
  at: string;
  offset: Vec3 | null;
}

export interface Carried {
  /** The project with the design's meshes; the bytes given when nothing changed. */
  file: Uint8Array;
  /** The parts whose painted surfaces (colour, supports, seam) the new mesh cannot keep, or that are gone. */
  painted: string[];
  /** The parts that are gone from the design: their objects, or parts, and settings go. */
  dropped: string[];
}

export interface CarryOptions {
  /** The bodies of the last send (`sentBodies`); without them nothing is removed. */
  sent?: Sent;
  groups?: readonly (readonly string[])[];
  filaments?: Readonly<Record<string, number>>;
}

/**
 * Puts the meshes of `fresh` (the file PartBuddy just made) into `base`, the slicer's project, matching parts by name:
 * a changed mesh is replaced, a new body added beside the others, a body gone from the design since the last send taken
 * out, an object whose print face changed turned as PartBuddy lays it now (its place in X and Y and a turn about Z on
 * the plate stay; without a new print face the slicer's lay stays). Everything else, and a mesh that did not change with what is painted on it, stays as it was. Null when `base` is
 * no project a slicer saved.
 */
export async function carryOver(base: Uint8Array, fresh: Uint8Array, { sent = {}, groups = [], filaments = {} }: CarryOptions = {}): Promise<Carried | null> {
  const files = await unzipping(base);
  if (!files[PROJECT] || !files[SETTINGS]) return null;
  const bodies = designBodies(await unzipping(fresh));
  const models = new Map<string, string>();
  const read = (path: string) => {
    let text = models.get(path);
    if (text === undefined) models.set(path, (text = modelText(files, path)));
    return text;
  };
  const changedFiles = new Set<string>();
  const write = (path: string, text: string) => {
    models.set(path, text);
    changedFiles.add(path);
  };
  let root = read(ROOT);
  let settings = strFromU8(files[SETTINGS]);

  const rootObject = (id: string) => elements(root, 'object').find((object) => attribute(object.head, 'id') === id);
  const settingsObject = (id: string) => elements(settings, 'object').find((object) => attribute(object.head, 'id') === id);
  const meshElement = (path: string, id: string) => {
    const found = elements(path === ROOT ? root : read(path), 'object').find((object) => attribute(object.head, 'id') === id);
    if (!found) throw new Error(`the 3MF has no object ${id} in ${path}`);
    return found;
  };

  // The parts of the project: the settings name them, the model says where their meshes lie.
  const parts: BasePart[] = [];
  const single = new Map<string, string>();
  for (const object of elements(settings, 'object')) {
    const id = attribute(object.head, 'id') ?? '';
    const model = rootObject(id);
    if (!model) continue;
    const components = elements(model.text, 'component');
    const normal = elements(object.text, 'part').filter((part) => (attribute(part.head, 'subtype') ?? 'normal_part') === 'normal_part');
    for (const part of normal) {
      const partId = attribute(part.head, 'id') ?? '';
      const component = components.find((candidate) => attribute(candidate.head, 'objectid') === partId);
      if (!component && components.length > 0) continue;
      const offset = ['x', 'y', 'z'].map((axis) => metadata(part.text, `source_offset_${axis}`));
      parts.push({
        object: id,
        id: partId,
        name: metadata(part.text, 'name') ?? '',
        path: component ? (attribute(component.head, 'p:path') ?? `/${ROOT}`).replace(/^\//, '') : ROOT,
        mesh: component ? partId : id,
        at: component ? (attribute(component.head, 'transform') ?? IDENTITY) : IDENTITY,
        offset: offset.every((value) => value !== null) ? (offset.map(Number) as Vec3) : null,
      });
    }
    const name = metadata(object.text.split('<part', 1)[0] ?? '', 'name');
    if (normal.length === 1 && name !== null) single.set(id, name);
  }
  const sentAs = (name: string) => (Object.hasOwn(sent, name) ? sent[name] : undefined);
  // A body sent before and gone now, and a new one of the very same mesh, is that body under another name.
  const renamed = new Map<string, string>();
  const unknown_ = [...bodies].filter(([name]) => !parts.some((part) => part.name === name));
  for (const old of new Set(parts.map((part) => part.name))) {
    const was = sentAs(old);
    if (!was || bodies.has(old)) continue;
    const found = unknown_.find(([name, body]) => {
      const is = sentOf(body);
      return ![...renamed.values()].includes(name) && close(is.centre, was.centre) && close(is.shape, was.shape);
    });
    if (found) renamed.set(old, found[0]);
  }
  for (const [old, name] of renamed) {
    settings = settings.replace(/(<metadata key="name" value=")([^"]*)"/g, (all, head: string, value: string) => (unescape(value) === old ? `${head}${escape(name)}"` : all));
  }
  // A part's name says which body it is; an object of one part may have been renamed with its part's name kept, or the other way.
  const bodyOf = (part: BasePart) => {
    if (bodies.has(part.name)) return part.name;
    return renamed.get(part.name) ?? (bodies.has(single.get(part.object) ?? '') ? (single.get(part.object) ?? null) : null);
  };

  const painted = new Set<string>();
  const touched = new Set<string>();
  /** The meshes of each object as they were, before anything is replaced. */
  const before = new Map<string, Mesh>();
  const key = (part: BasePart) => `${part.path}#${part.mesh}`;
  const oldMesh = (part: BasePart) => {
    let mesh = before.get(key(part));
    if (!mesh) before.set(key(part), (mesh = meshOf(meshElement(part.path, part.mesh).text)));
    return mesh;
  };
  const after = new Map<string, Mesh>();
  const shifts = new Map<string, Vec3>();
  const matched = new Map<string, BasePart>();
  for (const part of parts) oldMesh(part);
  for (const part of parts) {
    const name = bodyOf(part);
    const body = name === null ? undefined : bodies.get(name);
    if (name === null || !body) continue;
    matched.set(name, part);
    const old = oldMesh(part);
    const centre = (sentAs(name) ?? sentAs(part.name))?.centre;
    const oldCentre = boxOf(old.vertices).centre;
    const newCentre = boxOf(body.mesh.vertices).centre;
    const shift = (centre ? centre.map((value, i) => value - (oldCentre[i] ?? 0)) : (part.offset ?? newCentre.map((value, i) => value - (oldCentre[i] ?? 0)))) as Vec3;
    shifts.set(key(part), shift);
    // Clones share a mesh: it is replaced once, and each object that shows it stands on the bed again.
    if (!after.has(key(part))) {
      const next = moved(body.mesh, shift);
      if (sameMesh(old, next)) continue;
      after.set(key(part), next);
      const element = meshElement(part.path, part.mesh);
      if (/\spaint_\w+="/.test(element.text)) painted.add(name);
      const replaced = element.text.replace(/<mesh[\s>][\s\S]*<\/mesh>/, () => meshXml(next));
      if (part.path === ROOT) root = root.replace(element.text, () => replaced);
      else write(part.path, read(part.path).replace(element.text, () => replaced));
    }
    touched.add(part.object);
  }

  // Objects whose print face changed since the last send: from which turn to which. Parts of one object laid unlike stay.
  const turned = new Map<string, { from: number[]; to: number[] } | null>();
  for (const [name, part] of matched) {
    const [was, body] = [sentAs(name) ?? sentAs(part.name), bodies.get(name)];
    if (!was || !body) continue;
    const change = { from: was.turn, to: turnOf(body.at) };
    const known = turned.get(part.object);
    if (known === undefined) turned.set(part.object, change);
    else if (known && !(close(known.from, change.from) && close(known.to, change.to))) turned.set(part.object, null);
  }
  for (const [id, change] of turned) {
    if (!change || close(change.from, change.to)) turned.delete(id);
    else touched.add(id);
  }

  // Parts of bodies PartBuddy put in before and that the design no longer has.
  const removed = parts.filter((part) => bodyOf(part) === null && sentAs(part.name) !== undefined);
  for (const part of removed) {
    if (/\spaint_\w+="/.test(meshElement(part.path, part.mesh).text)) painted.add(part.name);
    touched.add(part.object);
  }

  // New bodies: into the object of a part printed with them, or an object of their own beside the others.
  const added = [...bodies.keys()].filter((name) => !matched.has(name));
  let lastId = 0;
  for (const text of [root, ...Object.keys(files).filter((path) => path !== ROOT && path.endsWith('.model')).map(read)]) {
    for (const match of text.matchAll(/<object\b[^>]*?\sid="(\d+)"/g)) lastId = Math.max(lastId, Number(match[1]));
  }
  const withUuid = root.includes('p:UUID');
  const uuid = () => (withUuid ? ` p:UUID="${randomUUID()}"` : '');
  const items = () => elements(root, 'item');
  const firstPlate = elements(settings, 'plate')[0];
  const onFirst = new Set(firstPlate ? elements(firstPlate.text, 'model_instance').map((instance) => metadata(instance.text, 'object_id')) : []);
  const worlds = items().flatMap((item) => {
    const id = attribute(item.head, 'objectid');
    if (onFirst.size > 0 && !onFirst.has(id)) return [];
    const at = matrix(attribute(item.head, 'transform'));
    return parts.filter((part) => part.object === id).map((part) => ({ mesh: oldMesh(part), at: at.clone().multiply(matrix(part.at)) }));
  });
  const occupied = bounds(worlds);
  let right = occupied.high.x;
  /** The new meshes of each object, for its bed contact. */
  const joined = new Map<string, { mesh: Mesh; at: string }[]>();
  // New bodies printed together stay together.
  const units = new Map<string, string[]>();
  for (const name of added) {
    const unit = (groups.find((names) => names.includes(name)) ?? [name]).join('\n');
    units.set(unit, [...(units.get(unit) ?? []), name]);
  }
  let file = 0;
  for (const [unit, names] of units) {
    const sibling = unit.split('\n').map((name) => matched.get(name)).find(Boolean);
    const at = sibling?.at ?? IDENTITY;
    const news = names.flatMap((name) => {
      const body = bodies.get(name);
      if (!body) return [];
      const id = String((lastId += 1));
      do file += 1;
      while (files[`3D/Objects/partbuddy_${String(file)}.model`]);
      const path = `3D/Objects/partbuddy_${String(file)}.model`;
      const mesh = sibling ? moved(body.mesh, shifts.get(key(sibling)) ?? [0, 0, 0]) : body.mesh;
      write(
        path,
        `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06" requiredextensions="p">\n <metadata name="BambuStudio:3mfVersion">1</metadata>\n <resources>\n  <object id="${id}"${uuid()} type="model">\n   ${meshXml(mesh)}\n  </object>\n </resources>\n <build/>\n</model>\n`,
      );
      const rels = strFromU8(files[ROOT_RELS] ?? strToU8('<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n</Relationships>'));
      files[ROOT_RELS] = strToU8(rels.replace('</Relationships>', () => ` <Relationship Target="/${path}" Id="rel-partbuddy-${String(file)}" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>\n</Relationships>`));
      const slot = `<metadata key="extruder" value="${String(filaments[name] ?? 1)}"/>`;
      return [
        {
          mesh,
          laid: body.at,
          slot,
          component: `<component p:path="/${path}" objectid="${id}"${uuid()} transform="${at}"/>`,
          part: `<part id="${id}" subtype="normal_part"><metadata key="name" value="${escape(name)}"/>${slot}</part>`,
        },
      ];
    });
    const [first] = news;
    if (!first) continue;
    const components = news.map((body) => body.component).join('\n    ');
    const parts = news.map((body) => body.part).join('\n    ');
    if (sibling) {
      const model = rootObject(sibling.object);
      const own = settingsObject(sibling.object);
      if (!model || !own) throw new Error(`the 3MF has no object ${sibling.object}`);
      root = root.replace(model.text, () => model.text.replace('</components>', () => ` ${components}\n   </components>`));
      settings = settings.replace(own.text, () => own.text.replace('</object>', () => `  ${parts}\n  </object>`));
      touched.add(sibling.object);
      joined.set(sibling.object, [...(joined.get(sibling.object) ?? []), ...news.map((body) => ({ mesh: body.mesh, at }))]);
      continue;
    }
    // Beside what is there, on the bed; the user arranges from there.
    const object = String((lastId += 1));
    const laid = bounds(news.map((body) => ({ mesh: body.mesh, at: matrix(body.laid) })));
    const turn = matrix(first.laid).elements;
    const x = Number.isFinite(right) ? right + 5 - laid.low.x : -laid.low.x;
    const y = Number.isFinite(occupied.low.y) ? (occupied.low.y + occupied.high.y) / 2 - (laid.low.y + laid.high.y) / 2 : 0;
    const transform = [turn[0], turn[1], turn[2], turn[4], turn[5], turn[6], turn[8], turn[9], turn[10], x + turn[12], y + turn[13], turn[14] - laid.low.z].map(number).join(' ');
    right = x + laid.high.x;
    root = root.replace('</resources>', () => `  <object id="${object}"${uuid()} type="model">\n   <components>\n    ${components}\n   </components>\n  </object>\n </resources>`);
    root = root.replace('</build>', () => `  <item objectid="${object}"${uuid()} transform="${transform}" printable="1"/>\n </build>`);
    const block = `  <object id="${object}">\n    <metadata key="name" value="${escape(names.join(' + '))}"/>\n    ${first.slot}\n    ${parts}\n  </object>\n`;
    const plate = settings.search(/[ \t]*<plate>/);
    const before = plate >= 0 ? plate : settings.lastIndexOf('</config>');
    settings = `${settings.slice(0, before)}${block}${settings.slice(before)}`;
    const [onPlate] = elements(settings, 'plate');
    if (onPlate) {
      const identify = Math.max(0, ...[...settings.matchAll(/key="identify_id" value="(\d+)"/g)].map((match) => Number(match[1]))) + 1;
      const instance = `  <model_instance>\n      <metadata key="object_id" value="${object}"/>\n      <metadata key="instance_id" value="0"/>\n      <metadata key="identify_id" value="${String(identify)}"/>\n    </model_instance>\n  </plate>`;
      settings = settings.replace(onPlate.text, () => onPlate.text.replace('</plate>', () => instance));
    }
  }

  // An object keeps standing on the bed as it did: a part that grew downwards lifts it by as much. One whose print face
  // changed is turned first, and keeps the middle of its place on the plate.
  for (const id of touched) {
    const own = parts.filter((part) => part.object === id);
    const olds = own.map((part) => ({ mesh: oldMesh(part), at: matrix(part.at) }));
    const news = [...own.filter((part) => !removed.includes(part)).map((part) => ({ mesh: after.get(key(part)) ?? oldMesh(part), at: matrix(part.at) })), ...(joined.get(id) ?? []).map((part) => ({ mesh: part.mesh, at: matrix(part.at) }))];
    if (news.length === 0) continue;
    const change = turned.get(id);
    const component = own.find((part) => bodyOf(part) !== null)?.at ?? IDENTITY;
    for (const item of items().filter((candidate) => attribute(candidate.head, 'objectid') === id)) {
      const at = matrix(attribute(item.head, 'transform'));
      const next = at.clone();
      if (change) {
        const within = linear(matrix(component));
        // What the user did on the plate, on top of the lay; kept when it only spins about Z.
        const user = linear(at).multiply(within).multiply(turnMatrix(change.from).invert());
        const spin = Math.abs(user.elements[10] - Math.hypot(...user.elements.slice(8, 11))) <= SAME;
        next.copy((spin ? user : new Matrix4()).multiply(turnMatrix(change.to)).multiply(within.invert())).copyPosition(at);
      }
      const under = (placed: { mesh: Mesh; at: Matrix4 }[], by: Matrix4) => bounds(placed.map((part) => ({ mesh: part.mesh, at: by.clone().multiply(part.at) })));
      const [was, is] = [under(olds, at), under(news, next)];
      const lift = was.low.z - is.low.z;
      if (!change && !(Math.abs(lift) > SAME)) continue;
      const values = (attribute(item.head, 'transform') ?? IDENTITY).trim().split(/\s+/);
      if (change) {
        const placed = figures(next);
        placed[9] = number(Number(placed[9]) + (was.low.x + was.high.x - is.low.x - is.high.x) / 2);
        placed[10] = number(Number(placed[10]) + (was.low.y + was.high.y - is.low.y - is.high.y) / 2);
        values.splice(0, 12, ...placed);
      }
      values[11] = number(Number(values[11]) + lift);
      const text = `transform="${values.join(' ')}"`;
      const replaced = item.text.includes('transform="') ? item.text.replace(/transform="[^"]*"/, () => text) : item.text.replace('<item', () => `<item ${text}`);
      root = root.replace(item.text, () => replaced);
    }
  }

  /** Files of the project that are left out of the new one. */
  const gone = new Set<string>();
  for (const part of removed) {
    const model = rootObject(part.object);
    const own = settingsObject(part.object);
    if (!model || !own) continue;
    const component = elements(model.text, 'component').find((candidate) => attribute(candidate.head, 'objectid') === part.id);
    const partElement = elements(own.text, 'part').find((candidate) => attribute(candidate.head, 'id') === part.id);
    const rest = component ? model.text.replace(component.text, '') : '';
    if (elements(rest, 'component').length > 0) {
      root = root.replace(model.text, () => rest);
      if (partElement) settings = settings.replace(own.text, () => own.text.replace(partElement.text, ''));
    } else {
      const index = elements(root, 'object').findIndex((object) => object.text === model.text) + 1;
      renumber(files, index);
      root = root.replace(model.text, '');
      for (const item of items().filter((candidate) => attribute(candidate.head, 'objectid') === part.object)) root = root.replace(item.text, '');
      settings = settings.replace(own.text, '');
      for (const instance of elements(settings, 'model_instance')) {
        if (metadata(instance.text, 'object_id') === part.object) settings = settings.replace(instance.text, '');
      }
      for (const item of elements(settings, 'assemble_item')) {
        if (attribute(item.head, 'object_id') === part.object) settings = settings.replace(item.text, '');
      }
    }
    // Its mesh goes with it, unless another object still shows it.
    const shown = elements(root, 'component').some((candidate) => (attribute(candidate.head, 'p:path') ?? `/${ROOT}`) === `/${part.path}` && attribute(candidate.head, 'objectid') === part.mesh);
    if (shown || part.path === ROOT) continue;
    const text = read(part.path).replace(meshElement(part.path, part.mesh).text, '');
    if (elements(text, 'object').length > 0) write(part.path, text);
    else {
      gone.add(part.path);
      changedFiles.delete(part.path);
      const rels = strFromU8(files[ROOT_RELS] ?? new Uint8Array());
      const relation = elements(rels, 'Relationship').find((candidate) => attribute(candidate.head, 'Target') === `/${part.path}`);
      if (relation) files[ROOT_RELS] = strToU8(rels.replace(relation.text, ''));
    }
  }

  const dropped = [...new Set(removed.map((part) => part.name))].sort();
  if (after.size === 0 && added.length === 0 && removed.length === 0 && turned.size === 0 && renamed.size === 0) return { file: base, painted: [], dropped };
  // G-code sliced from the old shapes must not be printed.
  for (const path of Object.keys(files)) if (/^Metadata\/.*\.gcode(\.md5)?$/.test(path)) gone.add(path);
  settings = settings.replace(/(<metadata key="gcode_file" value=")[^"]*"/g, '$1"');
  files[ROOT] = strToU8(root);
  files[SETTINGS] = strToU8(settings);
  for (const path of changedFiles) if (path !== ROOT) files[path] = strToU8(read(path));
  return { file: await zipping(Object.fromEntries(Object.entries(files).filter(([path]) => !gone.has(path)))), painted: [...painted].sort(), dropped };
}

/**
 * Takes the object numbered `index` (1 based, in the model's order) out of the files Bambu Studio and OrcaSlicer key by
 * that number (variable layer height, height ranges, brim ears, cuts), and moves the later ones up.
 */
function renumber(files: Unzipped, index: number): void {
  const shifted = (id: number) => String(id > index ? id - 1 : id);
  const lines = ['Metadata/layer_heights_profile.txt', 'Metadata/brim_ear_points.txt'];
  for (const path of lines) {
    const data = files[path];
    if (!data) continue;
    const kept = strFromU8(data)
      .split('\n')
      .filter((line) => !line.startsWith(`object_id=${String(index)}|`))
      .map((line) => line.replace(/^object_id=(\d+)\|/, (_, id: string) => `object_id=${shifted(Number(id))}|`));
    files[path] = strToU8(kept.join('\n'));
  }
  for (const path of ['Metadata/layer_config_ranges.xml', 'Metadata/cut_information.xml']) {
    const data = files[path];
    if (!data) continue;
    let xml = strFromU8(data);
    for (const object of elements(xml, 'object')) {
      const id = Number(attribute(object.head, 'id'));
      const next = id === index ? '' : object.text.replace(/\sid="\d+"/, () => ` id="${shifted(id)}"`);
      xml = xml.replace(object.text, () => next);
    }
    files[path] = strToU8(xml);
  }
}

const hash = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');

/** The note beside the slicer file: what PartBuddy wrote last, the file and its bodies. */
export const sentNoteOf = (file: string) => file.replace(/\.3mf$/, '.sent.json');
/** How many copies of the slicer's files are kept. */
const BACKUPS = 5;
/** The copies of the files the slicer saved, made before PartBuddy wrote over them, oldest first. */
export function backupsOf(file: string): string[] {
  const [folder, start] = [dirname(file), `${basename(file, '.3mf')}.backup-`];
  return readdirSync(folder)
    .filter((name) => name.startsWith(start) && name.endsWith('.3mf'))
    .sort()
    .map((name) => join(folder, name));
}

async function backUp(file: string): Promise<void> {
  const stamp = new Date().toISOString().replace(/[-:.Z]/g, '').replace('T', '-');
  await copyFile(file, file.replace(/\.3mf$/, `.backup-${stamp}.3mf`));
  for (const old of backupsOf(file).slice(0, -BACKUPS)) await rm(old, { force: true });
}

const numbers = (value: unknown, length: number): value is number[] => Array.isArray(value) && value.length === length && value.every((item) => typeof item === 'number' && Number.isFinite(item));

function sentNote(file: string): { file?: string; bodies?: Sent } {
  try {
    const parsed = JSON.parse(readFileSync(sentNoteOf(file), 'utf8')) as { file?: unknown; bodies?: unknown };
    const bodies = Object.entries(typeof parsed.bodies === 'object' && parsed.bodies !== null ? (parsed.bodies as Record<string, unknown>) : {}).filter((entry): entry is [string, SentBody] => {
      const body = entry[1] as Partial<SentBody> | null;
      return body !== null && typeof body === 'object' && numbers(body.centre, 3) && numbers(body.turn, 9) && numbers(body.shape, 5);
    });
    return { ...(typeof parsed.file === 'string' ? { file: parsed.file } : {}), bodies: Object.fromEntries(bodies) };
  } catch {
    return {};
  }
}

async function replaceWith(file: string, data: Uint8Array | string): Promise<void> {
  await writeFile(`${file}.tmp`, data);
  // A slicer that is just reading the file holds it for a moment.
  await whenFree(() => rename(`${file}.tmp`, file));
}

/**
 * Whether a slicer has saved its project in `file` (the bodies then keep the slots they have there), and how many filaments
 * they need when it has fewer: a body of a higher slot would print in the first one there without a word. `short` is null
 * when they suffice, or without such a project (the slicer then adds them).
 */
export async function savedFilaments(file: string, filaments: Readonly<Record<string, number>>): Promise<{ saved: boolean; short: number | null }> {
  const needed = Math.max(0, ...Object.values(filaments));
  const settings = needed > 0 ? (await unzipping(await readFile(file)))[PROJECT] : undefined;
  if (!settings) return { saved: false, short: null };
  const { filament_colour: colours } = JSON.parse(strFromU8(settings)) as { filament_colour?: unknown };
  return { saved: true, short: needed > 1 && Array.isArray(colours) && colours.length < needed ? needed : null };
}

/** What a send would take away from the slicer's project. */
export interface Losses {
  painted: string[];
  dropped: string[];
}

/**
 * Writes `fresh` as the slicer file `file`, or, when a slicer has saved its project there, into that project. A file
 * that is not what PartBuddy wrote last (the slicer saved it) is first copied beside it (`backupsOf`). When parts or
 * painted surfaces would be lost, nothing is written and they are returned, unless `discard`.
 */
export async function writeSlicerFile(file: string, fresh: Uint8Array, { discard = false, ...options }: CarryOptions & { discard?: boolean }): Promise<Losses | null> {
  const previous = existsSync(file) ? await readFile(file) : null;
  const note = previous ? sentNote(file) : {};
  const carried = previous ? await carryOver(previous, fresh, { ...options, ...(note.bodies ? { sent: note.bodies } : {}) }) : null;
  if (carried && !discard && (carried.painted.length > 0 || carried.dropped.length > 0)) return { painted: carried.painted, dropped: carried.dropped };
  const output = carried?.file ?? fresh;
  if (previous && hash(previous) !== note.file) await backUp(file);
  if (output !== previous) await replaceWith(file, output);
  await replaceWith(sentNoteOf(file), `${JSON.stringify({ schema: 1, file: hash(output), bodies: await sentBodies(fresh) })}\n`);
  return null;
}
