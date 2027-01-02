import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { execCli } from '../src/main/solidcraft/execCli';

const folders: string[] = [];
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
});

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
const run = (args: string[], options: { timeout?: number; signal?: AbortSignal } = {}) =>
  new Promise<{ error: { killed?: boolean | undefined } | null; stdout: string }>((done) => {
    execCli(process.execPath, args, { env: process.env, timeout: 30_000, maxBuffer: 1024 * 1024, ...options }, (error, stdout) => {
      done({ error, stdout });
    });
  });

describe('a run of solidcraft-cli', () => {
  it('gives what the program printed, and its failure', async () => {
    expect(await run(['-e', 'console.log("ok")'])).toEqual({ error: null, stdout: 'ok\n' });
    expect((await run(['-e', 'process.exit(3)'])).error).toMatchObject({ code: 3, killed: false });
  });

  // taskkill ends the worker first, and the starter may end by itself, without a failure, before its turn comes: as this
  // program, which is through before taskkill has started.
  it('does not pass for done when it was cancelled and its starter still ended well', async () => {
    const cancel = new AbortController();
    const ended = run(['-e', ''], { signal: cancel.signal });
    cancel.abort();
    expect((await ended).error?.killed).toBe(true);
  });

  // solidcraft-cli.exe starts solidcraft.exe, which does the work and used to run on.
  it.runIf(process.platform === 'win32')('ends the program its starter started as well, when cancelled and when it takes too long', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'partbuddy-cli-'));
    folders.push(folder);
    for (const way of ['signal', 'timeout']) {
      const note = join(folder, way);
      const starter = `const c=require('child_process').spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'inherit'});require('fs').writeFileSync(${JSON.stringify(note)},String(c.pid))`;
      const cancel = new AbortController();
      const ended = run(['-e', starter], way === 'signal' ? { signal: cancel.signal } : { timeout: 2000 });
      await vi.waitFor(() => expect(existsSync(note) && readFileSync(note, 'utf8')).toMatch(/^\d+$/), { timeout: 5000 });
      const worker = Number(readFileSync(note, 'utf8'));
      expect(alive(worker)).toBe(true);
      cancel.abort();
      expect((await ended).error?.killed).toBe(true);
      await vi.waitFor(() => expect(alive(worker)).toBe(false), { timeout: 5000 });
    }
  });
});
