import { copyFileSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import { FakeSolidCraft } from '../test/fakeSolidCraft';
import { launchApp, lookAgain, showAssistant, type LaunchedApp } from './launch';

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
  const language = page.getByTestId('settings-dialog').getByTestId('settings-language').getByRole('button');
  await language.click();
  await page.getByRole('option', { name: 'Deutsch' }).click();
  await expect(page.getByTestId('settings-dialog').getByRole('heading', { name: 'Einstellungen' })).toBeVisible();
  // Esc once the list has closed and the focus is back in the dialog, so it closes the settings.
  await expect(language).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-dialog')).toHaveCount(0);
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

// UI 2027, A12: the start page with projects as grid and list at 1440 and 1024 px, a tile's context menu, loading,
// error, empty, and SolidCraft not running. The projects are stand-ins with the template pictures as previews. Same
// opt-in as above.
test('home: the start page after the target picture', async () => {
  test.setTimeout(10 * 60_000);
  mkdirSync(folder ?? '', { recursive: true });
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-home-shots-'));
  const projects = join(work, 'projects');
  const pictures = join(__dirname, '..', 'src', 'renderer', 'src', 'home', 'templates');
  const seed = (name: string, picture: string | null, ageMinutes: number, meta: { check?: string; favorite?: boolean; tags?: string[] }) => {
    mkdirSync(join(projects, name), { recursive: true });
    const design = join(projects, name, `${name}.sc`);
    writeFileSync(design, 'design');
    const time = (Date.now() - ageMinutes * 60_000) / 1000;
    utimesSync(design, time, time);
    if (picture) {
      copyFileSync(join(pictures, `${picture}.png`), join(projects, name, 'preview.png'));
      if (meta.check) writeFileSync(join(projects, name, 'preview.json'), JSON.stringify({ check: meta.check }));
    }
    writeFileSync(join(projects, name, 'project.json'), JSON.stringify({ schema: 1, favorite: meta.favorite === true, tags: meta.tags ?? [] }));
  };
  seed('Akkuschrauber-Halter', 'wallHolder', 120, { check: 'ready', favorite: true, tags: ['Werkstatt'] });
  seed('Kabelclip 10 mm', 'slideStop', 60 * 24, { check: 'warn', tags: ['Montage'] });
  seed('Gehäuse Sensor', 'housing', 60 * 24 * 3, { tags: ['Elektronik'] });
  seed('Scharnierbox', 'hingedBox', 60 * 24 * 8, { check: 'block', tags: ['Mechanik'] });
  seed('Türschild', 'sign', 60 * 24 * 20, { check: 'ready' });
  seed('Neues Teil', null, 60 * 24 * 40, {});
  const env = {
    SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
    PARTBUDDY_SOLIDCRAFT_PORT: '7951',
    PARTBUDDY_PROJECTS_DIR: projects,
    PARTBUDDY_START_PAGE: '1',
    PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
    PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
  };
  const sized = (app: ElectronApplication, page: Page) => async (width: number, height: number) => {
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
  let launched: LaunchedApp | null = null;
  try {
    launched = await launchApp({ isolated: false, work, env });
    const { app, page } = launched;
    const size = sized(app, page);
    await size(1440, 900);
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 90_000 });
    await german(page);
    const home = page.getByTestId('home-page');
    await expect(home.getByTestId('home-tile')).toHaveCount(6);
    await expect(page.getByTestId('home-ask')).toBeEnabled({ timeout: 30_000 });
    for (const [width, height] of [
      [1440, 900],
      [1024, 640],
    ] as const) {
      await size(width, height);
      await page.mouse.move(2, height - 40);
      await page.getByTestId('home-layout-grid').click();
      await page.mouse.move(2, height - 40);
      await shot(app, page, `home-grid-${String(width)}x${String(height)}`);
      await page.getByTestId('home-layout-list').click();
      await page.mouse.move(2, height - 40);
      await shot(app, page, `home-list-${String(width)}x${String(height)}`);
    }
    await page.getByTestId('home-layout-grid').click();
    await size(1440, 900);
    // The question typed, ready to start.
    await page.getByTestId('home-ask').fill('Ein Halter für meinen Akkuschrauber an der Wand');
    await page.mouse.move(2, 860);
    await shot(app, page, 'home-ask-1440x900');
    await page.getByTestId('home-ask').fill('');
    // A tile's context menu, opened with a right click.
    const tile = home.locator('[data-testid="home-tile"][data-name="Akkuschrauber-Halter"]');
    const box = await tile.boundingBox();
    if (!box) throw new Error('tile not visible');
    await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.4, { button: 'right' });
    await expect(page.getByTestId('home-tile-context')).toBeVisible();
    await shot(app, page, 'home-menu-1440x900');
    await page.keyboard.press('Escape');
    // Loading, failing and empty: the list's answer held back, refused, or empty.
    const list = async (answer: 'wait' | 'fail' | 'empty') => {
      await app.evaluate(({ ipcMain }, kind) => {
        ipcMain.removeHandler('project:list');
        ipcMain.handle('project:list', () => {
          if (kind === 'fail') throw new Error('EACCES: permission denied, scandir');
          return kind === 'wait' ? new Promise(() => undefined) : [];
        });
      }, answer);
      await page.reload();
      await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 90_000 });
      // The language follows the settings only once they are read again after a reload.
      await german(page);
      // Away from the settings button, so neither its focus ring nor its tooltip is in the picture.
      await page.locator('footer').click({ position: { x: 2, y: 2 } });
      await page.mouse.move(2, 860);
    };
    await list('wait');
    await expect(page.getByTestId('home-loading')).toBeVisible();
    await shot(app, page, 'home-loading-1440x900');
    await list('fail');
    await expect(page.getByTestId('home-load-failed')).toBeVisible();
    await shot(app, page, 'home-error-1440x900');
    await list('empty');
    await expect(page.getByTestId('home-empty')).toBeVisible();
    await shot(app, page, 'home-empty-1440x900');
  } finally {
    await launched?.close();
  }

  // SolidCraft not running: everything that needs it locked, with the way to start it.
  let offline: LaunchedApp | null = null;
  try {
    offline = await launchApp({ work: mkdtempSync(join(tmpdir(), 'partbuddy-home-off-')), env: { PARTBUDDY_PROJECTS_DIR: projects, PARTBUDDY_START_PAGE: '1' } });
    const { app, page } = offline;
    await sized(app, page)(1440, 900);
    await expect(page.getByTestId('home-connection-settings')).toBeVisible({ timeout: 30_000 });
    await german(page);
    await page.locator('footer').click({ position: { x: 2, y: 2 } });
    await page.mouse.move(2, 860);
    await shot(app, page, 'home-offline-1440x900');
  } finally {
    await offline?.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

// UI 2027, A13: the first start's four steps at 1440 and 1024 px, SolidCraft missing, and the question Escape asks.
// Same opt-in as above.
test('first: the first start after the target picture', async () => {
  test.setTimeout(10 * 60_000);
  mkdirSync(folder ?? '', { recursive: true });
  const sizes = [
    [1440, 900],
    [1024, 640],
  ] as const;
  const open = async (work: string, env: Record<string, string>, isolated: boolean) => {
    // German: the first start covers the settings button, so the window starts in German (the last --lang counts).
    const launched = await launchApp({ isolated, work, args: ['--lang=de-DE'], env: { PARTBUDDY_FIRST_START: '1', PARTBUDDY_PROJECTS_DIR: join(work, 'projects'), ...env } });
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
    return { launched, app, page, size, setup: page.getByTestId('first-start') };
  };

  const work = mkdtempSync(join(tmpdir(), 'partbuddy-first-shots-'));
  let launched: LaunchedApp | null = null;
  try {
    const run = await open(
      work,
      {
        SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
        PARTBUDDY_SOLIDCRAFT_PORT: '7952',
        PARTBUDDY_START_PAGE: '1',
        PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
        PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
      },
      false,
    );
    launched = run.launched;
    const { app, page, size, setup } = run;
    await expect(setup).toHaveAttribute('data-step', 'solidcraft', { timeout: 60_000 });
    await expect(setup.getByTestId('first-start-state')).toHaveAttribute('data-state', 'done', { timeout: 90_000 });
    for (const [width, height] of sizes) {
      await size(width, height);
      for (const [n, step] of (['solidcraft', 'assistant', 'print', 'projects'] as const).entries()) {
        await setup.getByTestId(`first-start-step-${step}`).click();
        await expect(setup).toHaveAttribute('data-step', step);
        if (step === 'assistant') await expect(setup.getByTestId('first-start-state')).toHaveAttribute('data-state', 'done', { timeout: 30_000 });
        await page.mouse.move(2, height - 40);
        await shot(app, page, `first-${String(n + 1)}-${step}-${String(width)}x${String(height)}`);
      }
      // Escape asks before it skips.
      await setup.getByTestId('first-start-next').focus();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('first-start-skip-question')).toBeVisible();
      await page.mouse.move(2, height - 40);
      await shot(app, page, `first-escape-${String(width)}x${String(height)}`);
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('first-start-skip-question')).toHaveCount(0);
    }
  } finally {
    await launched?.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }

  // No SolidCraft on the computer: what happened, the download and "Look again".
  const missing = mkdtempSync(join(tmpdir(), 'partbuddy-first-missing-'));
  let offline: LaunchedApp | null = null;
  try {
    const run = await open(missing, { PARTBUDDY_SOLIDCRAFT_EXE: join(missing, 'none', 'solidcraft.exe'), PARTBUDDY_START_PAGE: '1' }, true);
    offline = run.launched;
    const { app, page, size, setup } = run;
    await expect(setup.getByTestId('first-start-engine-missing')).toBeVisible({ timeout: 30_000 });
    for (const [width, height] of sizes) {
      await size(width, height);
      await page.mouse.move(2, height - 40);
      await shot(app, page, `first-missing-${String(width)}x${String(height)}`);
    }
  } finally {
    await offline?.close();
    rmSync(missing, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

// UI 2027, A14: the settings over the housing at 1440 and 1024 px, every section once, the search with and without
// hits and the question before a reset. Same opt-in as above.
test('settings: the settings after the target picture', async () => {
  test.setTimeout(10 * 60_000);
  mkdirSync(folder ?? '', { recursive: true });
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-settings-'));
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
    const home = page.getByTestId('home-page');
    await home.locator('[data-template="housing"]').click();
    await expect(home).toHaveCount(0, { timeout: 90_000 });
    await expect(page.getByTestId('structure-body').first()).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId('print-check')).not.toHaveAttribute('data-measuring', { timeout: 60_000 });
    await page.waitForTimeout(3000);
    const dialog = page.getByTestId('settings-dialog');
    const search = dialog.getByTestId('settings-search');
    for (const [width, height] of [
      [1440, 900],
      [1024, 640],
    ] as const) {
      await size(width, height);
      const at = `${String(width)}x${String(height)}`;
      if ((await dialog.count()) === 0) await page.getByTestId('settings').click();
      for (const [n, section] of (['general', 'assistant', 'print', 'viewport', 'solidcraft', 'shortcuts', 'about'] as const).entries()) {
        await page.getByTestId(`settings-${section}`).click();
        await expect(page.getByTestId(`settings-${section}`)).toHaveAttribute('aria-selected', 'true');
        await expect(dialog.getByTestId('settings-loading')).toHaveCount(0);
        await page.mouse.move(2, height - 40);
        await page.waitForTimeout(400);
        await shot(app, page, `settings-${String(n + 1)}-${section}-${at}`);
      }
      await search.fill('Grafik');
      await expect(dialog.getByTestId('settings-search-results')).toBeVisible();
      await page.mouse.move(2, height - 40);
      await shot(app, page, `settings-search-${at}`);
      await search.fill('xyzzy');
      await expect(dialog.getByTestId('settings-search-empty')).toBeVisible();
      await shot(app, page, `settings-search-empty-${at}`);
      await search.fill('');
      await page.getByTestId('settings-viewport').click();
      await dialog.getByTestId('settings-reset-viewport').click();
      await expect(page.getByTestId('settings-reset-confirm')).toBeVisible();
      await page.mouse.move(2, height - 40);
      await shot(app, page, `settings-reset-${at}`);
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('settings-reset-confirm')).toHaveCount(0);
    }
  } finally {
    await launched?.close();
    rmSync(work, { recursive: true, force: true });
  }
});

