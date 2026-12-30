import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';

/**
 * Viewport 2027 prototype: timings and photos with the real GPU (docs/ui-2027/prototyp-viewport.md).
 * Opt-in: PB_VIEWPORT_MESSUNG=<folder>; PB_GPU=high|low|software picks the adapter (playwright.config).
 */
const folder = process.env.PB_VIEWPORT_MESSUNG;
const gpu = process.env.PB_GPU ?? 'high';
const models = ['klein', 'baugruppe', 'gross100k', 'gross500k'] as const;
const looks = ['neu', 'flach'] as const;

test.skip(!folder, 'PB_VIEWPORT_MESSUNG=<Ordner> setzen');

async function open(page: Page, query: string): Promise<number> {
  await page.goto(`/viewport.html?${query}`);
  await page.waitForFunction(() => window.__vp?.ready === true || Boolean(window.__vp?.error), null, { timeout: 300_000 });
  expect(await page.evaluate(() => window.__vp?.error)).toBe('');
  const start = Date.now();
  // Soft shadow summed and motion over: the view is at rest.
  await page.waitForFunction(() => window.__vp?.shadowDone === true && !window.__vp.moving, null, { timeout: 600_000 });
  return Date.now() - start;
}

function percentile(sorted: number[], p: number): number {
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))] ?? 0;
}

const round = (value: number) => Math.round(value * 100) / 100;

/** Orbits with the left mouse button for `ms` and returns the frame timestamps the page drew. */
async function orbit(page: Page, ms: number): Promise<number[]> {
  const cx = 960;
  const cy = 516;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.evaluate(() => {
    const probe = window.__vp;
    if (!probe) return;
    probe.frames = [];
    probe.minDpr = Number.POSITIVE_INFINITY;
    probe.recording = true;
  });
  const start = Date.now();
  while (Date.now() - start < ms) {
    const t = (Date.now() - start) / 1000;
    await page.mouse.move(cx + Math.sin(t * Math.PI * 1.4) * 320, cy + Math.sin(t * Math.PI * 0.6) * 60);
  }
  await page.mouse.up();
  return page.evaluate(() => {
    const probe = window.__vp;
    if (!probe) return [];
    probe.recording = false;
    return probe.frames;
  });
}

test('messung', async ({ page, consoleErrors }) => {
  test.setTimeout(3_600_000);
  if (!folder) return;
  const out = resolve(folder);
  mkdirSync(out, { recursive: true });
  // Warm-up load: the first page of a run pays for disk cache and the shader cache alone.
  await open(page, 'model=klein&look=neu');

  const runs = [];
  for (const model of models) {
    for (const look of looks) {
      const settleMs = await open(page, `model=${model}&look=${look}`);
      const probe = await page.evaluate(() => {
        const p = window.__vp;
        return p ? { firstFrameMs: p.firstFrameMs, renderer: p.renderer, vendor: p.vendor, dpr: p.dpr } : null;
      });
      // GPU-bound time per still frame: render, then wait for the GPU with a 1-pixel readPixels.
      const renders = await page.evaluate(() => window.__vp?.timeRenders(35) ?? []);
      const still = renders.slice(5).sort((a, b) => a - b);
      const counts = await page.evaluate(() => ({ calls: window.__vp?.calls ?? 0, triangles: window.__vp?.triangles ?? 0, heapMb: window.__vp?.heapMb() ?? 0 }));

      const frames = await orbit(page, 2500);
      const motion = await page.evaluate(() => ({ rests: window.__vp?.rests ?? 0, minDpr: window.__vp?.minDpr ?? 0, calls: window.__vp?.calls ?? 0, triangles: window.__vp?.triangles ?? 0 }));
      const inOrder = frames.slice(1).map((t, i) => t - (frames[i] ?? t));
      const gaps = [...inOrder].sort((a, b) => a - b);
      const span = (frames.at(-1) ?? 0) - (frames[0] ?? 0);
      runs.push({
        model,
        look,
        firstFrameMs: round(probe?.firstFrameMs ?? 0),
        settleMs,
        renderer: probe?.renderer,
        restDpr: probe?.dpr,
        gpuMsP50: round(percentile(still, 0.5)),
        gpuMsMean: round(still.reduce((a, b) => a + b, 0) / Math.max(1, still.length)),
        drawCalls: counts.calls,
        triangles: counts.triangles,
        heapMb: round(counts.heapMb),
        orbit: {
          frames: frames.length,
          fps: round(span > 0 ? ((frames.length - 1) * 1000) / span : 0),
          p50: round(percentile(gaps, 0.5)),
          p95: round(percentile(gaps, 0.95)),
          max: round(gaps.at(-1) ?? 0),
          over33: gaps.filter((g) => g > 33).length,
          // Frame number and length of every gap over 33 ms, to tell a start hitch from steady load.
          hitches: inOrder.flatMap((g, i) => (g > 33 ? [`${i}:${Math.round(g)}`] : [])),
          minDpr: motion.minDpr,
          rests: motion.rests,
          drawCalls: motion.calls,
          triangles: motion.triangles,
        },
      });
      console.log(JSON.stringify(runs.at(-1)));
    }
  }
  writeFileSync(join(out, `messung-${gpu}.json`), `${JSON.stringify({ gpu, date: new Date().toISOString(), runs }, null, 2)}\n`);
  expect(consoleErrors).toEqual([]);
});

test('fotos', async ({ page, consoleErrors }) => {
  test.setTimeout(1_800_000);
  test.skip(gpu !== 'high' && !process.env.PB_FOTOS, 'Fotos nur im Lauf mit PB_GPU=high (oder PB_FOTOS=1)');
  if (!folder) return;
  const out = join(resolve(folder), `fotos-${gpu}`);
  mkdirSync(out, { recursive: true });
  const shots: [string, string][] = [];
  for (const model of models) {
    for (const theme of ['hell', 'dunkel']) shots.push([`${model}-${theme}`, `model=${model}&theme=${theme}`]);
    shots.push([`${model}-flach`, `model=${model}&look=flach`]);
  }
  for (const model of ['klein', 'baugruppe']) {
    for (const mode of [1, 2, 3, 4, 5]) shots.push([`${model}-modus${mode}`, `model=${model}&mode=${mode}`]);
    for (const theme of ['hell', 'dunkel']) shots.push([`${model}-auswahl-${theme}`, `model=${model}&select=1&theme=${theme}`]);
  }
  for (const [name, query] of shots) {
    await open(page, query);
    await page.screenshot({ path: join(out, `${name}.png`) });
  }
  expect(consoleErrors).toEqual([]);
});
