import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';

import { forceRenderError } from './crash';
import { launchApp, type LaunchedApp, projectTab } from './launch';

// UI/UX audit (2026-11-09): every surface of the inventory (docs/audits/ui-inventar-*.md) opened in
// the real app with a headless SolidCraft and the fake Claude, pictured light and dark at 960×600
// and 1440×900, with axe (WCAG 2.2 AA), console errors, clipped texts and the app's log per run.
// Opt in with PARTBUDDY_AUDIT set to the folder the pictures go to, and PARTBUDDY_E2E_SOLIDCRAFT=1.
const folder = process.env.PARTBUDDY_AUDIT;
test.skip(!folder || process.env.PARTBUDDY_E2E_SOLIDCRAFT !== '1', 'audit pictures; set PARTBUDDY_AUDIT to a folder and PARTBUDDY_E2E_SOLIDCRAFT=1');

const RUNS = [
  { name: 'de-narrow', lang: 'de', width: 960, height: 600, port: '7941' },
  { name: 'de-wide', lang: 'de', width: 1440, height: 900, port: '7942' },
  { name: 'en-narrow', lang: 'en', width: 960, height: 600, port: '7943' },
  // Full HD, maximised at 100 % (the taskbar takes 48 px): how most people see the app.
  { name: 'de-fullhd', lang: 'de', width: 1920, height: 1032, port: '7947' },
] as const;

const fakeClaude = JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]);

interface Report {
  steps: Record<string, string>;
  axe: string[];
  console: string[];
  clipped: Record<string, string[]>;
  timings: Record<string, number>;
}

function newReport(): Report {
  return { steps: {}, axe: [], console: [], clipped: {}, timings: {} };
}

async function launch(work: string, port: string, extra: Record<string, string> = {}, args: string[] = []): Promise<LaunchedApp> {
  return launchApp({
    isolated: false,
    work,
    args,
    env: {
      SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
      PARTBUDDY_SOLIDCRAFT_PORT: port,
      PARTBUDDY_PROJECTS_DIR: join(work, 'projects'),
      PARTBUDDY_START_PAGE: '1',
      PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
      PARTBUDDY_CLAUDE_COMMAND: fakeClaude,
      ...extra,
    },
  });
}

/** Texts cut off by their box (ellipsis or hidden overflow), as the eye sees them. */
async function clippedTexts(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = [];
    for (const element of Array.from(document.querySelectorAll<HTMLElement>('body *'))) {
      if (element.children.length > 0 || !element.textContent.trim()) continue;
      const style = getComputedStyle(element);
      // Text for screen readers only is clipped on purpose: by class or a breakpoint (`@max-4xl:sr-only`), a 1 px box.
      if (style.visibility === 'hidden' || style.display === 'none' || element.closest('[aria-hidden="true"], .sr-only')) continue;
      const box = element.getBoundingClientRect();
      if (box.width <= 1 && box.height <= 1) continue;
      const wide = element.scrollWidth > element.clientWidth + 1 && style.overflowX !== 'visible';
      const tall = element.scrollHeight > element.clientHeight + 1 && style.overflowY !== 'visible' && style.overflowY !== 'auto' && style.overflowY !== 'scroll';
      if (wide || tall) found.push(element.textContent.trim().slice(0, 80));
    }
    return Array.from(new Set(found));
  });
}

/**
 * The whole window as Electron paints it. Playwright's screenshot cuts the picture to the CSS
 * viewport, which at an interface size other than 100 % is smaller than the window.
 */
async function capture(app: ElectronApplication, path: string): Promise<void> {
  const png = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0]?.webContents.capturePage())?.toPNG().toString('base64') ?? '');
  writeFileSync(path, Buffer.from(png, 'base64'));
}

function recorder(app: ElectronApplication, page: Page, report: Report, dir: string) {
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') report.console.push(`${message.type()}: ${message.text().slice(0, 300)}`);
  });
  page.on('pageerror', (error) => report.console.push(`pageerror: ${error.message.slice(0, 300)}`));

  const shot = async (name: string) => {
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.waitForTimeout(450);
      await capture(app, join(dir, `${name}-${scheme}.png`));
      // Legacy mode: Electron cannot open the extra page axe uses for frames.
      const axe = await new AxeBuilder({ page })
        .setLegacyMode(true)
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        // The 3D canvas has no text; the fade-ins are off (reduced motion), so contrast is measured at rest.
        .exclude('canvas')
        .analyze()
        .catch((error: unknown) => {
          report.axe.push(`${name} ${scheme}: axe did not run: ${(error as Error).message.slice(0, 200)}`);
          return null;
        });
      if (axe) report.timings.axeChecks = (report.timings.axeChecks ?? 0) + 1;
      for (const violation of axe?.violations ?? []) {
        for (const node of violation.nodes.slice(0, 4)) report.axe.push(`${name} ${scheme}: ${violation.id} ${node.target.join(' ')} ${node.html.slice(0, 160)} — ${node.failureSummary?.split('\n')[1]?.trim() ?? ''}`.slice(0, 400));
      }
    }
    const clipped = await clippedTexts(page);
    if (clipped.length) report.clipped[name] = clipped;
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  };
  const step = async (name: string, run: () => Promise<unknown>) => {
    try {
      await run();
      await shot(name);
      report.steps[name] = 'ok';
    } catch (error) {
      report.steps[name] = (error as Error).message.split('\n')[0]?.slice(0, 300) ?? 'failed';
      await capture(app, join(dir, `${name}-failed.png`)).catch(() => undefined);
    }
    // Close only what the step opened: Escape also leaves the start page and ends the first start.
    const open = page.locator(':is([role="menu"], [role="listbox"], [role="dialog"], [role="alertdialog"], [data-testid="note-card"]):not([data-testid="first-start"], [data-testid="first-start"] *)');
    for (let tries = 0; tries < 3 && (await open.count()) > 0; tries += 1) {
      // A drawn sketch asks before it goes: answer "Discard" (UI 2027, A0).
      const discard = page.getByTestId('sketch-discard-confirm');
      if (await discard.isVisible().catch(() => false)) await discard.click().catch(() => undefined);
      await page.keyboard.press('Escape').catch(() => undefined);
      await page.waitForTimeout(200);
    }
    const size = page.viewportSize();
    if (size) await page.mouse.move(size.width - 4, size.height - 3).catch(() => undefined);
  };
  return { shot, step };
}

async function toGerman(page: Page): Promise<void> {
  await page.getByTestId('settings').click();
  const dialog = page.getByTestId('settings-dialog');
  const language = dialog.getByTestId('settings-language').getByRole('button');
  await language.click();
  await page.getByRole('option', { name: 'Deutsch' }).click();
  await expect(dialog.getByRole('heading', { name: 'Einstellungen' })).toBeVisible();
  // Esc once the list has closed and the focus is back in the dialog, so it closes the settings.
  await expect(language).toBeFocused();
  await page.keyboard.press('Escape');
}

