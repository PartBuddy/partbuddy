import { afterEach, describe, expect, it, vi } from 'vitest';

import { pictureContext } from './readGraphics';
import { gpuIdle } from './thumbnail';

vi.mock('./readGraphics', () => ({ pictureCanvas: vi.fn(), pictureContext: vi.fn() }));

/** A context whose fence is signalled after `busy` reads, as WebGL reports it between tasks. */
function fakeContext(busy: number) {
  let reads = 0;
  return {
    SYNC_GPU_COMMANDS_COMPLETE: 1,
    SYNC_STATUS: 2,
    SIGNALED: 3,
    UNSIGNALED: 4,
    fenceSync: vi.fn(() => ({})),
    flush: vi.fn(),
    isContextLost: vi.fn(() => false),
    getSyncParameter: vi.fn(() => (reads++ < busy ? 4 : 3)),
    deleteSync: vi.fn(),
  };
}

describe('start page picture waits for the GPU', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('resolves once the fence is signalled and frees it', async () => {
    vi.useFakeTimers();
    const gl = fakeContext(3);
    vi.mocked(pictureContext).mockReturnValue(gl as unknown as WebGL2RenderingContext);
    let done = false;
    void gpuIdle().then(() => (done = true));
    expect(gl.flush).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(100);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(100);
    expect(done).toBe(true);
    expect(gl.getSyncParameter).toHaveBeenCalledTimes(4);
    expect(gl.deleteSync).toHaveBeenCalledOnce();
  });

  it('waits for nothing without WebGL 2 or with a lost context', async () => {
    vi.mocked(pictureContext).mockReturnValue(null);
    await expect(gpuIdle()).resolves.toBeUndefined();
    const lost = fakeContext(Infinity);
    lost.isContextLost.mockReturnValue(true);
    vi.mocked(pictureContext).mockReturnValue(lost as unknown as WebGL2RenderingContext);
    await expect(gpuIdle()).resolves.toBeUndefined();
    expect(lost.deleteSync).toHaveBeenCalledOnce();
  });
});
