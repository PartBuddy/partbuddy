import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { launchApp, projectTab } from './launch';
import { cameraSettled } from './view';

test.skip(process.env.PARTBUDDY_E2E_SOLIDCRAFT !== '1', 'needs SolidCraft; set PARTBUDDY_E2E_SOLIDCRAFT=1');

interface View {
  document: { querySelector(selector: string): { __r3f?: () => State } | null; createElement(tag: 'canvas'): Canvas2d };
}
interface Canvas2d {
  width: number;
  height: number;
  getContext(kind: '2d', options: { willReadFrequently: boolean }): { drawImage(...args: unknown[]): void; getImageData(x: number, y: number, w: number, h: number): { data: Uint8ClampedArray } };
}
interface State {
  get: () => State;
  gl: { domElement: { width: number; height: number } };
  controls: { rotate(azimuth: number, polar: number, glide: boolean): unknown };
  internal: { subscribe(ref: { current: () => void }, priority: number, store: { getState: () => State }): () => void };
  invalidate(): void;
}

/** How much the middle of the view changes from frame to frame while it turns by a hair: lines that shimmer change a lot. */
const shimmer = (page: Page) =>
  page.evaluate(async () => {
    const w = globalThis as unknown as View;
    const state = w.document.querySelector('[data-testid="viewport"] canvas')?.__r3f?.();
    if (!state) throw new Error('no view');
    const { domElement: canvas } = state.gl;
    const size = Math.min(500, canvas.width, canvas.height);
    const copy = w.document.createElement('canvas');
    copy.width = copy.height = size;
    const context = copy.getContext('2d', { willReadFrequently: true });
    const frames: Uint8ClampedArray[] = [];
    await new Promise<void>((done) => {
      const stop = state.internal.subscribe(
        {
          current: () => {
            // Read in the frame that drew it: the canvas keeps nothing afterwards.
            context.drawImage(canvas, (canvas.width - size) / 2, (canvas.height - size) / 2, size, size, 0, 0, size, size);
            frames.push(context.getImageData(0, 0, size, size).data);
            if (frames.length === 10) {
              stop();
              // Back to where it stood: the pictures taken after this one show the same place.
              void state.controls.rotate(-0.006, 0, false);
              state.invalidate();
              done();
              return;
            }
            void state.controls.rotate(0.0006, 0, false);
            state.invalidate();
          },
        },
        1e9,
        { getState: state.get },
      );
      void state.controls.rotate(0.0006, 0, false);
      state.invalidate();
    });
    let sum = 0;
    let count = 0;
    // The first frames still come from rest.
    for (let f = 4; f < frames.length; f += 1) {
      const [now, before] = [frames[f], frames[f - 1]];
      if (!now || !before) continue;
      for (let i = 1; i < now.length; i += 4) {
        sum += Math.abs((now[i] ?? 0) - (before[i] ?? 0));
        count += 1;
      }
    }
    return sum / count;
  });

/** The middle of the view as drawn now, every pixel's red, green and blue. */
const middle = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number[]>((done) => {
        const w = globalThis as unknown as View;
        const state = w.document.querySelector('[data-testid="viewport"] canvas')?.__r3f?.();
        if (!state) throw new Error('no view');
        const { domElement: canvas } = state.gl;
        const copy = w.document.createElement('canvas');
        copy.width = copy.height = 200;
        const context = copy.getContext('2d', { willReadFrequently: true });
        const stop = state.internal.subscribe(
          {
            current: () => {
              context.drawImage(canvas, canvas.width / 2 - 200, canvas.height / 2 - 200, 400, 400, 0, 0, 200, 200);
              stop();
              done([...context.getImageData(0, 0, 200, 200).data].filter((_, i) => i % 4 !== 3));
            },
          },
          1e9,
          { getState: state.get },
        );
        state.invalidate();
      }),
  );
const apart = (a: number[], b: number[]) => a.reduce((sum, value, i) => sum + Math.abs(value - (b[i] ?? 0)), 0) / a.length;