/** Picks a face or an edge near the middle of the view and tells where it was clicked. */
async function pick(page: Page, kind: 'face' | 'edge'): Promise<[number, number]> {
  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('viewport not visible');
  const bar = page.getByTestId('selection-bar');
  // Frame the part first: after the assistant's turns it may sit off centre and the scan missed it (04.12.2026).
  await page.keyboard.press('Escape');
  await page.keyboard.press('f');
  await page.waitForTimeout(800);
  for (let y = 0.35; y <= 0.65; y += 0.05) {
    for (let x = 0.3; x <= 0.7; x += kind === 'face' ? 0.05 : 0.006) {
      await page.keyboard.press('Escape');
      await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
      await page.waitForTimeout(kind === 'face' ? 250 : 50);
      // The bar may go between two reads when the click picked nothing.
      if ((await bar.getAttribute('data-kind', { timeout: 100 }).catch(() => null)) === kind) return [box.x + box.width * x, box.y + box.height * y];
    }
  }
  throw new Error(`no ${kind} found`);
}

async function send(page: Page, text: string): Promise<void> {
  await page.getByTestId('composer').getByRole('textbox').first().fill(text);
  await page.getByTestId('composer-send').click();
}

async function turnEnded(page: Page): Promise<void> {
  await expect(page.getByTestId('composer-stop')).toBeHidden({ timeout: 60_000 });
  await page.waitForTimeout(800);
}

async function hover(locator: Locator): Promise<void> {
  // React Aria opens a tooltip on hover only after a pointer press (after keys it waits for one): a press on the empty
  // status bar gives it one without changing anything.
  await locator
    .page()
    .locator('footer')
    .click({ position: { x: 2, y: 2 }, timeout: 2000 })
    .catch(() => undefined);
  await locator.hover();
  await locator.page().waitForTimeout(900);
}

function finish(report: Report, dir: string, work: string): void {
  if (existsSync(join(work, 'partbuddy.log'))) copyFileSync(join(work, 'partbuddy.log'), join(dir, 'partbuddy.log'));
  writeFileSync(join(dir, 'report.json'), JSON.stringify(report, null, 2));
}

/** Ends this run's SolidCraft hard (as in e2e/usability.spec.ts), so the app shows its lost and not-running states. */
function killSolidCraft(work: string): void {
  const command = `Get-CimInstance Win32_Process -Filter "Name like 'solid%'" | Where-Object { $_.CommandLine.Contains('${work.replace(/'/g, "''")}') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force; $_.ProcessId }`;
  if (!execFileSync('pwsh', ['-NoProfile', '-Command', command], { encoding: 'utf8' }).trim()) throw new Error(`no SolidCraft for ${work} found`);
}

/** An event of the main process as the renderer receives it (preload `subscribe`), for states no fake turn produces. */
async function emit(app: ElectronApplication, channel: string, payload: unknown): Promise<void> {
  await app.evaluate(({ BrowserWindow }, message) => BrowserWindow.getAllWindows()[0]?.webContents.send(message.channel, message.payload), { channel, payload });
}

/**
 * For `windowMs` every call on `channel` waits `delayMs` and then fails with `message`; afterwards the real handler
 * answers again (Electron keeps it in `ipcMain._invokeHandlers`). Pictures loading and failure states (UI 2027, A7).
 */
async function failFor(app: ElectronApplication, channel: string, windowMs: number, delayMs: number, message: string): Promise<void> {
  await app.evaluate(
    ({ ipcMain }, { channel: name, windowMs: span, delayMs: delay, message: text }) => {
      const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...args: unknown[]) => unknown> })._invokeHandlers;
      const original = handlers.get(name);
      if (!original) return;
      const until = Date.now() + span;
      ipcMain.removeHandler(name);
      ipcMain.handle(name, async (...args: unknown[]) => {
        if (Date.now() > until) return original(...args);
        await new Promise((resolve) => setTimeout(resolve, delay));
        throw new Error(text);
      });
      setTimeout(() => {
        ipcMain.removeHandler(name);
        ipcMain.handle(name, original as Parameters<typeof ipcMain.handle>[1]);
      }, span + delay + 1000);
    },
    { channel, windowMs, delayMs, message },
  );
}

/** The next call on `channel` gets this answer, the ones after it the real handler's again: a state that takes another program to reach. */
async function answerOnce(app: ElectronApplication, channel: string, answer: unknown): Promise<void> {
  await app.evaluate(
    ({ ipcMain }, { channel: name, answer: reply }) => {
      const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...args: unknown[]) => unknown> })._invokeHandlers;
      const original = handlers.get(name);
      if (!original) throw new Error(`no handler for ${name}`);
      ipcMain.removeHandler(name);
      ipcMain.handle(name, () => {
        ipcMain.removeHandler(name);
        ipcMain.handle(name, original as Parameters<typeof ipcMain.handle>[1]);
        return reply;
      });
    },
    { channel, answer },
  );
}

/** Drags files over the chat's input and, with `drop`, lets go of them there (as in the contract test). */
async function dragOnComposer(page: Page, file: { name: string; type: string; data: number[] }, kinds: string[]): Promise<void> {
  await page.getByTestId('composer').getByRole('textbox').first().evaluate(
    (field, { file: picked, kinds: types }) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([new Uint8Array(picked.data)], picked.name, { type: picked.type }));
      for (const type of types) field.dispatchEvent(new DragEvent(type, { dataTransfer: transfer, bubbles: true, cancelable: true }));
    },
    { file, kinds },
  );
}

