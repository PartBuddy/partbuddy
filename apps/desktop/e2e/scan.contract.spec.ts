import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test } from '@playwright/test';

import { launchApp, projectTab } from './launch';
import { cameraSettled } from './view';

test.skip(process.env.PARTBUDDY_E2E_SOLIDCRAFT !== '1', 'needs SolidCraft; set PARTBUDDY_E2E_SOLIDCRAFT=1');

/** An open, bumpy dome of 80 × 80 × 30 mm as a scanner writes it: binary PLY with colours, `n` × `n` squares. */
function domePly(n: number): Buffer {
  const vertices = (n + 1) ** 2;
  const triangles = 2 * n * n;
  const head = Buffer.from(
    `ply\nformat binary_little_endian 1.0\nelement vertex ${String(vertices)}\nproperty float x\nproperty float y\nproperty float z\nproperty uchar red\nproperty uchar green\nproperty uchar blue\nelement face ${String(triangles)}\nproperty list uchar int vertex_indices\nend_header\n`,
  );
  const body = Buffer.alloc(vertices * 15 + triangles * 13);
  let at = 0;
  for (let j = 0; j <= n; j += 1)
    for (let i = 0; i <= n; i += 1) {
      const [u, v] = [(i / n) * 2 - 1, (j / n) * 2 - 1];
      for (const value of [u * 40, v * 40, 30 * (1 - u * u) * (1 - v * v) + 0.05 * Math.sin(i * 0.9) * Math.cos(j * 0.7)]) at = body.writeFloatLE(value, at);
      for (const value of [220, 60 + 150 * (i / n), 60]) at = body.writeUInt8(Math.round(value), at);
    }
  for (let j = 0; j < n; j += 1)
    for (let i = 0; i < n; i += 1) {
      const a = j * (n + 1) + i;
      for (const triangle of [[a, a + 1, a + n + 2], [a, a + n + 2, a + n + 1]]) {
        at = body.writeUInt8(3, at);
        for (const corner of triangle) at = body.writeInt32LE(corner, at);
      }
    }
  return Buffer.concat([head, body]);
}

test('a scan is shown and measured beside an empty design, kept with the project and taken out again', async () => {
  test.setTimeout(180_000);
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-scan-'));
  const projects = join(work, 'projects');
  mkdirSync(join(work, 'outside'));
  // PARTBUDDY_E2E_SCAN_SIDE sets the squares per side, e.g. 1760 for 6.2 million triangles.
  const side = Number(process.env.PARTBUDDY_E2E_SCAN_SIDE ?? 500);
  const file = join(work, 'outside', 'Dom.ply');
  writeFileSync(file, domePly(side));
  const env = {
    SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
    PARTBUDDY_SOLIDCRAFT_PORT: '7931',
    PARTBUDDY_PROJECTS_DIR: projects,
    PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
    PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
  };
  const launched = await launchApp({ isolated: false, work, env });
  const { page, app } = launched;
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 30_000 });
    await projectTab(page, 'structure');
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [path] });
    }, file);
    const started = Date.now();
    await page.getByTestId('structure-empty-scan').click();
    const scan = page.getByTestId('structure-scan');
    await expect(scan).toHaveAttribute('data-status', 'ready', { timeout: 90_000 });
    console.log(`scan of ${String(2 * side * side)} triangles ready after ${String(Date.now() - started)} ms`);
    await expect(page.getByTestId('notice')).toContainText(/Loaded the scan "Dom": 80 × 80 × 30(\.\d)? mm/);
    // The empty design became a project named after the scan, which holds its copy.
    const [project = ''] = readdirSync(projects).filter((entry) => entry === 'Dom');
    expect(readdirSync(join(projects, project, 'scans')).filter((entry) => entry.endsWith('.ply'))).toHaveLength(1);
    await page.getByTestId('notice-close').click();

    // Measured from one place on the scan to another.
    const canvas = page.locator('[data-testid="viewport"] canvas').first();
    await expect(canvas).toBeVisible();
    await cameraSettled(page);
    await page.screenshot({ path: test.info().outputPath('scan.png') });
    const box = await canvas.boundingBox();
    if (!box) throw new Error('no canvas');
    await page.getByTestId('measure').click();
    for (const dx of [-40, 40]) {
      await page.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2);
      await expect(page.getByTestId('measure-snap')).toHaveAttribute('data-kind', 'face');
      await page.mouse.down();
      await page.mouse.up();
    }
    await expect(page.getByTestId('measure-label')).toContainText('mm');
    await page.screenshot({ path: test.info().outputPath('scan-measured.png') });
    await page.keyboard.press('Escape');

    // A click takes the scan as a whole; its eye hides it.
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2 + 30);
    await expect(scan).toHaveAttribute('aria-selected', 'true');
    await scan.getByRole('button', { name: 'Hide Dom' }).click();
    await expect(scan).toHaveAttribute('data-visible', 'false');

    // It comes back with its project, asks nothing again, and goes to the recycle bin when it is taken out.
    await page.evaluate(() => (globalThis as unknown as { partbuddy: { project: { duplicate(): Promise<void> } } }).partbuddy.project.duplicate());
    await expect(page.getByTestId('design-name')).toHaveText('Dom copy', { timeout: 30_000 });
    await expect(scan).toHaveAttribute('data-status', 'ready', { timeout: 90_000 });
    await scan.click();
    await page.keyboard.press('Delete');
    await expect(scan).toHaveCount(0);
    expect(readdirSync(join(projects, 'Dom copy', 'scans'))).toEqual(['scans.json']);
    expect(existsSync(file)).toBe(true);
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});