// PARTBUDDY_LOOK_QUALITY names a display quality other than the one for this graphics card, PARTBUDDY_LOOK_OUT a folder for the pictures.
/* eslint-disable no-restricted-syntax -- filament colours as the design stores them */
test('bodies show as printed in the filament chosen for them, and the layer lines do not shimmer', async () => {
  test.setTimeout(480_000);
  const out = process.env.PARTBUDDY_LOOK_OUT ?? test.info().outputDir;
  mkdirSync(out, { recursive: true });
  // The long path: SolidCraft refuses short (8.3) names such as ADMINI~1 in TEMP.
  const work = realpathSync.native(mkdtempSync(join(tmpdir(), 'partbuddy-look-')));
  mkdirSync(join(work, 'profile'), { recursive: true });
  writeFileSync(join(work, 'profile', 'settings.json'), JSON.stringify({ viewportQuality: process.env.PARTBUDDY_LOOK_QUALITY ?? 'auto' }));
  const launched = await launchApp({
    isolated: false,
    work,
    env: {
      SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
      PARTBUDDY_SOLIDCRAFT_PORT: '7973',
      PARTBUDDY_PROJECTS_DIR: join(work, 'projects'),
      PARTBUDDY_START_PAGE: '1',
      PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
      PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
    },
  });
  const { page } = launched;
  const problems: string[] = [];
  page.on('console', (message) => {
    // Not the two notes every view brings along: three's own light map shader and the clock of react-three-fiber. A shader that fails says "Shader Error".
    if (/WebGL|shader|THREE/i.test(message.text()) && !/THREE\.Clock: This module|Program Info Log:.*X3595/.test(message.text())) problems.push(message.text());
  });
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 60_000 });
    await page.getByTestId('home-page').locator('[data-template="housing"]').click();
    await page.locator('[data-testid="mesh-summary"][data-revision]').waitFor({ timeout: 90_000 });
    await projectTab(page, 'structure');
    const row = (name: string) => page.getByTestId('structure-body').filter({ hasText: name }).first();
    const popover = page.getByTestId('body-colour');
    const shot = async (name: string) => {
      await page.waitForTimeout(700);
      return page.getByTestId('viewer').screenshot({ path: join(out, `${name}.png`) });
    };
    const choose = async (body: string, kind: string) => {
      await row(body).getByTestId('structure-body-colour').click();
      await popover.locator(`[data-kind="${kind}"]`).click();
      await expect(popover.locator(`[data-kind="${kind}"]`)).toHaveAttribute('aria-selected', 'true');
    };
    const close = async () => {
      await page.keyboard.press('Escape');
      await expect(popover).toHaveCount(0);
    };

    // Undo is there for a change once the design has it, which takes longer on a busy computer.
    const kept = async (change: () => Promise<void>) => {
      const summary = page.locator('[data-testid="mesh-summary"][data-revision]');
      const before = (await summary.getAttribute('data-revision')) ?? '';
      await change();
      await expect(summary).not.toHaveAttribute('data-revision', before, { timeout: 30_000 });
    };

    // The colour in the design: one Undo takes it back, Reset leaves none.
    const dot = row('Housing').getByTestId('structure-body-colour');
    await dot.click();
    await kept(() => popover.getByTestId('colour-palette').getByRole('option', { name: 'Red' }).click());
    await expect(dot).toHaveAttribute('data-colour', '#c9252d');
    await close();
    await page.waitForTimeout(1500);
    await page.keyboard.press('Control+Z');
    await expect(dot).toHaveAttribute('data-colour', '');
    await dot.click();
    await popover.getByTestId('colour-palette').getByRole('option', { name: 'Red' }).click();
    await expect(dot).toHaveAttribute('data-colour', '#c9252d');
    // At once, while the design may not have the colour yet.
    await popover.getByTestId('colour-reset').click();
    await page.waitForTimeout(2000);
    await expect(dot).toHaveAttribute('data-colour', '');
    await close();

    await choose('Housing', 'petg');
    await popover.getByTestId('colour-palette').getByRole('option', { name: 'Orange' }).click();
    await expect(popover.getByTestId('colour-used').getByRole('option', { name: 'PETG, Orange' })).toHaveAttribute('aria-selected', 'true');
    await page.screenshot({ path: join(out, 'popover-light.png') });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(out, 'popover-dark.png') });
    await page.emulateMedia({ colorScheme: 'light' });
    await close();
    await expect(row('Housing').getByTestId('structure-body-filament')).toHaveText('PETG');
    // Reset takes the filament away too.
    await choose('Lid', 'petg');
    await expect(row('Lid').getByTestId('structure-body-filament')).toHaveText('PETG');
    await popover.getByTestId('colour-reset').click();
    await expect(row('Lid').getByTestId('structure-body-filament')).toHaveCount(0);
    await close();
    await choose('Lid', 'matt');
    await popover.getByTestId('colour-palette').getByRole('option', { name: 'Black' }).click();
    await close();
    await expect(row('Lid').getByTestId('structure-body-filament')).toHaveText('PLA matte');

    // Colour and filament chosen for both bodies at once are one step: Undo and Redo take them together.
    const shows = async (housing: [string, string], lid: [string, string]) => {
      for (const [name, [filament, colour]] of [['Housing', housing], ['Lid', lid]] as const) {
        await expect(row(name).getByTestId('structure-body-filament')).toHaveText(filament ? [filament] : [], { timeout: 30_000 });
        await expect(row(name).getByTestId('structure-body-colour')).toHaveAttribute('data-colour', colour, { timeout: 30_000 });
      }
    };
    await row('Housing').click();
    await row('Lid').click({ modifiers: ['Control'] });
    await dot.click();
    await expect(popover.getByRole('heading', { name: '2 bodies' })).toBeVisible();
    await kept(() => popover.getByTestId('colour-used').getByRole('option', { name: 'PLA matte, Black' }).click());
    await shows(['PLA matte', '#2b2e33'], ['PLA matte', '#2b2e33']);
    await close();
    await page.waitForTimeout(1500);
    await page.keyboard.press('Control+Z');
    await shows(['PETG', '#d9541e'], ['PLA matte', '#2b2e33']);
    await page.keyboard.press('Control+Y');
    await shows(['PLA matte', '#2b2e33'], ['PLA matte', '#2b2e33']);
    await page.keyboard.press('Control+Z');
    await shows(['PETG', '#d9541e'], ['PLA matte', '#2b2e33']);
    // Quick changes of mind: the last choice stays, though the answers to those before come in between.
    await row('Housing').click();
    await dot.click();
    for (const kind of ['silk', 'asa', 'silk']) await popover.locator(`[data-kind="${kind}"]`).click();
    await popover.getByTestId('colour-reset').click();
    await popover.getByTestId('colour-palette').getByRole('option', { name: 'Red' }).click();
    await page.waitForTimeout(3000);
    await shows(['', '#c9252d'], ['PLA matte', '#2b2e33']);
    await popover.getByTestId('colour-palette').getByRole('option', { name: 'Orange' }).click();
    for (const kind of ['petg', 'silk', 'petg']) await popover.locator(`[data-kind="${kind}"]`).click();
    await page.waitForTimeout(3000);
    await close();
    await shows(['PETG', '#d9541e'], ['PLA matte', '#2b2e33']);
    // A filament alone is a step too.
    await row('Lid').click();
    await kept(() => choose('Lid', 'asa'));
    await close();
    await page.waitForTimeout(1500);
    await page.keyboard.press('Control+Z');
    await shows(['PETG', '#d9541e'], ['PLA matte', '#2b2e33']);
    await page.keyboard.press('Escape');

    // While designing nothing looks different; "As printed" says which layers it draws.
    await cameraSettled(page);
    await shot('shaded');
    await page.waitForTimeout(1500);
    const designing = await middle(page);
    await choose('Housing', 'silk');
    await close();
    // Once the view is at rest again: read at a fixed moment it was 0.055 off, 2 January 2027.
    await expect.poll(async () => apart(designing, await middle(page)), { timeout: 10_000 }).toBeLessThan(0.05);
    const plain = await shimmer(page);
    await page.getByTestId('display-mode').click();
    const printed = page.getByRole('menuitemradio', { name: /As printed/ });
    await expect(printed).toContainText('0.2 mm');
    await page.mouse.move(5, 700);
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(out, 'menu.png') });
    await printed.click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(2000);
    await shot('printed');
    await page.emulateMedia({ colorScheme: 'dark' });
    await shot('printed-dark');
    await page.emulateMedia({ colorScheme: 'light' });
    // The light view is back first: a change from dark to light in the middle of it measured 13 steps, 2 January 2027.
    await page.waitForTimeout(1500);
    const far = await shimmer(page);

    // Each filament at a few pixels to the layer and from near, a rounded corner with the edge above it, the same place every time: no two look alike.
    const view = await page.getByTestId('viewport').boundingBox();
    if (!view) throw new Error('viewport not visible');
    const gaps: Record<string, number> = {};
    const near: Record<string, number> = {};
    for (const distance of ['mid', 'near']) {
      await page.mouse.move(view.x + view.width * 0.6, view.y + view.height * 0.6);
      for (let i = 0; i < 2; i += 1) await page.mouse.wheel(0, -240);
      await cameraSettled(page);
      const pictures = new Map<string, number[]>();
      for (const kind of ['basic', 'matt', 'silk', 'petg', 'asa', 'cf']) {
        await choose('Housing', kind);
        await close();
        await page.mouse.move(view.x + 5, view.y + view.height / 2);
        await shot(`${distance}-${kind}`);
        const picture = await middle(page);
        for (const [other, before] of pictures) gaps[`${distance} ${other} ${kind}`] = apart(before, picture);
        pictures.set(kind, picture);
        near[`${distance} ${kind}`] = await shimmer(page);
      }
      // Carbon without a colour of its own shows in black, where the same fibres stand out more.
      await dot.click();
      await popover.getByTestId('colour-reset').click();
      await expect(dot).toHaveAttribute('data-colour', '', { timeout: 30_000 });
      await popover.locator('[data-kind="cf"]').click();
      await close();
      await expect(row('Housing').getByTestId('structure-body-filament')).toHaveText('Carbon');
      await page.mouse.move(view.x + 5, view.y + view.height / 2);
      await shot(`${distance}-cf-black`);
      near[`${distance} cf black`] = await shimmer(page);
      // On light plastic the strokes stand out more; from near they move along, as on black.
      for (const colour of distance === 'mid' ? ['White', 'Silver', 'Red'] : []) {
        await dot.click();
        await kept(() => popover.getByTestId('colour-palette').getByRole('option', { name: colour, exact: true }).click());
        await close();
        await page.mouse.move(view.x + 5, view.y + view.height / 2);
        await shot(`${distance}-cf-${colour.toLowerCase()}`);
        near[`${distance} cf ${colour.toLowerCase()}`] = await shimmer(page);
      }
      await dot.click();
      await popover.getByTestId('colour-palette').getByRole('option', { name: 'Orange' }).click();
      await expect(dot).toHaveAttribute('data-colour', '#d9541e', { timeout: 30_000 });
      await close();
    }
    writeFileSync(join(out, 'shimmer.json'), JSON.stringify({ plain, far, near, gaps }, null, 2));
    console.log('shimmer', JSON.stringify({ plain, far, near, gaps }));
    // Unfiltered lines changed by about 5 steps of 255 where the plain surface changed by 0.2.
    // Black carbon from near has a limit of its own: what is measured there is its strokes moving along, not shimmer. Drawn
    // four times as fine, without any shimmer, the same turn changes as much. It measured 1.72 on 2 January 2027.
    for (const [name, value] of Object.entries({ far, ...near })) expect(value, name).toBeLessThan(name === 'near cf black' ? 2 : plain + 1);
    for (const [pair, gap] of Object.entries(gaps)) expect(gap, pair).toBeGreaterThan(2);
    expect(problems).toEqual([]);

    // Kept with the project.
    const project = await page.evaluate(() => (globalThis as unknown as { partbuddy: { project: { parts(): Promise<{ parts: Record<string, { filament: string }> }> } } }).partbuddy.project.parts().then(({ parts }) => parts));
    expect(project).toMatchObject({ Housing: { filament: 'Carbon' }, Lid: { filament: 'PLA matte' } });
    const home = page.getByTestId('home-page');
    const name = await page.getByTestId('design-name').innerText();
    await page.getByTestId('home-button').click();
    await home.getByTestId('home-new').click();
    await expect(home).toHaveCount(0);
    await expect(page.getByTestId('design-name')).not.toHaveText(name, { timeout: 30_000 });
    await page.getByTestId('home-button').click();
    await home.getByTestId('home-tile').filter({ hasText: name }).first().click();
    await expect(home).toHaveCount(0);
    await projectTab(page, 'structure');
    await expect(row('Housing').getByTestId('structure-body-filament')).toHaveText('Carbon', { timeout: 60_000 });
    await expect(dot).toHaveAttribute('data-colour', '#d9541e');
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});
