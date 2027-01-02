import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test } from '@playwright/test';
import { Matrix4, Vector3 } from 'three';

import { parseScan, parseScan3mf } from '../../../packages/geometry/src/scan';
import { movedScan, writePly } from '../../../packages/geometry/src/scanEdit';
import { surfaceOf, writeStl } from '../../../packages/geometry/src/scanHull';
import { ScanSurfaceTree } from '../../../packages/geometry/src/scanSurface';
import { boxOnTable, bracket, cube3mf, drilledBlock, pin, solidMesh, model3mf, plate, scannedFrom, wavySheet } from '../../../packages/geometry/src/testShapes';
import { launchApp, projectTab, showAssistant } from './launch';
import { scanTool, scanTools } from './scanTools';
import { cameraOf, cameraSettled, spotOf } from './view';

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
    await page.getByTestId('scan-guide-close').click();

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

    // A copy for other programs, thinned out on wish; the file is what the panel promised, the project keeps the whole scan.
    const saveTo = async (format: 'stl' | '3mf') => {
      const target = join(work, 'outside', `copy.${format}`);
      await app.evaluate(({ dialog }, filePath) => {
        dialog.showSaveDialog = () => Promise.resolve({ canceled: false, filePath });
      }, target);
      await page.getByTestId(`scan-save-${format}`).click();
      await expect(page.getByTestId('notice')).toHaveText(`Saved as copy.${format}`, { timeout: 60_000 });
      await page.getByTestId('notice-close').click();
      return readFileSync(target);
    };
    await scanTool(page, 'export');
    const size = page.getByTestId('scan-export-size');
    expect((await saveTo('stl')).readUInt32LE(80)).toBe(2 * side * side);
    await page.getByTestId('scan-export-0.1').click();
    await expect(size).toHaveAttribute('data-triangles', /^\d+$/, { timeout: 60_000 });
    const left = Number(await size.getAttribute('data-triangles'));
    expect(left).toBeLessThan(side * side);
    await size.scrollIntoViewIfNeeded();
    await page.screenshot({ path: test.info().outputPath('scan-export.png') });
    expect((await saveTo('stl')).readUInt32LE(80)).toBe(left);
    expect(parseScan3mf(new Uint8Array(await saveTo('3mf'))).mesh.index.length / 3).toBe(left);

    await scan.getByRole('button', { name: 'Hide Dom' }).click();
    await expect(scan).toHaveAttribute('data-visible', 'false');

    // It comes back with its project, asks nothing again, and goes to the recycle bin when it is taken out
    // (the runner's service account has none, so there its file is set aside).
    await page.evaluate(() => (globalThis as unknown as { partbuddy: { project: { duplicate(): Promise<void> } } }).partbuddy.project.duplicate());
    await expect(page.getByTestId('design-name')).toHaveText('Dom copy', { timeout: 30_000 });
    await expect(scan).toHaveAttribute('data-status', 'ready', { timeout: 90_000 });
    await scan.click();
    await page.keyboard.press('Delete');
    await expect(scan).toHaveCount(0);
    expect(readdirSync(join(projects, 'Dom copy', 'scans')).filter((entry) => entry !== 'removed')).toEqual(['scans.json']);
    expect(existsSync(file)).toBe(true);
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

test('several scans dropped at once all come in, a question is asked once for all, and what does not come in is named', async () => {
  test.setTimeout(180_000);
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-scans-'));
  mkdirSync(join(work, 'outside'));
  const dome = parseScan(domePly(240), 'ply');
  const tiny = writePly(movedScan(dome, new Matrix4().makeScale(0.01, 0.01, 0.01)));
  const stl = writeStl(dome);
  const files = Object.entries({ 'large-1.stl': stl, 'large-2.stl': stl, 'broken.ply': Buffer.from('ply\nformat ascii 1.0\nelement vertex 0\nproperty float x\nproperty float y\nproperty float z\nend_header\n'), 'notes.txt': Buffer.from('x'), 'tiny-1.ply': tiny, 'tiny-2.ply': tiny }).map(([name, bytes]) => {
    writeFileSync(join(work, 'outside', name), bytes);
    return join(work, 'outside', name);
  });
  const launched = await launchApp({
    isolated: false,
    work,
    env: {
      SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
      PARTBUDDY_SOLIDCRAFT_PORT: '7931',
      PARTBUDDY_PROJECTS_DIR: join(work, 'projects'),
      PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
      PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
    },
  });
  const { page, app } = launched;
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 30_000 });
    await projectTab(page, 'structure');
    // A 3D scan, and in metres: both for all the others too.
    await app.evaluate(({ dialog }) => {
      const asked: string[] = [];
      (globalThis as unknown as { asked: string[] }).asked = asked;
      dialog.showMessageBox = ((_window: unknown, { title }: { title: string }) => {
        asked.push(title);
        return Promise.resolve({ response: title === 'Part or scan?' ? 1 : 3, checkboxChecked: true });
      }) as never;
    });
    // Files picked in a field have a place on disk, as ones dragged from the Explorer.
    await page.evaluate("document.body.append(Object.assign(document.createElement('input'), { type: 'file', multiple: true, id: 'picked' }))");
    await page.locator('#picked').setInputFiles(files);
    await page.evaluate("{ const data = new DataTransfer(); for (const file of document.getElementById('picked').files) data.items.add(file); window.dispatchEvent(new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true })); }");
    const scans = page.getByTestId('structure-scan');
    await expect(scans).toHaveCount(5, { timeout: 60_000 });
    await expect(page.locator('[data-testid="structure-scan"][data-status="ready"]')).toHaveCount(4, { timeout: 90_000 });
    await expect(page.locator('[data-testid="structure-scan"][data-status="error"]')).toHaveCount(1);
    await expect(page.getByTestId('notice')).toContainText('Not inserted: notes.txt.');
    await expect(page.getByTestId('notice')).toContainText('broken');
    expect(await app.evaluate(() => (globalThis as unknown as { asked: string[] }).asked)).toEqual(['Part or scan?', 'Unit of the file']);
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

test('a scan loses its table and its crumbs, stands on the face clicked, and goes back to how it was scanned', async () => {
  test.setTimeout(180_000);
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-scan-'));
  const projects = join(work, 'projects');
  mkdirSync(join(work, 'outside'));
  const file = join(work, 'outside', 'Kiste.ply');
  writeFileSync(file, writePly(boxOnTable()));
  const env = {
    SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
    PARTBUDDY_SOLIDCRAFT_PORT: '7932',
    PARTBUDDY_PROJECTS_DIR: projects,
    PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
    PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
  };
  const launched = await launchApp({ isolated: false, work, env });
  const { page } = launched;
  const scan = page.getByTestId('structure-scan');
  const mark = page.getByTestId('scan-mark').last();
  const files = () => readdirSync(join(projects, 'Kiste', 'scans')).filter((entry) => entry.endsWith('.edited.ply'));
  /** The height of the scan as the project keeps it. */
  const height = () => {
    const [edited] = files();
    if (!edited) return 0;
    const { positions } = parseScan(readFileSync(join(projects, 'Kiste', 'scans', edited)), 'ply');
    const z = Array.from({ length: positions.length / 3 }, (_, i) => positions[i * 3 + 2] ?? 0);
    return Math.round(z.reduce((a, b) => Math.max(a, b)) - z.reduce((a, b) => Math.min(a, b)));
  };
  const shot = (name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 30_000 });
    await projectTab(page, 'structure');
    await page.evaluate((path) => (globalThis as unknown as { partbuddy: { design: { insert(path: string): Promise<unknown> } } }).partbuddy.design.insert(path), file);
    await expect(scan).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
    await scan.click();
    await page.getByTestId('notice-close').click();

    // The table and what lies about are marked first and go only on the user's word.
    await scanTool(page, 'table');
    await expect(mark).toContainText(/the table and what lies loose round it/);
    await shot('table-marked');
    await page.getByTestId('scan-mark-cut').click();
    await expect(mark).toHaveCount(0);
    await expect.poll(files).toHaveLength(1);
    // The made-up box is five sheets that lie side by side, none of them small: nothing is marked, a click on one marks the rest.
    await scanTool(page, 'loose');
    await expect(page.getByTestId('scan-hint')).toContainText('Click the part');
    await expect(mark).toHaveCount(0);
    await cameraSettled(page);
    await page.mouse.click(...(await spotOf(page, [0, 0, 30])));
    await expect(mark).toContainText(/everything but the part you clicked/);
    await shot('part-clicked');
    // A click on something red keeps it.
    const others = await mark.textContent();
    await page.mouse.click(...(await spotOf(page, [0, -10, 15])));
    await expect(mark).toContainText(/^Marked red: [\d,]+ triangles\.$/);
    expect(Number((await mark.textContent())?.replace(/\D/g, ''))).toBeLessThan(Number(others?.replace(/\D/g, '')));
    await page.keyboard.press('Escape');
    await expect(mark).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('scan-hint')).toHaveCount(0);
    await page.getByRole('button', { name: 'Fit' }).first().click();
    await cameraSettled(page);
    await shot('cleaned');

    // A lasso round the middle marks, Esc lets it be.
    const [x, y] = await spotOf(page, [0, -10, 15]);
    await scanTool(page, 'lasso');
    /** A square loop, `half` to each side of its middle, and how many triangles are marked then. */
    const loop = async (dx: number, half: number) => {
      const before = (await mark.count()) > 0 ? await mark.textContent() : null;
      await page.mouse.move(x + dx - half, y - half);
      await page.mouse.down();
      for (const [i, j] of [[1, -1], [1, 1], [-1, 1]] as const) await page.mouse.move(x + dx + i * half, y + j * half, { steps: 4 });
      await page.mouse.up();
      await expect(mark).toContainText(/^Marked red: [\d,]+ triangles\.$/);
      if (before !== null) await expect(mark).not.toHaveText(before);
      return Number((await mark.textContent())?.replace(/\D/g, ''));
    };
    const first = await loop(-20, 30);
    // A second loop adds, one that unmarks takes off.
    const both = await loop(40, 30);
    expect(both).toBeGreaterThan(first);
    await shot('lasso');
    await page.getByTestId('scan-lasso-onto').getByText('Unmark').click();
    expect(await loop(40, 30)).toBeLessThan(both);
    // The view still moves: the right button pans, and the left one turns with the space bar held; what is marked stays.
    const drag = async (button: 'left' | 'right') => {
      const from = await cameraOf(page);
      await page.mouse.move(x, y);
      await page.mouse.down({ button });
      await page.mouse.move(x + 50, y + 20, { steps: 5 });
      await page.mouse.up({ button });
      await cameraSettled(page);
      expect(await cameraOf(page)).not.toEqual(from);
    };
    const kept = await mark.textContent();
    await drag('right');
    await page.keyboard.down('Space');
    await drag('left');
    await page.keyboard.up('Space');
    await expect(mark).toHaveText(kept ?? '');
    // Esc lets everything be, and then puts the lasso away.
    await page.keyboard.press('Escape');
    await expect(mark).toHaveCount(0);
    await expect(page.getByTestId('scan-lasso-area')).toBeAttached();
    // The Delete key takes what is marked, not the scan whose row has the focus.
    await loop(0, 30);
    await scan.focus();
    await page.keyboard.press('Delete');
    await expect(mark).toHaveCount(0);
    await expect(page.getByTestId('scan-panel')).toHaveAttribute('aria-busy', 'false');
    await page.keyboard.press('Delete');
    await expect(scan).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('scan-lasso-area')).toHaveCount(0);
    await scanTools(page);
    await page.getByTestId('scan-undo').click();
    await expect(page.getByTestId('scan-panel')).toHaveAttribute('aria-busy', 'false');
    await page.getByRole('button', { name: 'Fit' }).first().click();
    await cameraSettled(page);

    // The front wall and the top beside it: in a narrow window the right wall is seen edge-on.
    const control = page.getByTestId('scan-control');
    await scanTool(page, 'face');
    await expect(control).toHaveAttribute('data-state', 'open');
    await page.mouse.click(...(await spotOf(page, [0, -10, 15])));
    const measured = page.getByTestId('scan-panel').getByText('Plane');
    await expect(measured).toHaveCount(1);
    await page.mouse.click(...(await spotOf(page, [0, 0, 30])));
    await expect(measured).toHaveCount(2);
    // Neighbours stand square to each other: an angle, and no size to check.
    await expect(page.getByTestId('scan-between')).toHaveText(/^(89|90)\.\d° to each other$/);
    await expect(page.getByTestId('scan-control-real')).toHaveCount(0);
    await shot('faces');
    await page.keyboard.press('Escape');
    await expect(measured).toHaveCount(0);
    await page.getByTestId('scan-control-skip').click();
    await expect(control).toHaveAttribute('data-state', 'skipped');

    // Stood on the side that looks to the front, 20 mm deep: the 30 mm tall box lies 20 mm high.
    await expect.poll(height).toBe(30);
    await scanTool(page, 'down');
    await expect(page.getByTestId('scan-hint')).toContainText('should stand on');
    await page.mouse.click(...(await spotOf(page, [0, -10, 15])));
    await expect(page.getByTestId('scan-hint')).toHaveCount(0);
    await expect.poll(height).toBe(20);
    await cameraSettled(page);
    await shot('stood');
    await scanTools(page);
    await page.getByTestId('scan-undo').click();
    await expect.poll(height).toBe(30);
    await expect(page.getByTestId('scan-panel')).toHaveAttribute('aria-busy', 'false');

    // Without a click on a face it lies on its largest side, 40 by 30: 20 mm high again.
    await scanTool(page, 'straight');
    await expect.poll(height).toBe(20);
    await cameraSettled(page);
    await shot('straight');
    // Once more it says so, and leaves no step to take back.
    await scanTool(page, 'straight');
    await expect(page.getByTestId('notice')).toHaveText('The scan stands straight already.');
    await scanTools(page);
    await page.getByTestId('scan-undo').click();
    await expect.poll(height).toBe(30);
    await expect(page.getByTestId('scan-panel')).toHaveAttribute('aria-busy', 'false');
    await scanTools(page);
    await page.getByTestId('scan-reset').click();
    await expect.poll(files).toHaveLength(0);
    await expect(scan).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
    await expect(page.getByTestId('scan-reset')).toHaveCount(0);
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

