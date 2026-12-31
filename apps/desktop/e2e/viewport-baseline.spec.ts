import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { launchApp, type LaunchedApp } from './launch';

// Baseline of the 3D view for the UI 2027 round (docs/ui-2027/viewport.md): per model the time from
// opening to the first drawn frame, frame pacing while orbiting (requestAnimationFrame, no GPU sync),
// GPU-synced frame time (every pass of a frame: scene, post-processing, triad) while orbiting, for the
// frame at rest after a short turn and while hovering, draw calls, triangles and memory. The adapter comes from PARTBUDDY_E2E_GPU
// (high, low, or software when unset). Models: templates by id, files by path (PARTBUDDY_BASELINE_FILES,
// "name=path;name=path"). Opt in with PARTBUDDY_VIEWPORT_BASELINE set to the output folder. The display quality is
// the default (auto) unless PARTBUDDY_BASELINE_QUALITY names a level, e.g. balanced to compare like with like.
// PARTBUDDY_BASELINE_DISPLAY names a display mode (e.g. xray) to measure instead of shaded with edges.
// PARTBUDDY_BASELINE_SECTION=1 measures with the section open (across Z through the middle, UI 2027 B10).
// PARTBUDDY_BASELINE_SELECT=1 measures with what lies in the middle of the view selected (its outline, UI 2027 B3).
const folder = process.env.PARTBUDDY_VIEWPORT_BASELINE;
test.skip(!folder, 'needs SolidCraft; set PARTBUDDY_VIEWPORT_BASELINE to a folder');

// PARTBUDDY_BASELINE_TEMPLATES ("wallHolder,housing", or empty for none) narrows the templates for a quick probe.
const TEMPLATES = process.env.PARTBUDDY_BASELINE_TEMPLATES === undefined ? ['wallHolder', 'sign', 'housing', 'hingedBox'] : process.env.PARTBUDDY_BASELINE_TEMPLATES.split(',').filter(Boolean);
const FILES = (process.env.PARTBUDDY_BASELINE_FILES ?? '')
  .split(';')
  .filter(Boolean)
  .map((entry) => entry.split('=') as [string, string]);

interface Probe {
  document: { querySelector(selector: string): { __r3f?: () => State } | null };
  performance: { now(): number; memory?: { usedJSHeapSize: number } };
  requestAnimationFrame(callback: (time: number) => void): number;
  __frames?: number[] | undefined;
  __gpu?: { ms: number[]; programs: number[]; calls: number; triangles: number };
  __restore?: () => void;
  __work?: { frames: Map<number, number>; other: number[]; restore: () => void };
}
type Callback = { current: () => void };
interface State {
  get: () => State;
  internal: { subscribe(ref: Callback, priority: number, store: { getState: () => State }): () => void };
  gl: {
    info: { autoReset: boolean; reset(): void; render: { calls: number; triangles: number; frame: number }; memory: { geometries: number; textures: number }; programs: unknown[] | null };
    setRenderTarget(target: null): void;
    getContext(): { RGBA: number; UNSIGNED_BYTE: number; readPixels(...args: unknown[]): void; getExtension(name: string): unknown; getParameter(p: number): unknown };
  };
  scene: unknown;
  invalidate(): void;
}

