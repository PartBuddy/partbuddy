import { execFile, type ExecException } from 'node:child_process';

/**
 * Runs `solidcraft-cli` and ends all of it on `timeout` or `signal`: on Windows the program only starts `solidcraft.exe --cli`,
 * which does the work, and Node's own kill ends the starter alone, so a cancelled build ran on and wrote its file
 * (0.77.0, 2026-12-30). A run ended this way comes back with `killed`, as from `execFile`, even if the starter still
 * ended without a failure: its worker is ended first.
 * shortcut: elsewhere only the started process ends; end its group too if SolidCraft starts another there.
 */
export function execCli(
  program: string,
  args: readonly string[],
  { timeout, signal, ...options }: { env: NodeJS.ProcessEnv; timeout: number; maxBuffer: number; signal?: AbortSignal },
  done: (error: ExecException | null, stdout: string, stderr: string) => void,
): void {
  let stopped = false;
  // Argument array, no shell (architecture: security boundaries).
  const child = execFile(program, args, { ...options, encoding: 'utf8', windowsHide: true }, (error, stdout, stderr) => {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
    done(stopped ? Object.assign(error ?? new Error('solidcraft-cli was stopped'), { cmd: program, killed: true }) : error, stdout, stderr);
  });
  const stop = () => {
    stopped = true;
    if (process.platform !== 'win32' || child.pid === undefined) {
      child.kill();
      return;
    }
    execFile('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, (error) => {
      if (error) child.kill();
    });
  };
  const timer = setTimeout(stop, timeout);
  if (signal?.aborted) stop();
  else signal?.addEventListener('abort', stop, { once: true });
}
