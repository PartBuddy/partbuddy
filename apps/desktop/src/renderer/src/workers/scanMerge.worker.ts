/// <reference lib="webworker" />
import { alignByPoints, alignScans, mergeScans, ScanSide, type Alignment, type ScanFit, type ScanMesh } from '@partbuddy/geometry';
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
  | { call: 'join'; motion: number[] }
  /** Two scans that a file holds nearly in place already: laid and joined at once. */
  | { call: 'halves'; first: ScanMesh; second: ScanMesh };
export interface MergeAnswers {
  align: ScanLaid[];
  /** Null when the three places lie on a line. */
  points: ScanLaid | null;
  join: { mesh: ScanMesh; splinters: number };
  halves: { mesh: ScanMesh; splinters: number; fit: ScanFit };
}
export type MergeResponse = { ok: true; result: MergeAnswers[MergeCall['call']] } | { ok: false; message: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;
let sides: { first: ScanSide; second: ScanSide } | null = null;
const laid = ({ motion, fit }: Alignment): ScanLaid => ({ motion: motion.toArray(), fit });

/** The same places on both: they start from where they lie. */
const AS_THEY_LIE: [number, number, number][] = [[0, 0, 0], [100, 0, 0], [0, 100, 0]];

function join(first: ScanSide, second: ScanSide, motion: Matrix4): MergeAnswers['join'] {
  const { mesh, splinters } = mergeScans(first, second, motion, true);
  if (!mesh || mesh.index.length === 0) throw new Error('the scans gave no surface');
  return { mesh, splinters };
}

function answer(request: MergeCall): MergeAnswers[MergeCall['call']] {
  if (request.call === 'align') {
    sides = { first: new ScanSide(request.first), second: new ScanSide(request.second) };
    return alignScans(sides.first, sides.second).map(laid);
  }
  if (request.call === 'halves') {
    const [first, second] = [new ScanSide(request.first), new ScanSide(request.second)];
    const found = alignByPoints(first, second, AS_THEY_LIE.map((at) => [at, at]));
    if (!found) throw new Error('the two scans in the file share no surface');
    return { ...join(first, second, found.motion), fit: found.fit };
  }
  if (!sides) throw new Error('no scans to join');
  if (request.call === 'points') {
    const found = alignByPoints(sides.first, sides.second, request.pairs);
    return found && laid(found);
  }
  // The user saw the warning before asking for it.
  return join(sides.first, sides.second, new Matrix4().fromArray(request.motion));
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
