import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test } from '@playwright/test';

import { launchApp, projectTab } from './launch';
import { converse } from './practice';
import { scanTool } from './scanTools';

/**
 * Has the assistant rebuild a scanned part, with the real SolidCraft, and measures the result by the deviation map.
 * Opt in, as it spends usage of the user's Claude Code and must never run beside another one:
 * PARTBUDDY_SCAN_REBUILD=<cleaned scan> [PARTBUDDY_SCAN_REBUILD_ASK=<message>] [PARTBUDDY_SCAN_REBUILD_OUT=<folder>]
 * Questions are answered as recommended.
 */
const scan = process.env.PARTBUDDY_SCAN_REBUILD ?? '';

test('the assistant rebuilds a scanned part', async () => {
  test.skip(!existsSync(scan), 'spends Claude usage; set PARTBUDDY_SCAN_REBUILD');
  test.setTimeout(120 * 60 * 1000);
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-rebuild-'));
  const out = process.env.PARTBUDDY_SCAN_REBUILD_OUT ?? test.info().outputDir;
  mkdirSync(out, { recursive: true });
  const launched = await launchApp({ isolated: false, work, env: { SOLIDCRAFT_CONTROL_DIR: join(work, 'control'), PARTBUDDY_SOLIDCRAFT_PORT: '7936' } });
  const { page } = launched;
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 60_000 });
    await projectTab(page, 'structure');
    await page.evaluate((path) => (globalThis as unknown as { partbuddy: { design: { insert(path: string): Promise<unknown> } } }).partbuddy.design.insert(path), scan);
    await expect(page.getByTestId('structure-scan')).toHaveAttribute('data-status', 'ready', { timeout: 90_000 });
    await page.getByTestId('structure-scan').click();
    await scanTool(page, 'face');
    await page.getByTestId('scan-control-skip').click();
    // A rebuild takes some hundred calls in one turn. What was built by then is measured even when the turn does not end.
    const turn = await converse(page, process.env.PARTBUDDY_SCAN_REBUILD_ASK ?? 'Rebuild the scanned part.', undefined, 45 * 60 * 1000).catch((error: unknown) => ({ failed: String(error) }));
    writeFileSync(join(out, 'turn.json'), JSON.stringify(turn, null, 1));
    await projectTab(page, 'structure');
    await page.screenshot({ path: join(out, 'built.png') });
    await page.getByTestId('structure-scan').click();
    await scanTool(page, 'compare');
    await page.getByTestId('scan-deviation').click();
    await expect(page.getByTestId('scan-deviation-result')).toBeVisible({ timeout: 60_000 });
    writeFileSync(join(out, 'deviation.txt'), await page.getByTestId('scan-deviation-result').innerText());
    await page.screenshot({ path: join(out, 'deviation.png') });
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});
