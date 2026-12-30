/// <reference lib="webworker" />
import { facetsOf, findTable, insideLoop, loosePieces, movedScan, parseScan, planeAt, ScanError, standing, withoutTriangles, writePly, type Facets, type ScanFormat, type ScanMesh } from '@partbuddy/geometry';
import { Matrix4 } from 'three';

import { prepareScan, scanSize, type PreparedScan } from '../scan/prepare';

/**
 * Scans off the UI thread: millions of triangles take seconds to read and to build a search tree for. `read` keeps the
 * mesh here until it is dropped; `prepare` gives the view what it draws, once the unit is known. `table`, `loose` and
 * `lasso` mark triangles to take away, `cut` takes the marked ones, `stand` turns the scan to a clicked face, `undo` takes
 * the last `cut` or `stand` back.
 */
export type ScanCall =
  | { call: 'read'; scan: string; bytes: Uint8Array; format: ScanFormat }
  | { call: 'prepare'; scan: string; scale: number }
  | { call: 'table' | 'loose'; scan: string }
  | { call: 'lasso'; scan: string; view: number[]; loop: [number, number][] }
  | { call: 'cut' | 'undo' | 'write'; scan: string }
  | { call: 'stand'; scan: string; point: [number, number, number]; way: 'down' | 'front' }
  | { call: 'drop'; scan: string };
/** Triangles marked to go: the places of their corners, to draw over the scan, and how many separate pieces they are where counted. */
export interface ScanMarked {
  corners: Float32Array;
  pieces?: number;
}
/** A changed scan; `undo`: whether an earlier state is left. */
export type ScanEdited = PreparedScan & { undo: boolean; triangles: number };
export interface ScanAnswers {
  read: { size: [number, number, number]; triangles: number };
  prepare: ScanEdited;
  /** Null where there is nothing to take away. */
  table: ScanMarked | null;
  loose: ScanMarked | null;
  lasso: ScanMarked | null;
  cut: ScanEdited;
  undo: ScanEdited;
  /** The scan as a PLY, to keep with the project. */
  write: Uint8Array;
  /** Null where the clicked face cannot stand that way. */
  stand: ScanEdited | null;
  drop: null;
}
export type ScanRequest = ScanCall & { id: number };
export type ScanResponse = { id: number; ok: true; result: ScanAnswers[ScanCall['call']] } | { id: number; ok: false; message: string; reason: ScanError['reason'] | null };

const scope = self as unknown as DedicatedWorkerGlobalScope;
/** How many edits can be taken back: each keeps a copy of the triangles or corners. */
const UNDO = 5;
interface Loaded {
  mesh: ScanMesh;
  /** Worked out with the first call that needs them. */
  facets: Facets | null;
  marked: Uint32Array | null;
  earlier: ScanMesh[];
}
const scans = new Map<string, Loaded>();

function loadedOf(scan: string): Loaded {
  const loaded = scans.get(scan);
  if (!loaded) throw new Error('the scan is not loaded');
  return loaded;
}

function show(loaded: Loaded, mesh: ScanMesh): Answer {
  loaded.mesh = mesh;
  loaded.facets = null;
  loaded.marked = null;
  const prepared = prepareScan(mesh);
  const { positions, normals, colors, tree } = prepared;
  return {
    result: { ...prepared, undo: loaded.earlier.length > 0, triangles: mesh.index.length / 3 },
    transfer: [positions.buffer, normals.buffer, ...(colors ? [colors.buffer] : []), ...tree.roots, ...(tree.index ? [tree.index.buffer] : [])],
  };
}

function edit(loaded: Loaded, mesh: ScanMesh): Answer {
  if (mesh.index.length === 0) throw new ScanError('empty');
  loaded.earlier = [...loaded.earlier, loaded.mesh].slice(-UNDO);
  return show(loaded, mesh);
}

function mark(loaded: Loaded, triangles: Uint32Array | undefined, pieces?: number): Answer {
  if (!triangles || triangles.length === 0) {
    loaded.marked = null;
    return { result: null };
  }
  loaded.marked = triangles;
  const { positions, index } = loaded.mesh;
  const corners = new Float32Array(triangles.length * 9);
  triangles.forEach((t, i) => {
    for (let k = 0; k < 3; k += 1) {
      const v = (index[t * 3 + k] ?? 0) * 3;
      corners.set(positions.subarray(v, v + 3), i * 9 + k * 3);
    }
  });
  return { result: { corners, ...(pieces === undefined ? {} : { pieces }) }, transfer: [corners.buffer] };
}

interface Answer {
  result: ScanAnswers[ScanCall['call']];
  transfer?: ArrayBufferLike[];
}

function answer(request: ScanCall): Answer {
  switch (request.call) {
    case 'read': {
      const mesh = parseScan(request.bytes, request.format);
      scans.set(request.scan, { mesh, facets: null, marked: null, earlier: [] });
      return { result: { size: scanSize(mesh), triangles: mesh.index.length / 3 } };
    }
    case 'prepare': {
      const loaded = loadedOf(request.scan);
      const { mesh } = loaded;
      return show(loaded, request.scale === 1 ? mesh : { ...mesh, positions: mesh.positions.map((value) => value * request.scale) });
    }
    case 'table': {
      const loaded = loadedOf(request.scan);
      loaded.facets ??= facetsOf(loaded.mesh);
      return mark(loaded, findTable(loaded.facets, Math.hypot(...scanSize(loaded.mesh)))?.triangles);
    }
    case 'loose': {
      const loaded = loadedOf(request.scan);
      loaded.facets ??= facetsOf(loaded.mesh);
      const { triangles, pieces } = loosePieces(loaded.mesh, loaded.facets);
      return mark(loaded, triangles, pieces);
    }
    case 'lasso': {
      const loaded = loadedOf(request.scan);
      loaded.facets ??= facetsOf(loaded.mesh);
      return mark(loaded, insideLoop(loaded.facets, request.view, request.loop));
    }
    case 'cut': {
      const loaded = loadedOf(request.scan);
      if (!loaded.marked) throw new Error('nothing is marked to take away');
      return edit(loaded, withoutTriangles(loaded.mesh, loaded.marked));
    }
    case 'stand': {
      const loaded = loadedOf(request.scan);
      loaded.facets ??= facetsOf(loaded.mesh);
      const plane = planeAt(loaded.facets, request.point);
      const by: Matrix4 | null = plane && standing(loaded.mesh, plane, request.way);
      return by ? edit(loaded, movedScan(loaded.mesh, by)) : { result: null };
    }
    case 'undo': {
      const loaded = loadedOf(request.scan);
      const before = loaded.earlier.pop();
      if (!before) throw new Error('nothing to take back');
      return show(loaded, before);
    }
    case 'write': {
      const bytes = writePly(loadedOf(request.scan).mesh);
      return { result: bytes, transfer: [bytes.buffer] };
    }
    case 'drop':
      scans.delete(request.scan);
      return { result: null };
  }
}

scope.onmessage = (event: MessageEvent<ScanRequest>) => {
  const { id } = event.data;
  try {
    const { result, transfer = [] } = answer(event.data);
    const response: ScanResponse = { id, ok: true, result };
    scope.postMessage(response, transfer as Transferable[]);
  } catch (error) {
    const response: ScanResponse = { id, ok: false, message: error instanceof Error ? error.message : String(error), reason: error instanceof ScanError ? error.reason : null };
    scope.postMessage(response);
  }
};
