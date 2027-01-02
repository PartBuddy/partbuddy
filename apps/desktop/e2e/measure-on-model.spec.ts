import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

import type { AgentEvent } from '../src/shared/contract';
import { FakeSolidCraft } from '../test/fakeSolidCraft';
import { launchApp, lookAgain, projectTab } from './launch';
import { cameraOf, cameraSettled } from './view';

const ask = async (page: Page, words: string) => {
  await page.getByRole('textbox', { name: 'Nachricht an den Assistenten' }).fill(words);
  await page.getByRole('button', { name: 'Senden', exact: true }).click();
  await expect(page.getByTestId('question-card').last()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('composer-stop')).toHaveCount(0, { timeout: 30_000 });
};
const turnView = async (page: Page, across: number, down: number) => {
  const view = await page.getByTestId('viewport').boundingBox();
  if (!view) throw new Error('viewport not visible');
  const [x, y] = [view.x + view.width * 0.5, view.y + view.height * 0.9];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + view.width * across, y + view.height * down, { steps: 10 });
  await page.mouse.up();
  await cameraSettled(page);
};

interface Point { clone(): Point; project(camera: unknown): Point; x: number; y: number }
interface Thing { position: Point; matrixWorld: { elements: number[] }; geometry?: { getAttribute(name: string): { count: number } | undefined }; traverse(each: (thing: Thing) => void): void; getObjectByName(name: string): Thing | undefined }
interface ViewWindow { document: { querySelector(selector: string): { __r3f?: () => { camera: Thing & { zoom: number }; scene: Thing }; getBoundingClientRect(): { x: number; y: number; width: number; height: number } } | null } }
/** Where the camera is drawn from now, not where it is going (`cameraOf`). A hair below zero rounds to -0, which `toEqual` tells from 0: plus 0 makes it 0. */
const drawnFrom = (page: Page) =>
  page.evaluate(() => {
    const camera = (globalThis as unknown as ViewWindow).document.querySelector('[data-testid="viewport"] canvas')?.__r3f?.().camera;
    return camera ? [...camera.matrixWorld.elements, camera.zoom].map((value) => Math.round(value * 1000) / 1000 + 0) : [];
  });
/** Where the camera is once it stands: the same three times with frames drawn in between, as a busy runner holds one for longer than the wait. */
async function arrived(page: Page): Promise<number[]> {
  for (let last = await drawnFrom(page), same = 0; ; ) {
    await page.waitForTimeout(200);
    await page.evaluate('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))');
    const now = await drawnFrom(page);
    same = JSON.stringify(now) === JSON.stringify(last) ? same + 1 : 0;
    if (same === 2) return now;
    last = now;
  }
}
/** The furthest any of the camera's numbers went. */
function wayBetween(now: number[], before: number[]): number {
  expect(now).toHaveLength(before.length);
  return Math.max(...now.map((value, i) => Math.abs(value - (before[i] ?? Infinity))));
}
/** The camera stands where it stood: sent to the place it is at, its last hundredths of a millimetre may settle anew. */
const unmoved = (now: number[], before: number[]): void => expect(wayBetween(now, before)).toBeLessThan(0.01);
/** The camera went somewhere else, far more than it settles by where it stands. */
const moved = (now: number[], before: number[]): void => expect(wayBetween(now, before)).toBeGreaterThan(0.1);
/** Both tips of a size's dimension line on the page. */
const tipsOf = (page: Page, key: string) =>
  page.evaluate((name) => {
    const canvas = (globalThis as unknown as ViewWindow).document.querySelector('[data-testid="viewport"] canvas');
    const state = canvas?.__r3f?.();
    const spots: [number, number][] = [];
    if (!canvas || !state) return spots;
    const rect = canvas.getBoundingClientRect();
    // The arrowheads, one triangle each, stand at the tips.
    state.scene.getObjectByName(name)?.traverse((thing) => {
      if (thing.geometry?.getAttribute('position')?.count !== 3) return;
      const { x, y } = thing.position.clone().project(state.camera);
      spots.push([rect.x + ((x + 1) / 2) * rect.width, rect.y + ((1 - y) / 2) * rect.height]);
    });
    return spots;
  }, `measure-line-${key}`);