// UI 2027, A15a: the assistant panel's history at 1440 (window and panel alone) and 1024 px, light and dark: the empty
// chat, a question round, a plan, the work log closed, open and while it works, an answer, sources, the review, a waiting
// message, failures and a Claude that does not start. The fake Claude plays the assistant. Same opt-in as above.
test('assistant: the panel and its history after the target picture', async () => {
  test.setTimeout(15 * 60_000);
  mkdirSync(folder ?? '', { recursive: true });
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-assistant-shots-'));
  let launched: LaunchedApp | null = null;
  const fit = async (app: ElectronApplication, page: Page, width: number, height: number) => {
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
  // Each state: the window at 1440, the panel alone, the window at 1024.
  const state = async (app: ElectronApplication, page: Page, name: string) => {
    await page.mouse.move(700, 450);
    await shot(app, page, `assistant-${name}-1440x900`);
    await region(app, page, '[data-testid="panel-assistant"]', `assistant-${name}-panel`);
    await fit(app, page, 1024, 640);
    await shot(app, page, `assistant-${name}-1024x640`);
    await fit(app, page, 1440, 900);
  };
  try {
    // German from the start (the last --lang counts), as Manuel uses it.
    launched = await launchApp({
      isolated: false,
      work,
      args: ['--lang=de-DE'],
      env: {
        SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
        PARTBUDDY_SOLIDCRAFT_PORT: '7956',
        PARTBUDDY_PROJECTS_DIR: join(work, 'projects'),
        PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
        PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
        // The review before "done" with its three pictures.
        PARTBUDDY_FINAL_REVIEW: '1',
      },
    });
    const { app, page } = launched;
    await fit(app, page, 1440, 900);
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 90_000 });
    const composer = page.getByRole('textbox', { name: 'Nachricht an den Assistenten' });
    const ready = () => expect(page.getByTestId('composer')).toHaveAttribute('data-state', 'ready', { timeout: 60_000 });
    const send = async (text: string) => {
      await composer.fill(text);
      await composer.press('Enter');
    };
    await ready();
    await state(app, page, '01-empty');

    await send('I need a phone holder for this part');
    await expect(page.getByTestId('question-card')).toHaveAttribute('data-kind', 'ask', { timeout: 30_000 });
    await ready();
    await state(app, page, '02-question');

    await send('Make a plan first');
    await expect(page.getByTestId('question-card').last()).toHaveAttribute('data-kind', 'plan', { timeout: 30_000 });
    await ready();
    await state(app, page, '03-plan');
    await page.getByTestId('question-card').last().getByRole('button', { name: 'Bauen', exact: true }).click();
    await ready();

    // While it builds, the log says "Working" over its lines; caught if the build takes long enough.
    await send('Build the wall holder');
    const live = page.locator('[data-testid="work-group"][data-live="true"]');
    if (await live.waitFor({ timeout: 20_000 }).then(() => true, () => false)) {
      await page.mouse.move(700, 450);
      await shot(app, page, 'assistant-04-working-1440x900');
    }
    await ready();
    await expect(page.getByTestId('review-line').last()).toBeVisible({ timeout: 60_000 });
    await state(app, page, '05-history');
    await page.getByTestId('work-summary').last().click();
    await page.getByTestId('work-group').last().getByTestId('step-card').last().getByRole('button').first().click();
    await page.getByTestId('work-group').last().scrollIntoViewIfNeeded();
    await state(app, page, '06-history-open');
    await page.getByTestId('review-line').last().getByRole('button').first().click();
    await page.getByTestId('review-line').last().scrollIntoViewIfNeeded();
    await state(app, page, '07-review-open');

    await send('Long answer please');
    await ready();
    await state(app, page, '08-answer');

    await send('Research a 608 bearing');
    await expect(page.getByTestId('source-card')).toHaveCount(2, { timeout: 30_000 });
    await ready();
    await state(app, page, '09-sources');

    await send('Take your time');
    await expect(page.getByTestId('composer')).toHaveAttribute('data-state', 'working');
    await composer.fill('What about the holes?');
    await composer.press('Enter');
    await expect(page.getByTestId('chat-queued')).toBeVisible();
    await page.mouse.move(700, 450);
    await shot(app, page, 'assistant-10-queued-1440x900');
    await region(app, page, '[data-testid="panel-assistant"]', 'assistant-10-queued-panel');
    await expect(page.getByTestId('chat-queued')).toHaveCount(0, { timeout: 30_000 });
    await ready();

    await send('Make it fail');
    await expect(page.getByTestId('turn-failed').last()).toHaveAttribute('data-detail', 'error_during_execution', { timeout: 30_000 });
    await ready();
    await state(app, page, '11-failed');

    await send('Hit my limit');
    await expect(page.getByTestId('turn-failed').last()).toHaveAttribute('data-detail', 'limit', { timeout: 30_000 });
    await state(app, page, '12-limit');
  } finally {
    await launched?.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }

  // Claude Code that does not start: what to do in words, the program's message under "Details".
  let broken: LaunchedApp | null = null;
  try {
    broken = await launchApp({ args: ['--lang=de-DE'], env: { PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, 'no-such-claude.mjs')]) } });
    const { app, page } = broken;
    await fit(app, page, 1440, 900);
    const notice = page.getByTestId('assistant-notice');
    await expect(notice).toBeVisible({ timeout: 30_000 });
    await state(app, page, '13-start-failed');
    const details = notice.getByTestId('setup-detail-details');
    if ((await details.count()) > 0) {
      await details.click();
      await state(app, page, '14-start-failed-details');
    }
  } finally {
    await broken?.close();
  }
});

