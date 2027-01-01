import { appendFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';

export const appDir = resolve(__dirname, '..');

// The runner's service session has no mouse, so `@media (hover: hover)` is false there and nothing shown
// on hover ever appears (the eye of a body in the structure). Tests always run as on a PC with a mouse.
const HOVER = '--blink-settings=primaryHoverType=2,availableHoverTypes=2';
const SOFTWARE_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const GPU_ARGS: Record<string, string[]> = { high: ['--force_high_performance_gpu'], low: ['--force_low_power_gpu'] };

export interface LaunchedApp {
  app: ElectronApplication;
  page: Page;
  controlDir: string;
  close(): Promise<void>;
}

/**
 * Starts the built app with its own control and cache folders, English UI and software WebGL
 * (SwiftShader), so the test sees only the SolidCraft it starts itself.
 */
export async function launchApp(
  options: {
    env?: Record<string, string>;
    isolated?: boolean;
    /** Reuse this work folder (profile, cache) and keep it on close. */
    work?: string;
    /**
     * Playwright emulates `prefers-color-scheme: light` by default, which hides the app's own
     * colour theme (`nativeTheme.themeSource`). `null` turns the emulation off.
     */
    colorScheme?: 'light' | 'dark' | null;
    /** More Chromium switches, e.g. `--force-device-scale-factor=1.5` for Windows scaling. */
    args?: string[];
  } = {},
): Promise<LaunchedApp> {
  const isolated = options.isolated ?? true;
  const work = options.work ?? mkdtempSync(join(tmpdir(), 'partbuddy-e2e-'));
  const controlDir = join(work, 'control');
  const env: Record<string, string> = {
    ...(process.env as Record<string, string>),
    PARTBUDDY_CACHE_DIR: join(work, 'cache'),
    // The log goes to the test's folder, never into a real profile.
    PARTBUDDY_LOG_FILE: join(work, 'partbuddy.log'),
    // Projects (B2) always go to the test's own folder, never into the user's documents.
    PARTBUDDY_PROJECTS_DIR: join(work, 'projects'),
    // Most tests start in the work area with the last project; the start page tests turn it on (B3).
    PARTBUDDY_START_PAGE: '0',
    // The first-start setup (B9) only where a test asks for it.
    PARTBUDDY_FIRST_START: '0',
    // Beside all displays, without focus or taskbar button: tests never disturb the developer.
    // PARTBUDDY_WINDOW_DISPLAY=leftmost shows the window on purpose.
    PARTBUDDY_WINDOW_DISPLAY: process.env.PARTBUDDY_WINDOW_DISPLAY === 'leftmost' ? 'leftmost' : 'offscreen',
    // A fake OpenCode always: the app reads every route's models at its start, and a real OpenCode would start with it.
    PARTBUDDY_OPENCODE_COMMAND: JSON.stringify([process.execPath, join(appDir, 'test', 'fakeOpenCode.mjs')]),
    ...(isolated
      ? {
          SOLIDCRAFT_CONTROL_DIR: controlDir,
          PARTBUDDY_SOLIDCRAFT_AUTOSTART: '0',
          // An existing file stands in for the SolidCraft executable; it is never started.
          PARTBUDDY_SOLIDCRAFT_EXE: process.execPath,
          // A fake Claude Code instead of the user's own program and subscription.
          // Own credential-store service: the user's ChatGPT sign-in stays invisible to tests.
          PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
          PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(appDir, 'test', 'fakeClaude.mjs')]),
        }
      : {}),
    ...options.env,
  };
  // The test doubles of Claude Code build in an empty design at once; a real assistant keeps "a plan with Go before a new part" (questions.ts).
  if (env.PARTBUDDY_CLAUDE_COMMAND && env.PARTBUDDY_PLAN_FIRST === undefined) env.PARTBUDDY_PLAN_FIRST = '0';
  // Nor do they review before "done" (review.ts), unless a test turns it on.
  if (env.PARTBUDDY_CLAUDE_COMMAND && env.PARTBUDDY_FINAL_REVIEW === undefined) env.PARTBUDDY_FINAL_REVIEW = '0';
  const app = await electron.launch({
    // Software rendering keeps the pictures of tests alike on every machine, but a window drawn with it shows black on
    // the screen (seen 2026-11-15 over Remote Desktop): a window shown on purpose (leftmost) renders with the GPU.
    // PARTBUDDY_E2E_GPU=high|low draws off screen with the real graphics adapter, for viewport measures.
    args: [appDir, '--lang=en-US', ...(env.PARTBUDDY_WINDOW_DISPLAY === 'leftmost' ? [] : GPU_ARGS[env.PARTBUDDY_E2E_GPU ?? ''] ?? SOFTWARE_ARGS), `--user-data-dir=${join(work, 'profile')}`, HOVER, ...(options.args ?? [])],
    cwd: appDir,
    env,
    colorScheme: options.colorScheme === undefined ? 'light' : options.colorScheme,
  });
  const page = await app.firstWindow();
  // The runner's desktop is 1024 × 768 and Windows shrinks the window to it: PARTBUDDY_E2E_WINDOW=1024x768 shows a test as it runs there.
  const size = process.env.PARTBUDDY_E2E_WINDOW?.split('x').map(Number);
  if (size?.length === 2) {
    const [width = 0, height = 0] = size;
    const resize = (to: [number, number]) => app.evaluate(({ BrowserWindow }, [w, h]) => {
      const [window] = BrowserWindow.getAllWindows();
      // Its least width is 1024 with the frame, more than the runner's desktop leaves the page.
      window?.setMinimumSize(0, 0);
      window?.setSize(w, h);
    }, to);
    const inner = () => page.evaluate(() => [(globalThis as unknown as { innerWidth: number }).innerWidth, (globalThis as unknown as { innerHeight: number }).innerHeight] as [number, number]);
    // The page came out 16 px wider than asked (1040 for 1024, 31 December 2026), enough to turn a click that misses on the runner into a hit.
    await resize([width, height]);
    await page.waitForTimeout(300);
    const [w, h] = await inner();
    await resize([2 * width - w, 2 * height - h]);
    await expect.poll(inner).toEqual([width, height]);
  }
  return {
    app,
    page,
    controlDir,
    async close() {
      await app.close();
      // The app's log goes to the test's results: a red run on the runner shows what the app did.
      try {
        appendFileSync(test.info().outputPath('partbuddy.log'), readFileSync(join(work, 'partbuddy.log')));
      } catch {
        // No log written, or called outside a test.
      }
      if (!options.work) rmSync(work, { recursive: true, force: true });
    },
  };
}

