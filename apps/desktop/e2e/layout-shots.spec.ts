import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import { launchApp, type LaunchedApp } from './launch';

// UI 2027, A10: the work area's layout pictured at four window sizes, light and dark, panels open and folded, with a
// headless SolidCraft and the housing template. Opt in with PARTBUDDY_LAYOUT_SHOTS set to the folder the pictures go
// to, and PARTBUDDY_E2E_SOLIDCRAFT=1.
const folder = process.env.PARTBUDDY_LAYOUT_SHOTS;
test.skip(!folder || process.env.PARTBUDDY_E2E_SOLIDCRAFT !== '1', 'layout pictures; set PARTBUDDY_LAYOUT_SHOTS to a folder and PARTBUDDY_E2E_SOLIDCRAFT=1');

const SIZES = [
  [1440, 900],
  [1280, 800],
  [1024, 640],
  [1920, 1080],
] as const;

async function capture(app: ElectronApplication, path: string): Promise<void> {
  const png = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0]?.webContents.capturePage())?.toPNG().toString('base64') ?? '');
  writeFileSync(path, Buffer.from(png, 'base64'));
}

async function shot(app: ElectronApplication, page: Page, name: string): Promise<void> {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await page.waitForTimeout(500);
    await capture(app, join(folder ?? '', `${name}-${scheme}.png`));
  }
}

test('layout: the work area at 1440, 1280, 1024 and 1920 px', async () => {
  test.setTimeout(10 * 60_000);
  mkdirSync(folder ?? '', { recursive: true });
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-layout-'));
  let launched: LaunchedApp | null = null;
  try {
    launched = await launchApp({
      isolated: false,
      work,
      env: {
        SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
        PARTBUDDY_SOLIDCRAFT_PORT: '7951',
        PARTBUDDY_PROJECTS_DIR: join(work, 'projects'),
        PARTBUDDY_START_PAGE: '1',
        // The fake Claude, signed in: the assistant shows its start, not a sign-in.
        PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
        PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
      },
    });
    const { app, page } = launched;
    const size = async (width: number, height: number) => {
      // A window off screen counts its hidden frame into the page (8 px each side): corrected, so the picture has the size.
      await app.evaluate(
        ({ BrowserWindow }, [w = 0, h = 0]) => {
          const window = BrowserWindow.getAllWindows()[0];
          if (!window) return;
          window.setSize(w, h);
          const [cw = w, ch = h] = window.getContentSize();
          window.setMinimumSize(Math.min(1024, w - (cw - w)), Math.min(640, h - (ch - h)));
          window.setSize(w - (cw - w), h - (ch - h));
        },
        [width, height],
      );
      await page.waitForTimeout(800);
    };
    await size(1440, 900);
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 90_000 });
    await page.getByTestId('settings').click();
    await page.getByTestId('settings-dialog').getByTestId('settings-language').getByText('Deutsch').click();
    await page.keyboard.press('Escape');
    const home = page.getByTestId('home-page');
    await home.locator('[data-template="housing"]').click();
    await expect(home).toHaveCount(0, { timeout: 90_000 });
    await expect(page.getByTestId('structure-body').first()).toBeVisible({ timeout: 60_000 });
    await page.waitForTimeout(3000);

    for (const [width, height] of SIZES) {
      await size(width, height);
      await shot(app, page, `work-${String(width)}x${String(height)}`);
    }
    await size(1440, 900);
    await page.getByTestId('project-tab-timeline').click();
    await shot(app, page, 'tab-timeline-1440x900');
    await page.getByTestId('project-tab-parameters').click();
    await page.waitForTimeout(1500);
    await shot(app, page, 'tab-parameters-1440x900');
    await page.getByTestId('project-tab-notes').click();
    await shot(app, page, 'tab-notes-1440x900');
    await page.getByTestId('project-tab-structure').click();
    // At its narrowest the project still shows all four tab names.
    await page.getByTestId('project-resizer').focus();
    await page.keyboard.press('Home');
    await page.waitForTimeout(300);
    const fit = await page.getByRole('tablist').evaluate((list: { scrollWidth: number; clientWidth: number; parentElement: { getBoundingClientRect(): { right: number } } | null; lastElementChild: { getBoundingClientRect(): { right: number } } | null }) => ({
      overflow: list.scrollWidth - list.clientWidth,
      room: (list.parentElement?.getBoundingClientRect().right ?? 0) - (list.lastElementChild?.getBoundingClientRect().right ?? 0),
    }));
    writeFileSync(join(folder ?? '', 'tabs-at-minimum.json'), JSON.stringify(fit));
    await shot(app, page, 'project-min-1440x900');
    await page.keyboard.press('Enter');
    await page.locator('footer').click({ position: { x: 2, y: 2 } });
    // The divider shows on hover.
    const handle = await page.getByTestId('project-resizer').boundingBox();
    if (handle) await page.mouse.move(handle.x + handle.width / 2, handle.y + 300);
    await page.waitForTimeout(900);
    await shot(app, page, 'divider-hover-1440x900');
    await page.mouse.move(700, 450);
    // Both folded to rails.
    await page.getByTestId('project-collapse').click();
    await page.getByTestId('assistant-collapse').click();
    await shot(app, page, 'folded-1440x900');
    await size(1024, 640);
    await shot(app, page, 'folded-1024x640');
    // 1024: the project opened, the assistant becomes a rail.
    await page.getByTestId('assistant-expand').click();
    await page.getByTestId('project-expand').click();
    await shot(app, page, 'project-open-1024x640');
    // F6 lands on the view with its ring.
    await page.keyboard.press('F6');
    await page.keyboard.press('F6');
    await shot(app, page, 'f6-1024x640');
  } finally {
    await launched?.close();
    rmSync(work, { recursive: true, force: true });
  }
});

