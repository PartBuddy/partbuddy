/// <reference lib="webworker" />
import { alignByPoints, alignScans, mergeScans, ScanSide, type Alignment, type ScanMesh } from '@partbuddy/geometry';
import { Matrix4 } from 'three';

import { buffersOf } from '../scan/buffers';
import type { ScanLaid } from '../state/store';

/**
 * Lays two scans on each other and joins them, which takes up to a minute: in a worker of its own, so it can be ended without
 * losing the scans the scan worker holds. It keeps the two for the calls after `align`.
 */
export type MergeCall =
  | { call: 'align'; first: ScanMesh; second: ScanMesh }
  | { call: 'points'; pairs: [on: [number, number, number], of: [number, number, number]][] }
  | { call: 'join'; motion: number[] };
export interface MergeAnswers {
  align: ScanLaid[];
  /** Null when the three places lie on a line. */
  points: ScanLaid | null;
  join: { mesh: ScanMesh; splinters: number };
}
export type MergeResponse = { ok: true; result: MergeAnswers[MergeCall['call']] } | { ok: false; message: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;
let sides: { first: ScanSide; second: ScanSide } | null = null;
const laid = ({ motion, fit }: Alignment): ScanLaid => ({ motion: motion.toArray(), fit });

function answer(request: MergeCall): MergeAnswers[MergeCall['call']] {
  if (request.call === 'align') {
    sides = { first: new ScanSide(request.first), second: new ScanSide(request.second) };
    return alignScans(sides.first, sides.second).map(laid);
  }
  if (!sides) throw new Error('no scans to join');
  if (request.call === 'points') {
    const found = alignByPoints(sides.first, sides.second, request.pairs);
    return found && laid(found);
  }
  // The user saw the warning before asking for it.
  const { mesh, splinters } = mergeScans(sides.first, sides.second, new Matrix4().fromArray(request.motion), true);
  if (!mesh || mesh.index.length === 0) throw new Error('the scans gave no surface');
  return { mesh, splinters };
}

scope.onmessage = (event: MessageEvent<MergeCall>) => {
  let response: MergeResponse;
  try {
    response = { ok: true, result: answer(event.data) };
  } catch (error) {
    response = { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
  scope.postMessage(response, response.ok && response.result && 'mesh' in response.result ? buffersOf(response.result.mesh) : []);
};
