import type { MergeAnswers, MergeCall, MergeResponse } from '../workers/scanMerge.worker';

/** The user ended the work, or picked something else. */
export class MergeStopped extends Error {}

let running: { worker: Worker; fail: (error: Error) => void } | null = null;

/** Ends the worker with what it is at and the scans it holds. */
export function stopMerging(error: Error = new MergeStopped()): void {
  const stopped = running;
  running = null;
  stopped?.worker.terminate();
  stopped?.fail(error);
}

/** One call at a time; the first starts the worker, `stopMerging` ends it. */
export function askMergeWorker<C extends MergeCall>(call: C, transfer: Transferable[] = []): Promise<MergeAnswers[C['call']]> {
  const worker = running?.worker ?? new Worker(new URL('../workers/scanMerge.worker.ts', import.meta.url), { type: 'module' });
  return new Promise((done, fail) => {
    running = { worker, fail };
    worker.onmessage = (event: MessageEvent<MergeResponse>) => {
      if (event.data.ok) done(event.data.result as MergeAnswers[C['call']]);
      else fail(new Error(event.data.message));
    };
    worker.onerror = (event) => {
      event.preventDefault();
      stopMerging(new Error(event.message || 'the merge worker stopped'));
    };
    worker.postMessage(call, transfer);
  });
}
