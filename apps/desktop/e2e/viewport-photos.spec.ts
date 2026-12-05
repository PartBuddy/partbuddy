import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { launchApp, type LaunchedApp } from './launch';

// Pictures of the 3D view for judging its look (UI 2027 B2/B3/B5, docs/ui-2027/viewport.md): per model light and
// dark, the middle of the view hovered, then selected, and the same selection seen from behind. Each picture waits until the view stopped
// drawing (ambient occlusion summed), so none is taken half way. Same switches as viewport-baseline.spec.ts:
// PARTBUDDY_E2E_GPU, PARTBUDDY_BASELINE_QUALITY, PARTBUDDY_BASELINE_TEMPLATES, PARTBUDDY_BASELINE_FILES; opt in with
// PARTBUDDY_VIEWPORT_PHOTOS set to the output folder.
const folder = process.env.PARTBUDDY_VIEWPORT_PHOTOS;
test.skip(!folder, 'needs SolidCraft; set PARTBUDDY_VIEWPORT_PHOTOS to a folder');

const TEMPLATES = (process.env.PARTBUDDY_BASELINE_TEMPLATES ?? 'wallHolder,housing,hingedBox').split(',').filter(Boolean);
const FILES = (process.env.PARTBUDDY_BASELINE_FILES ?? '')
  .split(';')
  .filter(Boolean)
  .map((entry) => entry.split('=') as [string, string]);

interface Probe {
  document: { querySelector(selector: string): { __r3f?: () => { gl: { info: { render: { frame: number } } } } } | null };
}

/** Waits until the view drew no frame for `quietMs` (at most 15 s). */
async function settled(page: Page, quietMs = 700): Promise<void> {
  const frame = () =>
    page.evaluate(() => (globalThis as unknown as Probe).document.querySelector('[data-testid="viewport"] canvas')?.__r3f?.().gl.info.render.frame ?? -1);
  const until = Date.now() + 15_000;
  let last = await frame();
  let since = Date.now();
  while (Date.now() < until) {
    await page.waitForTimeout(100);
    const now = await frame();
    if (now !== last) {
      last = now;
      since = Date.now();
    } else if (Date.now() - since >= quietMs) return;
  }
}

async function shoot(page: Page, name: string): Promise<void> {
  for (const [scheme, suffix] of [['light', 'hell'], ['dark', 'dunkel']] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.waitForTimeout(300);
    await settled(page);
    await page.getByTestId('viewer').screenshot({ path: join(folder ?? '', `${name}-${suffix}.png`) });
  }
  await page.emulateMedia({ colorScheme: 'light' });
}

test('viewport photos', async () => {
  test.setTimeout(1_800_000);
  mkdirSync(folder ?? '', { recursive: true });
  const gpu = process.env.PARTBUDDY_E2E_GPU ?? 'software';
  const tag = `${process.env.PARTBUDDY_BASELINE_QUALITY ?? 'auto'}-${gpu}`;
  const models: { name: string; open: (page: Page, launched: LaunchedApp) => Promise<void> }[] = [
    ...TEMPLATES.map((id) => ({ name: id, open: (page: Page) => page.getByTestId('home-page').locator(`[data-template="${id}"]`).click() })),
    ...FILES.map(([name, path]) => ({
      name,
      open: async (page: Page, launched: LaunchedApp) => {
        await launched.app.evaluate(({ dialog }, file) => {
          dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [file] });
        }, path);
        await page.getByTestId('home-page').getByTestId('home-import').click();
      },
    })),
  ];
  const errors: Record<string, string> = {};
  for (const model of models) {
    // The long path: SolidCraft refuses short (8.3) names such as ADMINI~1 in TEMP.
    const work = realpathSync.native(mkdtempSync(join(tmpdir(), 'partbuddy-photos-')));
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
          PARTBUDDY_SOLIDCRAFT_PORT: '7972',
          PARTBUDDY_PROJECTS_DIR: join(work, 'projects'),
          PARTBUDDY_START_PAGE: '1',
          PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
          PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
        },
      });
      const { app, page } = launched;
      // Resized left of every screen, so the test window never shows.
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setBounds({ x: -(1920 + 400), y: 0, width: 1920, height: 1032 }));
      await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 60_000 });
      await model.open(page, launched);
      await page.locator('[data-testid="mesh-summary"][data-revision]').waitFor({ timeout: 300_000 });
      await page.waitForTimeout(1500);
      await shoot(page, `${tag}-${model.name}`);
      const box = await page.getByTestId('viewport').boundingBox();
      if (!box) throw new Error('viewport not visible');
      // What lies in the middle of the view, hovered (UI 2027 B4).
      await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
      await shoot(page, `${tag}-${model.name}-hover`);
      // The same, picked; the pointer leaves the view so nothing is hovered.
      await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
      await page.mouse.move(box.x + box.width * 0.5, box.y - 20);
      await shoot(page, `${tag}-${model.name}-auswahl`);
      // The view from below (Ctrl+7): the picked face now lies behind the part.
      await page.getByTestId('viewer').focus();
      await page.keyboard.press('Control+7');
      await page.waitForTimeout(800);
      await shoot(page, `${tag}-${model.name}-auswahl-hinten`);
    } catch (error) {
      errors[model.name] = (error as Error).message.split('\n')[0] ?? '';
    } finally {
      await launched?.close();
      rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
    }
  }
  writeFileSync(join(folder ?? '', `fehler-${tag}.json`), JSON.stringify(errors, null, 2));
});
