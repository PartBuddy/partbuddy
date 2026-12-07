import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import { launchApp, type LaunchedApp } from './launch';
import { countViewportPixels } from './pixels';

// Pictures of the view's look for judging W6 (docs/ui-2027/viewport.md, "Nachtrag W6"): hidden edges and wireframe,
// cuts with one and two planes seen from two sides, the printability colours with the bed and the finding marks, the
// print check's popover with its numbers, and a change since a version shown on the model; light and dark (B12: the thickness
// map on the hinged box, with the time its rays took). Real
// headless SolidCraft; PARTBUDDY_E2E_GPU picks the adapter. Opt in with PARTBUDDY_LOOK_SHOTS_W6 set to the folder.
const folder = process.env.PARTBUDDY_LOOK_SHOTS_W6;
test.skip(!folder, 'needs SolidCraft; set PARTBUDDY_LOOK_SHOTS_W6 to a folder');

interface Probe {
  document: { querySelector(selector: string): { __r3f?: () => { gl: { info: { render: { frame: number } } } } } | null };
}

/** Waits until the view drew no frame for `quietMs` (at most 15 s), as viewport-photos.spec.ts. */
async function settled(page: Page, quietMs = 700): Promise<void> {
  const frame = () => page.evaluate(() => (globalThis as unknown as Probe).document.querySelector('[data-testid="viewport"] canvas')?.__r3f?.().gl.info.render.frame ?? -1);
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

/** Rests the pointer in the view's bottom right corner: on no face (no hover tint) and on no splitter (no tooltip). */
async function rest(page: Page): Promise<void> {
  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('viewport not visible');
  await page.mouse.move(box.x + box.width - 12, box.y + box.height - 12);
  // No focus ring around the view from the keys pressed before.
  await page.evaluate(() => (globalThis as unknown as { document: { activeElement: { blur?: () => void } | null } }).document.activeElement?.blur?.());
}

const SCHEMES = [['light', 'hell'], ['dark', 'dunkel']] as const;

/** The view alone, or the whole window (`window`) for a popover, light and dark (or the `schemes` given). */
async function shoot(app: ElectronApplication, page: Page, name: string, window = false, schemes: readonly (typeof SCHEMES)[number][] = SCHEMES): Promise<void> {
  await rest(page);
  for (const [scheme, suffix] of schemes) {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await page.waitForTimeout(300);
    await settled(page);
    const path = join(folder ?? '', `${name}-${suffix}.png`);
    if (window) {
      const png = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0]?.webContents.capturePage())?.toPNG().toString('base64') ?? '');
      writeFileSync(path, Buffer.from(png, 'base64'));
    } else await page.getByTestId('viewer').screenshot({ path });
  }
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
}

async function open(template: string, port: string, run: (launched: LaunchedApp) => Promise<void>): Promise<void> {
  // The long path: SolidCraft refuses short (8.3) names such as ADMINI~1 in TEMP.
  const work = realpathSync.native(mkdtempSync(join(tmpdir(), 'partbuddy-look-')));
  let launched: LaunchedApp | null = null;
  try {
    launched = await launchApp({
      isolated: false,
      work,
      env: {
        SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
        PARTBUDDY_SOLIDCRAFT_PORT: port,
        PARTBUDDY_PROJECTS_DIR: join(work, 'projects'),
        PARTBUDDY_START_PAGE: '1',
        PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
        PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
      },
    });
    const { app, page } = launched;
    // Only the size: the main process keeps a test window beside all displays.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1600, 1000));
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 60_000 });
    await page.getByTestId('home-page').locator(`[data-template="${template}"]`).click();
    await page.locator('[data-testid="mesh-summary"][data-revision]').waitFor({ timeout: 300_000 });
    await page.waitForTimeout(1500);
    await run(launched);
  } finally {
    await launched?.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
}

/** Sets fields of the print profiles in the settings, each on its tab (null: the printer's). */
async function printSettings(page: Page, fields: readonly (readonly [string | null, string, string])[]): Promise<void> {
  await page.getByTestId('settings').click();
  await page.getByTestId('settings-print').click();
  const profiles = page.getByTestId('print-profiles');
  for (const [tab, field, value] of fields) {
    if (tab) await profiles.getByTestId(tab).click();
    const input = profiles.getByTestId(field).getByRole('textbox');
    await input.fill(value);
    await input.press('Tab');
  }
  await page.keyboard.press('Escape');
}

