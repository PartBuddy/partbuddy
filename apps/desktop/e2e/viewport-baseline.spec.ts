import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { launchApp, type LaunchedApp } from './launch';

// Baseline of the 3D view for the UI 2027 round (docs/ui-2027/viewport.md): per model the time from
// opening to the first drawn frame, frame pacing while orbiting (requestAnimationFrame, no GPU sync),
// GPU-synced render time, draw calls, triangles and memory. The adapter comes from PARTBUDDY_E2E_GPU
// (high, low, or software when unset). Models: templates by id, files by path (PARTBUDDY_BASELINE_FILES,
// "name=path;name=path"). Opt in with PARTBUDDY_VIEWPORT_BASELINE set to the output folder. The display quality is
// the default (auto) unless PARTBUDDY_BASELINE_QUALITY names a level, e.g. balanced to compare like with like.
const folder = process.env.PARTBUDDY_VIEWPORT_BASELINE;
test.skip(!folder, 'needs SolidCraft; set PARTBUDDY_VIEWPORT_BASELINE to a folder');

const TEMPLATES = ['wallHolder', 'sign', 'housing', 'hingedBox'];
const FILES = (process.env.PARTBUDDY_BASELINE_FILES ?? '')
  .split(';')
  .filter(Boolean)
  .map((entry) => entry.split('=') as [string, string]);

interface Probe {
  document: { querySelector(selector: string): { __r3f?: () => State } | null };
  performance: { now(): number; memory?: { usedJSHeapSize: number } };
  requestAnimationFrame(callback: (time: number) => void): number;
  __frames?: number[] | undefined;
  __gpu?: { frames: number; ms: number; calls: number; triangles: number };
  __restore?: () => void;
}
interface State {
  gl: {
    info: { render: { calls: number; triangles: number }; memory: { geometries: number; textures: number } };
    render: (scene: unknown, camera: unknown) => void;
    getContext(): { RGBA: number; UNSIGNED_BYTE: number; readPixels(...args: unknown[]): void; getExtension(name: string): unknown; getParameter(p: number): unknown };
  };
  scene: unknown;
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
  const gaps = times.slice(1).map((t, i) => t - (times[i] ?? t)).sort((a, b) => a - b);
  const pick = (q: number) => Math.round((gaps[Math.min(gaps.length - 1, Math.floor(q * gaps.length))] ?? 0) * 10) / 10;
  const span = (times.at(-1) ?? 0) - (times[0] ?? 0);
  return { fps: span ? Math.round(((times.length - 1) / span) * 10000) / 10 : 0, p50Ms: pick(0.5), p95Ms: pick(0.95), maxMs: pick(1), over33Ms: gaps.filter((g) => g > 33.4).length };
}

/** GPU-synced time of each main-scene render while orbiting, with draw calls and triangles. */
async function gpuTime(page: Page) {
  await page.evaluate(() => {
    const w = globalThis as unknown as Probe;
    const state = w.document.querySelector('[data-testid="viewport"] canvas')?.__r3f?.();
    if (!state) return;
    const { gl } = state;
    const tally = { frames: 0, ms: 0, calls: 0, triangles: 0 };
    const original = gl.render;
    w.__gpu = tally;
    w.__restore = () => {
      gl.render = original;
    };
    gl.render = (scene, camera) => {
      const started = w.performance.now();
      original.call(gl, scene, camera);
      if (scene !== state.scene) return;
      const context = gl.getContext();
      context.readPixels(0, 0, 1, 1, context.RGBA, context.UNSIGNED_BYTE, new Uint8Array(4));
      tally.ms += w.performance.now() - started;
      tally.frames += 1;
      tally.calls += gl.info.render.calls;
      tally.triangles += gl.info.render.triangles;
    };
  });
  await orbit(page, 60);
  const tally = await page.evaluate(() => {
    const w = globalThis as unknown as Probe;
    w.__restore?.();
    return w.__gpu ?? { frames: 0, ms: 0, calls: 0, triangles: 0 };
  });
  const per = (value: number) => (tally.frames ? Math.round((value / tally.frames) * 10) / 10 : 0);
  return { renderMs: per(tally.ms), calls: per(tally.calls), triangles: per(tally.triangles) };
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
  const tag = process.env.PARTBUDDY_BASELINE_QUALITY ? `${gpu}-${process.env.PARTBUDDY_BASELINE_QUALITY}` : gpu;
  const results: Record<string, unknown> = {};
  const models: { name: string; open: (page: Page, launched: LaunchedApp) => Promise<void> }[] = [
    ...TEMPLATES.map((id) => ({ name: id, open: (page: Page) => page.getByTestId('home-page').locator(`[data-template="${id}"]`).click() })),
    ...FILES.map(([name, path]) => ({
      name,
      open: async (page: Page, launched: LaunchedApp) => {
        await launched.app.evaluate(({ dialog }, file) => {
          dialog.showOpenDialog = (() => Promise.resolve({ canceled: false, filePaths: [file] }));
        }, path);
        await page.getByTestId('home-page').getByTestId('home-import').click();
      },
    })),
  ];
  for (const model of models) {
    // The long path: SolidCraft refuses short (8.3) names such as ADMINI~1 in TEMP.
    const work = realpathSync.native(mkdtempSync(join(tmpdir(), 'partbuddy-baseline-')));
    if (process.env.PARTBUDDY_BASELINE_QUALITY) {
      mkdirSync(join(work, 'profile'), { recursive: true });
      writeFileSync(join(work, 'profile', 'settings.json'), JSON.stringify({ viewportQuality: process.env.PARTBUDDY_BASELINE_QUALITY }));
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
      await page.waitForTimeout(2000);
      await page.getByTestId('viewer').screenshot({ path: join(folder ?? '', `${tag}-${model.name}.png`) });
      results[model.name] = { openMs, summary: summary.replace(/\s+/g, ' '), pacing: await pacing(page), gpu: await gpuTime(page), memory: await memory(launched, page) };
    } catch (error) {
      results[model.name] = { error: (error as Error).message.split('\n')[0] };
    } finally {
      await launched?.close();
      rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
    }
    writeFileSync(join(folder ?? '', `baseline-${tag}.json`), JSON.stringify(results, null, 2));
  }
});