for (const run of RUNS) {
  test(`audit: every surface (${run.name})`, async () => {
    test.setTimeout(30 * 60_000);
    const dir = join(folder ?? '', run.name);
    mkdirSync(dir, { recursive: true });
    const work = mkdtempSync(join(tmpdir(), 'partbuddy-audit-'));
    const report = newReport();
    let launched: LaunchedApp | null = null;
    try {
      launched = await launch(work, run.port, { PARTBUDDY_FIRST_START: '1' });
      const { app, page } = launched;
      await app.evaluate(({ BrowserWindow }, { width, height }) => BrowserWindow.getAllWindows()[0]?.setSize(width, height), run);
      const { step } = recorder(app, page, report, dir);

      // Erststart, before the language switch (it starts in the system language).
      const setup = page.getByTestId('first-start');
      for (const index of [1, 2, 3, 4]) {
        await step(`first-start-${String(index)}`, async () => {
          await expect(setup).toBeVisible({ timeout: 30_000 });
        });
        await setup.getByTestId('first-start-next').click().catch(() => undefined);
      }
      await setup.getByTestId('first-start-skip').click().catch(() => undefined);
      await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 90_000 });
      if (run.lang === 'de') await toGerman(page);

      // Startseite.
      const home = page.getByTestId('home-page');
      await step('home-empty', () => expect(home).toBeVisible());
      await step('tooltip-home-new', () => hover(home.getByTestId('home-new')));
      for (const id of ['housing', 'hingedBox']) {
        if ((await home.count()) === 0) await page.getByTestId('home-button').click();
        const started = Date.now();
        await home.locator(`[data-template="${id}"]`).click();
        await expect(home).toHaveCount(0, { timeout: 90_000 });
        report.timings[`template-${id}-ms`] = Date.now() - started;
        await page.waitForTimeout(2000);
      }
      await step('home-projects', async () => {
        await page.getByTestId('home-button').click();
        await expect(home.getByTestId('home-tile')).not.toHaveCount(0);
      });
      // There is an order to choose only once there are projects.
      await step('home-sort', async () => {
        await home.getByTestId('home-sort').click();
        await expect(page.getByTestId('home-sort-option').first()).toBeVisible();
      });
      await step('home-tile-hover', () => hover(home.getByTestId('home-tile').first()));
      await step('home-tile-menu', async () => {
        await home.getByTestId('home-tile').first().hover();
        await home.getByTestId('home-tile-menu').first().click();
        await expect(page.getByRole('menu')).toBeVisible();
      });
      // The tile's context menu (A4): at the pointer after a right click, at the tile after Shift+F10.
      await step('home-tile-context', async () => {
        const box = await home.getByTestId('home-tile').first().boundingBox();
        if (!box) throw new Error('tile not visible');
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 3, { button: 'right' });
        await expect(page.getByTestId('home-tile-context')).toBeVisible();
      });
      await step('home-tile-context-keys', async () => {
        await home.getByTestId('home-tile').first().focus();
        await page.keyboard.press('Shift+F10');
        await expect(page.getByTestId('home-tile-context')).toBeVisible();
      });
      await step('home-tags-dialog', async () => {
        await home.getByTestId('home-tile-menu').first().click();
        await page.getByTestId('home-tile-tags').first().click({ timeout: 3000 }).catch(async () => {
          await page.getByRole('menuitem').filter({ hasText: /Tag|Schlagw/ }).first().click();
        });
        await expect(page.getByTestId('project-tags-dialog')).toBeVisible();
        await page.getByTestId('project-tags-input').fill('Werkstatt, Halter');
      });
      await step('home-search', () => home.getByTestId('home-search').fill('Box'));
      await step('home-no-match', async () => {
        await home.getByTestId('home-search').fill('Rakete');
        await expect(home.getByTestId('home-no-match')).toBeVisible();
      });
      await home.getByTestId('home-search').fill('');
      // No question before the bin, Undo in the notice instead (UI 2027, A5): the second template project goes there.
      await step('notice-undo', async () => {
        await home.getByTestId('home-tile').last().hover();
        await home.getByTestId('home-tile-menu').last().click();
        await page.getByTestId('home-tile-trash').click();
        await expect(page.getByTestId('notice-undo')).toBeVisible();
        await page.mouse.move(4, 4);
      });
      await step('home-trash', async () => {
        await page.getByTestId('notice-close').click().catch(() => undefined);
        await home.getByTestId('home-trash-toggle').click();
        await page.waitForTimeout(300);
      });
      await step('home-scrolled', () => home.evaluate((element) => element.scrollTo(0, element.scrollHeight)));

      // Arbeitsbereich mit dem Gehäuse.
      await home.locator('[data-template="housing"]').click().catch(async () => home.getByTestId('home-tile').first().click());
      await expect(home).toHaveCount(0, { timeout: 90_000 });
      await expect(page.getByTestId('mesh-summary')).not.toBeEmpty({ timeout: 60_000 });
      await page.waitForTimeout(2000);
      await step('work', () => Promise.resolve());

      // Titelleiste und Menüs.
      await step('tooltip-home-button', () => hover(page.getByTestId('home-button')));
      // A locked button says why, on hover and on keyboard focus (UI 2027, A3).
      await step('tooltip-redo-locked', () => hover(page.getByTestId('redo')));
      await step('tooltip-undo-keys', () => hover(page.getByTestId('undo')));
      await step('tooltip-redo-focus', async () => {
        await page.getByTestId('undo').focus();
        await page.keyboard.press('Tab');
        await page.waitForTimeout(400);
      });
      await step('project-menu', async () => {
        await page.getByTestId('project-menu').click();
        await expect(page.getByRole('menu')).toBeVisible();
      });
      await step('project-rename-invalid', async () => {
        await page.getByTestId('project-menu').click();
        await page.getByTestId('project-rename').click();
        await page.getByTestId('project-name-input').fill('a/b');
        await page.waitForTimeout(300);
      });
      // A failure says what happened and what to do; the raw message waits under "Details" (UI 2027, A5).
      await step('notice-error', async () => {
        await app.evaluate(({ ipcMain }) => {
          ipcMain.removeHandler('design:export');
          ipcMain.handle('design:export', () => {
            throw new Error("EBUSY: resource busy or locked, open 'Gehäuse.3mf'");
          });
        });
        await page.getByTestId('export').click();
        await page.getByTestId('export-3mf').click();
        const go = page.getByTestId('export-confirm-go');
        if (await go.isVisible().catch(() => false)) await go.click();
        await page.getByTestId('notice-details').click();
        await expect(page.getByTestId('notice-detail')).toBeVisible();
      });
      await page.getByTestId('notice-close').click().catch(() => undefined);
      await step('versions-empty', async () => {
        await page.getByTestId('versions-button').click();
        await expect(page.getByTestId('versions-dialog')).toBeVisible();
      });
      await step('versions-one', async () => {
        await page.getByTestId('versions-button').click();
        await page.getByTestId('version-name').fill('Erster Druck mit einem sehr langen Namen, der nicht in die Zeile passt');
        await page.getByTestId('version-save').click();
        await expect(page.getByTestId('version')).not.toHaveCount(0);
      });
      await step('versions-restore-confirm', async () => {
        await page.getByTestId('versions-button').click();
        await page.getByTestId('version-restore').first().click();
        await page.waitForTimeout(300);
      });
      // Loading and failure states (A7): the settings while they load, the versions when they cannot be read.
      await step('settings-loading', async () => {
        await failFor(app, 'settings:general', 2000, 8000, 'EBUSY: resource busy or locked');
        await page.getByTestId('settings').click();
        await expect(page.getByTestId('settings-loading')).toBeVisible();
      });
      await page.waitForTimeout(9500);
      await step('versions-load-failed', async () => {
        await failFor(app, 'project:versions', 2000, 0, 'EBUSY: resource busy or locked');
        await page.getByTestId('versions-button').click();
        await expect(page.getByTestId('versions-load-failed')).toBeVisible();
      });
      await step('export-menu', async () => {
        await page.getByTestId('export').click();
        await expect(page.getByTestId('export-share')).toBeVisible();
        // The slicers are read when the menu opens: both pictures show them once they are there.
        await page.getByTestId('export-slicer').first().waitFor({ timeout: 5000 }).catch(() => undefined);
      });
      // Parts the slicer's project had are gone from the design: asked before they are lost there too.
      await step('slicer-loss', async () => {
        await answerOnce(app, 'design:slicers', [{ id: 'audit', name: 'Bambu Studio' }]);
        await answerOnce(app, 'design:send-to-slicer', { name: 'Bambu Studio', unverified: [], lost: { painted: ['Deckel'], dropped: ['Griff'] } });
        await page.getByTestId('export').click();
        await page.getByTestId('export-slicer').first().click();
        await expect(page.getByTestId('slicer-loss')).toBeVisible();
      });
      // An export that takes a while shows its progress until the result replaces it (UI 2027, A5).
      await step('notice-progress', async () => {
        await app.evaluate(({ ipcMain }) => {
          ipcMain.removeHandler('design:export');
          ipcMain.handle('design:export', (event) => {
            event.sender.send('project:file-picked', null);
            return new Promise((resolve) => setTimeout(() => resolve(null), 6000));
          });
        });
        await page.getByTestId('export').click();
        await page.getByTestId('export-3mf').click();
        const confirm = page.getByTestId('export-confirm-go');
        if (await confirm.isVisible().catch(() => false)) await confirm.click();
        await expect(page.locator('[data-testid="notice-card"][data-tone="progress"]')).toBeVisible();
      });
      await expect(page.locator('[data-testid="notice-card"][data-tone="progress"]')).toHaveCount(0, { timeout: 15_000 }).catch(() => undefined);
      await step('save-state', () => hover(page.getByTestId('save-state')));
      await step('connection-tooltip', () => hover(page.getByTestId('connection-status')));
      await step('command-search', async () => {
        await page.keyboard.press('Control+k');
        await page.getByTestId('command-search-input').fill(run.lang === 'de' ? 'Schnitt' : 'Section');
        await expect(page.getByTestId('command-search-row').first()).toBeVisible();
      });
      await step('command-search-empty', async () => {
        await page.keyboard.press('Control+k');
        await page.getByTestId('command-search-input').fill('zzzz');
        await expect(page.getByTestId('command-search-empty')).toBeVisible();
      });
      await step('notice-toast', async () => {
        await emit(app, 'updates:state-changed', { state: 'available', version: '0.4.0' });
        await expect(page.getByTestId('notice')).toBeVisible({ timeout: 5000 });
      });
      await page.getByTestId('notice-close').click().catch(() => undefined);

      // Einstellungen.
      const settings = page.getByTestId('settings-dialog');
      for (const section of ['general', 'assistant', 'print', 'viewport', 'solidcraft', 'shortcuts', 'about']) {
        await step(`settings-${section}`, async () => {
          if ((await settings.count()) === 0) await page.getByTestId('settings').click();
          await page.getByTestId(`settings-${section}`).click();
          await page.waitForTimeout(300);
        });
      }
      // A button at work keeps its label and width and shows a spinner (UI 2027, A3).
      await step('button-pending', async () => {
        if ((await settings.count()) === 0) await page.getByTestId('settings').click();
        await page.getByTestId('settings-about').click();
        await emit(app, 'updates:state-changed', { state: 'checking' });
        await expect(page.getByTestId('updates-check')).toHaveAttribute('data-pending', 'true');
        await page.waitForTimeout(300);
      });
      await emit(app, 'updates:state-changed', { state: 'idle' });
      await step('settings-search', async () => {
        await page.getByTestId('settings').click();
        await page.getByTestId('settings-search').fill(run.lang === 'de' ? 'Farbe' : 'colour');
        await page.waitForTimeout(300);
      });
      await step('settings-search-empty', async () => {
        await page.getByTestId('settings').click();
        await page.getByTestId('settings-search').fill('xyzzy');
        await expect(page.getByTestId('settings-search-empty')).toBeVisible();
      });
      await step('settings-reset-confirm', async () => {
        await page.getByTestId('settings').click();
        await page.getByTestId('settings-general').click();
        await page.getByTestId('settings-reset-general').click();
        await expect(page.getByTestId('settings-reset-confirm')).toBeVisible();
      });

      // Druck: Profile, Toleranz, Prüfung mit Material und Drucker (A17).
      for (const tab of ['printer', 'material']) {
        await step(`print-profiles-${tab}`, async () => {
          if ((await page.getByTestId('print-tab-printer').count()) === 0) {
            await page.getByTestId('settings').click();
            await page.getByTestId('settings-print').click();
          }
          await page.getByTestId(`print-tab-${tab}`).click({ timeout: 3000 });
          await page.waitForTimeout(300);
        });
      }
      // Deleting a profile asks first, the safe Cancel focused (UI 2027, A5).
      await step('profile-delete-dialog', async () => {
        if ((await page.getByTestId('print-tab-material').count()) === 0) {
          await page.getByTestId('settings').click();
          await page.getByTestId('settings-print').click();
        }
        await page.getByTestId('print-tab-material').click({ timeout: 3000 });
        await page.getByTestId('materials-delete').click();
        await expect(page.getByTestId('materials-delete-dialog')).toBeVisible();
      });
      await step('print-load-failed', async () => {
        await failFor(app, 'print:settings', 3000, 0, 'ENOENT: no such file or directory');
        await page.getByTestId('settings').click();
        await page.getByTestId('settings-print').click();
        await expect(page.getByTestId('print-load-failed')).toBeVisible();
      });
      await page.waitForTimeout(3500);
      await step('material-load-failed', async () => {
        await failFor(app, 'print:settings', 3000, 0, 'ENOENT: no such file or directory');
        await page.getByTestId('print-check').click();
        await expect(page.getByTestId('check-choices-failed')).toBeVisible();
      });
      await page.waitForTimeout(3500);
      await step('engine-read-failed', async () => {
        await failFor(app, 'solidcraft:engine', 3000, 0, 'spawn solidcraft-cli ENOENT');
        await page.getByTestId('settings').click();
        await page.getByTestId('settings-solidcraft').click();
        await expect(page.getByTestId('engine-read-failed')).toBeVisible();
      });
      await page.waitForTimeout(3500);
      await step('print-catalog', async () => {
        await page.getByTestId('settings').click();
        await page.getByTestId('settings-print').click();
        await page.getByTestId('print-tab-printer').click();
        await page.getByTestId('printers-add').click();
        await page.waitForTimeout(400);
      });
      // A value outside the range stays in the field with the range below it and is not taken (UI 2027, A6).
      await step('profile-range', async () => {
        await page.getByTestId('settings').click();
        await page.getByTestId('settings-print').click();
        await page.getByTestId('print-tab-printer').click();
        const nozzle = page.getByTestId('printer-nozzle').getByRole('textbox');
        await nozzle.fill('5');
        await nozzle.press('Tab');
        await expect(page.getByTestId('printer-nozzle-error')).toBeVisible();
      });
      await step('tolerance-assistant', async () => {
        await page.getByTestId('settings').click();
        await page.getByTestId('settings-print').click();
        await page.getByTestId('print-tab-material').click();
        await page.getByTestId('tolerance-start').click({ timeout: 5000 });
        await expect(page.getByTestId('tolerance-assistant')).toBeVisible();
      });
      await step('print-check', async () => {
        await page.getByTestId('print-check').click();
        await expect(page.getByTestId('print-check-panel')).toBeVisible();
      });

      // Assistent: Modell-Chip, leerer Chat, Arbeit, Rückfragen, Plan, Fehler, Skizze.
      await step('agent-menu', async () => {
        await page.getByTestId('agent-status').click();
        await expect(page.getByTestId('agent-menu')).toBeVisible();
      });
      await step('chat-empty', () => expect(page.getByTestId('composer')).toBeVisible());
      await step('tooltip-composer-sketch', () => hover(page.getByTestId('composer-sketch-open')));
      await step('chat-streaming', async () => {
        await send(page, 'Take your time');
        await page.waitForTimeout(2000);
      });
      await turnEnded(page).catch(() => undefined);
      await step('chat-answer', () => Promise.resolve());
      await step('question-card', async () => {
        await send(page, 'phone holder');
        await expect(page.getByTestId('question-card').last()).toBeVisible({ timeout: 30_000 });
        await page.getByTestId('question-card').last().scrollIntoViewIfNeeded();
      });
      await step('question-answered', async () => {
        const card = page.getByTestId('question-card').last();
        await card.getByRole('radio').first().click().catch(() => undefined);
        await card.getByRole('button').last().click();
        await turnEnded(page);
      });
      await step('plan-card', async () => {
        await send(page, 'plan a box');
        await expect(page.getByTestId('plan-steps').last()).toBeVisible({ timeout: 30_000 });
        await page.getByTestId('question-card').last().scrollIntoViewIfNeeded();
      });
      await step('plan-built', async () => {
        await page.getByTestId('question-card').last().getByRole('button').first().click();
        await turnEnded(page);
      });
      await step('chat-long-answer', async () => {
        await send(page, 'Long answer');
        await turnEnded(page);
      });
      await step('chat-failed', async () => {
        await send(page, 'Make it fail');
        await expect(page.getByTestId('turn-failed').last()).toBeVisible({ timeout: 30_000 });
      });
      await step('chat-work-log', async () => {
        const fold = page.locator('[data-testid="chat-list"] summary, [data-testid="chat-list"] [aria-expanded="false"]').first();
        await fold.click({ timeout: 3000 });
        await page.waitForTimeout(300);
      });
      await step('chat-message-actions', () => hover(page.getByTestId('assistant-text').last()));
      await step('chat-scrolled-up', async () => {
        await page.getByTestId('chat-list').evaluate((element) => element.scrollTo(0, 0));
        await page.waitForTimeout(400);
      });
      await page.getByTestId('chat-to-latest').click().catch(() => undefined);
      // The main process reports an error without a turn (agentService: SolidCraft gone when sending).
      await step('chat-error-line', async () => {
        await emit(app, 'agent:event', { type: 'error', message: 'SolidCraft is not connected' });
        await expect(page.getByTestId('chat-list').getByRole('alert').last()).toBeVisible();
      });
      await step('chat-stopped', async () => {
        await send(page, 'Take your time');
        await page.waitForTimeout(1500);
        await page.getByTestId('composer-stop').click();
        await turnEnded(page);
      });
      await step('chat-queued', async () => {
        await send(page, 'Take your time');
        await page.waitForTimeout(800);
        await page.getByTestId('composer').getByRole('textbox').first().fill(run.lang === 'de' ? 'Und die Bohrungen für die Deckelschrauben?' : 'What about the holes for the lid screws?');
        await page.getByTestId('composer-queue').click();
        await expect(page.getByTestId('chat-queued')).toBeVisible();
      });
      await expect(page.getByTestId('chat-queued')).toHaveCount(0, { timeout: 30_000 }).catch(() => undefined);
      await turnEnded(page).catch(() => undefined);
      // The final review (main/agents/review.ts) is off for the fake (e2e/launch.ts): its two events, with pictures of the window.
      await step('review-line', async () => {
        const src = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0]?.webContents.capturePage())?.resize({ width: 640, height: 480 }).toDataURL() ?? '');
        await emit(app, 'agent:event', { type: 'review', outcome: 'sentBack', pictures: [] });
        await emit(app, 'agent:event', { type: 'review', outcome: 'reviewed', pictures: (['front', 'top', 'iso'] as const).map((view) => ({ view, src })) });
        const line = page.getByTestId('review-line').last();
        await line.getByRole('button').first().click();
        await expect(line.getByTestId('review-picture')).toHaveCount(3);
        await line.scrollIntoViewIfNeeded();
      });
      await step('source-card', async () => {
        await send(page, 'Research a 608 bearing');
        await expect(page.getByTestId('source-card')).toHaveCount(2, { timeout: 30_000 });
        await turnEnded(page);
      });
      const png = [...readFileSync(join(__dirname, '..', 'src', 'renderer', 'src', 'home', 'templates', 'housing.png'))];
      await step('chat-drop', async () => {
        await dragOnComposer(page, { name: 'foto.png', type: 'image/png', data: png }, ['dragenter', 'dragover']);
        await expect(page.getByTestId('chat-drop')).toBeVisible();
      });
      await page.getByTestId('assistant-panel').evaluate((panel) => panel.dispatchEvent(new DragEvent('dragleave', { bubbles: true }))).catch(() => undefined);
      await step('drawing-detail', async () => {
        const svg = [...readFileSync(join(__dirname, '..', 'test', 'fixtures', 'svg', 'thin-bar.svg'))];
        await dragOnComposer(page, { name: 'thin-bar.svg', type: 'image/svg+xml', data: svg }, ['dragover', 'drop']);
        await expect(page.getByTestId('drawing-detail')).toBeVisible({ timeout: 10_000 });
      });
      await step('composer-drawing', () => expect(page.getByTestId('composer-drawing')).toBeVisible());
      await step('drawing-editor', async () => {
        await page.getByTestId('composer-drawing-adjust').click();
        await expect(page.getByTestId('drawing-editor')).toBeVisible();
        await page.waitForTimeout(500);
      });
      await page.getByTestId('composer-drawing-remove').click().catch(() => undefined);
      await step('chat-history', async () => {
        await page.getByTestId('chat-history').click();
        await expect(page.getByRole('menu')).toBeVisible();
      });
      await step('tooltip-chat-new', () => hover(page.getByTestId('chat-new')));
      await step('chat-resizer-hover', () => hover(page.getByTestId('chat-resizer')));
      await step('chat-resizer-focus', async () => {
        // Keyboard first, so the focus ring shows (focus-visible).
        await page.keyboard.press('Shift');
        await page.getByTestId('chat-resizer').focus();
      });
      await step('sketch-pad', async () => {
        await page.getByTestId('composer-sketch-open').click();
        await expect(page.getByTestId('sketch-pad')).toBeVisible();
      });
      await step('sketch-drawn', async () => {
        await page.getByTestId('composer-sketch-open').click();
        const pad = page.getByTestId('sketch-pad');
        const box = await pad.getByTestId('sketch-canvas').boundingBox();
        if (!box) throw new Error('no canvas');
        await pad.getByTestId('sketch-tool-rect').click();
        await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.3);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, { steps: 6 });
        await page.mouse.up();
        await pad.getByTestId('sketch-tool-dimension').click();
        await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.65);
        await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.65);
        await page.waitForTimeout(300);
      });
      await step('sketch-kept-menu', async () => {
        await page.getByTestId('composer-sketch-open').click();
        await page.getByTestId('sketch-kept').click({ timeout: 2000 }).catch(() => undefined);
        await page.waitForTimeout(300);
      });
      await step('sketch-photo', async () => {
        await page.getByTestId('composer-sketch-open').click();
        const pad = page.getByTestId('sketch-pad');
        await pad.getByTestId('sketch-photo-file').setInputFiles(join(__dirname, '..', 'src', 'renderer', 'src', 'home', 'templates', 'housing.png'));
        await page.waitForTimeout(800);
      });
      await step('composer-photo', async () => {
        await page.getByTestId('composer-photo-input').setInputFiles(join(__dirname, '..', 'src', 'renderer', 'src', 'home', 'templates', 'housing.png'));
        await expect(page.getByTestId('composer-photo')).toBeVisible();
      });
      await step('photo-large', async () => {
        await page.getByTestId('composer-photo').locator('button, img').first().click();
        await page.waitForTimeout(400);
      });
      await page.getByTestId('composer-photo-remove').click().catch(() => undefined);

      // 3D-Ansicht.
      await page.getByTestId('viewport').click({ position: { x: 40, y: 200 } }).catch(() => undefined);
      await page.keyboard.press('0').catch(() => undefined);
      await page.waitForTimeout(800);
      await step('view-tools-tooltip', () => hover(page.getByTestId('section')));
      await step('saved-views', async () => {
        await page.getByTestId('saved-views').click();
        await expect(page.getByTestId('saved-views-menu')).toBeVisible();
      });
      await step('display-menu', async () => {
        await page.getByTestId('display-mode').click();
        await expect(page.getByRole('menu')).toBeVisible();
      });
      await step('view-ortho', async () => {
        await page.getByTestId('projection').click();
        await page.waitForTimeout(800);
      });
      await page.getByTestId('projection').click().catch(() => undefined);
      await step('section-panel', async () => {
        await page.getByTestId('section').click();
        await expect(page.getByTestId('section-panel')).toBeVisible();
      });
      await page.getByTestId('section').click().catch(() => undefined);
      await step('explode-panel', async () => {
        await page.getByTestId('explode').click();
        await expect(page.getByTestId('explode-panel')).toBeVisible();
        await page.getByTestId('explode-amount').fill('0.8').catch(() => undefined);
        await page.waitForTimeout(600);
      });
      await page.getByTestId('explode').click().catch(() => undefined);
      await step('assembly-panel', async () => {
        await page.getByTestId('assembly').click();
        await expect(page.getByTestId('assembly-panel')).toBeVisible();
      });
      await page.getByTestId('assembly').click().catch(() => undefined);
      await step('plate', async () => {
        await page.getByTestId('view-plate').click();
        await expect(page.getByTestId('plate-bar')).toBeVisible();
      });
      await page.getByTestId('view-plate').click().catch(() => undefined);
      await step('dimensions', async () => {
        await page.getByTestId('dimensions').click();
        await page.waitForTimeout(1200);
      });
      await step('dimensions-all', async () => {
        await page.getByTestId('dimensions-all').click();
        await page.waitForTimeout(1200);
      });
      await step('dimension-edit', async () => {
        await page.getByTestId('mark-label').first().click({ force: true });
        await expect(page.getByTestId('mark-input').first()).toBeVisible();
      });
      await page.getByTestId('dimensions').click().catch(() => undefined);
      await step('dock-hint', async () => {
        await pick(page, 'face');
        await expect(page.getByTestId('dock-hint')).toBeVisible({ timeout: 3000 });
      });
      await page.getByTestId('dock-hint-ok').click().catch(() => undefined);
      await step('face-selected', () => pick(page, 'face'));
      await step('context-buttons', async () => {
        await pick(page, 'face');
        await hover(page.getByTestId('context-buttons').getByRole('button').first());
        await expect(page.getByRole('tooltip').first()).toBeVisible();
      });
      await step('print-face', async () => {
        await pick(page, 'face');
        const button = page.getByTestId('action-print-face');
        await button.scrollIntoViewIfNeeded();
        await hover(button);
        await expect(page.getByRole('tooltip').first()).toBeVisible();
      });
      await step('view-menu', async () => {
        await pick(page, 'face');
        const at = await page.getByTestId('viewport').boundingBox();
        if (!at) throw new Error('viewport not visible');
        await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2, { button: 'right' });
        await expect(page.getByTestId('view-menu')).toBeVisible();
      });
      await step('hud-actions', async () => {
        await pick(page, 'face');
        await page.getByTestId('hud-actions').click();
        await page.waitForTimeout(300);
      });
      await step('action-extrude', async () => {
        await pick(page, 'face');
        await page.getByTestId('hud-actions').click().catch(() => undefined);
        await page.getByTestId('action-extrude').click();
        await expect(page.getByTestId('action-field')).toBeVisible();
      });
      await step('block-panel', async () => {
        await pick(page, 'face');
        await page.getByTestId('hud-actions').click().catch(() => undefined);
        await page.getByTestId('action-block').click();
        await expect(page.getByTestId('block-panel')).toBeVisible();
      });
      await step('block-screw-hole', async () => {
        await page.getByTestId('block-tile-screwHole').click();
        await page.waitForTimeout(1500);
      });
      await step('block-text-font', async () => {
        await page.getByTestId('block-tile-text').click({ timeout: 3000 });
        await page.getByTestId('block-font').locator('button').first().click();
        await page.waitForTimeout(400);
      });
      // A text built on the picked face, then picked itself: its own panel instead of the face's.
      await step('logo-panel', async () => {
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        await pick(page, 'face');
        await page.getByTestId('action-block').click();
        await page.getByTestId('block-tile-text').click();
        await page.getByTestId('block-text').getByRole('textbox').fill('PB');
        await page.getByTestId('block-apply').click();
        await projectTab(page, 'structure');
        await expect(page.getByText('Text PB', { exact: true }).first()).toBeVisible({ timeout: 30_000 });
        const box = await page.getByTestId('viewport').boundingBox();
        if (!box) throw new Error('viewport not visible');
        const shown = async () => (await page.getByTestId('logo-picked').count()) > 0;
        for (let y = 0.3; y <= 0.7 && !(await shown()); y += 0.02) {
          for (let x = 0.3; x <= 0.7 && !(await shown()); x += 0.01) {
            await page.keyboard.press('Escape');
            await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
            await page.waitForTimeout(40);
          }
        }
        await expect(page.getByTestId('logo-picked')).toBeVisible();
      });
      await page.keyboard.press('Escape');
      await page.getByTestId('undo').click().catch(() => undefined);
      await page.waitForTimeout(2000);
      await step('part-panel', async () => {
        // The standard part offers itself on a hole wall: the slot in the housing's lug, right of the middle in the home view.
        await page.keyboard.press('Escape');
        await page.getByTestId('view-home').click();
        await page.waitForTimeout(1200);
        const box = await page.getByTestId('viewport').boundingBox();
        if (!box) throw new Error('viewport not visible');
        const found = async () => (await page.getByTestId('action-part').count()) > 0;
        for (let y = 0.6; y <= 0.78 && !(await found()); y += 0.008) {
          for (let x = 0.7; x <= 0.9 && !(await found()); x += 0.008) {
            await page.keyboard.press('Escape');
            await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
            await page.waitForTimeout(40);
          }
        }
        if (!(await found())) throw new Error('no hole wall picked: action-part did not show');
        await page.getByTestId('action-part').click();
        await expect(page.getByTestId('part-form')).toBeVisible();
      });
      await step('note-composer', async () => {
        await pick(page, 'face');
        await page.getByTestId('hud-ask').fill('Hier 3 mm Wand lassen – der Schraubenkopf sitzt darauf.');
      });
      await step('note-pin', async () => {
        await page.getByTestId('hud-note').click();
        await expect(page.getByTestId('note-pin')).not.toHaveCount(0, { timeout: 15_000 });
      });
      await step('note-card', async () => {
        await page.getByTestId('note-pin').first().click();
        await expect(page.getByTestId('note-card')).toBeVisible();
      });
      // Deleting asks nothing since A18: the notice offers to undo it.
      await step('note-deleted', async () => {
        if ((await page.getByTestId('note-card').count()) === 0) await page.getByTestId('note-pin').first().click();
        await page.getByTestId('note-delete').click();
        await expect(page.getByTestId('notice-undo')).toBeVisible();
      });
      await step('edge-selected', () => pick(page, 'edge'));
      await step('dimension-preview', async () => {
        await page.getByTestId('dimension-field').getByRole('textbox').fill('45');
        await page.waitForTimeout(2500);
      });
      await step('viewcube-hover', async () => {
        const cube = page.locator('[data-testid="viewer"] [aria-label*="Cube"], [data-testid="viewer"] [role="group"]').first();
        await hover(cube);
      });
      await step('viewport-stats', async () => {
        // Nothing picked: the stats sit under the selection dock (same corner).
        await page.getByTestId('viewport').click({ position: { x: 40, y: 200 } });
        await page.keyboard.press('Escape');
        await page.getByTestId('settings').click();
        await page.getByTestId('settings-viewport').click();
        await page.getByTestId('settings-viewport-stats').click();
        await page.keyboard.press('Escape');
        await expect(page.getByTestId('viewport-stats')).toBeVisible();
        await page.waitForTimeout(1500);
      });
      await page.getByTestId('settings').click().catch(() => undefined);
      await page.getByTestId('settings-viewport').click().catch(() => undefined);
      await page.getByTestId('settings-viewport-stats').click().catch(() => undefined);
      await page.keyboard.press('Escape');

      // Struktur, Parameter, Notizen, Zeitleiste.
      await step('tree-row-tooltip', async () => {
        await projectTab(page, 'structure');
        const row = page.getByTestId('structure-body').first();
        await row.hover();
        await hover(row.getByRole('button', { name: /ausblenden|Hide/ }));
        await expect(page.getByRole('tooltip').first()).toBeVisible();
      });
      await step('body-colour', async () => {
        await projectTab(page, 'structure');
        await page.getByTestId('structure-body-colour').first().click();
        await expect(page.getByTestId('body-colour')).toBeVisible();
        await page.getByTestId('colour-own-toggle').click();
      });
      await page.keyboard.press('Escape');
      await step('tree-context-menu', async () => {
        await projectTab(page, 'structure');
        await page.getByTestId('structure-body').first().click({ button: 'right' });
        await expect(page.getByTestId('tree-menu')).toBeVisible();
      });
      await step('tree-context-keys', async () => {
        await page.getByTestId('structure-body').first().focus();
        await page.keyboard.press('Shift+F10');
        await expect(page.getByTestId('tree-menu')).toBeVisible();
      });
      await step('tree-rename', async () => {
        await page.getByTestId('structure-body').first().click();
        await page.keyboard.press('F2');
        await expect(page.getByTestId('tree-rename')).toBeVisible();
      });
      await step('move-fields', async () => {
        await page.keyboard.press('Escape');
        await page.getByTestId('structure-body').first().click();
        await expect(page.getByTestId('move-fields')).toBeVisible();
        await page.getByTestId('move-fields').getByTestId('move-x').getByRole('textbox').fill('5');
      });
      await page.keyboard.press('Escape');
      await step('parameter-edit', async () => {
        await projectTab(page, 'parameters');
        await page.getByTestId('parameters').getByTestId('parameter').first().dblclick();
        await page.waitForTimeout(300);
      });
      await step('parameter-invalid', async () => {
        await page.getByTestId('parameters').getByTestId('parameter').first().dblclick();
        await page.getByTestId('parameters').getByRole('textbox').first().fill('-5');
        await page.keyboard.press('Enter');
        await page.waitForTimeout(1500);
      });
      // The first parameter is the housing's length: 400 mm is too large for the printer, so the check turns red.
      const setFirstParameter = async (value: string) => {
        await page.getByTestId('parameters').getByTestId('parameter').first().dblclick();
        await page.getByTestId('parameters').getByRole('textbox').first().fill(value);
        await page.keyboard.press('Enter');
      };
      await step('export-confirm', async () => {
        await setFirstParameter('400');
        await expect(page.getByTestId('print-check')).toHaveAttribute('data-status', 'block', { timeout: 60_000 });
        await page.getByTestId('export').click();
        await page.getByTestId('export-3mf').click();
        await expect(page.getByTestId('export-confirm')).toBeVisible();
      });
      await page.keyboard.press('Escape');
      await setFirstParameter('80').catch(() => undefined);
      await page.waitForTimeout(1500);
      await step('notes-section', async () => {
        await projectTab(page, 'notes');
        await page.getByTestId('notes').click();
        await page.waitForTimeout(300);
      });
      await projectTab(page, 'structure');
      await step('part-details', async () => {
        await page.getByTestId('part-expand').first().click({ timeout: 3000 });
        await page.waitForTimeout(300);
      });
      await projectTab(page, 'timeline');
      await step('timeline-tooltip', () => hover(page.getByTestId('timeline-feature').first()));
      await step('timeline-menu', async () => {
        await page.getByTestId('timeline-feature').nth(1).click();
        await expect(page.getByRole('menu')).toBeVisible();
      });
      // A locked row says why (A4): "To the end" while nothing is rolled back.
      await step('timeline-menu-locked', async () => {
        await page.getByTestId('timeline-feature').nth(1).click();
        await page.getByRole('menuitem', { name: /Ans Ende|To the end/ }).hover();
        await expect(page.getByTestId('menu-reason')).toBeVisible();
      });
      await step('timeline-rolled-back', async () => {
        await page.getByTestId('timeline-feature').nth(1).click();
        await page.getByRole('menuitem').first().click();
        await page.waitForTimeout(1500);
      });
      await page.getByTestId('timeline-end').click().catch(() => undefined);

      // Ablegen einer Datei.
      await step('file-drop', async () => {
        await page.evaluate(() => {
          const transfer = new DataTransfer();
          transfer.items.add(new File(['solid'], 'teil.stl'));
          window.dispatchEvent(new DragEvent('dragenter', { dataTransfer: transfer, bubbles: true }));
          document.body.dispatchEvent(new DragEvent('dragenter', { dataTransfer: transfer, bubbles: true }));
        });
        await expect(page.getByTestId('file-drop')).toBeVisible({ timeout: 3000 });
      });
      // Two enters (window and body) need two leaves that carry files (FileDrop counts only those), or the overlay stays.
      await page.evaluate(() => {
        for (let i = 0; i < 2; i += 1) {
          const transfer = new DataTransfer();
          transfer.items.add(new File(['solid'], 'teil.stl'));
          document.body.dispatchEvent(new DragEvent('dragleave', { dataTransfer: transfer, bubbles: true }));
        }
      }).catch(() => undefined);
      await expect(page.getByTestId('file-drop')).toHaveCount(0).catch(() => undefined);

      // Windows-Kontrastdesign (forced colors).
      await step('forced-colors-work', async () => {
        await page.emulateMedia({ forcedColors: 'active' });
        await page.waitForTimeout(400);
        await capture(app, join(dir, 'forced-colors-work.png'));
        await page.getByTestId('settings').click();
        await page.waitForTimeout(400);
        await capture(app, join(dir, 'forced-colors-settings.png'));
        await page.keyboard.press('Escape');
        await page.emulateMedia({ forcedColors: 'none' });
      });

      // Interface-Größen aus den Einstellungen.
      for (const zoom of [0.9, 1.25]) {
        await step(`zoom-${String(zoom)}`, async () => {
          await page.evaluate((value) => (globalThis as unknown as { partbuddy: { settings: { setApp(v: unknown): Promise<unknown> } } }).partbuddy.settings.setApp({ key: 'zoom', value }), zoom);
          await page.waitForTimeout(800);
        });
      }
      await page.evaluate(() => (globalThis as unknown as { partbuddy: { settings: { setApp(v: unknown): Promise<unknown> } } }).partbuddy.settings.setApp({ key: 'zoom', value: 1 })).catch(() => undefined);
      await page.waitForTimeout(800);

      // Bewegliche Teile: the hinged box from its template.
      await step('joint-panel', async () => {
        await page.getByTestId('home-button').click();
        await home.locator('[data-template="hingedBox"]').click();
        await expect(home).toHaveCount(0, { timeout: 90_000 });
        await expect(page.getByTestId('mesh-summary')).not.toBeEmpty({ timeout: 60_000 });
        await page.waitForTimeout(2000);
        await page.getByTestId('joints').click();
        await expect(page.getByTestId('joint-panel')).toBeVisible();
      });
      // The lid itself, pulled in the view and held there for the picture; Escape puts it back.
      await step('joint-pulled', async () => {
        const box = await page.getByTestId('viewport').boundingBox();
        if (!box) throw new Error('viewport not visible');
        const cursor = () => page.getByTestId('viewport').locator('canvas').first().evaluate((canvas) => canvas.style.cursor);
        for (let y = 0.3; y <= 0.7; y += 0.08) {
          for (let x = 0.3; x <= 0.7; x += 0.08) {
            const [left, top] = [box.x + box.width * x, box.y + box.height * y];
            await page.mouse.move(left, top);
            await page.waitForTimeout(150);
            if ((await cursor()) !== 'grab') continue;
            await page.mouse.down();
            await page.mouse.move(left - 60, top - 90, { steps: 8 });
            if ((await cursor()) === 'grabbing') return;
            await page.mouse.up();
          }
        }
        throw new Error('no moving part under the pointer');
      });
      await page.keyboard.press('Escape');
      await page.mouse.up();
      await page.getByTestId('joints').click().catch(() => undefined);
      // Back to the housing: its conversation comes back from the file, behind the line of the earlier session.
      await step('chat-earlier-session', async () => {
        await page.getByTestId('home-button').click();
        await home.getByTestId('home-tile').filter({ hasText: run.lang === 'de' ? 'Gehäuse' : 'Housing' }).first().click();
        await expect(home).toHaveCount(0, { timeout: 90_000 });
        await expect(page.getByTestId('earlier-session')).toBeVisible({ timeout: 30_000 });
        await page.getByTestId('earlier-session').scrollIntoViewIfNeeded();
      });

      // SolidCraft ended hard: the view's notice, then the start page's hint.
      await step('connection-lost', async () => {
        killSolidCraft(work);
        await expect(page.getByTestId('connection-status')).not.toHaveAttribute('data-engine', 'headless', { timeout: 15_000 });
        await page.waitForTimeout(1500);
      });
      // The app starts SolidCraft again within seconds: once it is back, the start page and a second end.
      await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 90_000 }).catch(() => undefined);
      await step('home-no-solidcraft', async () => {
        await page.getByTestId('home-button').click();
        await expect(home).toBeVisible();
        killSolidCraft(work);
        await expect(home.getByTestId('home-connection')).toBeVisible({ timeout: 15_000 });
      });

      // Absturzanzeige: a component of the interface throws while rendering (main.tsx onUncaughtError).
      await step('crash', async () => {
        await forceRenderError(page);
        await expect(page.getByTestId('crash-screen')).toBeVisible({ timeout: 5000 });
        await page.waitForTimeout(500);
      });

      // The control gallery (`?gallery`, ui/Gallery.tsx): the window, and the whole page light and dark.
      await step('gallery', async () => {
        await page.goto(`${page.url().split('?')[0] ?? ''}?gallery`);
        await expect(page.getByTestId('ui-gallery')).toBeVisible({ timeout: 15_000 });
        // The app's layout keeps the page at window height; let it grow, so the full-page picture holds every section.
        await page.addStyleTag({ content: 'html, body, #root { height: auto !important; overflow: visible !important; }' });
        for (const colorScheme of ['light', 'dark'] as const) {
          await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
          await page.waitForTimeout(400);
          await page.screenshot({ path: join(dir, `gallery-full-${colorScheme}.png`), fullPage: true });
        }
        await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
      });
    } finally {
      await launched?.close().catch(() => undefined);
      finish(report, dir, work);
      rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
    }
  });
}

