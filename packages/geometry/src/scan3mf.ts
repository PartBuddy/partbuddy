import { strFromU8, unzipSync } from 'fflate';
import { BufferAttribute, BufferGeometry, Matrix4 } from 'three';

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
  path: string;
  id: string;
  transform: Matrix4;
}
interface ObjectOf3mf {
  /** Not for supports and the helper volumes of a slicer (`type="other"`). */
  model: boolean;
  mesh: BufferGeometry | null;
  components: Placed[];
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
      model: (attributes.get('type') ?? 'model') === 'model',
      mesh: /<mesh\b/.test(body) ? meshOf(body) : null,
      components: placedIn(body, 'component', path),
    });
    at = xml.indexOf('<object', end);
  }
  return objects;
}

export function parse3mf(bytes: Uint8Array): BufferGeometry[] {
  let unpacked = 0;
  const files = unzipSync(bytes, {
    filter: ({ name, originalSize }) => {
      if (!/\.model$|^_rels\/\.rels$/i.test(name)) return false;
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

  const parts: BufferGeometry[] = [];
  const { items, scale } = modelOf(root);
  const whole = new Matrix4().makeScale(scale, scale, scale);
  const waiting = items.map((item) => ({ ...item, transform: whole.clone().multiply(item.transform) }));
  // Grows by the components of what it comes to, without end where two objects show each other.
  for (const { path, id, transform } of waiting) {
    if (waiting.length > MAX_PLACED) throw new Error(`the 3MF places more than ${String(MAX_PLACED)} parts`);
    const object = modelOf(path).objects.get(id);
    if (!object?.model) continue;
    if (object.mesh) {
      const part = object.mesh.clone().applyMatrix4(transform);
      // A mirrored part is inside out until its triangles run the other way round.
      if (transform.determinant() < 0) part.index?.array.reverse();
      parts.push(part);
    }
    for (const component of object.components) waiting.push({ ...component, transform: transform.clone().multiply(component.transform) });
  }
  return parts;
}