/** Waits until the thickness map has measured every coloured body (B12) and prints how long the rays took per body. */
async function wallTimes(page: Page, template: string): Promise<void> {
  const marks = () => page.evaluate(() => performance.getEntriesByName('wall-thickness').map((mark) => (mark as PerformanceMark).detail as { body: string; vertices: number; ms: number }));
  let last = -1;
  await expect.poll(async () => { const now = (await marks()).length; const done = now > 0 && now === last; last = now; return done; }, { intervals: [1000], timeout: 60_000 }).toBe(true);
  for (const { body, vertices, ms } of await marks()) console.log(`wall thickness ${template} ${body}: ${String(vertices)} vertices, ${ms.toFixed(1)} ms`);
}

/** Turns the view a little with a left drag in its middle. */
async function orbit(page: Page): Promise<void> {
  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('viewport not visible');
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.75);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5 + 140, box.y + box.height * 0.75 - 40, { steps: 12 });
  await page.mouse.up();
  await rest(page);
  // Frame the part again from the new side.
  await page.keyboard.press('f');
}

test('W6 look: hidden edges, wireframe, cuts, printability, finding marks, versions', async () => {
  test.setTimeout(30 * 60_000);
  mkdirSync(folder ?? '', { recursive: true });
  const tag = process.env.PARTBUDDY_E2E_GPU ?? 'software';

  await open('wallHolder', '7974', async ({ app, page }) => {
    const view = page.getByTestId('viewport');
    await view.hover();
    await page.keyboard.press('Shift+3');
    await shoot(app, page, `${tag}-verdeckte-kanten`);
    await page.keyboard.press('Shift+5');
    await shoot(app, page, `${tag}-draht`);
    await page.keyboard.press('Shift+1');
    // The holder prints clean: a stricter material (25° overhang) and a wide nozzle give the check findings to mark.
    await printSettings(page, [
      [null, 'printer-nozzle', '1'],
      ['print-tab-material', 'material-overhang', '25'],
    ]);
    await expect(page.getByTestId('print-check')).not.toHaveAttribute('data-status', 'ready', { timeout: 120_000 });
    await view.hover();
    await page.keyboard.press('o');
    await expect(page.getByTestId('printability-legend')).toBeVisible();
    await wallTimes(page, 'wallHolder');
    // Turned toward the side it is printed on, so the bed and the marked corner are in sight.
    await orbit(page);
    await shoot(app, page, `${tag}-druckbarkeit`);
    await page.keyboard.press('o');
    await page.getByTestId('print-check').click();
    const panel = page.getByTestId('print-check-panel');
    await expect(panel).toBeVisible();
    // Every mark it names stands clear of the popover (W6b: the view slides them out from under it).
    await expect(page.getByTestId('finding-mark').first()).toBeAttached();
    await expect
      .poll(async () => {
        const cover = await panel.boundingBox();
        const marks = await page.getByTestId('finding-mark').evaluateAll((all) => all.map((mark) => { const r = (mark as unknown as { getBoundingClientRect(): { x: number; y: number; width: number; height: number } }).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }));
        return cover ? marks.filter((m) => m.x > cover.x && m.x < cover.x + cover.width && m.y > cover.y && m.y < cover.y + cover.height).length : -1;
      })
      .toBe(0);
    await shoot(app, page, `${tag}-pruefung-marken`, true);
    await page.keyboard.press('Escape');

    // A change since a version, shown on the model: the list and the comparison from the main process, material added at
    // the back of the hook and taken away at the top of the first body, where the view sees both.
    interface Found {
      userData: { body?: number };
      parent: { name: string } | null;
      geometry?: { attributes: { position: { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number } } };
    }
    // Turned a little, so the plate's front and the hook are both in sight.
    await orbit(page);
    const [body, corners] = await page.evaluate(() => {
      const canvas = (globalThis as unknown as { document: { querySelector(s: string): { __r3f?: () => { scene: { traverse(visit: (object: Found) => void): void }; camera: { position: { x: number; y: number; z: number } } } } | null } }).document.querySelector('[data-testid="viewport"] canvas');
      let mesh: Found | null = null;
      const state = canvas?.__r3f?.();
      state?.scene.traverse((object) => {
        if (object.userData.body === 0 && object.geometry) mesh = object;
      });
      const found = mesh as Found | null;
      const position = found?.geometry?.attributes.position;
      const at = (i: number): [number, number, number] => (position ? [position.getX(i), position.getY(i), position.getZ(i)] : [0, 0, 0]);
      const eye = state?.camera.position ?? { x: 0, y: 0, z: 0 };
      const far = (i: number) => Math.hypot(at(i)[0] - eye.x, at(i)[1] - eye.y, at(i)[2] - eye.z);
      // Of the corners within 1 mm of the top (along Z) or of the hook's back (along Y), the one nearest the camera.
      const nearest = (axis: 1 | 2) => {
        let most = -Infinity;
        for (let i = 0; position && i < position.count; i += 1) most = Math.max(most, at(i)[axis]);
        let best = 0;
        for (let i = 0; position && i < position.count; i += 1) if (at(i)[axis] > most - 1 && (at(best)[axis] <= most - 1 || far(i) < far(best))) best = i;
        return at(best);
      };
      return [found?.parent?.name ?? '', [nearest(1), nearest(2)]] as const;
    });
    await app.evaluate(
      ({ ipcMain }, [name, [hook, top]]) => {
        ipcMain.removeHandler('project:versions');
        ipcMain.handle('project:versions', () => [{ id: 'v1', created: Date.now() - 60_000, reason: 'manual', label: 'Before the hook', preview: null }]);
        ipcMain.removeHandler('project:compare-version');
        ipcMain.handle('project:compare-version', () => ({ bodies: [{ body: name, status: 'changed', volumeBefore: 100, volumeAfter: 120, addedMm3: 30, removedMm3: 10, movedMm: 0, regions: [{ side: 'added', volume: 30, center: hook }, { side: 'removed', volume: 10, center: top }] }] }));
      },
      [body, corners] as const,
    );
    const dialog = page.getByTestId('versions-dialog');
    const compared = async () => {
      await page.keyboard.press('Control+h');
      await expect(dialog).toBeVisible();
      if (!(await dialog.getByTestId('version-change-show').isVisible())) await dialog.getByTestId('version-compare').click();
      await expect(dialog.getByTestId('version-change-show')).toBeVisible();
    };
    await compared();
    await shoot(app, page, `${tag}-version-zeigen-knopf`, true);
    // The light goes out after a few seconds: shown afresh for each scheme.
    for (const scheme of SCHEMES) {
      if (scheme !== SCHEMES[0]) await compared();
      await dialog.getByTestId('version-change-show').click();
      await expect(dialog).toBeHidden();
      await page.waitForTimeout(1200);
      if (scheme === SCHEMES[0]) await expect.poll(() => countViewportPixels(page, '--cs-viewer-changed', 30)).toBeGreaterThan(100);
      if (scheme === SCHEMES[0]) await expect.poll(() => countViewportPixels(page, '--cs-viewer-removed', 30)).toBeGreaterThan(2000);
      // Both sides named in the view (W6b).
      await expect(page.getByTestId('version-shown-legend')).toContainText('Since “Before the hook”');
      await shoot(app, page, `${tag}-version-gezeigt`, false, [scheme]);
    }
  });

  await open('hingedBox', '7975', async ({ app, page }) => {
    // The thickness map on the box's walls and the hinge (B12): a 0.6 mm nozzle (walls from 1.35 mm) puts the lid's lip and
    // the knuckles just over the minimum and the walls in the fade.
    await printSettings(page, [[null, 'printer-nozzle', '0.6']]);
    await page.getByTestId('viewport').hover();
    await page.keyboard.press('o');
    await expect(page.getByTestId('printability-legend')).toBeVisible();
    await wallTimes(page, 'hingedBox');
    await shoot(app, page, `${tag}-druckbarkeit-scharnierbox`);
    // A 0.8 mm nozzle (walls from 1.8 mm) puts them under it: the full thin-wall colour, as in the legend (B12 review).
    await page.evaluate(() => performance.clearMarks('wall-thickness'));
    await printSettings(page, [[null, 'printer-nozzle', '0.8']]);
    await wallTimes(page, 'hingedBox (0.8 mm)');
    await page.getByTestId('viewport').hover();
    await shoot(app, page, `${tag}-druckbarkeit-scharnierbox-08`);
    await page.getByTestId('viewport').hover();
    await page.keyboard.press('o');
    await page.getByTestId('section').click();
    await expect(page.getByTestId('section-panel')).toBeVisible();
    await page.getByTestId('viewport').hover();
    await shoot(app, page, `${tag}-schnitt-1`);
    await orbit(page);
    await shoot(app, page, `${tag}-schnitt-1-gedreht`);
    await page.getByTestId('section-add').click();
    await page.getByTestId('viewport').hover();
    await shoot(app, page, `${tag}-schnitt-2`);
    await orbit(page);
    await shoot(app, page, `${tag}-schnitt-2-gedreht`);
    await page.keyboard.press('Shift+3');
    await shoot(app, page, `${tag}-schnitt-2-verdeckte-kanten`);
  });
});
