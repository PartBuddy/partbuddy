import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ScanRequest } from '../workers/scan.worker';
import { askScanWorker, endScanWorker, ScanGone } from './worker';

class FakeWorker extends EventTarget {
  static made: FakeWorker[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  asked: ScanRequest[] = [];
  ended = false;
  constructor() {
    super();
    FakeWorker.made.push(this);
    this.addEventListener('message', (event) => this.onmessage?.(event as MessageEvent));
  }
  postMessage(request: ScanRequest) {
    this.asked.push(request);
  }
  terminate() {
    this.ended = true;
  }
  answer(call: string, result: unknown) {
    const id = this.asked.find((request) => request.call === call)?.id;
    this.dispatchEvent(new MessageEvent('message', { data: { id, ok: true, result } }));
  }
}

describe('ending the scan worker with its project', () => {
  beforeEach(() => {
    endScanWorker();
    FakeWorker.made = [];
    vi.stubGlobal('Worker', FakeWorker);
  });

  it('drops what is being worked out, and the next project gets a worker of its own', async () => {
    const hull = askScanWorker({ call: 'hull', scan: 'a', clearance: 0.3, opening: null });
    endScanWorker();
    await expect(hull).rejects.toBeInstanceOf(ScanGone);
    expect(FakeWorker.made[0]?.ended).toBe(true);
    void askScanWorker({ call: 'check', scan: 'b' }).catch(() => undefined);
    expect(FakeWorker.made).toHaveLength(2);
  });

  it('lets an edit that is shown already be written first', async () => {
    const written = askScanWorker({ call: 'write', scan: 'a' });
    const check = askScanWorker({ call: 'check', scan: 'a' });
    endScanWorker();
    expect(FakeWorker.made[0]?.ended).toBe(false);
    FakeWorker.made[0]?.answer('write', new Uint8Array([1]));
    await expect(written).resolves.toEqual(new Uint8Array([1]));
    await expect(check).rejects.toBeInstanceOf(ScanGone);
    expect(FakeWorker.made[0]?.ended).toBe(true);
  });
});
