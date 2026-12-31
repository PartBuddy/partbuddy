import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test } from '@playwright/test';

import { FakeSolidCraft } from '../test/fakeSolidCraft';
import { launchApp, lookAgain, projectTab, type LaunchedApp } from './launch';

// What runs is said where the user looks, not only greyed out (Manuel, 31.12.2026): one call per area whose answer is
// held back here until the test lets it go.

let launched: LaunchedApp | null = null;
let fake: FakeSolidCraft | null = null;

test.afterEach(async () => {
  await launched?.close();
  await fake?.stop();
  launched = null;
  fake = null;
});

/** Answers `channel` only once the returned function is called. */
async function hold({ app }: LaunchedApp, channel: string, answer?: unknown): Promise<() => Promise<void>> {
  await app.evaluate(
    ({ ipcMain }, [name, result]) => {
      ipcMain.removeHandler(name as string);
      ipcMain.handle(name as string, () => new Promise((resolve) => Object.assign(globalThis, { letGo: () => resolve(result) })));
    },
    [channel, answer],
  );
  return () => app.evaluate(() => (globalThis as unknown as { letGo: () => void }).letGo());
}

test('opening a project is said on its tile and in the notice', async () => {
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-e2e-waits-'));
  mkdirSync(join(work, 'projects', 'Wall holder'), { recursive: true });
  writeFileSync(join(work, 'projects', 'Wall holder', 'Wall holder.sc'), 'design');
  try {
    launched = await launchApp({ work, env: { PARTBUDDY_START_PAGE: '1' } });
    const { app, page } = launched;
    const letGo = await hold(launched, 'project:open-folder', { opened: true });
    const tile = page.getByTestId('home-tile');
    await expect(tile).toBeVisible();
    const status = await page.evaluate(() => (globalThis as unknown as { partbuddy: { solidcraft: { status: () => Promise<object> } } }).partbuddy.solidcraft.status());
    // No SolidCraft runs here, and the app keeps saying so: told again until the click got through.
    await expect(async () => {
      await app.evaluate(({ BrowserWindow }, state) => BrowserWindow.getAllWindows()[0]?.webContents.send('solidcraft:status-changed', state), { ...status, state: 'connected', engine: 'headless' });
      await tile.click({ timeout: 1000 });
    }).toPass({ timeout: 45_000 });
    await expect(tile).toContainText('Opening …');
    await expect(page.getByTestId('notice')).toHaveText('Opening the project …');
    await expect(page.getByTestId('notice')).toHaveText('Opening the project … This can take a while.');
    await page.screenshot({ path: test.info().outputPath('opening.png') });
    await letGo();
    await expect(page.getByTestId('home-page')).toHaveCount(0);
    await expect(page.getByTestId('notice')).toHaveCount(0);
  } finally {
    await launched?.close();
    launched = null;
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

test('changing the model is said until the assistant has it', async () => {
  launched = await launchApp();
  const { page } = launched;
  const chip = page.getByTestId('agent-status');
  await chip.click();
  const model = page.getByTestId('agent-menu').getByTestId('model-option').filter({ hasText: 'Sonnet 9' });
  await expect(model).toBeVisible();
  const state = await page.evaluate(() => (globalThis as unknown as { partbuddy: { agent: { status: () => Promise<unknown> } } }).partbuddy.agent.status());
  const changed = await hold(launched, 'agent:choose-model', state);
  await model.click();
  await expect(page.getByTestId('notice')).toHaveText('Setting up the assistant …');
  await changed();
  await expect(page.getByTestId('notice')).toHaveCount(0);
});

test('a change to the part and a joint on its way are said until they are done', async () => {
  launched = await launchApp();
  fake = new FakeSolidCraft({ controlDir: launched.controlDir });
  fake.bodies = ['CableClip', 'Second clip'];
  fake.joints = [{ id: 9, name: 'Hinge', type: 'revolute', values: [{ name: 'angle', unit: 'deg', value: 0, limits: [-180, 0] }] }];
  await fake.start();
  const { page } = launched;
  await lookAgain(page);
  await expect(page.getByTestId('mesh-summary')).toContainText('2 bodies');

  const changed = await hold(launched, 'design:rename-body');
  await projectTab(page, 'structure');
  const body = page.getByTestId('structure').getByRole('treeitem', { name: 'Second clip' });
  await body.focus();
  await page.keyboard.press('F2');
  await page.getByTestId('tree-rename').fill('Clip');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('notice')).toHaveText('SolidCraft is working on the part …');
  await page.screenshot({ path: test.info().outputPath('changing.png') });
  await changed();
  await expect(page.getByTestId('notice')).toHaveText('Done.');

  const driven = await hold(launched, 'design:drive-joint');
  await page.getByTestId('joints').click();
  const panel = page.getByTestId('joint-panel');
  await panel.getByRole('slider', { name: 'Hinge' }).focus();
  await page.keyboard.press('Home');
  await expect(panel.getByTestId('joint-status')).toContainText('SolidCraft is moving the parts …');
  await page.screenshot({ path: test.info().outputPath('joint.png') });
  await driven();
  await expect(panel.getByTestId('joint-status')).not.toContainText('SolidCraft is moving the parts …');
});

test('an export is said only once its place is chosen, and not when cancelled', async () => {
  launched = await launchApp();
  fake = new FakeSolidCraft({ controlDir: launched.controlDir });
  await fake.start();
  const { app, page, controlDir } = launched;
  await lookAgain(page);
  await expect(page.getByTestId('print-check')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('print-check')).not.toHaveAttribute('data-measuring', 'true', { timeout: 30_000 });
  await app.evaluate(({ dialog }) => {
    dialog.showSaveDialog = () => new Promise((resolve) => Object.assign(globalThis, { choose: (filePath: string) => resolve({ canceled: filePath === '', filePath }) }));
  });
  const choose = (path: string) => app.evaluate((_, value) => (globalThis as unknown as { choose: (path: string) => void }).choose(value), path);
  const start = async () => {
    await page.getByTestId('export').click();
    await page.getByTestId('export-stl').click();
    // A red print check asks first.
    const go = page.getByTestId('export-confirm-go');
    if (await go.isVisible().catch(() => false)) await go.click();
    await page.waitForTimeout(1500);
    await expect(page.getByTestId('notice')).toHaveCount(0);
  };
  await start();
  await choose('');
  await page.waitForTimeout(700);
  await expect(page.getByTestId('notice')).toHaveCount(0);
  await start();
  let write = () => {};
  fake.held['file.export'] = new Promise<void>((resolve) => (write = resolve));
  await choose(join(controlDir, 'clip.stl'));
  await expect(page.getByTestId('notice')).toHaveText('Exporting STL …');
  write();
  await expect(page.getByTestId('notice')).toContainText('clip.stl');
});

test('a file to insert is waited for only once it is chosen', async () => {
  launched = await launchApp();
  fake = new FakeSolidCraft({ controlDir: launched.controlDir });
  let read = () => {};
  fake.held['file.insert_step'] = new Promise<void>((resolve) => (read = resolve));
  fake.answers['file.insert_step'] = () => ({ bodies: ['Bracket'] });
  await fake.start();
  const { app, page, controlDir } = launched;
  await lookAgain(page);
  await expect(page.getByTestId('mesh-summary')).toContainText('1 body');
  const file = join(controlDir, 'bracket.step');
  writeFileSync(file, 'ISO-10303-21;');
  // The dialog stands open until the test chooses the file.
  await app.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = () => new Promise((resolve) => Object.assign(globalThis, { choose: () => resolve({ canceled: false, filePaths: [path] }) }));
  }, file);
  await page.getByTestId('project-menu').click();
  await page.getByTestId('project-insert').click();
  await page.waitForTimeout(1500);
  await expect(page.getByTestId('notice')).toHaveCount(0);
  await app.evaluate(() => (globalThis as unknown as { choose: () => void }).choose());
  await expect(page.getByTestId('notice')).toHaveText('Importing the file …');
  read();
  await expect(page.getByTestId('notice')).toContainText('bracket.step');
});