/**
 * Has the app look for SolidCraft now, as "Look again" does. Through the bridge, not the button:
 * the app often finds a just-started SolidCraft on its own first, the button is then gone, and a
 * click waited 30 s for it (flaky under load, 06.11.2026).
 */
export async function lookAgain(page: Page): Promise<void> {
  await page.evaluate(() => (globalThis as unknown as { partbuddy: { solidcraft: { retry(): Promise<unknown> } } }).partbuddy.solidcraft.retry());
}

/**
 * From now on the window is told `patch` with every connection status, the app's own ones included. A status sent once
 * is replaced by the next real one a moment later, and then a button greys out again between two steps of a test.
 */
export async function holdStatus({ app, page }: LaunchedApp, patch: { state?: string; engine?: string }): Promise<void> {
  const status = await page.evaluate(() => (globalThis as unknown as { partbuddy: { solidcraft: { status: () => Promise<object> } } }).partbuddy.solidcraft.status());
  await app.evaluate(
    ({ BrowserWindow }, [now, held]) => {
      const contents = BrowserWindow.getAllWindows()[0]?.webContents;
      if (!contents) throw new Error('no window');
      const send = contents.send.bind(contents);
      contents.send = (channel: string, ...args: unknown[]) => {
        if (channel === 'solidcraft:status-changed') send(channel, { ...(args[0] as object), ...held });
        else send(channel, ...args);
      };
      contents.send('solidcraft:status-changed', now);
    },
    [status, patch] as const,
  );
}

/**
 * Opens a tab of the project panel (UI 2027, A10). A window under 1280 px keeps one panel open, the assistant at
 * first (a runner's window may be that narrow): the project's rail opens it there.
 */
export async function projectTab(page: Page, tab: 'structure' | 'timeline' | 'parameters' | 'notes'): Promise<void> {
  // Tried again: a window resized right after the start folds the panel a moment later. One try gets 10 s: after the
  // start the renderer is held for seconds (WebGL contexts of view, graphics check and start page picture, made at once
  // with SwiftShader); a busy runner took over 2 s just to find the tab and stayed so for 16 s (run 47934600734).
  await expect(async () => {
    // A picked face has its tools in the panel's place.
    const close = page.getByTestId('face-tools-close');
    if (await close.isVisible()) await close.click();
    const expand = page.getByTestId('project-expand');
    if (await expand.isVisible()) await expand.click();
    await page.getByTestId(`project-tab-${tab}`).click({ timeout: 10_000 });
  }).toPass({ timeout: 30_000 });
}

/** The assistant's panel, unfolded when the window kept only the project open. */
export async function showAssistant(page: Page): Promise<void> {
  const expand = page.getByTestId('assistant-expand');
  if (await expand.isVisible()) await expand.click();
}