// UI 2027, A15b: the assistant in the title bar, its menu with the usage, the composer empty, focused and with what goes
// along, the offers above it, the sketch pad, a photo large, the SVG hint and the plan's limit, light and dark at 1440
// and 1024 px. The fake Claude plays the assistant. Same opt-in as above.
test('composer: the assistant in the title bar, the composer and its tools after the target picture', async () => {
  test.setTimeout(15 * 60_000);
  mkdirSync(folder ?? '', { recursive: true });
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-composer-shots-'));
  let launched: LaunchedApp | null = null;
  const fit = async (app: ElectronApplication, page: Page, width: number, height: number) => {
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
  // Each state at 1440 and at 1024; `keep` leaves the mouse where it is (a tooltip, a hover).
  const both = async (app: ElectronApplication, page: Page, name: string, before?: () => Promise<void>) => {
    await shot(app, page, `a15b-${name}-1440x900`);
    await fit(app, page, 1024, 640);
    await before?.();
    await shot(app, page, `a15b-${name}-1024x640`);
    await fit(app, page, 1440, 900);
  };
  try {
    launched = await launchApp({
      isolated: false,
      work,
      args: ['--lang=de-DE'],
      env: {
        SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
        PARTBUDDY_SOLIDCRAFT_PORT: '7957',
        PARTBUDDY_PROJECTS_DIR: join(work, 'projects'),
        PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
        PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
      },
    });
    const { app, page } = launched;
    await fit(app, page, 1440, 900);
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 90_000 });
    const composer = page.getByRole('textbox', { name: 'Nachricht an den Assistenten' });
    const ready = () => expect(page.getByTestId('composer')).toHaveAttribute('data-state', 'ready', { timeout: 60_000 });
    const send = async (text: string) => {
      await composer.fill(text);
      await composer.press('Enter');
    };
    const chip = page.getByTestId('agent-status');
    const rest = () => page.mouse.move(700, 450);
    await ready();
    await rest();
    await both(app, page, '01-workspace-empty');
    await region(app, page, '[data-testid="title-bar"]', 'a15b-01-titlebar-1440');

    // A plan, built: the plan's usage arrives with the answer, the green part brings its offers.
    await send('Make a plan first');
    await expect(page.getByTestId('question-card').last()).toHaveAttribute('data-kind', 'plan', { timeout: 30_000 });
    await ready();
    await page.getByTestId('question-card').last().getByRole('button', { name: 'Bauen', exact: true }).click();
    await ready();
    await expect(page.getByTestId('context-buttons')).toBeVisible({ timeout: 60_000 });
    await rest();
    await both(app, page, '02-offers');
    await region(app, page, '[data-testid="context-buttons"]', 'a15b-02-offers-region');

    // The menu below the chip, with route, model, state and usage.
    await chip.click();
    await expect(page.getByTestId('agent-usage')).toBeVisible();
    await shot(app, page, 'a15b-03-menu-1440x900');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('agent-menu')).toHaveCount(0);
    await fit(app, page, 1024, 640);
    await chip.click();
    await expect(page.getByTestId('agent-usage')).toBeVisible();
    await shot(app, page, 'a15b-03-menu-1024x640');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('agent-menu')).toHaveCount(0);
    await region(app, page, '[data-testid="title-bar"]', 'a15b-03-titlebar-1024');
    await fit(app, page, 1440, 900);

    // Focused with words.
    await composer.fill('Mach die Wand 3 mm dick');
    await composer.focus();
    await rest();
    await both(app, page, '04-focused', async () => {
      await composer.focus();
    });
    await composer.fill('');

    // A photo goes along; then large.
    await page.getByTestId('composer-photo-input').setInputFiles(join(__dirname, '..', 'src', 'renderer', 'src', 'home', 'templates', 'housing.png'));
    await expect(page.getByTestId('composer-photo')).toBeVisible();
    await rest();
    await both(app, page, '05-photo');
    await page.getByTestId('composer-photo').getByRole('button', { name: 'Foto groß zeigen' }).click();
    await expect(page.getByTestId('photo-large')).toBeVisible();
    await both(app, page, '06-photo-large');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('photo-large')).toHaveCount(0);
    await page.getByTestId('composer-photo-remove').click();

    // An SVG drawing too fine for the nozzle: the core, then the details.
    await page.getByTestId('composer-photo-input').setInputFiles(join(__dirname, '..', 'test', 'fixtures', 'svg', 'thin-bar.svg'));
    await expect(page.getByTestId('drawing-detail')).toBeVisible({ timeout: 10_000 });
    await rest();
    await both(app, page, '07-svg-hint');
    await page.getByTestId('drawing-detail-details').click();
    await expect(page.getByTestId('drawing-detail-why')).toBeVisible();
    await region(app, page, '[data-testid="composer"]', 'a15b-07-svg-hint-details');
    await page.getByTestId('composer-drawing-remove').click();

    // The sketch pad with a rectangle.
    await page.getByTestId('composer-sketch-open').click();
    const pad = page.getByTestId('sketch-pad');
    await expect(pad).toBeVisible();
    await pad.getByTestId('sketch-tool-rect').click();
    const canvas = await pad.getByTestId('sketch-canvas').boundingBox();
    if (canvas) {
      await page.mouse.move(canvas.x + canvas.width * 0.3, canvas.y + canvas.height * 0.3);
      await page.mouse.down();
      await page.mouse.move(canvas.x + canvas.width * 0.65, canvas.y + canvas.height * 0.7, { steps: 8 });
      await page.mouse.up();
    }
    await rest();
    await both(app, page, '08-sketch-pad');
    await pad.getByTestId('sketch-attach').click();
    await expect(page.getByTestId('composer-sketch')).toBeVisible();
    await rest();
    await both(app, page, '09-sketch-attached');
    await page.getByTestId('composer-sketch-remove').click();

    // While it works: Stop, and a message that waits beside it.
    await send('Take your time');
    await expect(page.getByTestId('composer')).toHaveAttribute('data-state', 'working');
    await composer.fill('Und die Bohrungen?');
    await rest();
    await shot(app, page, 'a15b-10-working-1440x900');
    await composer.fill('');
    await ready();

    // The plan's limit: the card and the composer say the same; "Details" opens the usage in the menu.
    await send('Hit my limit');
    await expect(page.getByTestId('turn-failed').last()).toHaveAttribute('data-detail', 'limit', { timeout: 30_000 });
    await rest();
    await both(app, page, '11-limit');
    await page.getByTestId('turn-usage').click();
    // The menu opens on its usage, focused.
    await expect(page.getByTestId('agent-usage')).toBeFocused();
    await shot(app, page, 'a15b-12-limit-details-1440x900');
    await page.keyboard.press('Escape');
    await fit(app, page, 1024, 640);
    await page.getByTestId('composer-usage-details').click();
    await expect(page.getByTestId('agent-usage')).toBeFocused();
    await shot(app, page, 'a15b-12-limit-details-1024x640');
    await page.keyboard.press('Escape');
    await fit(app, page, 1440, 900);
  } finally {
    await launched?.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

// UI 2027, A16: the project panel's structure, timeline, parameters and part details after the target picture, at 1440
// and 1024 px: empty first (a new part), then the housing template with a body picked, one hidden and one printed, the
// tree's context menu, the part details, a parameter typed and refused, a step's menu, its values and a rollback. Same
// opt-in as above.
test('project: structure, timeline, parameters and part details after the target picture', async () => {
  test.setTimeout(15 * 60_000);
  mkdirSync(folder ?? '', { recursive: true });
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-project-shots-'));
  let launched: LaunchedApp | null = null;
  const fit = async (app: ElectronApplication, page: Page, width: number, height: number) => {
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
    // At 1024 one panel is open: the project's.
    const expand = page.getByTestId('project-expand');
    if (await expand.isVisible()) await expand.click();
  };
  // Each state: the window at 1440, the panel alone, the window at 1024; `open` brings back a menu a resize closed.
  const state = async (app: ElectronApplication, page: Page, name: string, open?: () => Promise<void>, close?: () => Promise<void>) => {
    await open?.();
    await shot(app, page, `project-${name}-1440x900`);
    await region(app, page, '[data-testid="panel-project"]', `project-${name}-panel`);
    await close?.();
    await fit(app, page, 1024, 640);
    await open?.();
    await shot(app, page, `project-${name}-1024x640`);
    await close?.();
    await fit(app, page, 1440, 900);
  };
  const escape = async (page: Page, menu: string) => {
    await expect(page.getByTestId(menu).getByRole('menuitem').first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId(menu)).toHaveCount(0);
  };
  try {
    launched = await launchApp({
      isolated: false,
      work,
      args: ['--lang=de-DE'],
      env: {
        SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
        PARTBUDDY_SOLIDCRAFT_PORT: '7957',
        PARTBUDDY_PROJECTS_DIR: join(work, 'projects'),
        PARTBUDDY_START_PAGE: '1',
        PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
        PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
      },
    });
    const { app, page } = launched;
    await fit(app, page, 1440, 900);
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 90_000 });
    const home = page.getByTestId('home-page');
    const tab = async (id: 'structure' | 'timeline' | 'parameters') => {
      await page.getByTestId(`project-tab-${id}`).click();
      await page.mouse.move(700, 450);
    };

    // A new part: every tab says what comes there and offers the next step.
    await home.getByTestId('home-new').click();
    await expect(home).toHaveCount(0, { timeout: 90_000 });
    await expect(page.getByTestId('structure-empty-insert')).toBeVisible({ timeout: 60_000 });
    await page.mouse.move(700, 450);
    await state(app, page, '01-structure-empty');
    await tab('timeline');
    await state(app, page, '02-timeline-empty');
    await tab('parameters');
    await expect(page.getByTestId('parameters-ask')).toBeVisible({ timeout: 30_000 });
    await state(app, page, '03-parameters-empty');

    // The housing: four standard parts, a body picked, one hidden, one printed, the sketches open.
    await tab('structure');
    await page.getByTestId('home-button').click();
    await home.locator('[data-template="housing"]').click();
    const loading = page.getByTestId('structure-part-loading');
    if (await loading.waitFor({ timeout: 20_000 }).then(() => true, () => false)) {
      await shot(app, page, 'project-04-structure-loading-1440x900');
    }
    await expect(home).toHaveCount(0, { timeout: 90_000 });
    const bodies = page.getByTestId('structure-body');
    await expect(bodies.first()).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId('print-check')).not.toHaveAttribute('data-measuring', { timeout: 60_000 });
    await page.waitForTimeout(3000);
    const row = (name: string) => bodies.filter({ hasText: name }).first();
    await row('Gehäuse').getByTestId('part-printed').click();
    await row('M3-Schraube 4').focus();
    await page.keyboard.press(' ');
    await expect(row('M3-Schraube 4')).toHaveAttribute('data-visible', 'false', { timeout: 30_000 });
    await page.getByRole('treeitem', { name: /^Skizzen/ }).click();
    await row('Deckel').click();
    await page.mouse.move(700, 450);
    await state(app, page, '05-structure');

    // The tree's context menu at the picked body.
    const menu = async () => {
      await row('Deckel').click({ button: 'right' });
      await expect(page.getByTestId('tree-menu')).toBeVisible();
    };
    await state(app, page, '06-tree-menu', menu, () => escape(page, 'tree-menu').catch(() => page.keyboard.press('Escape')));

    // The part details under the housing.
    await row('Gehäuse').getByTestId('part-expand').click();
    await expect(page.getByTestId('part-details')).toBeVisible();
    await page.mouse.move(700, 450);
    await state(app, page, '07-part-details');
    await row('Gehäuse').getByTestId('part-expand').click();

    // Parameters: the list, a value typed with its preview, one refused.
    await tab('parameters');
    const parameter = page.getByTestId('parameters').getByTestId('parameter').first();
    await expect(parameter).toBeVisible({ timeout: 30_000 });
    await state(app, page, '08-parameters');
    const field = page.getByTestId('parameter-field').getByRole('textbox');
    const edit = async (value: string) => {
      if ((await field.count()) === 0) await parameter.dblclick();
      await field.fill(value);
      await page.waitForTimeout(1500);
    };
    await state(app, page, '09-parameter-preview', () => edit('85'));
    await state(app, page, '10-parameter-invalid', () => edit('0'));
    await field.press('Escape');

    // Timeline: the steps, a step's menu, its values, and the design rolled back.
    await tab('timeline');
    const steps = page.getByTestId('timeline-feature');
    await expect(steps.first()).toBeVisible();
    await state(app, page, '11-timeline');
    const stepMenu = async () => {
      await steps.nth(2).click();
      await expect(page.getByTestId('timeline-menu')).toBeVisible();
    };
    await state(app, page, '12-timeline-menu', stepMenu, () => escape(page, 'timeline-menu').catch(() => page.keyboard.press('Escape')));
    const values = async () => {
      await stepMenu();
      await page.getByTestId('timeline-menu').getByRole('menuitem', { name: 'Werte ändern …' }).click();
      await expect(page.getByTestId('step-values')).toBeVisible();
      await page.waitForTimeout(1500);
    };
    await state(app, page, '13-step-values', values, () => page.keyboard.press('Escape'));
    await stepMenu();
    await page.getByTestId('timeline-menu').getByRole('menuitem', { name: 'Bis hierher zurückrollen' }).click();
    await expect(page.getByTestId('timeline-end')).toBeVisible({ timeout: 60_000 });
    await page.waitForTimeout(2000);
    await page.mouse.move(700, 450);
    await state(app, page, '14-timeline-rolled-back');
    await page.getByTestId('timeline-end').click();
    await expect(page.getByTestId('timeline-end')).toHaveCount(0, { timeout: 60_000 });

    // A step suppressed: struck through, marked on the right; steps that need it may fail or warn.
    await stepMenu();
    await page.getByTestId('timeline-menu').getByRole('menuitem', { name: 'Unterdrücken' }).click();
    await expect(steps.nth(2)).toHaveAttribute('data-state', 'suppressed', { timeout: 60_000 });
    await page.waitForTimeout(2000);
    await page.mouse.move(700, 450);
    await state(app, page, '15-timeline-suppressed');
    await stepMenu();
    await page.getByTestId('timeline-menu').getByRole('menuitem', { name: 'Wieder aktivieren' }).click();
    await expect(steps.nth(2)).not.toHaveAttribute('data-state', 'suppressed', { timeout: 60_000 });

    // The tree from the keyboard: the focus ring on a row, renaming in place; a row under the pointer.
    await tab('structure');
    const focusRow = async () => {
      await row('Gehäuse').click();
      await page.keyboard.press('ArrowDown');
      await expect(row('Deckel')).toBeFocused();
    };
    await state(app, page, '16-structure-focus', focusRow);
    await state(
      app,
      page,
      '17-structure-rename',
      async () => {
        await focusRow();
        await page.keyboard.press('F2');
        await expect(page.getByTestId('tree-rename')).toBeFocused();
      },
      () => page.keyboard.press('Escape'),
    );
    await state(app, page, '18-structure-hover', () => row('M3-Schraube 2').hover());

    // W4 (A16, B8): a sketch's menu with rename and delete, renaming a sketch and a step in place, a body hidden in the
    // view picked in the tree (its ghost), a parameter's tooltip.
    const sketchRow = page.getByTestId('structure-sketch').first();
    await state(
      app,
      page,
      '19-sketch-menu',
      async () => {
        await sketchRow.click({ button: 'right' });
        await expect(page.getByTestId('tree-menu')).toBeVisible();
      },
      () => escape(page, 'tree-menu').catch(() => page.keyboard.press('Escape')),
    );
    await state(
      app,
      page,
      '20-sketch-rename',
      async () => {
        await sketchRow.click();
        await page.keyboard.press('F2');
        await expect(page.getByTestId('tree-rename')).toBeFocused();
      },
      () => page.keyboard.press('Escape'),
    );
    // The lid hidden with H on its row (B8) stays picked: a faint ghost in the view; Alt+H shows it again.
    await state(
      app,
      page,
      '21-hidden-picked',
      async () => {
        await row('Deckel').click();
        await page.keyboard.press('h');
        await expect(row('Deckel')).toHaveAttribute('data-visible', 'false');
        await page.mouse.move(700, 450);
        await page.waitForTimeout(1000);
      },
      () => page.keyboard.press('Alt+H'),
    );
    await tab('timeline');
    await state(
      app,
      page,
      '22-step-rename',
      async () => {
        await steps.nth(2).focus();
        await page.keyboard.press('F2');
        await expect(page.getByTestId('tree-rename')).toBeFocused();
      },
      () => page.keyboard.press('Escape'),
    );
    await tab('parameters');
    await state(
      app,
      page,
      '23-parameter-tip',
      async () => {
        await parameter.hover();
        await expect(page.getByRole('tooltip')).toBeVisible();
      },
      () => page.mouse.move(700, 450),
    );
  } finally {
    await launched?.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

// UI 2027, A17: the print check in all its states with material and printer in its popover, the export menu and its
// question, the profiles in the settings, the catalog and the tolerance assistant, each at 1440 and 1024 px, light and
// dark. The states the check does not reach by itself (measuring, a failed measure) come from holding or failing the
// clearance measure in the main process. Same opt-in as above.
test('print: the print check, material, profiles, catalog, tolerance assistant and export after the target picture', async () => {
  test.setTimeout(20 * 60_000);
  mkdirSync(folder ?? '', { recursive: true });
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-print-shots-'));
  let launched: LaunchedApp | null = null;
  const fit = async (app: ElectronApplication, page: Page, width: number, height: number) => {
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
  // Each state at 1440 and at 1024; `open` brings back what a resize closed.
  const state = async (app: ElectronApplication, page: Page, name: string, open?: () => Promise<void>, close?: () => Promise<void>) => {
    await open?.();
    await shot(app, page, `print-${name}-1440x900`);
    await close?.();
    await fit(app, page, 1024, 640);
    await open?.();
    await shot(app, page, `print-${name}-1024x640`);
    await close?.();
    await fit(app, page, 1440, 900);
  };
  // Holds or fails one channel of the main process for a while, as the audit does.
  const tamper = async (app: ElectronApplication, channel: string, ms: number, fail: boolean) => {
    await app.evaluate(
      ({ ipcMain }, [name, span, broken]) => {
        const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...args: unknown[]) => unknown> })._invokeHandlers;
        const original = handlers.get(name);
        if (!original) return;
        const until = Date.now() + span;
        ipcMain.removeHandler(name);
        ipcMain.handle(name, async (...args: unknown[]) => {
          if (Date.now() > until) return original(...args);
          if (broken) throw new Error('the measure ran out of time');
          await new Promise((resolve) => setTimeout(resolve, until - Date.now()));
          return original(...args);
        });
        setTimeout(() => {
          ipcMain.removeHandler(name);
          ipcMain.handle(name, original as Parameters<typeof ipcMain.handle>[1]);
        }, span + 30_000);
      },
      [channel, ms, fail] as const,
    );
  };
  try {
    launched = await launchApp({
      isolated: false,
      work,
      args: ['--lang=de-DE'],
      env: {
        SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
        PARTBUDDY_SOLIDCRAFT_PORT: '7959',
        PARTBUDDY_PROJECTS_DIR: join(work, 'projects'),
        PARTBUDDY_START_PAGE: '1',
        PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
        PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
      },
    });
    const { app, page } = launched;
    await fit(app, page, 1440, 900);
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 90_000 });
    const home = page.getByTestId('home-page');
    const chip = page.getByTestId('print-check');
    const panel = page.getByTestId('print-check-panel');
    const settled = async () => {
      await expect(chip).not.toHaveAttribute('data-measuring', { timeout: 90_000 });
      await page.waitForTimeout(2500);
      await page.mouse.move(700, 450);
    };
    const openPanel = async () => {
      if (!(await panel.isVisible())) await chip.click();
      await expect(panel).toBeVisible();
      await page.waitForTimeout(400);
    };
    const closePanel = async () => {
      await expect(async () => {
        await page.keyboard.press('Escape');
        await expect(panel).toBeHidden({ timeout: 1000 });
      }).toPass({ timeout: 15_000 });
    };
    const chipAndPanel = async (name: string) => {
      await region(app, page, '[data-testid="print-check"]', `print-chip-${name}`);
      await state(app, page, `${name}-popover`, openPanel, closePanel);
    };

    // A wall holder: one body, as it comes.
    await home.locator('[data-template="wallHolder"]').click();
    await expect(home).toHaveCount(0, { timeout: 90_000 });
    await expect(chip).toBeVisible({ timeout: 90_000 });
    await settled();
    await chipAndPanel(`01-${(await chip.getAttribute('data-status')) ?? 'ready'}`);
    // The material list open in the popover.
    await state(
      app,
      page,
      '02-material-list',
      async () => {
        await openPanel();
        await panel.getByTestId('check-material').getByRole('button').click();
        await expect(page.getByTestId('check-material-option').first()).toBeVisible();
      },
      async () => {
        await page.keyboard.press('Escape');
        await closePanel();
      },
    );

    // The housing: several parts, so the gaps are measured.
    await page.getByTestId('home-button').click();
    await home.locator('[data-template="housing"]').click();
    await expect(home).toHaveCount(0, { timeout: 90_000 });
    await expect(page.getByTestId('structure-body').first()).toBeVisible({ timeout: 60_000 });
    await settled();
    await chipAndPanel(`03-${(await chip.getAttribute('data-status')) ?? 'ready'}`);

    // Still measuring: the gaps held back while another material is checked.
    const material = async (name: RegExp) => {
      await openPanel();
      await panel.getByTestId('check-material').getByRole('button').click();
      await page.getByTestId('check-material-option').filter({ hasText: name }).first().click();
      await closePanel();
    };
    await tamper(app, 'design:clearance', 120_000, false);
    await material(/^PETG/);
    await expect(chip).toHaveAttribute('data-measuring', 'true', { timeout: 30_000 });
    await page.waitForTimeout(1500);
    await page.mouse.move(700, 450);
    await region(app, page, '[data-testid="print-check"]', 'print-chip-04-measuring');
    await state(app, page, '04-measuring-popover', openPanel, closePanel);
  } finally {
    await launched?.close().catch(() => undefined);
  }

  // A fresh window for the failed measure and the rest: the held measure above stays in the old one.
  try {
    launched = await launchApp({
      isolated: false,
      work,
      args: ['--lang=de-DE'],
      env: {
        SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
        PARTBUDDY_SOLIDCRAFT_PORT: '7959',
        PARTBUDDY_PROJECTS_DIR: join(work, 'projects'),
        PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
        PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
      },
    });
    const { app, page } = launched;
    await fit(app, page, 1440, 900);
    const chip = page.getByTestId('print-check');
    const panel = page.getByTestId('print-check-panel');
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 90_000 });
    const home = page.getByTestId('home-page');
    if (await home.isVisible()) await home.getByTestId('home-tile').first().click();
    await expect(page.getByTestId('structure-body').first()).toBeVisible({ timeout: 90_000 });
    const settled = async () => {
      await expect(chip).not.toHaveAttribute('data-measuring', { timeout: 90_000 });
      await page.waitForTimeout(2500);
      await page.mouse.move(700, 450);
    };
    await settled();
    const openPanel = async () => {
      if (!(await panel.isVisible())) await chip.click();
      await expect(panel).toBeVisible();
      await page.waitForTimeout(400);
    };
    const closePanel = async () => {
      await expect(async () => {
        await page.keyboard.press('Escape');
        await expect(panel).toBeHidden({ timeout: 1000 });
      }).toPass({ timeout: 15_000 });
    };
    const chipAndPanel = async (name: string) => {
      await region(app, page, '[data-testid="print-check"]', `print-chip-${name}`);
      await state(app, page, `${name}-popover`, openPanel, closePanel);
    };
    await tamper(app, 'design:clearance', 20_000, true);
    await openPanel();
    await panel.getByTestId('check-material').getByRole('button').click();
    await page.getByTestId('check-material-option').filter({ hasText: /^PLA/ }).first().click();
    await closePanel();
    await expect(chip).toHaveAttribute('data-unmeasured', /clearance/, { timeout: 60_000 });
    await settled();
    await chipAndPanel('05-measure-failed');
    // The failing window is over before the next change.
    await page.waitForTimeout(5000);

    // Not ready: a printer too small for the housing.
    await page.evaluate(async () => {
      const print = (globalThis as unknown as { partbuddy: { print: { settings: () => Promise<{ printers: { bed: number[] }[] }>; saveSettings: (settings: unknown) => Promise<unknown> } } }).partbuddy.print;
      const settings = await print.settings();
      await print.saveSettings({ ...settings, printers: settings.printers.map((printer) => ({ ...printer, bed: [50, 50, 50] })) });
    });
    await expect(chip).toHaveAttribute('data-status', 'block', { timeout: 60_000 });
    await settled();
    await chipAndPanel('06-block');

    // The export menu and the question before a red export.
    const exportMenu = async () => {
      await page.getByTestId('export').click();
      await expect(page.getByTestId('export-3mf')).toBeVisible();
      await page.waitForTimeout(1500);
    };
    const escapeMenu = async () => {
      await expect(async () => {
        await page.keyboard.press('Escape');
        await expect(page.getByTestId('export-3mf')).toHaveCount(0, { timeout: 1000 });
      }).toPass({ timeout: 15_000 });
    };
    await state(app, page, '07-export-menu', exportMenu, escapeMenu);
    await state(
      app,
      page,
      '08-export-confirm',
      async () => {
        await exportMenu();
        await page.getByTestId('export-3mf').click();
        await expect(page.getByTestId('export-confirm')).toBeVisible();
      },
      () => page.getByTestId('export-confirm-cancel').click(),
    );
    await page.evaluate(async () => {
      const print = (globalThis as unknown as { partbuddy: { print: { settings: () => Promise<{ printers: { bed: number[] }[] }>; saveSettings: (settings: unknown) => Promise<unknown> } } }).partbuddy.print;
      const settings = await print.settings();
      await print.saveSettings({ ...settings, printers: settings.printers.map((printer) => ({ ...printer, bed: [256, 256, 256] })) });
    });
    await settled();
    await region(app, page, 'footer', 'print-09-statusbar-1440');
    await fit(app, page, 1024, 640);
    await region(app, page, 'footer', 'print-09-statusbar-1024');
    await fit(app, page, 1440, 900);

    // Settings › Printer and material: printers, materials, the catalog, the extra checks.
    const dialog = page.getByTestId('print-profiles');
    const settings = async () => {
      if (!(await dialog.isVisible())) {
        await page.getByTestId('settings').click();
        await page.getByTestId('settings-print').click();
      }
      await expect(dialog.getByTestId('printer-in-use')).toBeVisible();
      await page.mouse.move(700, 20);
    };
    const leave = async () => {
      await expect(async () => {
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0, { timeout: 1000 });
      }).toPass({ timeout: 15_000 });
    };
    await state(app, page, '10-settings-printer', settings, leave);
    await state(
      app,
      page,
      '11-settings-material',
      async () => {
        await settings();
        await dialog.getByTestId('print-tab-material').click();
        await dialog.getByTestId('material-fit-turn').scrollIntoViewIfNeeded();
      },
      leave,
    );
    await state(
      app,
      page,
      '12-settings-checks',
      async () => {
        await settings();
        await dialog.getByTestId('hints-smallHole').scrollIntoViewIfNeeded();
      },
      leave,
    );
    await state(
      app,
      page,
      '13-catalog',
      async () => {
        await settings();
        await dialog.getByTestId('print-tab-printer').click();
        await dialog.getByTestId('printers-add').click();
        await expect(page.getByTestId('printer-catalog')).toBeVisible();
        await page.keyboard.type('prusa');
        await page.waitForTimeout(500);
      },
      async () => {
        await page.keyboard.press('Escape');
        await leave();
      },
    );

    // The tolerance assistant, step by step, and the question before readings are lost.
    const tolerance = (steps: number, fill = false) => async () => {
      await settings();
      await dialog.getByTestId('print-tab-material').click();
      await dialog.getByTestId('tolerance-start').click();
      const assistant = page.getByTestId('tolerance-assistant');
      for (let i = 0; i < steps; i += 1) {
        if (i === 2 && fill) {
          // German numbers: the window is German.
          for (const [size, measured] of [['3', '2,75'], ['5', '4,75'], ['8', '7,75'], ['10', '9,75']] as const) {
            const field = assistant.getByTestId(`tolerance-hole-${size}`).getByRole('textbox');
            await field.fill(measured);
            await field.press('Tab');
          }
        }
        await assistant.getByTestId('tolerance-next').click();
      }
      // The test pieces' picture is drawn by SolidCraft: wait for it, or for its failure.
      if (steps === 1) await expect(assistant.getByTestId('tolerance-picture').or(assistant.getByTestId('tolerance-picture-failed'))).toBeVisible({ timeout: 90_000 });
      await page.waitForTimeout(800);
      await page.mouse.move(700, 20);
    };
    const away = async () => {
      if ((await page.getByTestId('tolerance-discard').count()) > 0) await page.getByTestId('tolerance-discard-confirm').click();
      else if ((await page.getByTestId('tolerance-assistant').count()) > 0) {
        await page.getByTestId('tolerance-cancel').click();
        if ((await page.getByTestId('tolerance-discard').count()) > 0) await page.getByTestId('tolerance-discard-confirm').click();
      }
      await leave();
    };
    await state(app, page, '14-tolerance-1-material', tolerance(0), away);
    await state(app, page, '15-tolerance-2-pieces', tolerance(1), away);
    await state(app, page, '16-tolerance-3-results', tolerance(2), away);
    await state(app, page, '17-tolerance-4-preview', tolerance(3, true), away);
    await state(
      app,
      page,
      '18-tolerance-discard',
      async () => {
        await tolerance(3, true)();
        await page.getByTestId('tolerance-cancel').click();
        await expect(page.getByTestId('tolerance-discard')).toBeVisible();
      },
      away,
    );
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

