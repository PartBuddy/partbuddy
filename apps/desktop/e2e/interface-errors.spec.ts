import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp, type LaunchedApp } from './launch';

// A white window once left nothing in the log (2026-11-09): errors of the interface go there now.
test('an error in the interface lands in the log', async () => {
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-errors-'));
  let launched: LaunchedApp | null = null;
  try {
    launched = await launchApp({ work });
    await launched.page.evaluate(() => {
      console.error('probe from the interface');
    });
    await expect.poll(() => readFileSync(join(work, 'partbuddy.log'), 'utf8')).toContain('interface error: probe from the interface');
  } finally {
    await launched?.close();
    rmSync(work, { recursive: true, force: true });
  }
});

test('the interface loads again after its process ended', async () => {
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-errors-'));
  let launched: LaunchedApp | null = null;
  try {
    launched = await launchApp({ work });
    const { app } = launched;
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.webContents.forcefullyCrashRenderer();
    });
    // Playwright gives up a page whose process ended, so the main process asks the new one.
    await expect
      .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.webContents.executeJavaScript("document.querySelector('[data-testid=\"connection-status\"]') !== null").catch(() => false)), { timeout: 30_000 })
      .toBe(true);
    expect(readFileSync(join(work, 'partbuddy.log'), 'utf8')).toContain('interface process gone: ');
  } finally {
    await launched?.close();
    rmSync(work, { recursive: true, force: true });
  }
});
