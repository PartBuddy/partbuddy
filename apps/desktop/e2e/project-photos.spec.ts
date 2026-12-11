import { cpSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { launchApp, type LaunchedApp } from './launch';

// Pictures of a real project for judging the view, the exploded view and the assembly: a copy of the project
// folder opens in a test profile, never the user's own. Opt in with PARTBUDDY_PROJECT_PHOTOS (output folder) and
// PARTBUDDY_PROJECT_DIR (the project folder); PARTBUDDY_E2E_GPU=low draws with the real graphics adapter.
const folder = process.env.PARTBUDDY_PROJECT_PHOTOS;
const source = process.env.PARTBUDDY_PROJECT_DIR;
test.skip(!folder || !source, 'needs SolidCraft; set PARTBUDDY_PROJECT_PHOTOS and PARTBUDDY_PROJECT_DIR');

interface Probe {
  document: { querySelector(selector: string): { __r3f?: () => { gl: { info: { render: { frame: number } } } } } | null };
}

/** Waits until the view drew no frame for `quietMs` (at most 15 s), so no picture is taken half way. */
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

test('photos of a project: view, exploded, assembly', async () => {
  test.setTimeout(600_000);
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-project-photos-'));
  const projects = join(work, 'projects');
  const name = basename(source ?? '');
  mkdirSync(folder ?? '', { recursive: true });
  cpSync(source ?? '', join(projects, name), { recursive: true });
  let launched: LaunchedApp | null = null;
  try {
    launched = await launchApp({
      isolated: false,
      work,
      env: {
        SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
        PARTBUDDY_PROJECTS_DIR: projects,
        PARTBUDDY_START_PAGE: '1',
        PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
      },
    });
    const { app, page } = launched;
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1600, 1000));
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 60_000 });
    await page.getByTestId('home-tile').filter({ hasText: name }).first().click();
    await expect(page.getByTestId('home-page')).toBeHidden({ timeout: 60_000 });
    await page.waitForTimeout(5000);

    const view = await page.getByTestId('viewport').boundingBox();
    if (!view) throw new Error('no viewport');
    const middle = { x: view.x + view.width / 2, y: view.y + view.height / 2 };
    const shot = async (label: string) => {
      for (const [scheme, suffix] of [['light', 'hell'], ['dark', 'dunkel']] as const) {
        // The pointer rests beside the view: over the model it tints the face under it (hover), which read as a blue cast (11.12.2026).
        await page.mouse.move(view.x - 40, middle.y);
        await page.emulateMedia({ colorScheme: scheme });
        await page.waitForTimeout(300);
        await settled(page);
        await page.getByTestId('viewer').screenshot({ path: join(folder ?? '', `${label}-${suffix}.png`) });
      }
    };
    const orbit = async (dx: number, dy: number) => {
      await page.mouse.move(middle.x + 200, middle.y + 150);
      await page.mouse.down({ button: 'left' });
      await page.mouse.move(middle.x + 200 + dx, middle.y + 150 + dy, { steps: 12 });
      await page.mouse.up({ button: 'left' });
      // The drag ends 460 px right of the middle, over the chat's divider, whose tooltip then stood in the picture (11.12.2026).
      await page.mouse.move(middle.x, middle.y);
    };
    const zoom = async (ticks: number) => {
      await page.mouse.move(middle.x, middle.y);
      for (let i = 0; i < Math.abs(ticks); i += 1) await page.mouse.wheel(0, Math.sign(ticks) * 120);
    };

    await shot('01-ansicht');
    await zoom(-6);
    await shot('02-ansicht-nah');
    await zoom(6);
    await orbit(260, -60);
    await shot('03-ansicht-gedreht');
    await orbit(-260, 60);
    // Orbiting turns about the point under the pointer (CursorNavigation), and the way back starts at another point: the model
    // walked to the right and the zoom-out kept it there (03a, 11.12.2026: the strip's doing). The home view centres it again.
    await page.getByTestId('view-home').click();
    // Parts vanished when zooming far out (Manuel, 10.12.2026).
    for (const [ticks, label] of [[5, '03a-raus'], [5, '03b-weit-raus'], [10, '03c-sehr-weit-raus']] as const) {
      await zoom(ticks);
      await shot(label);
    }
    await zoom(-20);

    await page.getByTestId('explode').click();
    const slider = page.getByTestId('explode-panel').getByRole('slider');
    await slider.focus();
    for (let i = 0; i < 5; i += 1) await page.keyboard.press('ArrowRight');
    await shot('04-explosion-halb');
    await page.keyboard.press('End');
    await shot('05-explosion-voll');
    // Turned straight from the full view: the zoom of 06 first made the model small in 07, which is the strip's doing, not the framing's.
    await orbit(260, -60);
    await shot('07-explosion-gedreht');
    await orbit(-260, 60);
    await zoom(4);
    await shot('06-explosion-voll-weiter');
    await zoom(-4);
    await page.getByTestId('explode').click();
    await page.waitForTimeout(800);

    await page.getByTestId('assembly').click();
    const panel = page.getByTestId('assembly-panel');
    await expect(panel).toBeVisible();
    const steps = await panel.getByTestId('assembly-step').count();
    const timeline = panel.getByTestId('assembly-timeline').getByRole('slider');
    for (const at of [0.5, 2.5, Math.floor(steps / 2) + 0.5, steps - 0.5, steps]) {
      await timeline.focus();
      await page.keyboard.press('Home');
      for (let i = 0; i < Math.round(at * 100); i += 1) await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(800);
      await shot(`08-zusammenbau-${String(at).replace('.', '_')}-von-${steps}`);
    }
    await page.screenshot({ path: join(folder ?? '', '09-fenster-zusammenbau.png') });
  } finally {
    await launched?.close();
    rmSync(work, { recursive: true, force: true });
  }
});