test('a control measure finds a scan too large and brings it to size', async () => {
  test.setTimeout(120_000);
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-scan-'));
  mkdirSync(join(work, 'outside'));
  const file = join(work, 'outside', 'Zapfen.ply');
  // A pin of 20.4 mm that is 20 mm in truth.
  writeFileSync(file, writePly(wavySheet(160, 100, (u, v) => [10.2 * Math.cos(u * Math.PI * 2), 10.2 * Math.sin(u * Math.PI * 2), v * 40], false)));
  const env = {
    SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
    PARTBUDDY_SOLIDCRAFT_PORT: '7933',
    PARTBUDDY_PROJECTS_DIR: join(work, 'projects'),
    PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
    PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
  };
  const launched = await launchApp({ isolated: false, work, env });
  const { page } = launched;
  const face = page.getByTestId('scan-panel').getByText(/^Cylinder Ø/);
  const control = page.getByTestId('scan-control');
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 30_000 });
    await projectTab(page, 'structure');
    await page.evaluate((path) => (globalThis as unknown as { partbuddy: { design: { insert(path: string): Promise<unknown> } } }).partbuddy.design.insert(path), file);
    await expect(page.getByTestId('structure-scan')).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
    await page.getByTestId('structure-scan').click();
    await page.getByTestId('notice-close').click();
    await cameraSettled(page);
    // The part stands beside the panel, not in the middle of the view.
    const camera = await cameraOf(page);
    if (!camera) throw new Error('no camera');
    const way = Math.atan2(camera.position[1], camera.position[0]);
    const click = async () => {
      await scanTool(page, 'face');
      await page.mouse.click(...(await spotOf(page, [10.2 * Math.cos(way), 10.2 * Math.sin(way), 20])));
    };
    await click();
    await expect(face).toHaveText(/20\.[34]\d mm/);
    await page.getByTestId('scan-control-real').fill('20');
    await page.getByTestId('scan-control-compare').click();
    await expect(page.getByTestId('scan-control-off')).toContainText(/(1\.9|2\.0) % too large/);
    await page.screenshot({ path: test.info().outputPath('control.png') });
    await page.getByTestId('scan-control-scale').click();
    await expect(control).toHaveText(/Scan adjusted: from 20\.[34]\d to 20\.00 mm/);
    await click();
    await expect(face).toHaveText(/(19\.9\d|20\.0\d) mm/);
    // Taking the change of size back leaves the scale as unknown as it was.
    await scanTools(page);
    await page.getByTestId('scan-undo').click();
    await expect(control).toHaveAttribute('data-state', 'open');
    // Without a second size an even layer is assumed, and said to be.
    await click();
    await page.getByTestId('scan-control-real').fill('20');
    await page.getByTestId('scan-control-compare').click();
    await expect(page.getByTestId('scan-control-off')).toContainText('0.20 mm a side are too much');
    await page.getByTestId('scan-control-layer').click();
    await expect(control).toContainText(/moved in by 0\.2\d mm a side.*assumed/, { timeout: 30_000 });
    await click();
    await expect(face).toHaveText(/(19\.9\d|20\.0\d) mm/);
    await scanTools(page);
    await page.getByTestId('scan-undo').click();
    await expect(control).toHaveAttribute('data-state', 'open');
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

test('two sizes tell the scale of a scan from a layer on its surface, and put it right', async () => {
  test.setTimeout(120_000);
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-scan-'));
  mkdirSync(join(work, 'outside'));
  const file = join(work, 'outside', 'Absatz.ply');
  // A pin of 8 mm on one of 40 mm, scanned with 0.2 mm too much all round and 1 % too large.
  const shape = (p: [number, number, number]) => Math.min(pin([0, 0], 20, -10, 0)(p), pin([0, 0], 4, -5, 14)(p)) - 0.2;
  writeFileSync(file, writePly(movedScan(solidMesh(shape, [23, 23, 17], 0.6), new Matrix4().makeScale(1.01, 1.01, 1.01))));
  const launched = await launchApp({ isolated: false, work, env: { SOLIDCRAFT_CONTROL_DIR: join(work, 'control'), PARTBUDDY_SOLIDCRAFT_PORT: '7943', PARTBUDDY_PROJECTS_DIR: join(work, 'projects') } });
  const { page } = launched;
  const off = page.getByTestId('scan-control-off');
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 60_000 });
    await projectTab(page, 'structure');
    await page.evaluate((path) => (globalThis as unknown as { partbuddy: { design: { insert(path: string): Promise<unknown> } } }).partbuddy.design.insert(path), file);
    await expect(page.getByTestId('structure-scan')).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
    await page.getByTestId('structure-scan').click();
    await page.getByTestId('notice-close').click();
    await cameraSettled(page);
    const camera = await cameraOf(page);
    if (!camera) throw new Error('no camera');
    const way = Math.atan2(camera.position[1], camera.position[0]);
    await scanTool(page, 'face');
    const compare = async (radius: number, z: number, real: string) => {
      await page.mouse.click(...(await spotOf(page, [radius * Math.cos(way), radius * Math.sin(way), z])));
      await expect(page.getByTestId('scan-panel').getByText(/^Cylinder Ø/)).toBeVisible();
      await page.getByTestId('scan-control-real').fill(real);
      await page.getByTestId('scan-control-compare').click();
    };
    await compare(4.25, 8, '8');
    await expect(off).toContainText('One size alone does not tell why');
    await compare(20.4, -6, '40');
    await expect(off).toContainText('From both sizes');
    await page.screenshot({ path: test.info().outputPath('both.png') });
    expect(Number(await off.getAttribute('data-layer'))).toBeCloseTo(0.2, 1);
    expect(Number(await off.getAttribute('data-scale'))).toBeCloseTo(1.01, 2);
    await page.getByTestId('scan-control-layer').click();
    await expect(page.getByTestId('scan-control')).toContainText('Put right by two sizes', { timeout: 30_000 });
    await scanTool(page, 'face');
    await page.mouse.click(...(await spotOf(page, [4 * Math.cos(way), 4 * Math.sin(way), 8])));
    await expect(page.getByTestId('scan-panel').getByText(/^Cylinder Ø (7\.9\d|8\.0\d) mm/)).toBeVisible();
    await page.screenshot({ path: test.info().outputPath('right.png') });
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

test('a cut through a scan becomes a sketch, and a body as tall as the scan', async () => {
  test.setTimeout(120_000);
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-scan-'));
  mkdirSync(join(work, 'outside'));
  const file = join(work, 'outside', 'Zapfen.ply');
  // A pin of 20 mm, 40 mm tall, its seam not joined.
  writeFileSync(file, writePly(wavySheet(160, 100, (u, v) => [10 * Math.cos(u * Math.PI * 2), 10 * Math.sin(u * Math.PI * 2), v * 40], false)));
  const env = {
    SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
    PARTBUDDY_SOLIDCRAFT_PORT: '7935',
    PARTBUDDY_PROJECTS_DIR: join(work, 'projects'),
    PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
    PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
  };
  const launched = await launchApp({ isolated: false, work, env });
  const { page } = launched;
  const shot = (name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });
  const cut = page.getByTestId('scan-cut');
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 30_000 });
    await projectTab(page, 'structure');
    await page.evaluate((path) => (globalThis as unknown as { partbuddy: { design: { insert(path: string): Promise<unknown> } } }).partbuddy.design.insert(path), file);
    await expect(page.getByTestId('structure-scan')).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
    await page.getByTestId('structure-scan').click();
    await page.getByTestId('notice-close').click();
    await cameraSettled(page);
    await scanTool(page, 'section');
    await expect(cut).toHaveAttribute('data-loops', '1');
    await expect(page.getByTestId('scan-cut-at')).toHaveValue('20');
    await shot('cut');
    // Another place by a click on the scan.
    const camera = await cameraOf(page);
    if (!camera) throw new Error('no camera');
    const way = Math.atan2(camera.position[1], camera.position[0]);
    await page.mouse.click(...(await spotOf(page, [10 * Math.cos(way), 10 * Math.sin(way), 28])));
    await expect(page.getByTestId('scan-cut-at')).not.toHaveValue('20');
    await page.getByTestId('scan-cut-sketch').click();
    await expect(page.getByTestId('notice')).toContainText(/"Section Z [\d.]+" is now a sketch/);
    await expect(page.getByTestId('structure-sketch')).toHaveCount(1);
    await page.getByTestId('structure-scan').click();
    await scanTool(page, 'section');
    await expect(cut).toHaveAttribute('data-loops', '1');
    // 1 mm short of the scan's top, for the map to find.
    await page.getByTestId('scan-cut-to').fill('39');
    await page.getByTestId('scan-cut-body').click();
    await expect(page.getByTestId('notice')).toContainText('Built "Rebuild" from the section', { timeout: 30_000 });
    await expect(page.getByTestId('structure-body')).toHaveCount(1);
    await shot('body');
    // The pin's body lies in the scan's noise of 0.04 mm.
    await page.getByTestId('structure-scan').click();
    await scanTool(page, 'compare');
    await page.getByTestId('scan-deviation').click();
    const result = page.getByTestId('scan-deviation-result');
    await expect(result).toBeVisible();
    expect(Number(await result.getAttribute('data-usual'))).toBeLessThan(0.1);
    await expect(page.getByTestId('scan-worst').first()).toContainText(/\+[01]\.\d\d mm.*Z (39|40)/);
    await expect(page.getByTestId('scan-worst-mark').first()).toBeVisible();
    await shot('deviation');
    await page.evaluate(() => (globalThis as unknown as { partbuddy: { design: { undo(): Promise<void> } } }).partbuddy.design.undo());
    await expect(page.getByTestId('structure-body')).toHaveCount(0);
    await expect(page.getByTestId('structure-sketch')).toHaveCount(1);
    // Measured on a design that is no more.
    await expect(result).toHaveCount(0);
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