async function orbit(page: Page, steps: number): Promise<void> {
  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('viewport not visible');
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.down();
  for (let i = 0; i < steps; i += 1) {
    await page.mouse.move(box.x + box.width * (0.5 + 0.2 * Math.sin(i / 8)), box.y + box.height * (0.5 + 0.1 * Math.cos(i / 8)));
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
}

/** Frame intervals from requestAnimationFrame while orbiting: what the user feels. */
async function pacing(page: Page) {
  const programs = () => page.evaluate(() => (globalThis as unknown as Probe).document.querySelector('[data-testid="viewport"] canvas')?.__r3f?.().gl.info.programs?.length ?? 0);
  const before = await programs();
  await page.evaluate(() => {
    const w = globalThis as unknown as Probe;
    const frames: number[] = [];
    w.__frames = frames;
    const tick = (time: number) => {
      frames.push(time);
      if (frames.length < 2000 && w.__frames === frames) w.requestAnimationFrame(tick);
    };
    w.requestAnimationFrame(tick);
  });
  await orbit(page, 150);
  const times = await page.evaluate(() => {
    const w = globalThis as unknown as Probe;
    const frames = w.__frames ?? [];
    w.__frames = undefined;
    return frames;
  });
  const order = times.slice(1).map((t, i) => t - (times[i] ?? t));
  const gaps = [...order].sort((a, b) => a - b);
  const pick = (q: number) => Math.round((gaps[Math.min(gaps.length - 1, Math.floor(q * gaps.length))] ?? 0) * 10) / 10;
  const span = (times.at(-1) ?? 0) - (times[0] ?? 0);
  // Where the slowest gap lies (frame index) and how many shader programs the turn compiled: a compile shows as one long gap.
  const slowAt = order.indexOf(Math.max(...order));
  const compiled = (await programs()) - before;
  return { fps: span ? Math.round(((times.length - 1) / span) * 10000) / 10 : 0, p50Ms: pick(0.5), p95Ms: pick(0.95), maxMs: pick(1), over33Ms: gaps.filter((g) => g > 33.4).length, slowAt, compiled };
}

/**
 * Times every frame of the view from the first to the last callback of the render loop, with a GPU
 * sync (1-pixel readPixels) at its end, so post-processing passes count as well; draw calls and
 * triangles are summed over all renders of the frame.
 */
async function startFrameTimes(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = globalThis as unknown as Probe;
    const state = w.document.querySelector('[data-testid="viewport"] canvas')?.__r3f?.();
    if (!state) return;
    const { gl, internal } = state;
    // Programs compiled so far after each frame: a rise marks a frame that waited for a shader compile.
    const tally = { ms: [] as number[], programs: [] as number[], calls: 0, triangles: 0 };
    let started = 0;
    gl.info.autoReset = false;
    const store = { getState: state.get };
    const first: Callback = {
      current: () => {
        gl.info.reset();
        started = w.performance.now();
      },
    };
    const last: Callback = {
      current: () => {
        gl.setRenderTarget(null);
        const context = gl.getContext();
        context.readPixels(0, 0, 1, 1, context.RGBA, context.UNSIGNED_BYTE, new Uint8Array(4));
        tally.ms.push(w.performance.now() - started);
        tally.programs.push(gl.info.programs?.length ?? 0);
        tally.calls += gl.info.render.calls;
        tally.triangles += gl.info.render.triangles;
      },
    };
    const off = [internal.subscribe(first, -1e9, store), internal.subscribe(last, 1e9, store)];
    w.__gpu = tally;
    w.__restore = () => {
      for (const stop of off) stop();
      gl.info.autoReset = true;
    };
  });
}

/** What the frame probe counted since the last call; `stop` removes the probe. */
async function takeFrameTimes(page: Page, stop: boolean) {
  return page.evaluate((stopping) => {
    const w = globalThis as unknown as Probe;
    const tally = w.__gpu ?? { ms: [], programs: [], calls: 0, triangles: 0 };
    const taken = { ms: tally.ms.splice(0), programs: tally.programs.splice(0), calls: tally.calls, triangles: tally.triangles };
    tally.calls = 0;
    tally.triangles = 0;
    if (stopping) w.__restore?.();
    return taken;
  }, stop);
}

const round = (value: number) => Math.round(value * 10) / 10;
const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? round(sorted[Math.floor(sorted.length / 2)] ?? 0) : 0;
};

/** GPU-synced frame time while orbiting, with draw calls and triangles per frame. */
async function gpuTime(page: Page) {
  await startFrameTimes(page);
  await orbit(page, 60);
  const tally = await takeFrameTimes(page, true);
  const frames = tally.ms.length;
  const per = (value: number) => (frames ? round(value / frames) : 0);
  return { renderMs: per(tally.ms.reduce((a, b) => a + b, 0)), calls: per(tally.calls), triangles: per(tally.triangles) };
}

/**
 * The frame at rest: five short turns, after each the last frame drawn once the view settled (with
 * ambient occlusion where the profile has it); then the frames while the pointer moves over the part
 * (hover changes colours and outlines only).
 */