/** The bar's own picture: the window's capture cut to the element. */
async function region(app: ElectronApplication, page: Page, selector: string, name: string): Promise<void> {
  const box = await page.locator(selector).first().boundingBox();
  if (!box) throw new Error(`${selector} not visible`);
  const rect = { x: Math.floor(box.x), y: Math.floor(box.y), width: Math.ceil(box.width), height: Math.ceil(box.height) };
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await page.waitForTimeout(500);
    const png = await app.evaluate(async ({ BrowserWindow }, r) => (await BrowserWindow.getAllWindows()[0]?.webContents.capturePage(r))?.toPNG().toString('base64') ?? '', rect);
    writeFileSync(join(folder ?? '', `${name}-${scheme}.png`), Buffer.from(png, 'base64'));
  }
}

async function german(page: Page): Promise<void> {
  await page.getByTestId('settings').click();
  await page.getByTestId('settings-dialog').getByTestId('settings-language').getByText('Deutsch').click();
  await page.keyboard.press('Escape');
}

// UI 2027, A11: title bar and status bar at 1440 and 1024 px, the print check opened from the title bar, the start
// page, and SolidCraft not running. Same opt-in as above.
test('bars: title bar and status bar after the target picture', async () => {
  test.setTimeout(10 * 60_000);
  mkdirSync(folder ?? '', { recursive: true });
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-bars-'));
  let launched: LaunchedApp | null = null;
  try {
    launched = await launchApp({
      isolated: false,
      work,
      env: {
        SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
        PARTBUDDY_SOLIDCRAFT_PORT: '7951',
        PARTBUDDY_PROJECTS_DIR: join(work, 'projects'),
        PARTBUDDY_START_PAGE: '1',
        PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
        PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
      },
    });
    const { app, page } = launched;
    const size = async (width: number, height: number) => {
      await app.evaluate(
        ({ BrowserWindow }, [w = 0, h = 0]) => {
          const window = BrowserWindow.getAllWindows()[0];
          if (!window) return;
          window.setSize(w, h);
          const [cw = w, ch = h] = window.getContentSize();
          window.setMinimumSize(Math.min(1024, w - (cw - w)), Math.min(640, h - (ch - h)));
          window.setSize(w - (cw - w), h - (ch - h));
        },
        [width, height],
      );
      await page.waitForTimeout(800);
    };
    await size(1440, 900);
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 90_000 });
    await german(page);
    await page.mouse.move(700, 450);
    await shot(app, page, 'home-1440x900');
    await region(app, page, '[data-testid="title-bar"]', 'home-titlebar-1440');
    await region(app, page, 'footer', 'home-statusbar-1440');
    const home = page.getByTestId('home-page');
    await home.locator('[data-template="housing"]').click();
    await expect(home).toHaveCount(0, { timeout: 90_000 });
    await expect(page.getByTestId('structure-body').first()).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId('print-check')).not.toHaveAttribute('data-measuring', { timeout: 60_000 });
    await page.waitForTimeout(3000);
    await page.mouse.move(700, 450);
    await page.locator('footer').click({ position: { x: 2, y: 2 } });
    for (const [width, height] of [
      [1440, 900],
      [1024, 640],
    ] as const) {
      await size(width, height);
      await shot(app, page, `work-${String(width)}x${String(height)}`);
      await region(app, page, '[data-testid="title-bar"]', `titlebar-${String(width)}`);
      await region(app, page, 'footer', `statusbar-${String(width)}`);
    }
    await size(1440, 900);
    // The print check opens below its chip in the title bar.
    await page.getByTestId('print-check').click();
    await expect(page.getByTestId('print-check-panel')).toBeVisible();
    await shot(app, page, 'print-check-open-1440x900');
    await page.keyboard.press('Escape');
  } finally {
    await launched?.close();
    rmSync(work, { recursive: true, force: true });
  }

  // SolidCraft not running: the state in words, the next step beside it.
  const plain = mkdtempSync(join(tmpdir(), 'partbuddy-bars-off-'));
  let offline: LaunchedApp | null = null;
  try {
    offline = await launchApp({ work: plain });
    const { app, page } = offline;
    await expect(page.getByTestId('connection-action')).toBeVisible({ timeout: 30_000 });
    await german(page);
    await page.mouse.move(700, 450);
    await shot(app, page, 'offline-work');
    await region(app, page, 'footer', 'offline-statusbar');
  } finally {
    await offline?.close();
    rmSync(plain, { recursive: true, force: true });
  }
});