test('a pocket is cut for a scan and its room measured, one step to undo; that its scale is not checked stays said', async () => {
  test.setTimeout(300_000);
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-scan-'));
  mkdirSync(join(work, 'outside'));
  const file = join(work, 'outside', 'Kiste.ply');
  writeFileSync(file, writePly(boxOnTable()));
  // A block round the box of 40 × 20 × 30, its top 5 mm under the box's.
  const design = join(work, 'outside', 'Halter.sc');
  const script = join(work, 'outside', 'block.json');
  writeFileSync(script, JSON.stringify([{ command: 'solid.box', params: { length: 60, width: 40, height: 30, corner: [-30, -20, -5], operation: 'new', body_name: 'Holder' } }]));
  execFileSync(process.env.SOLIDCRAFT_CLI ?? 'C:/Program Files/SolidCraft/solidcraft-cli.exe', ['run', script, '--save', design], { windowsHide: true });
  const env = {
    SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
    PARTBUDDY_SOLIDCRAFT_PORT: '7934',
    PARTBUDDY_PROJECTS_DIR: join(work, 'projects'),
    PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
    PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
  };
  const launched = await launchApp({ isolated: false, work, env });
  const { page } = launched;
  const scan = page.getByTestId('structure-scan');
  const mark = page.getByTestId('scan-mark').last();
  const shot = (name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 30_000 });
    await page.evaluate((path) => (globalThis as unknown as { partbuddy: { project: { import(path: string): Promise<unknown> } } }).partbuddy.project.import(path), design);
    await projectTab(page, 'structure');
    await expect(page.getByTestId('structure-body')).toHaveCount(1, { timeout: 30_000 });
    await page.evaluate((path) => (globalThis as unknown as { partbuddy: { design: { insert(path: string): Promise<unknown> } } }).partbuddy.design.insert(path), file);
    await expect(scan).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
    await scan.click();
    await scanTool(page, 'table');
    await expect(mark).toBeVisible();
    await page.getByTestId('scan-mark-cut').click();
    await expect(mark).toHaveCount(0);
    await scanTool(page, 'pocket');
    await expect(page.getByTestId('scan-pocket-control')).toBeVisible();
    await expect(page.getByTestId('scan-licence')).toHaveCount(0);
    await scanTool(page, 'pocket');
    await page.getByTestId('scan-pocket-hull').click();
    await expect(page.getByTestId('scan-hull')).toBeVisible({ timeout: 60_000 });
    await cameraSettled(page);
    await shot('hull');
    await page.getByTestId('scan-pocket-cut').click();
    const room = page.getByTestId('scan-room');
    await expect(room).toBeVisible({ timeout: 120_000 });
    await shot('pocket');
    // PLA's push fit and the extra for a scan: 0.4 mm wanted, and the noise of the scan takes little of it.
    await expect(room).toHaveAttribute('data-state', 'free');
    await expect(room).toContainText('0.40 mm were wanted');
    // Undo takes the whole pocket back, not its last engine step with the hull left as a body.
    const undo = () => page.evaluate(() => (globalThis as unknown as { partbuddy: { design: { undo(): Promise<void> } } }).partbuddy.design.undo());
    await expect(page.getByTestId('structure-body')).toHaveCount(1);
    await undo();
    // What was measured held for the pocket.
    await expect(room).toHaveCount(0);
    await expect(page.getByTestId('structure-body')).toHaveCount(1);

    // Set to "Don't print" while SolidCraft cuts, the body is not in the view: its room is measured once it is back.
    const print = (visible: boolean) => page.evaluate((shown) => (globalThis as unknown as { partbuddy: { design: { visibility(command: object): Promise<void> } } }).partbuddy.design.visibility({ bodies: ['Holder'], sketches: [], visible: shown }), visible);
    await page.getByTestId('scan-pocket-hull').click();
    await expect(page.getByTestId('scan-hull')).toBeVisible({ timeout: 60_000 });
    await page.getByTestId('scan-pocket-cut').click();
    await print(false);
    await expect(page.getByTestId('notice')).toContainText('"Holder" is set to "Don\'t print"', { timeout: 120_000 });
    await expect(room).toHaveCount(0);
    await print(true);
    await expect(room).toHaveAttribute('data-state', 'free', { timeout: 60_000 });
    while (await undo().then(() => true, () => false));
    await expect(room).toHaveCount(0);
    await expect(page.getByTestId('structure-body')).toHaveCount(1);

    // The body selected while SolidCraft cuts: the room is said all the same.
    await page.getByTestId('scan-pocket-hull').click();
    await expect(page.getByTestId('scan-hull')).toBeVisible({ timeout: 60_000 });
    await page.getByTestId('scan-pocket-cut').click();
    await page.getByTestId('structure-body').click();
    await expect(room).toHaveCount(0);
    await expect(page.getByTestId('notice')).toContainText(/The pocket in "Holder" has at least 0\.\d\d mm of room everywhere, 0\.40 mm were wanted/, { timeout: 120_000 });
    await undo();
    await expect(page.getByTestId('structure-body')).toHaveCount(1);

    // Refused, the cut leaves no hull as a body, and a body hidden at the same time stays hidden (between its steps: supervisor.test.ts).
    const refused = page.evaluate(async (stl) => {
      const { scans, design } = (globalThis as unknown as { partbuddy: { scans: { pocket(body: string, stl: Uint8Array): Promise<{ ok: boolean; reason?: string }> }; design: { visibility(command: object): Promise<void> } } }).partbuddy;
      const [cut] = await Promise.all([scans.pocket('Missing', new Uint8Array(stl)), design.visibility({ bodies: ['Holder'], sketches: [], visible: false })]);
      return cut;
    }, [...writeStl(drilledBlock([10, 10, 5], 2, 32))]);
    expect(await refused).toMatchObject({ ok: false, reason: 'refused' });
    await expect(page.getByTestId('structure-body')).toHaveAttribute('data-visible', 'false');
    await expect(page.getByTestId('structure-body')).toHaveCount(1);
    await undo();
    await expect(page.getByTestId('structure-body')).toHaveAttribute('data-visible', 'true');
    await expect(page.getByTestId('structure-body')).toHaveCount(1);

    // The assistant reads the same scan by its tool, and cuts the same pocket.
    const say = async (text: string) => {
      // In a window as small as the runner's the project's tab took the assistant's place.
      await showAssistant(page);
      await page.getByRole('textbox', { name: 'Message to the assistant' }).fill(text);
      await page.keyboard.press('Enter');
    };
    const ask = (args: object) => say(`Ask the scan ${JSON.stringify(args)}`);
    // The whole block, 60 × 40 × 30: atan(20 / 15), and with a kilogram far outside its foot it falls.
    await say(`Check the stand ${JSON.stringify({ bodies: ['Holder'], loads: [{ what: 'weight', grams: 1000, at: [80, 0, 40] }] })}`);
    await expect(page.getByText(/Stand: .*empty: tips at 53\.1°.*with weight \(1000 g\): FALLS OVER on level ground, towards \[1, 0\]/s)).toBeVisible({ timeout: 30_000 });
    await ask({ action: 'list' });
    await expect(page.getByText(/"Kiste" \(scan-[a-z0-9]+\): from .*scale NOT checked/)).toBeVisible({ timeout: 30_000 });
    await ask({ action: 'faces' });
    await expect(page.getByText(/Faces of "Kiste", largest first/)).toBeVisible({ timeout: 30_000 });
    await ask({ action: 'picture' });
    await expect(page.getByText(/"Kiste" from all sides and two corners.*\[image image\/jpeg, \d{5,}\]/s)).toBeVisible({ timeout: 30_000 });
    await ask({ action: 'section', axis: 'z', at: 10 });
    await expect(page.getByText(/"Kiste" at z 10, places as \[x, y\]/)).toBeVisible({ timeout: 30_000 });
    await ask({ action: 'deviation', body: 'Holder' });
    await expect(page.getByText(/"Kiste" against "Holder": 95 % within/)).toBeVisible({ timeout: 30_000 });
    await ask({ action: 'pocket', body: 'Holder', opening: 'top', stands: 'elsewhere' });
    await expect(page.getByText(/Measured: at least 0\.\d+ mm of room, 0\.\d+ mm or more at 99 %/)).toBeVisible({ timeout: 120_000 });
    await shot('assistant');

    // Turned to print, the holder takes the scan along; undo brings both back, and a project opened again knows it still.
    const lists = page.getByText(/^Scan: - "Kiste/);
    const box = async () => {
      const before = await lists.count();
      await ask({ action: 'list' });
      await expect(lists).toHaveCount(before + 1, { timeout: 60_000 });
      const [, ...ends] = /from \[(.*?)\] to \[(.*?)\] mm/.exec((await lists.last().textContent()) ?? '') ?? [];
      return ends.flatMap((end) => end.split(', ').map((value) => Math.round(Number(value))));
    };
    const home = await box();
    const [x0 = 0, y0 = 0, z0 = 0, x1 = 0, y1 = 0, z1 = 0] = home;
    // A quarter turn about X, then 100 mm along it.
    const turned = [x0 + 100, -z1, y0, x1 + 100, -z0, y1].map((value) => value + 0);
    const turn = () =>
      page.evaluate(() => (globalThis as unknown as { partbuddy: { design: { applyAction(action: object): Promise<void> } } }).partbuddy.design.applyAction({ action: 'move', body: 'Holder', points: [[0, 0, 0]], translate: [100, 0, 0], axis: [1, 0, 0], angle: 90 }));
    await turn();
    expect(await box()).toEqual(turned);
    await shot('turned');
    // A pocket cut before scans went along: nothing is noted, but the turn in the timeline and the fit tell.
    await page.evaluate(async () => {
      const { scans } = (globalThis as unknown as { partbuddy: { scans: { list(): Promise<{ id: string }[]>; follow(id: string, follows: null): Promise<void> } } }).partbuddy;
      for (const { id } of await scans.list()) await scans.follow(id, null);
    });
    await expect.poll(box, { timeout: 60_000 }).toEqual(turned);
    await undo();
    expect(await box()).toEqual(home);
    await page.evaluate(() => (globalThis as unknown as { partbuddy: { design: { redo(): Promise<void> } } }).partbuddy.design.redo());
    expect(await box()).toEqual(turned);
    // With everything taken back, the pocket too, the block's own faces still tell where the scan belongs.
    while (await undo().then(() => true, () => false));
    expect(await box()).toEqual(home);
    await turn();
    expect(await box()).toEqual(turned);
    await page.evaluate(() => (globalThis as unknown as { partbuddy: { project: { duplicate(): Promise<void> } } }).partbuddy.project.duplicate());
    await expect(page.getByTestId('design-name')).toHaveText(/copy$/, { timeout: 30_000 });
    await projectTab(page, 'structure');
    await expect(scan).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
    // The stand-in would read the first command again out of the summary of the chat.
    await showAssistant(page);
    await page.getByTestId('chat-new').click();
    expect(await box()).toEqual(turned);
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

test('a holder built askew round a scan stands on the table by itself once the assistant is done, one step to undo', async () => {
  test.setTimeout(180_000);
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-scan-'));
  mkdirSync(join(work, 'outside'));
  const file = join(work, 'outside', 'Klotz.ply');
  writeFileSync(file, writePly(solidMesh(([x, y, z]) => Math.max(Math.abs(x) - 15, Math.abs(y) - 10, Math.abs(z) - 6), [17, 12, 8])));
  const design = join(work, 'outside', 'Halter.sc');
  const script = join(work, 'outside', 'holder.json');
  // Round the thing as it lies flat, leaning by 25°: its foot hangs askew under the table.
  writeFileSync(script, JSON.stringify([{ command: 'solid.box', params: { length: 50, width: 40, height: 40, corner: [-25, -20, -30], operation: 'new', body_name: 'Holder' } }, { command: 'solid.move', params: { bodies: ['Holder'], translate: [0, 0, 0], axis: [1, 0, 0], angle: '25 deg', origin: [0, 0, 0] } }]));
  execFileSync(process.env.SOLIDCRAFT_CLI ?? 'C:/Program Files/SolidCraft/solidcraft-cli.exe', ['run', script, '--save', design], { windowsHide: true });
  const launched = await launchApp({
    isolated: false,
    work,
    env: {
      SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
      PARTBUDDY_SOLIDCRAFT_PORT: '7935',
      PARTBUDDY_PROJECTS_DIR: join(work, 'projects'),
      PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
      PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
    },
  });
  const { page } = launched;
  const scan = page.getByTestId('structure-scan');
  const shot = async (name: string) => {
    await cameraSettled(page);
    await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
  };
  type Bridge = { partbuddy: { project: { import(path: string): Promise<unknown> }; design: { insert(path: string): Promise<unknown>; undo(): Promise<void>; redo(): Promise<void>; setPrintFace(body: string, point: number[], face: string): Promise<void>; printFaces(): Promise<Record<string, string>> } } };
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 30_000 });
    await page.evaluate((path) => (globalThis as unknown as Bridge).partbuddy.project.import(path), design);
    await projectTab(page, 'structure');
    await expect(page.getByTestId('structure-body')).toHaveCount(1, { timeout: 30_000 });
    await page.evaluate((path) => (globalThis as unknown as Bridge).partbuddy.design.insert(path), file);
    await expect(scan).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
    await page.getByTestId('scan-guide-close').click();
    // It prints on its side: that is another thing than how it stands.
    await page.evaluate(() => (globalThis as unknown as Bridge).partbuddy.design.setPrintFace('Holder', [25, 0, 0], 'F1:+x'));
    const printFaces = () => page.evaluate(() => (globalThis as unknown as Bridge).partbuddy.design.printFaces());
    const face = await printFaces();
    expect(Object.keys(face)).toEqual(['Holder']);
    const answers = page.getByText(/^(Scan|Measured|Stand): /);
    const ask = async (text: string) => {
      await showAssistant(page);
      const before = await answers.count();
      await page.getByRole('textbox', { name: 'Message to the assistant' }).fill(text);
      await page.keyboard.press('Enter');
      await expect(answers).toHaveCount(before + 1, { timeout: 120_000 });
      await expect(page.getByTestId('composer-stop')).toBeHidden({ timeout: 60_000 });
      return (await answers.last().textContent()) ?? '';
    };
    const scanned = (args: object) => ask(`Ask the scan ${JSON.stringify(args)}`);
    const lies = async () => /from \[(.*?)\] to \[(.*?)\] mm/.exec(await scanned({ action: 'list' }))?.slice(1).join(' ');
    // How far the scan lies from the pocket's walls all over.
    const room = async () => /95 % within.*?middle [\d.]+ mm/.exec(await scanned({ action: 'deviation', body: 'Holder' }))?.[0];
    const box = async () => {
      const text = await ask('Measure the bodies');
      test.info().annotations.push({ type: 'measure', description: text.slice(0, 1500) });
      const numbers = (key: string) => new RegExp(`"${key}": ?\\[([^\\]]*)\\]`).exec(text)?.[1]?.split(',').map(Number) ?? [];
      return { min: numbers('min'), max: numbers('max') };
    };
    const askew = await lies();
    expect(await scanned({ action: 'pocket', body: 'Holder', opening: 'top' })).toContain('Say with stands');
    const way = [0, Math.sin((25 * Math.PI) / 180), -Math.cos((25 * Math.PI) / 180)];
    const answer = await scanned({ action: 'pocket', body: 'Holder', opening: 'top', stands: 'table', down: way });
    expect(answer).toMatch(/Measured: at least 0\.\d+ mm of room/);
    expect(answer).toContain('turned by 25°');
    // It stands flat on the table, upright, when the turn is over; the thing leans in it as it was fitted.
    const stood = await box();
    expect(stood.min[2]).toBeCloseTo(0, 3);
    expect(stood.max[2]).toBeCloseTo(40, 3);
    expect((stood.max[1] ?? 0) - (stood.min[1] ?? 0)).toBeCloseTo(40, 3);
    const upright = await lies();
    expect(upright).not.toBe(askew);
    const free = await room();
    expect(free).toBeTruthy();
    expect(await printFaces()).toEqual(face);
    await page.getByRole('button', { name: 'Fit view' }).first().click().catch(() => undefined);
    await shot('stood');
    // One step back it lies askew with its pocket, the scan in it with the same room; redo stands it up again, and no turn after does it anew.
    await page.evaluate(() => (globalThis as unknown as Bridge).partbuddy.design.undo());
    expect((await box()).min[2]).toBeLessThan(-20);
    expect(await lies()).toBe(askew);
    expect(await room()).toBe(free);
    await shot('askew');
    await page.evaluate(() => (globalThis as unknown as Bridge).partbuddy.design.redo());
    expect((await box()).min[2]).toBeCloseTo(0, 3);
    expect(await lies()).toBe(upright);
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

test('a scan finds its pocket again when one answer turned and reshaped the holder, and says so when it cannot', async () => {
  test.setTimeout(180_000);
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-scan-'));
  mkdirSync(join(work, 'outside'));
  const file = join(work, 'outside', 'Klotz.ply');
  writeFileSync(file, writePly(solidMesh(([x, y, z]) => Math.max(Math.abs(x) - 15, Math.abs(y) - 10, Math.abs(z) - 6), [17, 12, 8])));
  const design = join(work, 'outside', 'Halter.sc');
  const script = join(work, 'outside', 'holder.json');
  const box = ([x = 0, y = 0, z = 0]: number[], [length = 0, width = 0, height = 0]: number[], operation: string) => ({ command: 'solid.box', params: { length, width, height, corner: [x, y, z], operation, ...(operation === 'new' ? { body_name: 'Holder' } : {}) } });
  writeFileSync(script, JSON.stringify([box([-25, -20, -20], [50, 40, 30], 'new')]));
  execFileSync(process.env.SOLIDCRAFT_CLI ?? 'C:/Program Files/SolidCraft/solidcraft-cli.exe', ['run', script, '--save', design], { windowsHide: true });
  const launched = await launchApp({
    isolated: false,
    work,
    env: {
      SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
      PARTBUDDY_SOLIDCRAFT_PORT: '7936',
      PARTBUDDY_PROJECTS_DIR: join(work, 'projects'),
      PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
      PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
    },
  });
  const { page } = launched;
  const scan = page.getByTestId('structure-scan');
  const shot = async (name: string) => {
    await cameraSettled(page);
    await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
  };
  type Bridge = { partbuddy: { project: { import(path: string): Promise<unknown> }; design: { insert(path: string): Promise<unknown>; undo(): Promise<void> } } };
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 30_000 });
    await page.evaluate((path) => (globalThis as unknown as Bridge).partbuddy.project.import(path), design);
    await projectTab(page, 'structure');
    await expect(page.getByTestId('structure-body')).toHaveCount(1, { timeout: 30_000 });
    await page.evaluate((path) => (globalThis as unknown as Bridge).partbuddy.design.insert(path), file);
    await expect(scan).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
    await page.getByTestId('scan-guide-close').click();
    const answers = page.getByText(/^(Scan|Steps): /);
    const ask = async (text: string) => {
      await showAssistant(page);
      const before = await answers.count();
      await page.getByRole('textbox', { name: 'Message to the assistant' }).fill(text);
      await page.keyboard.press('Enter');
      await expect(answers).toHaveCount(before + 1, { timeout: 120_000 });
      await expect(page.getByTestId('composer-stop')).toBeHidden({ timeout: 60_000 });
      return (await answers.last().textContent()) ?? '';
    };
    const steps = async (commands: object[]) => { expect(await ask(`Run the steps ${JSON.stringify(commands)}`)).toBe('Steps: done'); };
    const list = () => ask('Ask the scan {"action":"list"}');
    const lies = async () => (/from \[(.*?)\] to \[(.*?)\] mm/.exec(await list())?.slice(1).join(', ') ?? '').split(', ').map((value) => Math.round(Number(value)) + 0);
    const turn = (axis: number[], translate: number[]) => ({ command: 'solid.move', params: { bodies: ['Holder'], translate, axis, angle: '90 deg', origin: [0, 0, 0] } });
    const home = [-15, -10, -6, 15, 10, 6];
    expect(await lies()).toEqual(home);
    expect(await ask('Ask the scan {"action":"pocket","body":"Holder","opening":"top","stands":"elsewhere"}')).toMatch(/Measured: at least 0\.\d+ mm of room/);

    // No face is left as it was: the pocket is cut wider and every side set back, and the holder turned.
    await steps([box([-16, -11, -7], [32, 22, 40], 'cut'), box([-24, -19, -19], [48, 38, 28], 'intersect'), turn([1, 0, 0], [100, 0, 0])]);
    const first = [85, -6, -10, 115, 6, 10];
    await expect.poll(lies, { timeout: 60_000 }).toEqual(first);
    await shot('turned');

    // The sides keep their names but not their sizes, and the holder is turned on: (x, y, z) goes to (-y, x, z).
    const notch = (x: number, z: number) => box([x, -10, z], [6, 30, 6], 'cut');
    await steps([notch(75, -20), notch(119, 14), box([83.5, -40, -11.5], [33, 47.5, 23], 'cut'), turn([0, 0, 1], [0, 0, 0])]);
    const second = [-6, 85, -10, 6, 115, 10];
    await expect.poll(lies, { timeout: 60_000 }).toEqual(second);
    expect(await list()).not.toContain('LOST');

    const faces = (await page.getByTestId('mesh-summary').textContent()) ?? '';
    // The pocket filled, the notches cut larger and the holder turned: it fits nowhere, so it stays where it was, and the user and the assistant are told.
    await steps([box([-20, 75, 13], [30, 7, 7], 'cut'), box([-9, 83, -12], [17, 34, 24], 'join'), box([-20, 75, -20], [30, 7, 7], 'cut'), box([-20, 118, 13], [30, 7, 7], 'cut'), turn([0, 1, 0], [0, 0, 50])]);
    await expect(page.getByTestId('notice')).toContainText('no longer shows where it sits', { timeout: 60_000 });
    expect(await list()).toContain('LOST');
    expect(await lies()).toEqual(second);
    await shot('lost');
    // The first of these steps added two faces: once they are gone, all of them are undone and the pocket is empty again.
    await expect(async () => {
      if ((await page.getByTestId('mesh-summary').textContent()) !== faces) await page.evaluate(() => (globalThis as unknown as Bridge).partbuddy.design.undo());
      await expect(page.getByTestId('mesh-summary')).toHaveText(faces, { timeout: 2000 });
    }).toPass({ timeout: 30_000 });
    expect(await list()).not.toContain('LOST');
    // Known again, the warning is over.
    await expect(page.getByText('no longer shows where it sits')).toHaveCount(0);
    expect(await lies()).toEqual(second);

    // Asked to put it into the finished pocket, the assistant says only roughly where: it sinks onto the pocket's floor, and nothing is built.
    await steps([{ ...turn([0, 1, 0], [0, 0, 0]), params: { ...turn([0, 1, 0], [0, 0, 0]).params, angle: '-90 deg' } }]);
    expect(await ask('Ask the scan {"action":"seat","body":"Holder","up":[0,0,1],"front":[0,-1,0],"point":[1,101,3],"stands":"elsewhere"}')).toContain('now sits in "Holder"');
    const [x = 0, y = 0, z = 0, , , top] = await lies();
    expect([x + 10, y - 85, z + 7.5].every((off) => Math.abs(off) <= 2)).toBe(true);
    expect(top).toBeLessThan(6);
    await expect(page.getByTestId('structure-body')).toHaveCount(1);
    await shot('seated');
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

test('a scanned thing is shown sitting in a stand without a pocket, goes along with it, and is taken out again', async () => {
  test.setTimeout(180_000);
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-scan-'));
  mkdirSync(join(work, 'outside'));
  const file = join(work, 'outside', 'Klotz.ply');
  // A block of 30 × 20 × 12 round the origin, and a tray whose floor is at 5 mm, 30 mm off to the side.
  writeFileSync(file, writePly(solidMesh(([x, y, z]) => Math.max(Math.abs(x) - 15, Math.abs(y) - 10, Math.abs(z) - 6), [17, 12, 8])));
  const design = join(work, 'outside', 'Schale.sc');
  const script = join(work, 'outside', 'tray.json');
  const box = (corner: number[], [length, width, height]: [number, number, number], operation: string) => ({ command: 'solid.box', params: { length, width, height, corner, operation, ...(operation === 'new' ? { body_name: 'Tray' } : {}) } });
  writeFileSync(script, JSON.stringify([box([30, -20, 0], [50, 40, 20], 'new'), box([38, -12, 5], [34, 24, 30], 'cut')]));
  execFileSync(process.env.SOLIDCRAFT_CLI ?? 'C:/Program Files/SolidCraft/solidcraft-cli.exe', ['run', script, '--save', design], { windowsHide: true });
  const launched = await launchApp({
    isolated: false,
    work,
    env: {
      SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
      PARTBUDDY_SOLIDCRAFT_PORT: '7934',
      PARTBUDDY_PROJECTS_DIR: join(work, 'projects'),
      PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
      PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
      PARTBUDDY_MEASURE_ASK: JSON.stringify({ questions: [{ question: 'Your block?', measures: [{ label: 'Length', how: 'Caliper along the block', place: { of: 'Klotz', from: [-14.5, 0, 0], to: [14.5, 0, 0] } }] }] }),
    },
  });
  const { page } = launched;
  const scan = page.getByTestId('structure-scan');
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 30_000 });
    await page.evaluate((path) => (globalThis as unknown as { partbuddy: { project: { import(path: string): Promise<unknown> } } }).partbuddy.project.import(path), design);
    await projectTab(page, 'structure');
    await expect(page.getByTestId('structure-body')).toHaveCount(1, { timeout: 30_000 });
    await page.evaluate((path) => (globalThis as unknown as { partbuddy: { design: { insert(path: string): Promise<unknown> } } }).partbuddy.design.insert(path), file);
    await expect(scan).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
    await page.getByTestId('scan-guide-close').click();
    const answers = page.getByText(/^Scan: /);
    const ask = async (args: object) => {
      await showAssistant(page);
      const before = await answers.count();
      await page.getByRole('textbox', { name: 'Message to the assistant' }).fill(`Ask the scan ${JSON.stringify(args)}`);
      await page.keyboard.press('Enter');
      await expect(answers).toHaveCount(before + 1, { timeout: 60_000 });
      return (await answers.last().textContent()) ?? '';
    };
    const lies = async () => (/from \[(.*?)\] to/.exec(await ask({ action: 'list' }))?.[1] ?? '').split(', ').map((value) => Math.round(Number(value)) + 0);
    const home = await lies();
    expect(home).toEqual([-15, -10, -6]);
    // The sheet with its dimension line on the scan, answered without a size.
    const measure = async () => {
      await showAssistant(page);
      const cards = await page.getByTestId('question-card').count();
      await page.getByRole('textbox', { name: 'Message to the assistant' }).fill('Which size do you need?');
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('question-card')).toHaveCount(cards + 1, { timeout: 30_000 });
      await expect(page.getByTestId('measure-ask-label')).toHaveCount(1);
      await expect(page.getByTestId('composer-stop')).toHaveCount(0, { timeout: 30_000 });
      // It stands on the block's length, not on some other wall.
      await page.getByTestId('measure-ask-input').fill('30');
      await expect(page.getByTestId('measure-ask-own')).toContainText(/: (29\.9|30\.0|30\.1) mm$/);
      await page.screenshot({ path: test.info().outputPath(`sheet-${String(cards + 1)}.png`) });
      await page.getByTestId('question-card').last().getByRole('button', { name: 'Answer', exact: true }).click();
      await expect(page.getByText('Danke.')).toHaveCount(cards + 1, { timeout: 30_000 });
    };
    await measure();
    // Hidden before, it is seen again where it sits: on its back, from 5 mm beside and above its place.
    await projectTab(page, 'structure');
    await scan.getByRole('button', { name: 'Hide Klotz' }).click();
    expect(await ask({ action: 'seat', body: 'Tray', up: [0, 0, 1], front: [0, -1, 0], point: [57, 2, 16], stands: 'table' })).toContain('now sits in "Tray"');
    // Put away before, the panel does not come back by itself.
    await expect(page.getByTestId('scan-panel')).toHaveCount(0);
    const [x = 0, y = 0, z = 0] = await lies();
    expect(z).toBe(5);
    expect(x).toBeGreaterThanOrEqual(38);
    expect(y).toBeGreaterThanOrEqual(-12);
    await projectTab(page, 'structure');
    await expect(scan).toHaveAttribute('data-visible', 'true');
    await cameraSettled(page);
    await page.screenshot({ path: test.info().outputPath('seated.png') });
    // Asked again with the places read off the scan before it was put in, the line stands on it as on the first sheet.
    await measure();
    await projectTab(page, 'structure');
    // The tray moved takes it along, and undo brings both back.
    await page.evaluate(() => (globalThis as unknown as { partbuddy: { design: { applyAction(action: object): Promise<void> } } }).partbuddy.design.applyAction({ action: 'move', body: 'Tray', points: [[0, 0, 0]], translate: [0, 0, 40] }));
    expect(await lies()).toEqual([x, y, z + 40]);
    await page.evaluate(() => (globalThis as unknown as { partbuddy: { design: { undo(): Promise<void> } } }).partbuddy.design.undo());
    expect(await lies()).toEqual([x, y, z]);
    // A button takes it out again.
    await projectTab(page, 'structure');
    await scan.click();
    const out = page.getByTestId('scan-unseat');
    if (!(await out.isVisible())) await scanTools(page);
    await out.click();
    await expect(out).toHaveCount(0);
    expect(await lies()).toEqual(home);
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

test('what broke off a scan is proposed from its other side, comes in as a piece to glue on, and completes the scan', async () => {
  test.setTimeout(180_000);
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-scan-'));
  mkdirSync(join(work, 'outside'));
  const file = join(work, 'outside', 'Winkel.ply');
  // A plate with two ears, the right one broken off aslant at half its height.
  const box = ([x, y, z]: number[], [mx, my, mz]: number[], [hx, hy, hz]: number[]) => Math.max(Math.abs((x ?? 0) - (mx ?? 0)) - (hx ?? 0), Math.abs((y ?? 0) - (my ?? 0)) - (hy ?? 0), Math.abs((z ?? 0) - (mz ?? 0)) - (hz ?? 0));
  const [step, counts, origin] = [0.7, [59, 33, 31], [-20.04, -11.04, -0.54]] as [number, [number, number, number], [number, number, number]];
  const inside = Float32Array.from({ length: counts[0] * counts[1] * counts[2] }, (_, i) => {
    const p = [origin[0] + (i % counts[0]) * step, origin[1] + (Math.floor(i / counts[0]) % counts[1]) * step, origin[2] + Math.floor(i / (counts[0] * counts[1])) * step];
    const ear = Math.max(box(p, [14, 0, 10], [2.5, 9, 9]), ((p[2] ?? 0) - 11 + 0.2 * ((p[0] ?? 0) - 14)) / 1.02 + 0.3 * Math.sin((p[1] ?? 0) * 0.9));
    return Math.min(box(p, [0, 0, 3], [18, 9, 2]), box(p, [-14, 0, 10], [2.5, 9, 9]), ear);
  });
  writeFileSync(file, writePly(surfaceOf({ origin, counts, layer: counts[0] * counts[1], step, inside }, 0)));
  const env = {
    SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
    PARTBUDDY_SOLIDCRAFT_PORT: '7935',
    PARTBUDDY_PROJECTS_DIR: join(work, 'projects'),
    PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
    PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
  };
  const launched = await launchApp({ isolated: false, work, env });
  const { page } = launched;
  const scan = page.getByTestId('structure-scan');
  const shot = (name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 30_000 });
    await projectTab(page, 'structure');
    await page.evaluate((path) => (globalThis as unknown as { partbuddy: { design: { insert(path: string): Promise<unknown> } } }).partbuddy.design.insert(path), file);
    await expect(scan).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
    await scan.click();
    await page.getByTestId('notice-close').click();
    await cameraSettled(page);
    await scanTool(page, 'restore');
    await page.getByTestId('scan-break').click();
    await expect(page.getByTestId('scan-hint')).toHaveText(/broken face/);
    // The view stands front right above: the broken face lies open to it.
    const spot = await page.evaluate(() => {
      interface Point { set(x: number, y: number, z: number): Point; project(camera: unknown): Point; x: number; y: number }
      const browser = globalThis as unknown as { document: { querySelector(selector: string): { __r3f?: () => { camera: { position: { clone(): Point } } }; getBoundingClientRect(): { x: number; y: number; width: number; height: number } } | null } };
      const canvas = browser.document.querySelector('[data-testid="viewport"] canvas');
      const camera = canvas?.__r3f?.().camera;
      if (!canvas || !camera) return null;
      const rect = canvas.getBoundingClientRect();
      const { x, y } = camera.position.clone().set(14, 1, 11).project(camera);
      return [rect.x + ((x + 1) / 2) * rect.width, rect.y + ((1 - y) / 2) * rect.height] as [number, number];
    });
    if (!spot) throw new Error('no camera');
    await page.mouse.click(...spot);
    const panel = page.getByTestId('scan-restore');
    await expect(panel).toBeVisible({ timeout: 60_000 });
    await expect(panel).toContainText('Mirrored from the other side');
    await shot('proposal');
    await page.getByTestId('scan-piece').click();
    await expect(page.getByTestId('structure-body')).toHaveCount(1, { timeout: 60_000 });
    await shot('piece');
    await page.evaluate(() => (globalThis as unknown as { partbuddy: { design: { undo(): Promise<void> } } }).partbuddy.design.undo());
    await expect(page.getByTestId('structure-body')).toHaveCount(0);
    // The other way: the whole part as a template, to take back like any edit of a scan.
    // Asked for it, the assistant opens the same proposals; which one is taken stays with the user.
    const ask = async (args: Record<string, unknown>) => {
      await showAssistant(page);
      await page.getByRole('textbox', { name: 'Message to the assistant' }).fill(`Ask the scan ${JSON.stringify(args)}`);
      await page.keyboard.press('Enter');
    };
    await ask({ action: 'restore', point: [14, 1, 11] });
    await expect(page.getByText(/mirrored from the other side of the part/)).toBeVisible({ timeout: 60_000 });
    await expect(panel).toBeVisible();
    await shot('offered');
    await page.getByTestId('scan-complete').click();
    await expect(page.getByTestId('notice')).toContainText('The scan is complete');
    await expect(page.getByTestId('scan-undo')).toBeVisible();
    await shot('complete');
    await ask({ action: 'faces' });
    await expect(page.getByText(/PUT BACK, not scanned: the scan within/)).toBeVisible({ timeout: 60_000 });
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

test('two scans of a part from both sides are laid on each other and become one, by three points where they fit in several ways', async () => {
  test.setTimeout(240_000);
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-scan-'));
  mkdirSync(join(work, 'outside'));
  const parts = [
    { shape: bracket, half: [20, 11, 10], pose: new Matrix4().makeRotationAxis(new Vector3(0.3, -0.8, 0.5).normalize(), 2.1).setPosition(40, -25, 60) },
    // Only pushed away: beside the first scan the same place then lies a known way off.
    { shape: plate, half: [22, 14, 7], pose: new Matrix4().makeTranslation(0, 0, 50) },
  ] as const;
  const files = parts.flatMap(({ shape, half, pose }, i) => {
    const whole = solidMesh(shape, [...half], 0.6);
    return ([['Oben', scannedFrom(whole, [0.1, 0.15, 0.98], 5)], ['Unten', movedScan(scannedFrom(whole, [-0.1, 0.1, -0.98], 9), pose)]] as const).map(([side, mesh]) => {
      const file = join(work, 'outside', `${side} ${String(i + 1)}.ply`);
      writeFileSync(file, writePly(mesh));
      return file;
    });
  });
  const launched = await launchApp({ isolated: false, work, env: { SOLIDCRAFT_CONTROL_DIR: join(work, 'control'), PARTBUDDY_SOLIDCRAFT_PORT: '7939', PARTBUDDY_PROJECTS_DIR: join(work, 'projects') } });
  const { page } = launched;
  const shot = (name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });
  const scans = page.getByTestId('structure-scan');
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 60_000 });
    await projectTab(page, 'structure');
    const load = async (paths: string[]) => {
      for (const path of paths) {
        const before = await scans.count();
        await page.evaluate((file) => (globalThis as unknown as { partbuddy: { design: { insert(path: string): Promise<unknown> } } }).partbuddy.design.insert(file), path);
        await expect(scans).toHaveCount(before + 1, { timeout: 30_000 });
        await expect(scans.nth(before)).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
      }
    };
    await load(files.slice(0, 2));
    await scans.first().click();
    const panel = page.getByTestId('scan-merge-panel');
    await scanTool(page, 'merge');
    await page.getByTestId('scan-merge').click();
    // Ended while it is at it, nothing is changed and the scans are still there.
    await page.getByTestId('scan-merge-cancel').click();
    await expect(panel).toHaveCount(0);
    await expect(page.getByTestId('scan-merge')).toBeEnabled({ timeout: 10_000 });
    await scanTool(page, 'merge');
    await page.getByTestId('scan-merge').click();
    await expect(page.getByTestId('scan-merge-fit')).toBeVisible({ timeout: 60_000 });
    expect(Number(await page.getByTestId('scan-merge-fit').getAttribute('data-off'))).toBeLessThan(0.05);
    await shot('laid');
    await page.getByTestId('scan-merge-join').click();
    await expect(page.getByTestId('notice')).toContainText('Merged. "Unten 1" is hidden', { timeout: 90_000 });
    await expect(scans.nth(1)).toHaveAttribute('data-visible', 'false');
    await expect(scans.first()).toContainText('Merged scan');
    await shot('merged');
    // One step takes both apart again.
    await scanTools(page);
    await page.getByTestId('scan-undo').click();
    await expect(scans.nth(1)).toHaveAttribute('data-visible', 'true');
    await expect(page.getByTestId('scan-undo')).toHaveCount(0);
    await expect(scans.first()).toContainText('Oben 1');

    for (const scan of [1, 0]) {
      await scans.nth(scan).click();
      await page.keyboard.press('Delete');
      await expect(scans).toHaveCount(scan);
    }
    await load(files.slice(2));
    await scans.first().click();
    // In a narrow window the notice lies over the scans clicked below.
    await page.getByTestId('notice-close').click();
    await scanTool(page, 'merge');
    await page.getByTestId('scan-merge').click();
    await expect(panel).toContainText('fits on itself in several ways', { timeout: 60_000 });
    await cameraSettled(page);
    await shot('points');
    const beside = await page.evaluate(() => {
      interface Drawn { userData: { scan?: string }; position: { toArray(): [number, number, number] } }
      const browser = globalThis as unknown as { document: { querySelector(selector: string): { __r3f?: () => { scene: { traverse(visit: (object: Drawn) => void): void } } } | null } };
      const found: [number, number, number][] = [];
      browser.document.querySelector('[data-testid="viewport"] canvas')?.__r3f?.().scene.traverse((object) => {
        if (object.userData.scan !== undefined) found.push(object.position.toArray());
      });
      return found[1];
    });
    if (!beside) throw new Error('no second scan');
    // On the walls both scans have.
    for (const [x, y, z] of [[17, -12, 0], [-17, -12, 0], [20, 9, 0]] as const) {
      await expect(page.getByTestId('scan-merge-hint')).toContainText('"Oben 2"');
      await page.mouse.click(...(await spotOf(page, [x, y, z])));
      await expect(page.getByTestId('scan-merge-hint')).toContainText('"Unten 2"');
      await page.mouse.click(...(await spotOf(page, [x + beside[0], y + beside[1], z + 50 + beside[2]])));
    }
    await expect(page.getByTestId('scan-merge-fit')).toBeVisible({ timeout: 30_000 });
    expect(await panel.getAttribute('data-problem')).toBeNull();
    await shot('laid-by-points');
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

test('three scans of a part are laid on each other at once and become one', async () => {
  test.setTimeout(240_000);
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-scan-'));
  mkdirSync(join(work, 'outside'));
  const whole = solidMesh(bracket, [20, 11, 10], 0.6);
  const sides = [['Oben', [0.1, 0.15, 0.98], new Matrix4()], ['Unten', [-0.1, 0.1, -0.98], new Matrix4().makeRotationX(2).setPosition(10, 40, 5)], ['Ende', [0.98, 0.1, -0.15], new Matrix4().makeRotationZ(1.3).setPosition(-60, 10, 5)]] as const;
  const start = () => launchApp({ isolated: false, work, env: { SOLIDCRAFT_CONTROL_DIR: join(work, 'control'), PARTBUDDY_SOLIDCRAFT_PORT: '7942', PARTBUDDY_PROJECTS_DIR: join(work, 'projects') } });
  let launched = await start();
  const { page } = launched;
  const scans = page.getByTestId('structure-scan');
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 60_000 });
    await projectTab(page, 'structure');
    for (const [i, [name, from, pose]] of sides.entries()) {
      const path = join(work, 'outside', `${name}.ply`);
      writeFileSync(path, writePly(movedScan(scannedFrom(whole, [...from], 5 + 4 * i), pose)));
      await page.evaluate((file) => (globalThis as unknown as { partbuddy: { design: { insert(path: string): Promise<unknown> } } }).partbuddy.design.insert(file), path);
      await expect(scans).toHaveCount(i + 1, { timeout: 30_000 });
      await expect(scans.nth(i)).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
    }
    // A crumb goes first; then the guided steps go on to merging by themselves, with the scans beside each other until then.
    const steps = page.getByTestId('scan-panel');
    await expect(page.getByTestId('scan-guide-say')).toContainText('loose piece', { timeout: 30_000 });
    await page.getByTestId('scan-guide-main').click();
    await expect(page.getByTestId('scan-guide-drop')).toBeVisible();
    await page.getByTestId('scan-guide-main').click();
    await expect(steps).toHaveAttribute('data-step', 'merge', { timeout: 30_000 });
    await cameraSettled(page);
    await page.screenshot({ path: test.info().outputPath('beside.png') });
    await page.getByTestId('scan-guide-main').click();
    const laid = page.getByTestId('scan-merge-one');
    await expect(laid).toHaveCount(2, { timeout: 90_000 });
    for (const one of await laid.all()) expect(Number(await one.getAttribute('data-off'))).toBeLessThan(0.05);
    await cameraSettled(page);
    await page.screenshot({ path: test.info().outputPath('laid.png') });
    await page.getByTestId('scan-merge-join').click();
    await expect(page.getByTestId('notice')).toContainText('Merged 3 scans', { timeout: 90_000 });
    for (const i of [1, 2]) await expect(scans.nth(i)).toHaveAttribute('data-visible', 'false');
    await page.screenshot({ path: test.info().outputPath('merged.png') });
    await scanTools(page);
    await page.getByTestId('scan-undo').click();
    for (const i of [1, 2]) await expect(scans.nth(i)).toHaveAttribute('data-visible', 'true');
    // Three scans again: the panel leads to merging them.
    await expect(steps).toHaveAttribute('data-step', 'merge');
    // Merged again and opened anew, the merged ones stay hidden and nothing asks to merge them once more.
    await page.getByTestId('scan-guide-tools').click();
    await page.getByTestId('scan-guide-main').click();
    await page.getByTestId('scan-merge-join').click({ timeout: 90_000 });
    for (const i of [1, 2]) await expect(scans.nth(i)).toHaveAttribute('data-visible', 'false', { timeout: 90_000 });
    await launched.close();
    launched = await start();
    const again = launched.page;
    await projectTab(again, 'structure');
    const kept = again.getByTestId('structure-scan');
    for (const i of [0, 1, 2]) await expect(kept.nth(i)).toHaveAttribute('data-status', 'ready', { timeout: 60_000 });
    for (const i of [1, 2]) await expect(kept.nth(i)).toHaveAttribute('data-visible', 'false');
    await kept.first().click();
    // Joined, but not stood up yet: that is where it goes on.
    await expect(again.getByTestId('scan-panel')).toHaveAttribute('data-step', 'stand', { timeout: 30_000 });
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

test('a downloaded 3MF is loaded as a template in its own unit, without a question for its scale', async () => {
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-scan-'));
  const file = join(work, 'Halter.3mf');
  writeFileSync(file, model3mf(`<object id="1">${cube3mf(4, 2, 1)}</object><object id="2" name="Stift">${cube3mf(1, 1, 2)}</object><object id="3">${cube3mf(0.02)}</object>`, '<item objectid="2"/><item objectid="3"/><item objectid="1" transform="1 0 0 0 1 0 0 0 1 3 3 0"/>', 'centimeter'));
  const launched = await launchApp({ isolated: false, work, env: { SOLIDCRAFT_CONTROL_DIR: join(work, 'control'), PARTBUDDY_SOLIDCRAFT_PORT: '7937', PARTBUDDY_PROJECTS_DIR: join(work, 'projects') } });
  const { page, app } = launched;
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 60_000 });
    await projectTab(page, 'structure');
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [path] });
    }, file);
    await page.getByTestId('structure-empty-scan').click();
    // The largest part is chosen already; the splinter is not offered.
    await expect(page.getByTestId('scan-part')).toHaveText([/40 × 20 × 10 mm/, /Stift.*10 × 10 × 20 mm/]);
    await expect(page.getByTestId('scan-parts').getByRole('radio').first()).toBeChecked();
    await page.screenshot({ path: test.info().outputPath('parts.png') });
    await page.getByTestId('scan-part').nth(1).click();
    await page.getByTestId('scan-parts-load').click();
    await expect(page.getByTestId('structure-scan')).toHaveAttribute('data-status', 'ready', { timeout: 60_000 });
    await expect(page.getByTestId('notice')).toContainText('10 × 10 × 20 mm');
    // Kept with the project: opened again, nothing is asked and the same part is there.
    await page.evaluate(() => (globalThis as unknown as { partbuddy: { project: { duplicate(): Promise<void> } } }).partbuddy.project.duplicate());
    await expect(page.getByTestId('design-name')).toHaveText('Halter copy', { timeout: 30_000 });
    await expect(page.getByTestId('structure-scan')).toHaveAttribute('data-status', 'ready', { timeout: 60_000 });
    await expect(page.getByTestId('scan-parts')).toHaveCount(0);
    await page.getByTestId('structure-scan').click();
    await scanTool(page, 'face');
    await expect(page.getByTestId('scan-control')).toHaveAttribute('data-state', 'stated');
    await expect(page.getByTestId('scan-pocket-control')).toHaveCount(0);
    await expect(page.getByTestId('scan-licence')).toHaveText('Downloaded? A rebuild stays under the licence of the original.');
    await page.screenshot({ path: test.info().outputPath('template.png') });
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

