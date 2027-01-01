import { Mesh, type BufferGeometry } from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';

import { parse3mf, realParts, type ScanPart } from './scan3mf';
import { meshOfPoints } from './scanPoints';

/**
 * 3D scans: large open meshes a scanner wrote, read as they are, or a downloaded model to rebuild. A scan is a template to measure and fit parts to; it
 * never becomes a body of the design (SolidCraft refuses open meshes, and the live view exports every body anew).
 */

export const SCAN_FORMATS = ['ply', 'stl', 'obj', '3mf'] as const;
export type ScanFormat = (typeof SCAN_FORMATS)[number];

export interface ScanMesh {
  positions: Float32Array;
  index: Uint32Array;
  /** Linear RGB per vertex; null where the file has no colour. */
  colors: Float32Array | null;
}

/** Why a file gives no scan: only points, without the way their surface faces (`points`), no triangle that can be read (`empty`), or cut off or something else than its name says (`broken`). */
export class ScanError extends Error {
  constructor(readonly reason: 'points' | 'empty' | 'broken') {
    super({ points: 'the file holds points without a surface or normals', empty: 'the file holds no surface', broken: 'the file is damaged or not complete' }[reason]);
  }
}

/** Reads a scan: corners at the same place become one, triangles without an area or with a broken corner are left out. */
export function parseScan(bytes: Uint8Array, format: Exclude<ScanFormat, '3mf'>): ScanMesh {
  // The loaders read a whole buffer; a view into a larger one is copied out.
  const buffer = (bytes.byteLength === bytes.buffer.byteLength ? bytes.buffer : bytes.slice().buffer) as ArrayBuffer;
  if (format === 'stl' && cutOffStl(bytes)) throw new ScanError('broken');
  const parts = format === 'obj' ? objParts(new TextDecoder().decode(bytes)) : [whole(() => (format === 'ply' ? new PLYLoader().parse(buffer) : new STLLoader().parse(buffer)))];
  const only = parts[0];
  if (format === 'ply' && only && !only.index && cornersOf(only) > 0) {
    // Its faces come after the points: a file that names some and holds none ends too early.
    if (/^element face 0*[1-9]/m.test(new TextDecoder().decode(bytes.subarray(0, 10_000)))) throw new ScanError('broken');
    return pointsMesh(only);
  }
  const mesh = weld(parts);
  if (mesh.index.length === 0) throw new ScanError('empty');
  return mesh;
}

/**
 * Reads a 3MF: the part at place `part`, `all` of them as they stand on the plate, or the largest without a wish. `parts`:
 * what there is to choose from.
 */
export function parseScan3mf(bytes: Uint8Array, part?: number | 'all'): { mesh: ScanMesh; parts: ScanPart[] } {
  const all = whole(() => parse3mf(bytes));
  const parts = realParts(all);
  const one = all[typeof part === 'number' ? part : (parts[0]?.part ?? 0)];
  const mesh = weld((part === 'all' ? all : one ? [one] : []).map((entry) => entry.mesh));
  if (mesh.index.length === 0) throw new ScanError('empty');
  return { mesh, parts };
}

/** Whether an STL that is no text is shorter than its number of triangles asks for: the loader would first make room for up to four billion of them. */
function cutOffStl(bytes: Uint8Array): boolean {
  if (new TextDecoder().decode(bytes.subarray(0, 10)).includes('solid')) return false;
  return bytes.length < 84 || bytes.length < 84 + new DataView(bytes.buffer, bytes.byteOffset).getUint32(80, true) * 50;
}

/** The loaders read past the end of a file that was cut off; the unpacker of a 3MF numbers what is wrong with one. */
function whole<T>(read: () => T): T {
  try {
    return read();
  } catch (error) {
    throw error instanceof RangeError || (error instanceof Error && 'code' in error) ? new ScanError('broken') : error;
  }
}

