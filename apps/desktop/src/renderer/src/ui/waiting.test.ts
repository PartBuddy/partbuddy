import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { initI18n } from '../i18n';
import { useStudio } from '../state/store';
import { LONG_MS, SAY_MS, waiting } from './waiting';

const notice = () => useStudio.getState().notice;
/** Work that ends when the test says so. */
function held() {
  let finish = () => {};
  let fail = () => {};
  const work = new Promise<void>((resolve, reject) => {
    finish = resolve;
    fail = () => reject(new Error('no'));
  });
  return { work, finish, fail };
}

describe('what runs is said while it runs', () => {
  beforeAll(() => {
    Object.assign(globalThis, { document: { documentElement: {} } });
    initI18n('en');
  });
  beforeEach(() => {
    vi.useFakeTimers();
    useStudio.setState({ notice: null });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not say "Done." once it is read what a deletion takes along: nothing is deleted yet', async () => {
    const { work, finish } = held();
    Object.assign(globalThis, { window: { partbuddy: { design: { dependents: () => work } } } });
    const { platform } = await import('../platform');
    const read = platform().design.dependents(1);
    await vi.advanceTimersByTimeAsync(SAY_MS);
    expect(notice()?.tone).toBe('progress');
    finish();
    await read;
    expect(notice()).toBeNull();
  });

  it('says nothing of quick work', async () => {
    const { work, finish } = held();
    const done = waiting(work, 'change');
    await vi.advanceTimersByTimeAsync(SAY_MS - 1);
    finish();
    await done;
    await vi.advanceTimersByTimeAsync(LONG_MS);
    expect(notice()).toBeNull();
  });

  it('says what runs, that it may take a while, and that it is done', async () => {
    const { work, finish } = held();
    const done = waiting(work, 'change');
    await vi.advanceTimersByTimeAsync(SAY_MS);
    expect(notice()).toEqual({ tone: 'progress', text: 'SolidCraft is working on the part …' });
    await vi.advanceTimersByTimeAsync(LONG_MS);
    expect(notice()?.text).toBe('SolidCraft is working on the part … This can take a while.');
    finish();
    await done;
    expect(notice()).toEqual({ tone: 'success', text: 'Done.' });
  });

  it('goes without a word where the result shows itself, and leaves a failure to its caller', async () => {
    const opened = held();
    const open = waiting(opened.work, 'open');
    await vi.advanceTimersByTimeAsync(SAY_MS);
    opened.finish();
    await open;
    expect(notice()).toBeNull();
    const failing = held();
    const change = waiting(failing.work, 'change');
    await vi.advanceTimersByTimeAsync(SAY_MS);
    failing.fail();
    await expect(change).rejects.toThrow('no');
    expect(notice()).toBeNull();
  });

  it('says nothing while a file is still being chosen, or none is', async () => {
    let pick = () => {};
    const picked = new Promise<void>((resolve) => (pick = resolve));
    const chosen = held();
    const one = waiting(chosen.work, 'import', picked);
    await vi.advanceTimersByTimeAsync(LONG_MS * 2);
    expect(notice()).toBeNull();
    pick();
    await vi.advanceTimersByTimeAsync(SAY_MS);
    expect(notice()).toEqual({ tone: 'progress', text: 'Importing the file …' });
    chosen.finish();
    await one;
    expect(notice()).toBeNull();
    const cancelled = held();
    const two = waiting(cancelled.work, 'import', new Promise(() => {}));
    cancelled.finish();
    await two;
    await vi.advanceTimersByTimeAsync(LONG_MS);
    expect(notice()).toBeNull();
  });

  it('gives an unread failure back, and leaves a newer notice alone', async () => {
    const failure = { tone: 'danger', text: 'Failed' } as const;
    useStudio.setState({ notice: failure });
    const first = held();
    const one = waiting(first.work, 'change');
    await vi.advanceTimersByTimeAsync(LONG_MS);
    expect(notice()?.tone).toBe('progress');
    first.finish();
    await one;
    expect(notice()).toBe(failure);
    const second = held();
    const two = waiting(second.work, 'open');
    await vi.advanceTimersByTimeAsync(SAY_MS);
    const newer = { tone: 'info', text: 'Newer' } as const;
    useStudio.setState({ notice: newer });
    await vi.advanceTimersByTimeAsync(LONG_MS);
    second.finish();
    await two;
    expect(notice()).toBe(newer);
  });

  it('stays closed once closed, and goes back to what still runs', async () => {
    const [outer, inner] = [held(), held()];
    const one = waiting(outer.work, 'open');
    await vi.advanceTimersByTimeAsync(SAY_MS);
    const two = waiting(inner.work, 'dimensions');
    await vi.advanceTimersByTimeAsync(SAY_MS);
    inner.finish();
    await two;
    expect(notice()?.text).toContain('Opening the project');
    useStudio.setState({ notice: null });
    await vi.advanceTimersByTimeAsync(LONG_MS);
    expect(notice()).toBeNull();
    outer.finish();
    await one;
    expect(notice()).toBeNull();
  });
});
