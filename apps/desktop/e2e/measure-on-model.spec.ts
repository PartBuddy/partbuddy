import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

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

test('sizes the assistant asks for stand as dimension lines on the model, filled in there or in the card', async () => {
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
              { label: 'Overall height', how: 'Caliper from the bottom to the top', unit: 'mm', place: { on: 'CableClip', axis: 'z', from: [-22.59072583914414, -0.9507609265972228, 0], to: [-8.5, -10, 20], along: [0, 0, 1] } },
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
    for (let i = 0; i < (await numbers.count()); i += 1) {
      await numbers.nth(i).click();
      await cameraSettled(page);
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