async function restAndHover(page: Page) {
  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('viewport not visible');
  const cx = box.x + box.width * 0.5;
  const cy = box.y + box.height * 0.5;
  await startFrameTimes(page);
  const rest: number[] = [];
  // Per turn: frames drawn until rest, and programs compiled during them.
  const turns: { frames: number; compiled: number; slowest: number; slowAt: number }[] = [];
  for (let i = 0; i < 5; i += 1) {
    await takeFrameTimes(page, false);
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    for (let step = 1; step <= 3; step += 1) {
      await page.mouse.move(cx + step * 6 * (i % 2 ? -1 : 1), cy);
      await page.waitForTimeout(16);
    }
    await page.mouse.up();
    await page.waitForTimeout(1500);
    const { ms, programs } = await takeFrameTimes(page, false);
    if (ms.length > 0) rest.push(ms.at(-1) ?? 0);
    turns.push({ frames: ms.length, compiled: (programs.at(-1) ?? 0) - (programs[0] ?? 0), slowest: round(Math.max(0, ...ms)), slowAt: ms.indexOf(Math.max(...ms)) });
  }
  // A frame that changes nothing, once after the view idled 1.5 s and once right after: tells the cost of waking an idle GPU from the cost of the picture.
  const wake: number[] = [];
  for (let i = 0; i < 2; i += 1) {
    await takeFrameTimes(page, false);
    await page.evaluate(
      () =>
        new Promise((done) => {
          const w = globalThis as unknown as Probe;
          w.document.querySelector('[data-testid="viewport"] canvas')?.__r3f?.().invalidate();
          w.requestAnimationFrame(() => w.requestAnimationFrame(done));
        }),
    );
    wake.push(round((await takeFrameTimes(page, false)).ms[0] ?? 0));
  }
  await takeFrameTimes(page, false);
  // Main-thread work per frame while hovering: every requestAnimationFrame callback (picking, colour fades, the
  // render loop with its GPU sync) timed and summed per frame; callbacks that draw nothing (picking, colour fades)
  // also on their own (UI 2027 B4).
  await page.evaluate(() => {
    const w = globalThis as unknown as Probe;
    const info = w.document.querySelector('[data-testid="viewport"] canvas')?.__r3f?.().gl.info.render;
    const frames = new Map<number, number>();
    const other: number[] = [];
    const original = w.requestAnimationFrame.bind(w);
    w.requestAnimationFrame = (callback) =>
      original((time) => {
        const drawn = info?.frame;
        const started = w.performance.now();
        try {
          callback(time);
        } finally {
          const ms = w.performance.now() - started;
          frames.set(time, (frames.get(time) ?? 0) + ms);
          if (info?.frame === drawn) other.push(ms);
        }
      });
    w.__work = {
      frames,
      other,
      restore: () => {
        w.requestAnimationFrame = original;
      },
    };
  });
  for (let i = 0; i < 24; i += 1) {
    await page.mouse.move(cx + box.width * 0.12 * Math.sin(i / 3), cy + box.height * 0.08 * Math.cos(i / 4));
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(400);
  const hover = await takeFrameTimes(page, true);
  const work = await page.evaluate(() => {
    const w = globalThis as unknown as Probe;
    w.__work?.restore();
    return { frames: [...(w.__work?.frames.values() ?? [])], other: w.__work?.other ?? [] };
  });
  return {
    restMs: median(rest),
    restSamples: rest.map(round),
    turns,
    wake,
    hoverMs: median(hover.ms),
    hoverFrames: hover.ms.length,
    // Per mouse move: all main-thread frame work while hovering, divided by the 24 moves; and the median frame.
    hoverWorkPerMoveMs: round(work.frames.reduce((a, b) => a + b, 0) / 24),
    hoverWorkMs: median(work.frames),
    hoverWorkFrames: work.frames.length,
    // Per mouse move: the work outside drawing (picking, colour fades), with the slowest such callback.
    hoverPickPerMoveMs: round(work.other.reduce((a, b) => a + b, 0) / 24),
    hoverPickMaxMs: round(Math.max(0, ...work.other)),
  };
}

async function memory(launched: LaunchedApp, page: Page) {
  const inPage = await page.evaluate(() => {
    const w = globalThis as unknown as Probe;
    const state = w.document.querySelector('[data-testid="viewport"] canvas')?.__r3f?.();
    const context = state?.gl.getContext();
    const debug = context?.getExtension('WEBGL_debug_renderer_info') as { UNMASKED_RENDERER_WEBGL: number } | null;
    return {
      adapter: debug && context ? String(context.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : null,
      geometries: state?.gl.info.memory.geometries ?? 0,
      textures: state?.gl.info.memory.textures ?? 0,
      jsHeapMb: Math.round((w.performance.memory?.usedJSHeapSize ?? 0) / 1e5) / 10,
    };
  });
  const processes = await launched.app.evaluate(({ app }) => app.getAppMetrics().map((m) => ({ type: m.type, mb: Math.round(m.memory.workingSetSize / 1024) })));
  return { ...inPage, gpuProcessMb: processes.filter((p) => p.type === 'GPU').reduce((s, p) => s + p.mb, 0), rendererMb: processes.filter((p) => p.type === 'Tab').reduce((s, p) => s + p.mb, 0) };
}

test('viewport baseline', async () => {
  test.setTimeout(1_800_000);
  mkdirSync(folder ?? '', { recursive: true });
  const gpu = process.env.PARTBUDDY_E2E_GPU ?? 'software';
  const tag = [gpu, process.env.PARTBUDDY_BASELINE_QUALITY, process.env.PARTBUDDY_BASELINE_DISPLAY, process.env.PARTBUDDY_BASELINE_SECTION ? 'section' : '', process.env.PARTBUDDY_BASELINE_SELECT ? 'select' : ''].filter(Boolean).join('-');
  const results: Record<string, unknown> = {};
  const models: { name: string; open: (page: Page, launched: LaunchedApp) => Promise<void> }[] = [
    ...TEMPLATES.map((id) => ({ name: id, open: (page: Page) => page.getByTestId('home-page').locator(`[data-template="${id}"]`).click() })),
    ...FILES.map(([name, path]) => ({
      name,
      open: async (page: Page, launched: LaunchedApp) => {
        await launched.app.evaluate(({ dialog }, file) => {
          dialog.showOpenDialog = (() => Promise.resolve({ canceled: false, filePaths: [file] }));
          // From 5 MB on the app asks whether an STL is a part or a scan: a part, or the run waits for an answer that never comes.
          dialog.showMessageBox = (() => Promise.resolve({ response: 0, checkboxChecked: false }));
        }, path);
        await page.getByTestId('home-page').getByTestId('home-import').click();
      },
    })),
  ];
  for (const model of models) {
    // The long path: SolidCraft refuses short (8.3) names such as ADMINI~1 in TEMP.
    const work = realpathSync.native(mkdtempSync(join(tmpdir(), 'partbuddy-baseline-')));
    if (process.env.PARTBUDDY_BASELINE_QUALITY || process.env.PARTBUDDY_BASELINE_DISPLAY) {
      mkdirSync(join(work, 'profile'), { recursive: true });
      writeFileSync(join(work, 'profile', 'settings.json'), JSON.stringify({ viewportQuality: process.env.PARTBUDDY_BASELINE_QUALITY, displayMode: process.env.PARTBUDDY_BASELINE_DISPLAY }));
    }
    let launched: LaunchedApp | null = null;
    try {
      launched = await launchApp({
        isolated: false,
        work,
        env: {
          SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
          PARTBUDDY_SOLIDCRAFT_PORT: '7971',
          PARTBUDDY_PROJECTS_DIR: join(work, 'projects'),
          PARTBUDDY_START_PAGE: '1',
          PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
          PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
        },
      });
      const { app, page } = launched;
      // Only the size: the app keeps a test window beside all displays when it grows (main/index.ts).
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1920, 1032));
      await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 60_000 });
      const started = Date.now();
      await model.open(page, launched);
      await page.locator('[data-testid="mesh-summary"][data-revision]').waitFor({ timeout: 300_000 });
      // The first frame with the model: two animation frames after the summary shows.
      await page.evaluate(() => {
        const w = globalThis as unknown as Probe;
        return new Promise((done) => w.requestAnimationFrame(() => w.requestAnimationFrame(done)));
      });
      const openMs = Date.now() - started;
      const summary = await page.getByTestId('mesh-summary').innerText();
      if (process.env.PARTBUDDY_BASELINE_SECTION) await page.getByTestId('section').click();
      if (process.env.PARTBUDDY_BASELINE_SELECT) {
        const box = await page.getByTestId('viewport').boundingBox();
        if (box) await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
      }
      await page.waitForTimeout(2000);
      await page.getByTestId('viewer').screenshot({ path: join(folder ?? '', `${tag}-${model.name}.png`) });
      await page.emulateMedia({ colorScheme: 'dark' });
      await page.waitForTimeout(1500);
      await page.getByTestId('viewer').screenshot({ path: join(folder ?? '', `${tag}-${model.name}-dark.png`) });
      await page.emulateMedia({ colorScheme: 'light' });
      await page.waitForTimeout(1000);
      results[model.name] = { openMs, summary: summary.replace(/\s+/g, ' '), pacing: await pacing(page), gpu: await gpuTime(page), still: await restAndHover(page), memory: await memory(launched, page) };
    } catch (error) {
      results[model.name] = { error: (error as Error).message.split('\n')[0] };
    } finally {
      await launched?.close();
      rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
    }
    writeFileSync(join(folder ?? '', `baseline-${tag}.json`), JSON.stringify(results, null, 2));
  }
});
