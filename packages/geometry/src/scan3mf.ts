import { strFromU8, unzipSync } from 'fflate';
import { BufferAttribute, BufferGeometry, Matrix4, Vector3 } from 'three';

import { attributesOf, valuesOf, VERTEX, type Element } from './tagged3mf';

/**
 * Reads the meshes of any 3MF as they stand on its build plate, in millimetres: every build item with its components, also
 * those in model files of their own (Bambu Studio, OrcaSlicer, PrusaSlicer). three.js' 3MFLoader needs a DOM, which the
 * scan worker has not.
 */

/** Millimetres in one unit of the 3MF core specification. */
const UNITS: Record<string, number> = { micron: 0.001, millimeter: 1, centimeter: 10, inch: 25.4, foot: 304.8, meter: 1000 };
const TRIANGLE: Element = { element: 'triangle', names: ['v1', 'v2', 'v3'], count: /<triangle\b/g, usual: /<triangle\s+v1="(\d+)"\s+v2="(\d+)"\s+v3="(\d+)"[^>]*>/g, any: /<triangle\b([^>]*)>/g };
/** A downloaded file is not trusted: more than this unpacked, or more placed parts, is no model but a trap. */
const MAX_UNPACKED = 1024 * 1024 * 1024;
const MAX_PLACED = 10_000;

interface Placed {
  /** The object of the build item it belongs to: slicers keep names by it. */
  item?: string;
  path: string;
  id: string;
  transform: Matrix4;
}
interface ObjectOf3mf {
  name: string;
  /** Not for supports and the helper volumes of a slicer (`type="other"`). */
  model: boolean;
  mesh: BufferGeometry | null;
  components: Placed[];
}

/** One mesh of a 3MF where it stands on the plate. */
export interface PartOf3mf {
  name: string;
  /** The same for every copy of one mesh in one size. */
  copy: string;
  mesh: BufferGeometry;
}

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const plain = (text: string) => text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(\w+));/gi, (whole, ten?: string, hex?: string, word?: string) => {
  const code = ten ? Number(ten) : hex ? Number.parseInt(hex, 16) : null;
  return code === null ? (ENTITIES[word ?? ''] ?? whole) : code <= 0x10ffff ? String.fromCodePoint(code) : whole;
});

/** The names Bambu Studio and OrcaSlicer keep beside the model: by object, and by object and part (`8/2`). */
function slicerNames(xml: string): Map<string, string> {
  const names = new Map<string, string>();
  let object = '';
  let at = '';
  for (const [, element = '', text = ''] of xml.matchAll(/<(object|part|metadata)\b([^>]*)>/g)) {
    const attributes = attributesOf(text);
    if (element === 'metadata') {
      if (attributes.get('key') === 'name' && at && !names.has(at)) names.set(at, plain(attributes.get('value') ?? ''));
    } else if (element === 'object') at = object = attributes.get('id') ?? '';
    else at = `${object}/${attributes.get('id') ?? ''}`;
  }
  return names;
}

/** The path a part is stored under, without its leading slash. */
const stored = (path: string) => path.replace(/^\//, '');

/** A 3MF transform: the rows of a 4 × 3 matrix, for places written as rows. */
function transformOf(text: string | undefined): Matrix4 {
  if (text === undefined) return new Matrix4();
  const m = text.trim().split(/\s+/).map(Number);
  if (m.length !== 12 || !m.every(Number.isFinite)) throw new Error('the 3MF places a part with a transform that cannot be read');
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0, i = 0, x = 0, y = 0, z = 0] = m;
  return new Matrix4().set(a, d, g, x, b, e, h, y, c, f, i, z, 0, 0, 0, 1);
}

/** The `item` or `component` elements in `xml`; one without a path means an object of the file it stands in. */
function placedIn(xml: string, element: 'item' | 'component', path: string): Placed[] {
  return [...xml.matchAll(new RegExp(`<${element}\\b([^>]*)>`, 'g'))].map((match) => {
    const attributes = attributesOf(match[1] ?? '');
    const other = [...attributes].find(([name]) => name.endsWith(':path'))?.[1];
    return { path: other === undefined ? path : stored(other), id: attributes.get('objectid') ?? '', transform: transformOf(attributes.get('transform')) };
  });
}

function meshOf(xml: string): BufferGeometry {
  const mesh = new BufferGeometry();
  const places = Float32Array.from(valuesOf(xml, VERTEX));
  const corners = Uint32Array.from(valuesOf(xml, TRIANGLE));
  const count = places.length / 3;
  for (const corner of corners) if (corner >= count) throw new Error(`a triangle of the 3MF names the missing corner ${String(corner)}`);
  mesh.setAttribute('position', new BufferAttribute(places, 3));
  mesh.setIndex(new BufferAttribute(corners, 1));
  return mesh;
}

function objectsOf(xml: string, path: string): Map<string, ObjectOf3mf> {
  const objects = new Map<string, ObjectOf3mf>();
  for (let at = xml.search(/<object\b/); at >= 0; ) {
    const close = xml.indexOf('>', at);
    const end = xml.indexOf('</object>', at);
    if (close < 0 || end < 0) break;
    const attributes = attributesOf(xml.slice(at, close));
    const body = xml.slice(close + 1, end);
    objects.set(attributes.get('id') ?? '', {
      name: plain(attributes.get('name') ?? ''),
      model: (attributes.get('type') ?? 'model') === 'model',
      mesh: /<mesh\b/.test(body) ? meshOf(body) : null,
      components: placedIn(body, 'component', path),
    });
    at = xml.indexOf('<object', end);
  }
  return objects;
}

