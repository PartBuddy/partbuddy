import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { PrintSettings } from '../src/shared/contract';
import { launchApp } from './launch';
import { converse } from './practice';

// Practice run (Manuel, 2026-12-10): a real project with open findings, one small change asked of the user's own Claude
// Code, and the findings worked off in that turn without a word about them: fixed, or marked as not applicable with a
// reason. A copy of the project opens in a test profile, never the user's own. It spends Claude usage, so it runs only
// with PARTBUDDY_PRACTICE_FINDINGS set to the project folder; PARTBUDDY_PRACTICE_MESSAGE replaces the change asked for.
// A turn that changes nothing gets no findings round and proves nothing, so the run then fails (30 December 2026: the
// message named a body the project no longer had, and the run passed).
const source = process.env.PARTBUDDY_PRACTICE_FINDINGS;
test.skip(!source, 'spends Claude usage; set PARTBUDDY_PRACTICE_FINDINGS to a project folder');

async function checkState(page: Page) {
  const chip = page.getByTestId('print-check');
  await expect(chip).not.toHaveAttribute('data-measuring', 'true', { timeout: 120_000 });
  await chip.click();
  const panel = page.getByTestId('print-check-panel');
  const state = {
    chip: (await chip.innerText()).replace(/\s+/g, ' '),
    status: await chip.getAttribute('data-status'),
    findings: await panel.getByTestId('check-finding').allInnerTexts(),
    accepted: await panel.getByTestId('check-accepted').allInnerTexts(),
  };
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  return state;
}

test('practice: open findings are worked off without the user asking', async () => {
  test.setTimeout(60 * 60 * 1000);
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-practice-findings-'));
  const projects = join(work, 'projects');
  const name = basename(source ?? '');
  cpSync(source ?? '', join(projects, name), { recursive: true });
  // The copy starts a conversation of its own: the user's Claude session stays untouched.
  const chat = join(projects, name, `${name}.chat.json`);
  if (existsSync(chat)) {
    const saved = JSON.parse(readFileSync(chat, 'utf8')) as Record<string, unknown>;
    delete saved.claude;
    writeFileSync(chat, JSON.stringify(saved));
  }
  const out = test.info().outputPath();
  mkdirSync(out, { recursive: true });
  const launched = await launchApp({
    isolated: false,
    work,
    env: { SOLIDCRAFT_CONTROL_DIR: join(work, 'control'), PARTBUDDY_SOLIDCRAFT_PORT: '7950', PARTBUDDY_PROJECTS_DIR: projects, PARTBUDDY_START_PAGE: '1' },
  });
  const { page } = launched;
  const report: Record<string, unknown> = { project: name };
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 90_000 });
    // The printer the project is made for (a Bambu Lab H2S): on the default 256 mm bed most of its parts are too large.
    await page.evaluate(async () => {
      const { print } = (globalThis as unknown as { partbuddy: { print: { settings(): Promise<PrintSettings>; saveSettings(settings: PrintSettings): Promise<unknown> } } }).partbuddy;
      const settings = await print.settings();
      await print.saveSettings({ ...settings, printers: settings.printers.map((printer) => ({ ...printer, bed: [340, 320, 340] })) });
    });
    await page.getByTestId('home-tile').filter({ hasText: name }).first().click();
    await expect(page.getByTestId('home-page')).toBeHidden({ timeout: 60_000 });
    await expect(page.getByTestId('agent-status')).toHaveAttribute('data-route', 'claude-code', { timeout: 60_000 });
    report.before = await checkState(page);
    // The assistant starts its conversation for the project after it opened.
    await expect(page.getByRole('textbox', { name: 'Message to the assistant' })).toBeEnabled({ timeout: 300_000 });
    await page.screenshot({ path: join(out, 'before.png') });
    const revision = () => page.getByTestId('viewer').getAttribute('data-revision');
    const revisionBefore = await revision();
    report.turn = await converse(page, process.env.PARTBUDDY_PRACTICE_MESSAGE ?? 'Benenne den Körper „Frontblende“ in „Blende vorn“ um.', undefined);
    if ((await revision()) === revisionBefore) report.failure = 'the assistant changed nothing, so no findings round ran';
    report.notes = await page.getByTestId('review-note').allInnerTexts();
    report.after = await checkState(page);
    await page.getByTestId('print-check').click();
    await page.getByTestId('print-check-panel').screenshot({ path: join(out, 'after-panel.png') });
    await page.keyboard.press('Escape');
    const kept = join(projects, name, 'accepted-findings.json');
    report.kept = existsSync(kept) ? JSON.parse(readFileSync(kept, 'utf8')) : null;
  } catch (error) {
    report.failure = (error as Error).message.slice(0, 1000);
    report.assistant = await page.getByTestId('agent-status').getAttribute('data-label').catch(() => null);
    await page.screenshot({ path: join(out, 'failed.png') }).catch(() => undefined);
  } finally {
    writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
    await launched.close();
    if (existsSync(join(work, 'partbuddy.log'))) copyFileSync(join(work, 'partbuddy.log'), join(out, 'partbuddy.log'));
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
  expect(report.failure).toBeUndefined();
});
