import type { ScanAnswers, ScanCall, ScanRequest, ScanResponse } from '../workers/scan.worker';

/** A scan the worker could not read; `reason` where PartBuddy can say why. */
export class ScanFailure extends Error {
  constructor(
    message: string,
    readonly reason: 'points' | 'empty' | 'broken' | null,
  ) {
    super(message);
  }
}

/** The scan was taken out, or another project opened, while something was worked out for it. */
export class ScanGone extends Error {}

interface Running {
  worker: Worker;
  waiting: Map<number, { call: ScanCall['call']; done: (result: never) => void; fail: (error: Error) => void }>;
}
let running: Running | null = null;
let last = 0;

function end({ worker, waiting }: Running, error: Error): void {
  worker.terminate();
  for (const { fail } of waiting.values()) fail(error);
  waiting.clear();
}

/** Ends the worker with what it is at and the scans it holds. One that still writes an edit shown already does that first: it goes to its own project. */
export function endScanWorker(): void {
  const ended = running;
  running = null;
  if (!ended) return;
  const finish = () => {
    if (![...ended.waiting.values()].some(({ call }) => call === 'write')) end(ended, new ScanGone('the project was closed meanwhile'));
  };
  finish();
  ended.worker.addEventListener('message', finish);
}

function start(): Running {
  const started = new Worker(new URL('../workers/scan.worker.ts', import.meta.url), { type: 'module' });
  const waiting: Running['waiting'] = new Map();
  const made = { worker: started, waiting };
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
    if (running === made) running = null;
    end(made, new ScanFailure(event.message || 'the scan worker stopped', null));
  };
  return made;
}

/** Runs one call in the scan worker, which starts with the first. */
export function askScanWorker<C extends ScanCall>(call: C, transfer: Transferable[] = []): Promise<ScanAnswers[C['call']]> {
  running ??= start();
  const { worker, waiting } = running;
  last += 1;
  const id = last;
  const request: ScanRequest = { ...call, id };
  const answered = new Promise<ScanAnswers[C['call']]>((done, fail) => {
    waiting.set(id, { call: call.call, done, fail });
  });
  worker.postMessage(request, transfer);
  return answered;
}