// Windows-Skalierung 125 % und 150 %: the same window at the device scale factor of the display.
for (const scale of [1.25, 1.5]) {
  test(`audit: Windows scaling ${String(scale * 100)} %`, async () => {
    test.setTimeout(6 * 60_000);
    const dir = join(folder ?? '', `scale-${String(scale * 100)}`);
    mkdirSync(dir, { recursive: true });
    const work = mkdtempSync(join(tmpdir(), 'partbuddy-audit-'));
    const report = newReport();
    let launched: LaunchedApp | null = null;
    try {
      launched = await launch(work, scale === 1.25 ? '7944' : '7945', {}, [`--force-device-scale-factor=${String(scale)}`]);
      const { app, page } = launched;
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1280, 800));
      const { step } = recorder(app, page, report, dir);
      await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 90_000 });
      await toGerman(page);
      await step('home', () => expect(page.getByTestId('home-page')).toBeVisible());
      await page.getByTestId('home-page').locator('[data-template="housing"]').click();
      await expect(page.getByTestId('home-page')).toHaveCount(0, { timeout: 90_000 });
      await page.waitForTimeout(2500);
      await step('work', () => Promise.resolve());
      await step('settings', () => page.getByTestId('settings').click());
      await step('project-menu', () => page.getByTestId('project-menu').click());
    } finally {
      await launched?.close().catch(() => undefined);
      finish(report, dir, work);
      rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
    }
  });
}

