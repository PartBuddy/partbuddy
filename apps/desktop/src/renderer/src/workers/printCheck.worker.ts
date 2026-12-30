/// <reference lib="webworker" />
import { checkBodies, type CheckRequest, type CheckResponse } from '../print/checkBodies';

// The mesh part of the ready-to-print check off the UI thread (usePrintCheck.ts).
const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.onmessage = (event: MessageEvent<CheckRequest>) => {
  const { id } = event.data;
  try {
    const response: CheckResponse = { id, ok: true, ...checkBodies(event.data) };
    scope.postMessage(response);
  } catch (error) {
    const response: CheckResponse = { id, ok: false, message: error instanceof Error ? (error.stack ?? error.message) : String(error) };
    scope.postMessage(response);
  }
};