// UI 2027, A18: notes (tab, new, card, change, deleted with undo) and versions (empty, list, compare, restore
// question, a failed read) at 1440 and 1024 px, light and dark. Same opt-in as above.
test('notes and versions after the target picture', async () => {
  test.setTimeout(15 * 60_000);
  mkdirSync(folder ?? '', { recursive: true });
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-notes-shots-'));
  let launched: LaunchedApp | null = null;
  const fit = async (app: ElectronApplication, page: Page, width: number, height: number) => {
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
    // The project panel opens at 1024, unless a dialog covers it (a click there would close the dialog).
    const expand = page.getByTestId('project-expand');
    const covered = (await page.locator('[role="dialog"]:not([data-testid="note-card"]), [role="alertdialog"]').count()) > 0;
    if (!covered && (await expand.isVisible())) await expand.click();
  };
  // Each state at 1440 (with the panel alone for the notes) and at 1024; `open` brings back what a resize closed.
  const state = async (app: ElectronApplication, page: Page, name: string, open?: () => Promise<void>, panel = false) => {
    await open?.();
    await shot(app, page, `${name}-1440x900`);
    if (panel) await region(app, page, '[data-testid="panel-project"]', `${name}-panel`);
    await fit(app, page, 1024, 640);
    await open?.();
    await shot(app, page, `${name}-1024x640`);
    await fit(app, page, 1440, 900);
  };
  try {
    launched = await launchApp({
      isolated: false,
      work,
      args: ['--lang=de-DE'],
      env: {
        SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
        PARTBUDDY_SOLIDCRAFT_PORT: '7958',
        PARTBUDDY_PROJECTS_DIR: join(work, 'projects'),
        PARTBUDDY_START_PAGE: '1',
        PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
        PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
      },
    });
    const { app, page } = launched;
    await fit(app, page, 1440, 900);
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 90_000 });
    const home = page.getByTestId('home-page');
    await home.locator('[data-template="housing"]').click();
    await expect(home).toHaveCount(0, { timeout: 90_000 });
    await expect(page.getByTestId('structure-body').first()).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId('print-check')).not.toHaveAttribute('data-measuring', { timeout: 60_000 });
    await page.waitForTimeout(3000);
    const viewport = await page.getByTestId('viewport').boundingBox();
    if (!viewport) throw new Error('viewport not visible');
    const pickFace = async (from: number) => {
      const bar = page.getByTestId('selection-bar');
      for (let y = 0.35; y <= 0.65; y += 0.05) {
        for (let x = from; x <= 0.75; x += 0.05) {
          await page.keyboard.press('Escape');
          await page.mouse.click(viewport.x + viewport.width * x, viewport.y + viewport.height * y);
          await page.waitForTimeout(250);
          if ((await bar.count()) > 0 && (await bar.getAttribute('data-kind')) === 'face') return;
        }
      }
      throw new Error('no face found');
    };

    // Notes: none yet, then a new one on a picked face.
    await page.getByTestId('project-tab-notes').click();
    await page.mouse.move(700, 450);
    await state(app, page, 'notes-01-empty', undefined, true);
    await pickFace(0.3);
    await page.getByTestId('note-empty-new').click();
    const text = page.getByTestId('note-new-text');
    await text.fill('Hier 3 mm Wand lassen – der Schraubenkopf sitzt darauf.');
    await state(app, page, 'notes-02-new', undefined, true);
    await page.keyboard.press('Control+Enter');
    await expect(page.getByTestId('note-row')).toHaveCount(1, { timeout: 30_000 });
    await pickFace(0.55);
    await page.getByTestId('note-new-start').click();
    await page.getByTestId('note-new-text').fill('Deckel klemmt, 0,2 mm Luft geben');
    await page.keyboard.press('Control+Enter');
    await expect(page.getByTestId('note-row')).toHaveCount(2, { timeout: 30_000 });
    await page.keyboard.press('Escape');
    await page.mouse.move(700, 450);
    await state(app, page, 'notes-03-list', undefined, true);

    // The card at the pin, opened from the list; then changing a note in the list.
    const card = async () => {
      await page.getByTestId('note-row').first().click();
      await expect(page.getByTestId('note-card')).toBeVisible();
      await page.waitForTimeout(1200);
    };
    await state(app, page, 'notes-04-card', card);
    const edit = async () => {
      const field = page.getByTestId('note-row-edit-text');
      if ((await field.count()) === 0) {
        await page.getByTestId('note-row').nth(1).focus();
        await page.keyboard.press('F2');
      } else await field.focus();
      await expect(field).toBeFocused();
    };
    await state(app, page, 'notes-05-edit', edit, true);
    await page.keyboard.press('Escape');

    // Deleted from the card: the notice offers to undo it.
    await card();
    await page.getByTestId('note-card').getByTestId('note-delete').click();
    await expect(page.getByTestId('notice-undo')).toBeVisible();
    await page.mouse.move(700, 450);
    await shot(app, page, 'notes-06-deleted-1440x900');
    await fit(app, page, 1024, 640);
    await shot(app, page, 'notes-06-deleted-1024x640');
    await fit(app, page, 1440, 900);
    await page.getByTestId('notice-undo').click();
    await expect(page.getByTestId('note-row')).toHaveCount(2, { timeout: 30_000 });

    // The states a real design brings now and then: from the file, lost its place, unclear, removed by undo, unreadable.
    const real = await page.evaluate(() => (globalThis as unknown as { partbuddy: { notes: { current: () => Promise<{ notes: { world: number[]; body: string }[] }> } } }).partbuddy.notes.current());
    const anchor = real.notes[0];
    if (!anchor) throw new Error('no note');
    const base = { kind: 'face', body: anchor.body, target: null, world: anchor.world, created: '2026-12-05T10:00:00Z' };
    await app.evaluate(({ BrowserWindow }, state) => BrowserWindow.getAllWindows()[0]?.webContents.send('notes:changed', state), {
      documentId: null,
      notes: [
        { ...base, id: 'shot01', text: 'Hier 3 mm Wand lassen – der Schraubenkopf sitzt darauf.', status: 'attached', own: true },
        { ...base, id: 'shot02', text: 'Kante für den Druck anfasen', status: 'attached', own: false },
        { ...base, id: 'shot03', text: 'Bohrung war hier, vor dem Umbau', status: 'orphaned', own: true },
        { ...base, id: 'shot04', text: 'Rippe innen verstärken', status: 'ambiguous', own: true },
      ],
      restorable: [{ id: 'shot05', text: 'Deckel klemmt, 0,2 mm Luft geben', target: null }],
      unreadable: 1,
    });
    await expect(page.getByTestId('note-row')).toHaveCount(4);
    await page.mouse.move(700, 450);
    await state(app, page, 'notes-07-states', undefined, true);

    // Versions: none yet, two saved, the older compared with now, the question before restoring.
    const dialog = page.getByTestId('versions-dialog');
    const versions = async () => {
      if ((await dialog.count()) === 0) await page.getByTestId('versions-button').click();
      await expect(dialog).toBeVisible();
      await page.waitForTimeout(600);
    };
    await state(app, page, 'versions-01-empty', versions);
    await versions();
    await dialog.getByTestId('version-name').fill('Vor dem Deckel');
    await dialog.getByTestId('version-save').click();
    await expect(dialog.getByTestId('version')).toHaveCount(1, { timeout: 30_000 });
    await page.keyboard.press('Escape');
    await page.getByTestId('project-tab-parameters').click();
    const parameter = page.getByTestId('parameters').getByTestId('parameter').first();
    await parameter.dblclick();
    const field = page.getByTestId('parameter-field').getByRole('textbox');
    await field.fill('85');
    await field.press('Enter');
    await page.waitForTimeout(4000);
    await versions();
    await dialog.getByTestId('version-name').fill('Länger, mit Senkbohrungen');
    await dialog.getByTestId('version-save').click();
    await expect(dialog.getByTestId('version')).toHaveCount(2, { timeout: 30_000 });
    await state(app, page, 'versions-02-list', versions);
    const compare = async () => {
      await versions();
      await dialog.getByTestId('version').nth(1).click();
      if ((await dialog.getByTestId('version-changes').count()) === 0) await dialog.getByTestId('version-compare').click();
      await expect(dialog.getByTestId('version-change').first()).toBeVisible({ timeout: 60_000 });
    };
    await state(app, page, 'versions-03-compare', compare);
    const restore = async () => {
      await versions();
      if ((await page.getByTestId('version-restore-dialog').count()) === 0) await dialog.getByTestId('version-restore').click();
      await expect(page.getByTestId('version-restore-dialog')).toBeVisible();
      await page.waitForTimeout(400);
    };
    await state(app, page, 'versions-04-restore', restore);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('version-restore-dialog')).toHaveCount(0);
    // "More" at a version, and naming it in place.
    const more = async () => {
      await versions();
      if ((await page.getByTestId('version-rename').count()) === 0) await dialog.getByTestId('version-more').click();
      await expect(page.getByTestId('version-rename')).toBeVisible();
      await page.waitForTimeout(400);
    };
    await state(app, page, 'versions-06-more', more);
    await page.keyboard.press('Escape');
    const rename = async () => {
      await versions();
      if ((await dialog.getByTestId('version-rename-input').count()) === 0) {
        await dialog.getByTestId('version-more').click();
        await page.getByTestId('version-rename').click();
      }
      await expect(dialog.getByTestId('version-rename-input')).toBeVisible();
    };
    await state(app, page, 'versions-07-rename', rename);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    // A read that fails says so, with "Erneut versuchen" (the list's handler replaced for the picture).
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler('project:versions');
      ipcMain.handle('project:versions', () => {
        throw new Error('EBUSY: resource busy or locked');
      });
    });
    const failed = async () => {
      await versions();
      await expect(dialog.getByTestId('versions-load-failed')).toBeVisible();
    };
    await state(app, page, 'versions-05-failed', failed);
  } finally {
    await launched?.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

// UI 2027, A19a: the states the blocks above do not reach: the effort's segments in the chip's menu once a model pins the
// chat, and the settings in Windows' contrast theme (forced colours). Same opt-in as above.
test('a19a: the effort choice and the settings in forced colours', async () => {
  test.setTimeout(5 * 60_000);
  mkdirSync(folder ?? '', { recursive: true });
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-a19a-shots-'));
  let launched: LaunchedApp | null = null;
  try {
    launched = await launchApp({ work, args: ['--lang=de-DE'] });
    const { app, page } = launched;
    const menu = page.getByTestId('agent-menu');
    await page.getByTestId('agent-status').click();
    await menu.getByTestId('model-option').filter({ hasText: 'Sonnet 9' }).click();
    await expect(menu.getByTestId('effort-option').first()).toBeVisible();
    await page.mouse.move(2, 600);
    await shot(app, page, 'a19a-01-effort');
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await page.getByTestId('settings').click();
    await expect(page.getByTestId('settings-dialog')).toBeVisible();
    await page.emulateMedia({ forcedColors: 'active' });
    await page.mouse.move(2, 600);
    await shot(app, page, 'a19a-02-settings-forced');
    // The assistant's routes: in a contrast theme the radio's dot alone says which one is chosen.
    await page.getByTestId('settings-assistant').click();
    await expect(page.getByTestId('settings-assistant')).toHaveAttribute('aria-selected', 'true');
    await page.mouse.move(2, 600);
    await shot(app, page, 'a19a-03-settings-assistant-forced');
  } finally {
    await launched?.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

test('b6: tools, "More", the 3D view menu, the bar at the selection and the view cube after the target pictures', async () => {
  test.setTimeout(10 * 60_000);
  mkdirSync(folder ?? '', { recursive: true });
  // The test's stand-in with two parts and a joint: every tool shows, and at 1024 px some go under "More".
  const launched = await launchApp();
  const fake = new FakeSolidCraft({ controlDir: launched.controlDir });
  fake.bodies = ['CableClip', 'Second clip'];
  fake.joints = [{ id: 9, name: 'Scharnier', type: 'revolute', values: [{ name: 'angle', unit: 'deg', value: 0, limits: [-180, 0] }] }];
  try {
    await fake.start();
    const { app, page } = launched;
    await lookAgain(page);
    await page.getByTestId('settings').click();
    await page.getByTestId('settings-dialog').getByTestId('settings-language').getByRole('button').click();
    await page.getByRole('option', { name: 'Deutsch' }).click();
    await expect(page.getByTestId('settings-dialog').getByRole('heading', { name: 'Einstellungen' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('mesh-summary')).toContainText('2 Körper');
    const take = (name: string) => shot(app, page, `b6-${name}`);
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
      await page.waitForTimeout(1200);
    };
    for (const [width, height] of [
      [1440, 900],
      [1024, 640],
    ] as const) {
      await size(width, height);
      await page.mouse.move(0, 0);
      await take(`${String(width)}-tools`);
      if (width === 1024) {
        // The chat as wide as it gets: the view at its narrowest, "More" takes what does not fit.
        await showAssistant(page);
        await page.getByRole('separator', { name: /Chat/ }).focus();
        await page.keyboard.press('End');
        await page.waitForTimeout(600);
        await page.getByTestId('view-tools-more').click();
        await expect(page.getByTestId('view-tools-more-menu')).toBeVisible();
        await take('1024-more');
        await page.keyboard.press('Escape');
        await page.getByRole('separator', { name: /Chat/ }).dblclick();
      }
      // A flat face: its bar, then its menu.
      const view = await page.getByTestId('viewport').boundingBox();
      if (!view) throw new Error('viewport not visible');
      let at = { x: 0, y: 0 };
      await expect(async () => {
        for (const [x, y] of [[0.5, 0.6], [0.45, 0.65], [0.6, 0.6], [0.55, 0.7], [0.4, 0.6], [0.5, 0.5]] as const) {
          at = { x: view.x + view.width * x, y: view.y + view.height * y };
          await page.mouse.click(at.x, at.y);
          await page.waitForTimeout(200);
          if (/^Ebene/.test((await page.getByTestId('selected-face').textContent().catch(() => '')) ?? '')) return;
        }
        throw new Error('no flat face hit yet');
      }).toPass({ timeout: 45_000 });
      // The dock folded, so the bar and the part are what the picture shows.
      if ((await page.getByTestId('hud-fold').getAttribute('aria-expanded')) === 'true') await page.getByTestId('hud-fold').click();
      await page.mouse.move(view.x + 30, view.y + 170);
      await take(`${String(width)}-bar`);
      // Esc first: the dock of the pick may lie over the spot; the right click picks it again.
      await page.keyboard.press('Escape');
      await page.mouse.click(at.x, at.y, { button: 'right' });
      await expect(page.getByTestId('view-menu')).toBeVisible();
      await page.getByTestId('view-menu').getByRole('menuitem').first().hover();
      await take(`${String(width)}-menu-face`);
      await page.keyboard.press('Escape');
      await page.mouse.click(view.x + 40, view.y + 140, { button: 'right' });
      await expect(page.getByTestId('view-menu')).toBeVisible();
      await page.getByTestId('view-menu-display').hover();
      await page.waitForTimeout(600);
      await take(`${String(width)}-menu-empty`);
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      // The view cube: an edge zone under the pointer, then the home view's tooltip (a press on the status bar first: no
      // focus ring left on the view from the keys).
      await page.locator('footer').click({ position: { x: 2, y: 2 } });
      await page.locator('#view-cube [data-face="top"] button').nth(7).hover();
      await take(`${String(width)}-cube-hover`);
      await page.getByTestId('view-home').hover();
      await expect(page.getByRole('tooltip')).toBeVisible();
      await take(`${String(width)}-cube-home`);
      await page.getByTestId('projection').hover();
      await expect(page.getByRole('tooltip')).toBeVisible();
      await take(`${String(width)}-cube-projection`);
    }
    // A wide view: the tools say their names beside the symbols.
    await page.keyboard.press('Escape');
    await size(1920, 1080);
    await page.mouse.move(0, 0);
    await take('1920-tools');
  } finally {
    await launched.close();
    await fake.stop();
  }
});
