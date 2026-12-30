import type { ScanAnswers, ScanCall, ScanRequest, ScanResponse } from '../workers/scan.worker';

/** A scan the worker could not read; `reason` where PartBuddy can say why. */
export class ScanFailure extends Error {
  constructor(
    message: string,
    readonly reason: 'points' | 'empty' | null,
  ) {
    super(message);
  }
}

let worker: Worker | null = null;
let last = 0;
const waiting = new Map<number, { done: (result: never) => void; fail: (error: Error) => void }>();

function start(): Worker {
  const started = new Worker(new URL('../workers/scan.worker.ts', import.meta.url), { type: 'module' });
  started.onmessage = (event: MessageEvent<ScanResponse>) => {
    const response = event.data;
    const call = waiting.get(response.id);
    waiting.delete(response.id);
    if (response.ok) call?.done(response.result as never);
    else call?.fail(new ScanFailure(response.message, response.reason));
  };
  // A worker that ran out of memory answers nothing more: every call fails, the next one starts a new worker.
  started.onerror = (event) => {
    event.preventDefault();
    started.terminate();
    worker = null;
    for (const { fail } of waiting.values()) fail(new ScanFailure(event.message || 'the scan worker stopped', null));
    waiting.clear();
  };
  return started;
}

/** Runs one call in the scan worker, which starts with the first. */
export function askScanWorker<C extends ScanCall>(call: C, transfer: Transferable[] = []): Promise<ScanAnswers[C['call']]> {
  worker ??= start();
  last += 1;
  const id = last;
  const request: ScanRequest = { ...call, id };
  const answered = new Promise<ScanAnswers[C['call']]>((done, fail) => {
    waiting.set(id, { done, fail });
  });
  worker.postMessage(request, transfer);
  return answered;
}