/** That a size whose field in the card was clicked is in the view as it should be: whole, in front, clear of everything over the view. */
async function inFullSight(page: Page, key: string): Promise<void> {
  const label = page.locator(`[data-testid="measure-ask-label"][data-measure="${key}"]`);
  await expect(label).toHaveAttribute('data-active', 'true');
  await expect(label).not.toHaveAttribute('data-hidden', /./);
  const view = await page.getByTestId('viewport').boundingBox();
  const box = await label.boundingBox();
  if (!view || !box) throw new Error('not in the view');
  const dots = await Promise.all((await page.locator(`[data-testid="measure-ask-end"][data-measure="${key}"]`).all()).map((dot) => dot.boundingBox()));
  const spots = dots.flatMap((dot) => (dot ? [[dot.x + dot.width / 2, dot.y + dot.height / 2] as const] : []));
  expect(spots).toHaveLength(2);
  const tips = await tipsOf(page, key);
  expect(tips).toHaveLength(2);
  const rects = [box, ...[...spots, ...tips].map(([x, y]) => ({ x, y, width: 0, height: 0 }))];
  const covers = await page.locator('main [data-view-overlay]:visible, [data-testid="notice-card"]:visible').evaluateAll((all) =>
    (all as unknown as { getBoundingClientRect(): { x: number; y: number; width: number; height: number } }[]).map((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    }),
  );
  for (const r of rects) {
    expect(r.x).toBeGreaterThan(view.x + 10);
    expect(r.y).toBeGreaterThan(view.y + 10);
    expect(r.x + r.width).toBeLessThan(view.x + view.width - 10);
    expect(r.y + r.height).toBeLessThan(view.y + view.height - 10);
    for (const c of covers) expect(r.x + r.width <= c.x || r.x >= c.x + c.width || r.y + r.height <= c.y || r.y >= c.y + c.height, `${JSON.stringify(r)} under ${JSON.stringify(c)}`).toBe(true);
  }
  // Large enough to read: the size takes a good part of the view, and the label does not lie over its ends.
  const [[x1, y1], [x2, y2]] = spots as [readonly [number, number], readonly [number, number]];
  expect(Math.hypot(x2 - x1, y2 - y1)).toBeGreaterThan(Math.min(view.width, view.height) * 0.2);
  for (const [x, y] of spots) expect(x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height).toBe(false);
}
/** Types, deletes and pastes in one of two fields; the other shows it after every key, while the focus stays. */
async function inStep(page: Page, here: Locator, there: Locator): Promise<void> {
  await here.click();
  let text = '';
  for (const key of ['4', '1', ',', '5', 'Backspace', '.', '7', 'x', 'Backspace', '-']) {
    await page.keyboard.press(key);
    text = key === 'Backspace' ? text.slice(0, -1) : text + key;
    // At once: read right after the key, without waiting for it.
    expect([await here.inputValue(), await there.inputValue()]).toEqual([text, text]);
  }
  await expect(here).toBeFocused();
  await here.press('ControlOrMeta+a');
  await page.evaluate(() => (globalThis as unknown as { document: { execCommand(command: string, ui: boolean, text: string): boolean } }).document.execCommand('insertText', false, '62,35'));
  expect(await there.inputValue()).toBe('62,35');
  await here.press('ControlOrMeta+a');
  await here.press('Delete');
  expect([await here.inputValue(), await there.inputValue()]).toEqual(['', '']);
  await expect(here).toBeFocused();
}

