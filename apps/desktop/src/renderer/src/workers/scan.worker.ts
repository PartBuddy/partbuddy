/// <reference lib="webworker" />
import { parseScan, ScanError, type ScanFormat, type ScanMesh } from '@partbuddy/geometry';

import { prepareScan, scanSize, type PreparedScan } from '../scan/prepare';

/**
 * Scans off the UI thread: millions of triangles take seconds to read and to build a search tree for. `read` keeps the
 * mesh here until it is dropped; `prepare` gives the view what it draws, once the unit is known.
 */
export type ScanCall =
  | { call: 'read'; scan: string; bytes: Uint8Array; format: ScanFormat }
  | { call: 'prepare'; scan: string; scale: number }
  | { call: 'drop'; scan: string };
export interface ScanAnswers {
  read: { size: [number, number, number]; triangles: number };
  prepare: PreparedScan;
  drop: null;
}
export type ScanRequest = ScanCall & { id: number };
export type ScanResponse = { id: number; ok: true; result: ScanAnswers[ScanCall['call']] } | { id: number; ok: false; message: string; reason: ScanError['reason'] | null };

const scope = self as unknown as DedicatedWorkerGlobalScope;
const meshes = new Map<string, ScanMesh>();

function meshOf(scan: string): ScanMesh {
  const mesh = meshes.get(scan);
  if (!mesh) throw new Error('the scan is not loaded');
  return mesh;
}

function answer(request: ScanCall): { result: ScanAnswers[ScanCall['call']]; transfer?: ArrayBufferLike[] } {
  switch (request.call) {
    case 'read': {
      const mesh = parseScan(request.bytes, request.format);
      meshes.set(request.scan, mesh);
      return { result: { size: scanSize(mesh), triangles: mesh.index.length / 3 } };
    }
    case 'prepare': {
      const prepared = prepareScan(meshOf(request.scan), request.scale);
      const { positions, normals, colors, tree } = prepared;
      return { result: prepared, transfer: [positions.buffer, normals.buffer, ...(colors ? [colors.buffer] : []), ...tree.roots, ...(tree.index ? [tree.index.buffer] : [])] };
    }
    case 'drop':
      meshes.delete(request.scan);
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