test('the assistant reads the sizes of a designed model and where the rebuilt part misses its hole', async () => {
  test.setTimeout(120_000);
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-scan-'));
  mkdirSync(join(work, 'outside'));
  const file = join(work, 'outside', 'Platte.stl');
  writeFileSync(file, writeStl(drilledBlock([40, 20, 5], 4, 32)));
  const design = join(work, 'outside', 'Nachbau.sc');
  const script = join(work, 'outside', 'block.json');
  writeFileSync(script, JSON.stringify([{ command: 'solid.box', params: { length: 40, width: 20, height: 5, corner: [0, 0, 0], operation: 'new', body_name: 'Plate' } }]));
  execFileSync(process.env.SOLIDCRAFT_CLI ?? 'C:/Program Files/SolidCraft/solidcraft-cli.exe', ['run', script, '--save', design], { windowsHide: true });
  const env = {
    SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
    PARTBUDDY_SOLIDCRAFT_PORT: '7938',
    PARTBUDDY_PROJECTS_DIR: join(work, 'projects'),
    PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
    PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
  };
  const launched = await launchApp({ isolated: false, work, env });
  const { page } = launched;
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 30_000 });
    await page.evaluate((path) => (globalThis as unknown as { partbuddy: { project: { import(path: string): Promise<unknown> } } }).partbuddy.project.import(path), design);
    await projectTab(page, 'structure');
    await expect(page.getByTestId('structure-body')).toHaveCount(1, { timeout: 30_000 });
    await page.evaluate((path) => (globalThis as unknown as { partbuddy: { scans: { load(path: string): Promise<unknown> } } }).partbuddy.scans.load(path), file);
    await expect(page.getByTestId('structure-scan')).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
    const ask = async (args: object) => {
      await showAssistant(page);
      await page.getByRole('textbox', { name: 'Message to the assistant' }).fill(`Ask the scan ${JSON.stringify(args)}`);
      await page.keyboard.press('Enter');
    };
    await ask({ action: 'faces' });
    await expect(page.getByText(/hole Ø 7\.9\d mm.*corners lie on about Ø 8(\.0\d)? mm/)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/it was designed, not scanned/)).toBeVisible();
    await ask({ action: 'deviation', body: 'Plate' });
    await expect(page.getByText(/"Platte" against "Plate": 95 % within/)).toBeVisible({ timeout: 30_000 });
    // Halfway down the hole that is not there yet.
    await expect(page.getByText(/^-2\.\d+ mm at \[/).first()).toBeVisible();
    await page.screenshot({ path: test.info().outputPath('designed.png') });
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

test('a hole of a scan is filled green, and one step takes it away', async () => {
  test.setTimeout(120_000);
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-scan-'));
  mkdirSync(join(work, 'outside'));
  const ball = solidMesh((p) => Math.hypot(...p) - 15, [17, 17, 17], 0.6);
  // Open round the top, 8 mm wide.
  const middle = (t: number, axis: number) => [0, 1, 2].reduce((sum, k) => sum + (ball.positions[(ball.index[t * 3 + k] ?? 0) * 3 + axis] ?? 0) / 3, 0);
  const away = (t: number) => Math.hypot(middle(t, 0), middle(t, 1), middle(t, 2) - 15) > 4;
  const file = join(work, 'outside', 'Kugel.ply');
  writeFileSync(file, writePly({ ...ball, index: ball.index.filter((_, i) => away(Math.floor(i / 3))) }));
  const launched = await launchApp({ isolated: false, work, env: { SOLIDCRAFT_CONTROL_DIR: join(work, 'control'), PARTBUDDY_SOLIDCRAFT_PORT: '7940', PARTBUDDY_PROJECTS_DIR: join(work, 'projects') } });
  const { page } = launched;
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 60_000 });
    await projectTab(page, 'structure');
    await page.evaluate((path) => (globalThis as unknown as { partbuddy: { design: { insert(path: string): Promise<unknown> } } }).partbuddy.design.insert(path), file);
    const scan = page.getByTestId('structure-scan');
    await expect(scan).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
    await scan.click();
    await scanTool(page, 'fill');
    await expect(page.getByTestId('notice')).toContainText('Filled 1 hole,', { timeout: 30_000 });
    await cameraSettled(page);
    await page.screenshot({ path: test.info().outputPath('filled.png') });
    await scanTool(page, 'fill');
    await expect(page.getByTestId('notice')).toContainText('no holes');
    await scanTools(page);
    await page.getByTestId('scan-undo').click();
    await expect(page.getByTestId('scan-undo')).toHaveCount(0);
    await scanTool(page, 'fill');
    await expect(page.getByTestId('notice')).toContainText('Filled 1 hole,', { timeout: 30_000 });
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

test('the guided steps find two scans in one file of points, merge them, fill the holes and end with saving', async () => {
  test.setTimeout(240_000);
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-scan-'));
  mkdirSync(join(work, 'outside'));
  const whole = solidMesh(bracket, [20, 11, 10], 0.6);
  // As scanner software writes two scans that do not quite lie on each other: the points of one after those of the other.
  const lines = [scannedFrom(whole, [0.1, 0.15, 0.98], 5), movedScan(scannedFrom(whole, [-0.1, 0.1, -0.98], 9), new Matrix4().makeTranslation(0.5, -0.5, 0.2))].flatMap((side) => new ScanSurfaceTree(side).sample(120_000, 3).map(({ p, n }) => [...p, ...n].join(' ')));
  const made = join(work, 'outside', 'Punkte.ply');
  writeFileSync(made, ['ply', 'format ascii 1.0', `element vertex ${String(lines.length)}`, ...['x', 'y', 'z', 'nx', 'ny', 'nz'].map((name) => `property float ${name}`), 'end_header', ...lines, ''].join('\n'));
  // PARTBUDDY_E2E_SCAN_FILE: a real file of the kind instead.
  const file = process.env.PARTBUDDY_E2E_SCAN_FILE ?? made;
  const launched = await launchApp({ isolated: false, work, env: { SOLIDCRAFT_CONTROL_DIR: join(work, 'control'), PARTBUDDY_SOLIDCRAFT_PORT: '7941', PARTBUDDY_PROJECTS_DIR: join(work, 'projects'), PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e', PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]) } });
  const { page } = launched;
  const shot = (name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 60_000 });
    await projectTab(page, 'structure');
    await page.evaluate((path) => (globalThis as unknown as { partbuddy: { design: { insert(path: string): Promise<unknown> } } }).partbuddy.design.insert(path), file);
    const scan = page.getByTestId('structure-scan');
    await expect(scan).toHaveAttribute('data-status', 'ready', { timeout: 60_000 });
    // The panel comes by itself and starts with what is wrong.
    const panel = page.getByTestId('scan-panel');
    const say = page.getByTestId('scan-guide-say');
    await expect(say).toContainText('two scans', { timeout: 30_000 });
    await expect(panel).toHaveAttribute('data-step', 'clean');
    await cameraSettled(page);
    await shot('found');
    await page.getByTestId('scan-guide-main').click();
    await expect(page.getByTestId('notice')).toContainText('The two scans in the file are merged', { timeout: 120_000 });
    await expect(panel).toHaveAttribute('data-step', /fill|stand/, { timeout: 30_000 });
    await shot('merged');
    if ((await panel.getAttribute('data-step')) === 'fill') {
      await page.getByTestId('scan-guide-main').click();
      await expect(page.getByTestId('notice')).toContainText('Filled', { timeout: 30_000 });
      await expect(panel).toHaveAttribute('data-step', 'stand', { timeout: 30_000 });
      await shot('filled');
      // Taken back, the step is there again.
      await page.getByTestId('scan-guide-undo').click();
      await expect(panel).toHaveAttribute('data-step', 'fill', { timeout: 30_000 });
      await page.getByTestId('scan-guide-skip').click();
    }
    await expect(say).toContainText('right way up');
    await page.getByTestId('scan-guide-main').click();
    await expect(panel).toHaveAttribute('data-step', 'use');
    await expect(page.getByTestId('scan-save-stl')).toBeVisible();
    await shot('ready');
    const steps = await page.getByTestId('scan-guide-steps').innerText();
    // Handed to the chat it waits there for the user's words; nothing is sent by itself. The panel goes, the scan stays.
    await page.getByTestId('scan-guide-chat').click();
    await expect(panel).toHaveCount(0);
    const along = page.getByTestId('composer-scan');
    await expect(along).toContainText('Punkte');
    await expect(page.getByTestId('composer').getByRole('textbox')).toBeFocused();
    const chat = page.getByTestId('assistant-panel');
    await expect(chat.getByText(/3D scan "Punkte",/)).toHaveCount(0);
    await shot('handed-over');
    await page.keyboard.type('A holder for the wall');
    await page.keyboard.press('Enter');
    await expect(chat.getByText(/A holder for the wall/).first()).toContainText(/3D scan "Punkte", [\d.]+ × [\d.]+ × [\d.]+ mm\..*not measured/s);
    await expect(along).toHaveCount(0);
    await expect(panel).toHaveCount(0);
    // In a narrow window the chat, opened for the scan, folded the list. A click on the scan there brings the panel back with all its steps.
    await projectTab(page, 'structure');
    await expect(scan).toHaveAttribute('data-visible', 'true');
    await scan.click();
    await expect(panel).toHaveAttribute('data-step', 'use');
    expect(await page.getByTestId('scan-guide-steps').innerText()).toBe(steps);
    // So it does once closed by hand.
    await page.getByTestId('scan-guide-close').click();
    await expect(panel).toHaveCount(0);
    await projectTab(page, 'structure');
    await scan.click();
    await expect(panel).toHaveAttribute('data-step', 'use');
    // Once the assistant builds, the panel makes room for the part; a click on the scan brings it back.
    await showAssistant(page);
    await page.getByRole('textbox', { name: 'Message to the assistant' }).fill('Build a box');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(chat.getByTestId('step-card')).toHaveCount(1, { timeout: 60_000 });
    await expect(panel).toHaveCount(0);
    await shot('building');
    await projectTab(page, 'structure');
    await scan.click();
    await expect(panel).toHaveAttribute('data-step', 'use');
    await scanTools(page);
    await page.getByTestId('scan-undo').click();
    await expect(page.getByTestId('scan-undo')).toHaveCount(0, { timeout: 30_000 });
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

test('a step taken back or a scan begun anew takes the guided panel along, and another project hears nothing of the one before', async () => {
  test.setTimeout(180_000);
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-scan-'));
  const projects = join(work, 'projects');
  mkdirSync(join(work, 'outside'));
  const file = join(work, 'outside', 'Kiste.ply');
  writeFileSync(file, writePly(boxOnTable()));
  const launched = await launchApp({ isolated: false, work, env: { SOLIDCRAFT_CONTROL_DIR: join(work, 'control'), PARTBUDDY_SOLIDCRAFT_PORT: '7943', PARTBUDDY_PROJECTS_DIR: projects } });
  const { page } = launched;
  const panel = page.getByTestId('scan-panel');
  const main = page.getByTestId('scan-guide-main');
  const cleaned = async () => {
    await expect(page.getByTestId('scan-guide-say')).toContainText('table', { timeout: 30_000 });
    await main.click();
    await expect(page.getByTestId('scan-guide-drop')).toBeVisible();
    await main.click();
  };
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 60_000 });
    await projectTab(page, 'structure');
    await page.evaluate((path) => (globalThis as unknown as { partbuddy: { design: { insert(path: string): Promise<unknown> } } }).partbuddy.design.insert(path), file);
    await cleaned();
    await expect(panel).toHaveAttribute('data-step', 'stand', { timeout: 30_000 });
    // One step back from the end is the last step, not the first.
    await main.click();
    await expect(panel).toHaveAttribute('data-step', 'use');
    await page.getByTestId('scan-guide-back').click();
    await expect(panel).toHaveAttribute('data-step', 'stand');
    // Taken back among the tools: the table is there again, and the panel asks about it.
    await scanTools(page);
    await page.getByTestId('scan-undo').click();
    await page.getByTestId('scan-guide-tools').click();
    await cleaned();
    await expect(panel).toHaveAttribute('data-step', 'stand', { timeout: 30_000 });
    // As it was scanned: from the start again, with nothing to take back.
    await scanTools(page);
    await page.getByTestId('scan-reset').click();
    await page.getByTestId('scan-guide-tools').click();
    await expect(page.getByTestId('scan-guide-say')).toContainText('table', { timeout: 30_000 });
    await expect(panel).toHaveAttribute('data-step', 'clean');
    await expect(page.getByTestId('scan-guide-undo')).toHaveCount(0);
    // Put away while the table is looked for: nothing is marked once it is found, with no panel to answer it.
    await main.click();
    await page.getByTestId('scan-guide-close').click();
    await expect(panel).toHaveCount(0);
    await page.waitForTimeout(3000);
    await page.getByTestId('structure-scan').click();
    await expect(page.getByTestId('scan-guide-say')).toContainText('table', { timeout: 30_000 });
    await expect(page.getByTestId('scan-guide-drop')).toHaveCount(0);
    // Another project is opened while the table goes.
    while (await page.getByTestId('notice-close').count()) await page.getByTestId('notice-close').first().click();
    const [scan = ''] = readdirSync(join(projects, 'Kiste', 'scans')).filter((entry) => entry.endsWith('.ply'));
    await cleaned();
    await page.evaluate(() => (globalThis as unknown as { partbuddy: { project: { create(): Promise<void> } } }).partbuddy.project.create());
    await expect(page.getByTestId('structure-scan')).toHaveCount(0, { timeout: 30_000 });
    await expect(page.getByTestId('notice')).toHaveCount(0);
    // An edit that is still being written then goes to the project it was made in.
    const written = [...writePly(boxOnTable())];
    await page.evaluate(([id, ply]) => (globalThis as unknown as { partbuddy: { scans: { keep(id: string, ply: Uint8Array): Promise<void> } } }).partbuddy.scans.keep(id as string, Uint8Array.from(ply as number[])), [scan.replace('.ply', ''), written]);
    expect(readFileSync(join(projects, 'Kiste', 'scans', scan.replace('.ply', '.edited.ply'))).length).toBe(written.length);
    await page.evaluate((id) => (globalThis as unknown as { partbuddy: { scans: { show(id: string, shown: boolean): Promise<void> } } }).partbuddy.scans.show(id, false), scan.replace('.ply', ''));
    expect((JSON.parse(readFileSync(join(projects, 'Kiste', 'scans', 'scans.json'), 'utf8')) as { hidden: string[] }).hidden).toEqual([scan.replace('.ply', '')]);
    await expect(page.getByTestId('notice')).toHaveCount(0);
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

test('the guided panel is worked with the keys alone and keeps the focus from step to step', async () => {
  test.setTimeout(120_000);
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-scan-'));
  mkdirSync(join(work, 'outside'));
  const file = join(work, 'outside', 'Kiste.ply');
  writeFileSync(file, writePly(boxOnTable()));
  const launched = await launchApp({ isolated: false, work, env: { SOLIDCRAFT_CONTROL_DIR: join(work, 'control'), PARTBUDDY_SOLIDCRAFT_PORT: '7944', PARTBUDDY_PROJECTS_DIR: join(work, 'projects') } });
  const { page } = launched;
  const panel = page.getByTestId('scan-panel');
  const main = page.getByTestId('scan-guide-main');
  const step = page.getByTestId('scan-guide-step');
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 60_000 });
    await projectTab(page, 'structure');
    await page.evaluate((path) => (globalThis as unknown as { partbuddy: { design: { insert(path: string): Promise<unknown> } } }).partbuddy.design.insert(path), file);
    await expect(page.getByTestId('scan-guide-say')).toContainText('table', { timeout: 30_000 });
    await main.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('scan-guide-drop')).toBeVisible();
    await expect(step).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('scan-guide-drop')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(main).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(panel).toHaveAttribute('data-step', 'stand', { timeout: 30_000 });
    await expect(step).toBeFocused();
    // Among the tools too, where a tool's settings take the place of the list.
    await page.getByTestId('scan-guide-tools').focus();
    await page.keyboard.press('Enter');
    await page.getByTestId('scan-tool-section').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('scan-cut')).toBeVisible();
    await expect(page.getByTestId('scan-guide-tool')).toBeFocused();
    await expect(panel.getByText('Click the place on the scan to cut through.')).toHaveCount(1);
    await expect(page.getByTestId('scan-cut-from')).not.toHaveValue(/^-0\b(?!\.)/);
    // The one "All tools" leads back to the list and keeps the focus; pressed again it folds.
    const tools = page.getByTestId('scan-guide-tools');
    await expect(panel.getByText('All tools')).toHaveCount(1);
    await tools.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('scan-tool-section')).toBeVisible();
    await expect(tools).toBeFocused();
    await expect(tools).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Enter');
    await expect(tools).toHaveAttribute('aria-expanded', 'false');
    await expect(step).toBeVisible();
    await page.keyboard.press('Enter');
    await page.getByTestId('scan-tool-section').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('scan-guide-tool')).toBeFocused();
    // Who goes on in the view is not called back.
    await page.locator('[data-testid="viewport"] canvas').first().click({ position: { x: 600, y: 500 } });
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('scan-guide-tool')).not.toBeFocused();
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