test('sizes the assistant asks for stand as dimension lines on the model, filled in there or in the card', async () => {
  // One long way through the sheet: a single drag of the view took 27 s on a loaded CI runner that draws in software.
  test.setTimeout(240_000);
  const launched = await launchApp();
  const fake = new FakeSolidCraft({ controlDir: launched.controlDir });
  const { app, page } = launched;
  const event = (payload: AgentEvent) => app.evaluate(({ BrowserWindow }, sent) => BrowserWindow.getAllWindows()[0]?.webContents.send('agent:event', sent), payload);
  try {
    await fake.start();
    await lookAgain(page);
    await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
    await cameraSettled(page);
    // No assistant works on the stand-in of SolidCraft: the question comes as the main process sends it, its places found.
    await event({
      type: 'question',
      question: {
        id: 'question-1',
        kind: 'ask',
        questions: [
          {
            question: 'Which sizes does your clip have?',
            measures: [
              { label: 'Overall width', how: 'Caliper across the outside', unit: 'mm', place: { on: 'CableClip', axis: 'x', from: [-32, 12, 0], to: [32, 12, 0], along: [1, 0, 0] } },
              { label: 'Cable', how: 'Across the cable', unit: 'mm' },
              { label: 'Overall height', how: 'Caliper from the bottom to the top, with the clip lying on its flat side as it was printed; press the jaws on lightly so the arms do not give way, and measure at the highest place of the arm', unit: 'mm', place: { on: 'CableClip', axis: 'z', from: [-22.59072583914414, -0.9507609265972228, 0], to: [-8.5, -10, 20], along: [0, 0, 1] } },
            ],
          },
        ],
      },
    } satisfies AgentEvent);
    const card = page.getByTestId('question-card').last();
    const labels = page.getByTestId('measure-ask-label');
    // A size without a place stays a field of the card alone.
    await expect(card.getByTestId('measure-field')).toHaveCount(3);
    await expect(labels).toHaveCount(2);
    await expect(card.getByTestId('measure-number')).toHaveCount(2);
    await expect(labels.first()).toBeVisible();
    await page.screenshot({ path: test.info().outputPath('lines.png') });

    const widthHere = card.getByRole('textbox', { name: 'Overall width' });
    const heightHere = card.getByRole('textbox', { name: 'Overall height' });
    await inStep(page, widthHere, page.getByRole('textbox', { name: 'Size 1: Overall width (mm)' }));
    await inStep(page, page.getByRole('textbox', { name: 'Size 1: Overall width (mm)' }), widthHere);

    // A field of the card turns the view to its size, and keeps the focus for typing on while it turns.
    await heightHere.click();
    const leaving = await drawnFrom(page);
    await page.keyboard.type('12,5', { delay: 40 });
    await expect(heightHere).toBeFocused();
    await expect(heightHere).toHaveValue('12,5');
    moved(await drawnFrom(page), leaving);
    await arrived(page);
    await inFullSight(page, '0.2');
    await heightHere.fill('');
    // By the keyboard too; the same place once more stays as it stands.
    for (let i = 0; i < 6 && !(await widthHere.evaluate((field) => (globalThis as unknown as { document: { activeElement: unknown } }).document.activeElement === field)); i += 1) await page.keyboard.press('Shift+Tab');
    await expect(widthHere).toBeFocused();
    await arrived(page);
    await inFullSight(page, '0.0');
    const stood = await arrived(page);
    await card.getByTestId('measure-number').first().click();
    await widthHere.click();
    for (let i = 0; i < 5; i += 1) {
      unmoved(await drawnFrom(page), stood);
      await page.waitForTimeout(60);
    }
    // Turned away by hand, a click into the field that still has the focus brings it back.
    await page.getByTestId('viewport').hover();
    for (let i = 0; i < 12; i += 1) await page.mouse.wheel(0, -240);
    await arrived(page);
    await widthHere.click();
    await arrived(page);
    await inFullSight(page, '0.0');
    // From one to the other while the view still turns.
    await heightHere.click();
    await page.waitForTimeout(80);
    await widthHere.click();
    await arrived(page);
    await inFullSight(page, '0.0');
    // Without perspective as well.
    await page.getByRole('button', { name: 'Orthographic' }).click();
    await arrived(page);
    for (const [field, key] of [[heightHere, '0.2'], [widthHere, '0.0']] as const) {
      await field.click();
      await arrived(page);
      await inFullSight(page, key);
    }
    await page.getByRole('button', { name: /^(Orthographic|Perspective)$/ }).click();
    await arrived(page);
    // Without motion it is there at once.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await heightHere.click();
    await arrived(page);
    await inFullSight(page, '0.2');
    // Too near to see it whole, so it has to jump; the field has the focus already.
    await page.getByTestId('viewport').hover();
    for (let i = 0; i < 12; i += 1) await page.mouse.wheel(0, -240);
    const still = await arrived(page);
    await heightHere.click();
    await page.waitForTimeout(100);
    const jumped = await drawnFrom(page);
    await page.waitForTimeout(400);
    unmoved(await drawnFrom(page), jumped);
    moved(jumped, still);
    await inFullSight(page, '0.2');
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    // Typed at the line, it stands in the card; typed in the card, at the line. Enter goes to the next one still empty.
    const atLine = page.getByRole('textbox', { name: 'Size 1: Overall width (mm)' });
    await atLine.fill('41,5');
    await expect(card.getByRole('textbox', { name: 'Overall width' })).toHaveValue('41,5');
    // What the model says comes only now.
    await expect(page.getByTestId('measure-ask-own')).toHaveText(/^On the model: \d+\.\d mm$/);
    await atLine.press('Enter');
    await expect(page.getByRole('textbox', { name: 'Size 2: Overall height (mm)' })).toBeFocused();
    await expect(page.getByTestId('measure-ask-own')).toHaveCount(0);
    await card.getByRole('textbox', { name: 'Overall height' }).fill('12');
    await expect(page.getByRole('textbox', { name: 'Size 2: Overall height (mm)' })).toHaveValue('12');
    await page.screenshot({ path: test.info().outputPath('filled.png') });
    const found = await new AxeBuilder({ page }).setLegacyMode().include('[data-testid="viewer"]').include('[data-testid="question-card"]').analyze();
    expect(found.violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.html).join(' ')}`)).toEqual([]);

    // The view turned, the lines stay and are still read; from straight along the width, its number in the card turns to it.
    await turnView(page, 0.2, -0.1);
    await expect(labels.first()).toBeVisible();
    await page.getByTestId('viewport').hover();
    await page.keyboard.press('3');
    await cameraSettled(page);
    const before = await cameraOf(page);
    await card.getByRole('button', { name: 'Show place 1 on the model: Overall width' }).click();
    await cameraSettled(page);
    expect(await cameraOf(page)).not.toEqual(before);
    await expect(labels.first()).toHaveAttribute('data-active', 'true');
    await page.screenshot({ path: test.info().outputPath('turned.png') });

    // The part made taller no longer has that height there: no line rather than a wrong one, while the width keeps its own.
    fake.taller = 1.5;
    fake.change();
    await expect(labels).toHaveCount(1, { timeout: 15_000 });
    await expect(labels).toHaveAttribute('data-measure', '0.0');
    // What was filled in there stays in the card.
    await expect(card.getByRole('textbox', { name: 'Overall height' })).toHaveValue('12');

    await event({ type: 'answered', id: 'question-1', choice: 'answered' });
    await expect(labels).toHaveCount(0);
    await expect(card.getByTestId('question-chosen')).toHaveText('Overall width 41,5 mm; Cable not measured; Overall height 12 mm');
  } finally {
    await launched.close();
    await fake.stop();
  }
});

/**
 * Pictures of a sheet on a scan of one's own: PARTBUDDY_MEASURE_SCAN (the file), PARTBUDDY_MEASURE_ASK (the round as JSON)
 * and PARTBUDDY_MEASURE_OUT (a folder). Needs SolidCraft; the assistant is the tests' stand-in.
 */
test('pictures of the lines on a scan', async () => {
  const scan = process.env.PARTBUDDY_MEASURE_SCAN ?? '';
  test.skip(!existsSync(scan), 'set PARTBUDDY_MEASURE_SCAN');
  test.setTimeout(5 * 60_000);
  const out = process.env.PARTBUDDY_MEASURE_OUT ?? test.info().outputDir;
  mkdirSync(out, { recursive: true });
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-measure-'));
  const launched = await launchApp({
    isolated: false,
    work,
    args: ['--lang=de-DE'],
    env: { SOLIDCRAFT_CONTROL_DIR: join(work, 'control'), PARTBUDDY_SOLIDCRAFT_PORT: '7941', PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e', PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]) },
  });
  const { page } = launched;
  const cdp = await page.context().newCDPSession(page);
  const shot = async (name: string) => {
    for (const colorScheme of ['dark', 'light'] as const) {
      await page.emulateMedia({ colorScheme });
      await page.waitForTimeout(600);
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(out, `${name}-${colorScheme}.png`), Buffer.from(data, 'base64'));
    }
  };
  try {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 60_000 });
    await projectTab(page, 'structure');
    await page.evaluate((path) => (globalThis as unknown as { partbuddy: { design: { insert(path: string): Promise<unknown> } } }).partbuddy.design.insert(path), scan);
    await expect(page.getByTestId('structure-scan')).toHaveAttribute('data-status', 'ready', { timeout: 90_000 });
    // The scan is handed over to the chat by then, so its panel is closed (SC-7), and the part stands in the middle.
    await page.getByTestId('scan-guide-close').click();
    await page.getByTestId('viewport').hover();
    await page.keyboard.press('0');
    await cameraSettled(page);
    if ((await page.getByTestId('notice-close').count()) > 0) await page.getByTestId('notice-close').click();
    // The same sheet without its places is the card of words alone, as before.
    await ask(page, 'Ich brauche einen Ständer dafür (nur Worte)');
    await shot('0-vorher');
    await page.getByTestId('question-card').last().getByRole('button', { name: 'Antworten' }).click();
    await expect(page.getByText('Danke.')).toBeVisible({ timeout: 30_000 });
    await ask(page, 'Ich brauche einen Ständer dafür');
    await expect(page.getByTestId('measure-ask-label').first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('Without a dimension line')).toHaveCount(0);
    await shot('1-ruhe');
    const numbers = page.getByTestId('measure-number');
    const fields = page.getByTestId('question-card').last().getByTestId('measure-field').getByRole('textbox');
    await expect(numbers).toHaveCount(await fields.count());
    for (let i = 0; i < (await fields.count()); i += 1) {
      // From wherever the user looks: here from below and behind.
      await turnView(page, 0.35, -0.2);
      await fields.nth(i).click();
      await arrived(page);
      await inFullSight(page, `0.${String(i)}`);
      await expect(fields.nth(i)).toBeFocused();
      await inStep(page, fields.nth(i), page.locator(`[data-measure="0.${String(i)}"]`).getByTestId('measure-ask-input'));
      await shot(`2-stelle-${String(i + 1)}`);
    }
    await turnView(page, 0.18, -0.12);
    await shot('3-gedreht');
    await page.getByTestId('measure-ask-input').first().fill('154,8');
    await shot('4-eingetragen');
    await page.getByTestId('question-card').last().getByRole('button', { name: 'Antworten' }).click();
    await expect(page.getByTestId('measure-ask-label')).toHaveCount(0);
    await expect(page.getByTestId('question-chosen').last()).toContainText('154,8 mm');
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});