// States without SolidCraft or a working assistant (offline, error, signed out).
test('audit: offline and error states', async () => {
  test.setTimeout(5 * 60_000);
  const dir = join(folder ?? '', 'offline');
  mkdirSync(dir, { recursive: true });
  const report = newReport();
  const launched = await launchApp({ env: { PARTBUDDY_START_PAGE: '1' } });
  try {
    const { app, page } = launched;
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(960, 600));
    const { step } = recorder(app, page, report, dir);
    await step('home-no-solidcraft', () => expect(page.getByTestId('connection-status')).toHaveText('SolidCraft not running', { timeout: 30_000 }));
    await step('connection-tooltip', () => hover(page.getByTestId('connection-status')));
    await step('settings-solidcraft-missing', async () => {
      await page.getByTestId('settings').click();
      await page.getByTestId('settings-solidcraft').click();
    });
    await step('agent-menu-chatgpt', async () => {
      await page.getByTestId('home-new').click({ timeout: 2000 }).catch(() => undefined);
      await page.getByTestId('agent-status').click();
      await page.getByTestId('agent-menu').getByText('ChatGPT', { exact: true }).click();
      await page.keyboard.press('Escape');
    });
    await step('composer-offline', () => expect(page.getByTestId('composer-offline').or(page.getByTestId('assistant-notice')).first()).toBeVisible({ timeout: 10_000 }));
  } finally {
    writeFileSync(join(dir, 'report.json'), JSON.stringify(report, null, 2));
    await launched.close();
  }
});