test('a drawer insert is built round the outlines of two tools, its room measured, one step to undo', async () => {
  test.setTimeout(300_000);
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-scan-'));
  mkdirSync(join(work, 'outside'));
  const made = (name: string, mesh: Parameters<typeof writePly>[0]) => {
    const path = join(work, 'outside', name);
    writeFileSync(path, writePly(mesh));
    return path;
  };
  // PARTBUDDY_E2E_SCAN_FILE: a real scan of a tool instead of the first.
  const files = [process.env.PARTBUDDY_E2E_SCAN_FILE ?? made('Winkel.ply', solidMesh(bracket, [20, 11, 10], 0.6)), made('Platte.ply', solidMesh(plate, [22, 14, 7], 0.6))];
  const launched = await launchApp({ isolated: false, work, env: { SOLIDCRAFT_CONTROL_DIR: join(work, 'control'), PARTBUDDY_SOLIDCRAFT_PORT: '7942', PARTBUDDY_PROJECTS_DIR: join(work, 'projects') } });
  const { page } = launched;
  const scan = page.getByTestId('structure-scan');
  const body = page.getByTestId('structure-body');
  const room = page.getByTestId('scan-room');
  const plan = page.getByTestId('scan-insert');
  const left = page.getByTestId('scan-insert-left');
  const shot = (name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 60_000 });
    await projectTab(page, 'structure');
    for (const [i, file] of files.entries()) {
      await page.evaluate((path) => (globalThis as unknown as { partbuddy: { design: { insert(path: string): Promise<unknown> } } }).partbuddy.design.insert(path), file);
      await expect(scan.nth(i)).toHaveAttribute('data-status', 'ready', { timeout: 60_000 });
    }
    await scan.first().click();
    if (process.env.PARTBUDDY_E2E_SCAN_FILE) {
      await scanTool(page, 'straight');
      await expect(page.getByTestId('scan-undo')).toBeVisible({ timeout: 60_000 });
    }
    await scanTool(page, 'face');
    await page.getByTestId('scan-control-skip').click();
    await scanTool(page, 'insert');
    await page.getByTestId('scan-insert-outline').click();
    await expect(plan).toBeVisible({ timeout: 60_000 });
    await expect(left).toHaveAttribute('data-state', 'good');
    await cameraSettled(page);
    await shot('outline');
    // An insert smaller than its pocket is not built.
    const wide = await page.getByTestId('scan-insert-x').inputValue();
    await page.getByTestId('scan-insert-x').fill('20');
    await page.keyboard.press('Tab');
    await expect(left).toHaveAttribute('data-state', 'thin');
    await expect(page.getByTestId('scan-insert-build')).toBeDisabled();
    await page.getByTestId('scan-insert-x').fill(wide);
    await page.keyboard.press('Tab');
    await expect(left).toHaveAttribute('data-state', 'good');
    await page.getByTestId('scan-insert-build').click();
    await expect(room).toBeVisible({ timeout: 120_000 });
    test.info().annotations.push({ type: 'one tool', description: (await room.textContent()) ?? '' });
    await expect(room).toHaveAttribute('data-state', 'free');
    await expect(body).toHaveCount(1);
    await shot('built');
    await page.evaluate(() => (globalThis as unknown as { partbuddy: { design: { undo(): Promise<void> } } }).partbuddy.design.undo());
    await expect(body).toHaveCount(0);

    // Both side by side.
    await scanTool(page, 'insert');
    await page.getByTestId('scan-insert-outline').click();
    await expect(plan).toBeVisible({ timeout: 60_000 });
    await page.getByTestId('scan-insert-other').click();
    await expect(page.getByText('equally deep')).toBeVisible({ timeout: 60_000 });
    await page.getByTestId('scan-insert-build').click();
    await expect(room).toBeVisible({ timeout: 120_000 });
    test.info().annotations.push({ type: 'two tools', description: (await room.textContent()) ?? '' });
    await expect(room).toHaveAttribute('data-state', 'free');
    await expect(body).toHaveCount(1);
    await shot('both');

    // The other scan selected while the insert is built: its room is said all the same, and not in the other one's panel.
    await page.evaluate(() => (globalThis as unknown as { partbuddy: { design: { undo(): Promise<void> } } }).partbuddy.design.undo());
    await expect(body).toHaveCount(0);
    await scanTool(page, 'insert');
    await page.getByTestId('scan-insert-outline').click();
    await expect(plan).toBeVisible({ timeout: 60_000 });
    await page.getByTestId('scan-insert-build').click();
    await scan.nth(1).click();
    await expect(page.getByTestId('notice')).toContainText(/^The pocket in ".+" has at least \d\.\d\d mm of room everywhere/, { timeout: 120_000 });
    await expect(room).toHaveCount(0);
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

test('a scan of one side gets a wall, its thinnest place named, and one step takes it back', async () => {
  test.setTimeout(180_000);
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-scan-'));
  mkdirSync(join(work, 'outside'));
  const made = join(work, 'outside', 'Blende.ply');
  writeFileSync(made, writePly(wavySheet(80, 60, (u, v) => [u * 40, v * 30, 4 * Math.sin(u * 3) * Math.sin(v * 3)], false)));
  // PARTBUDDY_E2E_SCAN_FILE: a real scan of one side instead.
  const file = process.env.PARTBUDDY_E2E_SCAN_FILE ?? made;
  const launched = await launchApp({ isolated: false, work, env: { SOLIDCRAFT_CONTROL_DIR: join(work, 'control'), PARTBUDDY_SOLIDCRAFT_PORT: '7943', PARTBUDDY_PROJECTS_DIR: join(work, 'projects') } });
  const { page } = launched;
  const shot = (name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 60_000 });
    await projectTab(page, 'structure');
    await page.evaluate((path) => (globalThis as unknown as { partbuddy: { design: { insert(path: string): Promise<unknown> } } }).partbuddy.design.insert(path), file);
    const scan = page.getByTestId('structure-scan');
    await expect(scan).toHaveAttribute('data-status', 'ready', { timeout: 60_000 });
    await scan.click();
    const least = page.getByTestId('scan-shell-least');
    await scanTool(page, 'shell');
    // With a comma, as a German types it, in an English field.
    await page.getByTestId('scan-shell-thickness').fill('');
    await page.getByTestId('scan-shell-thickness').pressSequentially('2,4');
    await expect(page.getByTestId('scan-shell-thickness')).toHaveValue('2.4');
    // Pasted over the whole value too; a made-up event leaves the clipboard of whoever runs this alone.
    await page.getByTestId('scan-shell-thickness').evaluate((element) => {
      const input = element as unknown as { select(): void; dispatchEvent(event: unknown): boolean };
      const { DataTransfer: Data, ClipboardEvent: Paste } = globalThis as unknown as { DataTransfer: new () => { setData(type: string, text: string): void }; ClipboardEvent: new (type: string, init: object) => unknown };
      const clipboardData = new Data();
      clipboardData.setData('text/plain', '2,4');
      input.select();
      input.dispatchEvent(new Paste('paste', { clipboardData, bubbles: true, cancelable: true }));
    });
    await expect(page.getByTestId('scan-shell-thickness')).toHaveValue('2.4');
    await page.keyboard.press('Tab');
    await cameraSettled(page);
    await shot('sheet');
    await page.getByTestId('scan-shell-make').click();
    await expect(least).toBeVisible({ timeout: 90_000 });
    test.info().annotations.push({ type: 'one wall', description: (await least.textContent()) ?? '' });
    await expect(page.getByTestId('scan-wall-mark')).toBeVisible();
    // Closed: no wall is offered any more.
    await expect(page.getByTestId('scan-shell-make')).toHaveCount(0, { timeout: 30_000 });
    await cameraSettled(page);
    await shot('wall');
    await scanTools(page);
    await page.getByTestId('scan-undo').click();
    await expect(least).toHaveCount(0);
    await expect(page.getByTestId('scan-shell-make')).toBeVisible({ timeout: 30_000 });
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

test('a marker bump is smoothed by a click and by a loop, the whole scan lightly, and how far it moved is said', async () => {
  test.setTimeout(240_000);
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-scan-'));
  mkdirSync(join(work, 'outside'));
  const made = join(work, 'outside', 'Marker.ply');
  writeFileSync(made, writePly(wavySheet(160, 120, (u, v) => [u * 40, v * 30, Math.min(Math.hypot(u * 40 - 12, v * 30 - 15), Math.hypot(u * 40 - 28, v * 30 - 15)) < 2.5 ? 0.3 : 0], false)));
  // PARTBUDDY_E2E_SCAN_FILE and _AT (x,y,z): a real scan and a place on it instead.
  const file = process.env.PARTBUDDY_E2E_SCAN_FILE ?? made;
  const at = (process.env.PARTBUDDY_E2E_SCAN_AT ?? '12,15,0.3').split(',').map(Number) as [number, number, number];
  const launched = await launchApp({ isolated: false, work, env: { SOLIDCRAFT_CONTROL_DIR: join(work, 'control'), PARTBUDDY_SOLIDCRAFT_PORT: '7944', PARTBUDDY_PROJECTS_DIR: join(work, 'projects') } });
  const { page } = launched;
  const shot = (name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });
  const notice = page.getByTestId('notice');
  /** The next message of how far the surface moved, in mm. */
  const moved = async (type: string) => {
    await expect(notice).toContainText('No place of the surface moved by more than', { timeout: 60_000 });
    const text = (await notice.textContent()) ?? '';
    test.info().annotations.push({ type: `spot ${type}`, description: text });
    await expect(page.getByTestId('scan-panel')).toHaveAttribute('aria-busy', 'false', { timeout: 30_000 });
    return Number(/more than ([\d.]+) mm/.exec(text)?.[1]);
  };
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 60_000 });
    await projectTab(page, 'structure');
    await page.evaluate((path) => (globalThis as unknown as { partbuddy: { design: { insert(path: string): Promise<unknown> } } }).partbuddy.design.insert(path), file);
    const scan = page.getByTestId('structure-scan');
    await expect(scan).toHaveAttribute('data-status', 'ready', { timeout: 60_000 });
    await scan.click();
    await cameraSettled(page);
    await scanTool(page, 'smooth');
    await page.getByTestId('scan-smooth-click').click();
    await page.getByTestId('scan-smooth-size').fill('4');
    await page.keyboard.press('Tab');
    await shot('before');
    await page.mouse.click(...(await spotOf(page, at)));
    const clicked = await moved('clicked');
    // The bump is 0.3 mm high, and the noise lies on it.
    if (file === made) expect(clicked).toBeGreaterThan(0.25);
    if (file === made) expect(clicked).toBeLessThan(0.45);
    // The tool stays for the next bump.
    await expect(page.getByTestId('scan-smooth-click')).toHaveAttribute('aria-pressed', 'true');
    await shot('clicked');
    if (file === made) {
      await page.getByTestId('scan-smooth-loop').click();
      await expect(page.getByTestId('scan-lasso-area')).toBeVisible();
      const round = await Promise.all(Array.from({ length: 13 }, (_, i) => spotOf(page, [28 + 4 * Math.cos((i / 6) * Math.PI), 15 + 4 * Math.sin((i / 6) * Math.PI), 0])));
      await page.mouse.move(...(round[0] ?? [0, 0]));
      await page.mouse.down();
      for (const spot of round) await page.mouse.move(...spot);
      await page.mouse.up();
      expect(await moved('circled')).toBeGreaterThan(0.25);
      await shot('circled');
    }
    await scanTool(page, 'smoothAll');
    await expect(async () => expect(await moved('all')).toBeLessThanOrEqual(0.1)).toPass({ timeout: 60_000 });
    await shot('all');
    await scanTools(page);
    await page.getByTestId('scan-undo').click();
    await expect(page.getByTestId('scan-panel')).toHaveAttribute('aria-busy', 'false', { timeout: 30_000 });
    await expect(page.getByTestId('scan-undo')).toBeVisible();
    if (file === made) {
      // Place after place: every one of them can be taken back, more than the five whole copies kept. All on the half of
      // the sheet the scan's panel leaves free in a window 1024 px wide: under it a click pressed the panel's button instead.
      const idle = async () => {
        await page.waitForTimeout(500);
        await expect(page.getByTestId('scan-panel')).toHaveAttribute('aria-busy', 'false', { timeout: 30_000 });
      };
      await scanTool(page, 'smooth');
      await page.getByTestId('scan-smooth-click').click();
      for (let i = 0; i < 6; i += 1) {
        await page.mouse.click(...(await spotOf(page, [19 + i * 3, 15, 0])));
        await idle();
      }
      let steps = 0;
      for (; steps < 20 && (await page.getByTestId('scan-undo').count()) > 0; steps += 1) {
        await scanTools(page);
        await page.getByTestId('scan-undo').click();
        await idle();
      }
      expect(steps).toBe(8);
    }
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

test('a grip is followed from one click, lofted as a body in one step, and its distance from the scan shown', async () => {
  test.setTimeout(150_000);
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-scan-'));
  mkdirSync(join(work, 'outside'));
  const file = join(work, 'outside', 'Griff.ply');
  // 80 mm tall, an oval that leans over and swells, its two ends closed by the loft only: the scan is open there.
  writeFileSync(file, writePly(wavySheet(160, 160, (u, v) => {
    const wide = 10 + 2 * Math.sin(v * 7);
    return [25 * v * v + wide * Math.cos(u * Math.PI * 2), 0.7 * wide * Math.sin(u * Math.PI * 2), v * 80];
  }, false)));
  const env = {
    SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
    PARTBUDDY_SOLIDCRAFT_PORT: '7948',
    PARTBUDDY_PROJECTS_DIR: join(work, 'projects'),
    PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
    PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'fakeClaude.mjs')]),
  };
  const launched = await launchApp({ isolated: false, work, env });
  const { page } = launched;
  const shot = (name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });
  const found = page.getByTestId('scan-form-found');
  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 30_000 });
    await projectTab(page, 'structure');
    await page.evaluate((path) => (globalThis as unknown as { partbuddy: { design: { insert(path: string): Promise<unknown> } } }).partbuddy.design.insert(path), file);
    await expect(page.getByTestId('structure-scan')).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
    await page.getByTestId('structure-scan').click();
    await page.getByTestId('notice-close').click();
    await cameraSettled(page);
    await scanTool(page, 'form');
    await page.getByTestId('scan-form').click();
    const spot = await spotOf(page, [6, -7, 40]);
    await page.mouse.click(...spot);
    await expect(found).toBeVisible({ timeout: 30_000 });
    expect(Number(await found.getAttribute('data-usual'))).toBeLessThan(0.1);
    await shot('form');
    // Only its upper part.
    await page.getByTestId('scan-form-from').fill('30');
    await page.getByTestId('scan-form-from').press('Enter');
    await expect(page.getByTestId('scan-form-from')).toHaveValue(/^3[0-3]/);
    await expect(page.getByTestId('scan-form-build')).toBeEnabled({ timeout: 30_000 });
    await page.getByTestId('scan-form-build').click();
    await expect(page.getByTestId('notice')).toContainText('Built "Free form"', { timeout: 60_000 });
    await expect(page.getByTestId('structure-body')).toHaveCount(1);
    const result = page.getByTestId('scan-deviation-result');
    await expect(result).toBeVisible({ timeout: 30_000 });
    expect(Number(await result.getAttribute('data-usual'))).toBeLessThan(0.12);
    await shot('built');
    await page.evaluate(() => (globalThis as unknown as { partbuddy: { design: { undo(): Promise<void> } } }).partbuddy.design.undo());
    await expect(page.getByTestId('structure-body')).toHaveCount(0);
    await expect(page.getByTestId('structure-sketch')).toHaveCount(0);
    // The same through the assistant's tool, from the place read on the section.
    await page.getByTestId('structure-scan').click();
    await scanTool(page, 'face');
    await page.getByTestId('scan-control-skip').click();
    await showAssistant(page);
    await page.getByRole('textbox', { name: 'Message to the assistant' }).fill(`Ask the scan ${JSON.stringify({ action: 'freeform', point: [6, -7, 40], from: 30, body: 'Handle' })}`);
    await page.keyboard.press('Enter');
    await expect(page.getByText(/Lofted "Handle"[^]*Measured: 95 % of this part of the scan within 0\.(0\d|1[01]?) mm/)).toBeVisible({ timeout: 60_000 });
  } finally {
    await launched.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});