/** A surface through the points of a file without triangles. */
function pointsMesh(points: BufferGeometry): ScanMesh {
  const list = (name: string) => {
    if (!points.hasAttribute(name)) return null;
    // Read one by one: the file's colours are bytes that stand for 0 to 1.
    const from = points.getAttribute(name);
    return Float32Array.from({ length: from.count * 3 }, (_, i) => from.getComponent(Math.floor(i / 3), i % 3));
  };
  const [positions, normals] = [list('position'), list('normal')];
  if (!positions || !normals?.some((value) => value !== 0)) throw new ScanError('points');
  const mesh = meshOfPoints(positions, normals, list('color'));
  if (mesh.index.length === 0) throw new ScanError('empty');
  return mesh;
}

function objParts(text: string): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  new OBJLoader().parse(text).traverse((object) => {
    if (object instanceof Mesh) parts.push(object.geometry as BufferGeometry);
  });
  return parts;
}

const cornersOf = (part: BufferGeometry) => (part.hasAttribute('position') ? part.getAttribute('position').count : 0);

function weld(parts: BufferGeometry[]): ScanMesh {
  const corners = parts.reduce((sum, part) => sum + cornersOf(part), 0);
  const coloured = parts.length > 0 && parts.every((part) => part.hasAttribute('color'));
  const positions = new Float32Array(corners * 3);
  const bits = new Uint32Array(positions.buffer);
  const colors = coloured ? new Float32Array(corners * 3) : null;
  const index = new Uint32Array(parts.reduce((sum, part) => sum + (part.index?.count ?? cornersOf(part)), 0));
  // Open addressing over the bits of the coordinates: a Map of keys takes minutes on millions of corners.
  let slots = 16;
  while (slots < corners * 2) slots *= 2;
  const table = new Int32Array(slots).fill(-1);
  let count = 0;
  let used = 0;
  for (const part of parts) {
    if (!part.hasAttribute('position')) continue;
    const from = part.getAttribute('position');
    const color = coloured ? part.getAttribute('color') : null;
    const places = new Int32Array(from.count);
    for (let v = 0; v < from.count; v += 1) {
      const at = count * 3;
      // + 0 makes -0 and 0 the same bits.
      positions[at] = from.getX(v) + 0;
      positions[at + 1] = from.getY(v) + 0;
      positions[at + 2] = from.getZ(v) + 0;
      if (!Number.isFinite((positions[at] ?? NaN) + (positions[at + 1] ?? NaN) + (positions[at + 2] ?? NaN))) {
        places[v] = -1;
        continue;
      }
      const [a = 0, b = 0, c = 0] = [bits[at], bits[at + 1], bits[at + 2]];
      let hash = Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791);
      hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d);
      let slot = (hash ^ (hash >>> 13)) & (slots - 1);
      let found = -1;
      for (;;) {
        const other = table[slot] ?? -1;
        if (other < 0) break;
        if (bits[other * 3] === a && bits[other * 3 + 1] === b && bits[other * 3 + 2] === c) {
          found = other;
          break;
        }
        slot = (slot + 1) & (slots - 1);
      }
      if (found < 0) {
        found = count;
        table[slot] = count;
        if (colors && color) colors.set([color.getX(v), color.getY(v), color.getZ(v)], at);
        count += 1;
      }
      places[v] = found;
    }
    const corner = part.index;
    const total = corner?.count ?? from.count;
    for (let i = 0; i + 2 < total; i += 3) {
      const [a = -1, b = -1, c = -1] = [0, 1, 2].map((k) => places[corner ? corner.getX(i + k) : i + k]);
      if (a < 0 || b < 0 || c < 0 || a === b || b === c || a === c) continue;
      index[used] = a;
      index[used + 1] = b;
      index[used + 2] = c;
      used += 3;
    }
  }
  return { positions: positions.slice(0, count * 3), index: index.slice(0, used), colors: colors?.slice(0, count * 3) ?? null };
}