/** Every mesh of the build, always in the same order: a scan keeps the chosen one by its place here. */
export function parse3mf(bytes: Uint8Array): PartOf3mf[] {
  let unpacked = 0;
  const files = unzipSync(bytes, {
    filter: ({ name, originalSize }) => {
      if (!/\.model$|^_rels\/\.rels$|^Metadata\/model_settings\.config$/i.test(name)) return false;
      unpacked += originalSize;
      if (unpacked > MAX_UNPACKED) throw new Error('the 3MF holds more than 1 GB of models');
      return true;
    },
  });
  const relations = files['_rels/.rels'];
  const start = [...(relations ? strFromU8(relations) : '').matchAll(/<Relationship\b([^>]*)>/g)].map((match) => attributesOf(match[1] ?? '')).find((relation) => relation.get('Type')?.endsWith('/3dmodel'));
  const root = stored(start?.get('Target') ?? '3D/3dmodel.model');

  const models = new Map<string, { objects: Map<string, ObjectOf3mf>; scale: number; items: Placed[] }>();
  const modelOf = (path: string) => {
    const known = models.get(path);
    if (known) return known;
    const file = files[path];
    if (!file) throw new Error(`the 3MF has no ${path}`);
    const xml = strFromU8(file);
    const unit = attributesOf(/<model\b([^>]*)>/.exec(xml)?.[1] ?? '').get('unit') ?? 'millimeter';
    const scale = UNITS[unit];
    if (scale === undefined) throw new Error(`the 3MF is in an unknown unit: ${unit.slice(0, 40)}`);
    const build = xml.lastIndexOf('<build');
    const model = { objects: objectsOf(xml, path), scale, items: build < 0 ? [] : placedIn(xml.slice(build), 'item', path) };
    models.set(path, model);
    return model;
  };

  const settings = files['Metadata/model_settings.config'];
  const names = settings ? slicerNames(strFromU8(settings)) : new Map<string, string>();
  const parts: PartOf3mf[] = [];
  const { items, scale } = modelOf(root);
  const whole = new Matrix4().makeScale(scale, scale, scale);
  const waiting = items.map((item) => ({ ...item, item: item.id, transform: whole.clone().multiply(item.transform) }));
  // Grows by the components of what it comes to, without end where two objects show each other.
  for (const { path, id, item = id, transform } of waiting) {
    if (waiting.length > MAX_PLACED) throw new Error(`the 3MF places more than ${String(MAX_PLACED)} parts`);
    const object = modelOf(path).objects.get(id);
    if (!object?.model) continue;
    if (object.mesh) {
      const part = object.mesh.clone().applyMatrix4(transform);
      // A mirrored part is inside out until its triangles run the other way round.
      if (transform.determinant() < 0) part.index?.array.reverse();
      const name = names.get(`${item}/${id}`) || object.name || names.get(item) || '';
      parts.push({ name, copy: `${path} ${id} ${transform.determinant().toPrecision(5)}`, mesh: part });
    }
    for (const component of object.components) waiting.push({ ...component, item, transform: transform.clone().multiply(component.transform) });
  }
  return parts;
}

/** A part of a 3MF the user can choose: its place among all of them, its box in mm. */
export interface ScanPart {
  part: number;
  name: string;
  size: [number, number, number];
}

/** Less than this is a splinter a CAD program or slicer left in the file: the largest side in mm, the volume in mm³. */
const SPLINTER = { side: 1, volume: 0.5 };

function volumeOf(mesh: BufferGeometry): number {
  const [places, corners] = [mesh.getAttribute('position'), mesh.index];
  if (!corners) return 0;
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  let sum = 0;
  for (let i = 0; i + 2 < corners.count; i += 3) {
    a.fromBufferAttribute(places, corners.getX(i));
    b.fromBufferAttribute(places, corners.getX(i + 1));
    c.fromBufferAttribute(places, corners.getX(i + 2));
    sum += a.dot(b.cross(c)) / 6;
  }
  return Math.abs(sum);
}

/** The parts worth choosing from, the largest first: no splinters, and copies of one part once. */
export function realParts(parts: PartOf3mf[]): ScanPart[] {
  const seen = new Set<string>();
  const all = parts.flatMap(({ name, copy, mesh }, part) => {
    if (!mesh.index?.count || seen.has(copy)) return [];
    seen.add(copy);
    mesh.computeBoundingBox();
    const size = mesh.boundingBox?.getSize(new Vector3()).toArray() ?? [0, 0, 0];
    return [{ part, name, size, volume: volumeOf(mesh) }];
  });
  const real = all.filter(({ size, volume }) => Math.max(...size) >= SPLINTER.side && volume >= SPLINTER.volume);
  // Surfaces alone enclose nothing: then the widest is taken for the largest.
  const list = real.length > 0 ? real.sort((a, b) => b.volume - a.volume) : all.sort((a, b) => Math.hypot(...b.size) - Math.hypot(...a.size)).slice(0, 1);
  return list.map(({ part, name, size }) => ({ part, name, size }));
}
