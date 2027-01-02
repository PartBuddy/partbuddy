import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

import { RECOMMENDED_VERSION } from '../src/main/solidcraft/engineVersion';
import { MAX_MATERIALS } from '../src/shared/contract';
import { MATERIAL_CATALOG } from '../src/shared/materialCatalog';
import { FakeSolidCraft } from '../test/fakeSolidCraft';
import { forceRenderError } from './crash';
import { countViewportPixels } from './pixels';
import { scanTool } from './scanTools';
import { cameraOf, cameraSettled, drawnBodies, openFaceTool, watchWebGl } from './view';
import { holdStatus, launchApp, lookAgain, projectTab, showAssistant, type LaunchedApp } from './launch';

/**
 * What axe finds against WCAG 2.2 AA, in `include` or the whole window. Dialogs, menus and the chat
 * fade in; without motion axe measures them at rest, not text still half transparent (CI flakes on a
 * busy runner, 2026-11-08). Legacy mode runs axe in the page itself; Electron has no helper page.
 */
async function axeAtRest(page: Page, include?: string): Promise<string[]> {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // At rest also means no colour still fading: Export, enabled as the model came, read 3.34:1 in its 120 ms fade when
  // nothing held the renderer any more (PR #755). Reduced motion does not stop a transition already running.
  await page.evaluate(async () => {
    type Running = { effect: { getComputedTiming(): { endTime?: number | string } } | null; finished: Promise<unknown> };
    const { document } = globalThis as unknown as { document: { getAnimations(): Running[] } };
    await Promise.all(document.getAnimations().filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity).map((animation) => animation.finished.catch(() => undefined)));
  });
  const builder = new AxeBuilder({ page }).setLegacyMode(true).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']);
  const results = await (include ? builder.include(include) : builder).analyze();
  await page.emulateMedia({ reducedMotion: null });
  return results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

/**
 * Hovers a control and waits for its tooltip. React Aria opens tooltips on hover only after a pointer was pressed
 * (interaction modality "pointer"); a press on the empty status bar gives it one without changing anything.
 */
async function hoverTip(page: Page, target: ReturnType<Page['getByTestId']>) {
  await page.locator('footer').click({ position: { x: 2, y: 2 } });
  await target.hover();
  return page.getByRole('tooltip');
}

let launched: LaunchedApp | null = null;
let fake: FakeSolidCraft | null = null;

test.afterEach(async () => {
  await launched?.close();
  await fake?.stop();
  launched = null;
  fake = null;
});

async function connectedApp(): Promise<{ app: LaunchedApp; fake: FakeSolidCraft }> {
  launched = await launchApp();
  fake = new FakeSolidCraft({ controlDir: launched.controlDir });
  await fake.start();
  await lookAgain(launched.page);
  return { app: launched, fake };
}

// The window's security policy refuses it there, and only the packaged app's test saw that (2027-01-01).
test('the window starts without WebAssembly, which only the workers may load', () => {
  const folder = join(__dirname, '..', 'out', 'renderer', 'assets');
  const loads = readdirSync(folder).filter((file) => file.endsWith('.js') && readFileSync(join(folder, file), 'utf8').includes('WebAssembly.instantiate'));
  expect(loads.length).toBeGreaterThan(0);
  expect(loads.filter((file) => !file.includes('.worker-'))).toEqual([]);
});

test('the mirrored model appears and follows design changes', async () => {
  const { app, fake: solidcraft } = await connectedApp();
  const { page } = app;
  const webGl = await watchWebGl(page);
  await expect(page.getByTestId('connection-status')).toHaveAttribute('data-revision', '1');
  // The state in words, not only the dot's colour (UI 2027, A11); SolidCraft's version where the program tells one
  // (the test's stand-in does not) and the model's revision on hover.
  await expect(page.getByTestId('connection-status')).toHaveText('SolidCraft connected');
  await expect(await hoverTip(page, page.getByTestId('connection-status'))).toHaveText('Revision 1');
  await page.mouse.move(0, 0);
  await expect(page.getByTestId('design-name')).toHaveText('Cable clip');
  await expect(page.getByTestId('mesh-summary')).toContainText('1 body · 41 faces');

  // A click on the middle of the part selects a face and shows its SolidCraft name.
  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('viewport not visible');
  // The first frames may still be framing the camera, so the click is repeated until it hits.
  await expect(async () => {
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByTestId('selected-face')).toHaveAttribute('data-name', /^F\d+:/, { timeout: 1000 });
  }).toPass({ timeout: 45_000 });
  // The selection goes with the next message to the assistant, as a short note.
  // A readable name; SolidCraft's name stays on hover and goes to the assistant (polish round 2).
  await expect(page.getByTestId('composer-selection')).toHaveText(/Selected face goes with the message: (Plane|Cylinder Ø [\d.]+ mm|Surface) · CableClip/);

  solidcraft.change();
  await expect(page.getByTestId('connection-status')).toHaveAttribute('data-revision', '2');
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');

  // A further revision draws with the shaders it has: the edges and the start page picture compiled theirs
  // again for each one, which held up the renderer for seconds on a loaded runner (13 November 2026).
  // Once a picture is drawn, both have made theirs.
  await expect.poll(async () => (await webGl()).pictures, { timeout: 30_000 }).toBeGreaterThan(0);
  const before = await webGl();
  solidcraft.change();
  await expect(page.getByTestId('viewer')).toHaveAttribute('data-revision', '3', { timeout: 15_000 });
  // The picture follows the new model after a quiet time (`PREVIEW_DELAY_MS`, useProjectPreview): one drawn now is of revision 3.
  const shown = await webGl();
  await expect.poll(async () => (await webGl()).pictures, { timeout: 30_000 }).toBeGreaterThan(shown.pictures);
  const after = await webGl();
  // A lost context links everything again: named apart, so that is not taken for this.
  expect({ linked: after.linked - before.linked, lost: after.lost - before.lost }).toEqual({ linked: 0, lost: 0 });
});

test('the view draws only while something changes or moves (issue 484)', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  await cameraSettled(page, 15_000);
  // three counts every render of the view's renderer, the cube's and triad's small scenes included.
  const frames = () =>
    page.evaluate(() => {
      const canvas = (globalThis as unknown as { document: { querySelector(s: string): { __r3f?: () => { gl: { info: { render: { frame: number } } } } } | null } }).document.querySelector('[data-testid="viewport"] canvas');
      return canvas?.__r3f?.().gl.info.render.frame ?? -1;
    });
  // The start page picture and the soft light come a moment after the part; then the view rests.
  await expect.poll(async () => {
    const before = await frames();
    await page.waitForTimeout(1000);
    return (await frames()) - before;
  }, { timeout: 30_000 }).toBe(0);

  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('viewport not visible');
  const before = await frames();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 10; i += 1) await page.mouse.move(box.x + box.width / 2 + i * 15, box.y + box.height / 2);
  await page.mouse.up();
  await expect.poll(async () => (await frames()) - before).toBeGreaterThan(3);
});

test('the settings say what the view draws with, and the frame counters show over the view (issue 484)', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  await expect(page.getByTestId('viewport-stats')).toHaveCount(0);
  await page.getByTestId('settings').click();
  const dialog = page.getByTestId('settings-dialog');
  await page.getByTestId('settings-viewport').click();
  // The tests draw with SwiftShader (launch.ts): the CPU, said as such.
  const graphics = dialog.getByTestId('settings-graphics');
  await expect(graphics).toContainText('WebGL 2');
  await expect(graphics).toContainText('CPU (software)');
  expect(await axeAtRest(page, '[data-testid="settings-dialog"]')).toEqual([]);
  // The search results, with no section marked beside them (audit N-04), pass as well.
  await dialog.getByTestId('settings-search').fill('graphics');
  await expect(dialog.getByTestId('settings-search-results')).toBeVisible();
  expect(await axeAtRest(page, '[data-testid="settings-dialog"]')).toEqual([]);
  await dialog.getByTestId('settings-search').fill('');
  await dialog.getByTestId('settings-viewport-stats').click();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  const stats = page.getByTestId('viewport-stats');
  await expect(stats).toBeVisible();
  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('viewport not visible');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 20; i += 1) {
    await page.mouse.move(box.x + box.width / 2 + i * 10, box.y + box.height / 2);
    await page.waitForTimeout(30);
  }
  await expect(stats).not.toHaveAttribute('data-fps', '0');
  await page.mouse.up();
  await expect(stats).toContainText(/Triangles\s*[1-9]/);
  // At rest the view draws nothing, and the counter says so.
  await expect(stats).toHaveAttribute('data-fps', '0', { timeout: 10_000 });
});

test('the display quality picks a level from the graphics and changes resolution, smoothed edges and shadow of the view at once (issue 484)', async () => {
  // Only against hanging: it builds the view anew for each level, and on a busy server every click took up to 12 s.
  test.setTimeout(240_000);
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  const look = () =>
    page.evaluate(() => {
      type Gl = { getContextAttributes(): { antialias: boolean } | null };
      type State = { gl: Gl & { getContext(): Gl }; scene: { getObjectByName(name: string): unknown } };
      const canvas = (globalThis as unknown as { document: { querySelector(s: string): { dataset: { smoothing?: string }; __r3f?: () => State } | null } }).document.querySelector('[data-testid="viewport"] canvas');
      const state = canvas?.__r3f?.();
      // Balanced and quality smooth in the composer (UI 2027 B2): the context itself draws without MSAA. Their soft contact shadow (B3) is a mesh of its own.
      return state && canvas ? { antialias: state.gl.getContext().getContextAttributes()?.antialias ?? null, smoothing: canvas.dataset.smoothing, shadows: state.scene.getObjectByName('contact shadow') !== undefined } : null;
    });
  // Automatic by default; the tests draw with SwiftShader (launch.ts), so it picks performance and says why.
  await expect.poll(look).toEqual({ antialias: false, smoothing: 'none', shadows: false });
  const dialog = page.getByTestId('settings-dialog');
  const note = dialog.getByTestId('settings-viewport-quality-auto');
  const open = async () => {
    await page.getByTestId('settings').click();
    await page.getByTestId('settings-viewport').click();
  };
  const choose = async (label: string) => {
    await open();
    await dialog.getByTestId('settings-viewport-quality').getByText(label, { exact: true }).click();
    if (label !== 'Automatic') await expect(note).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  };
  await open();
  await expect(note).toHaveText('Automatic – Performance, CPU (software)');
  await page.keyboard.press('Escape');
  await choose('Balanced');
  await expect.poll(look).toEqual({ antialias: false, smoothing: 'composer-msaa', shadows: true });
  await choose('Automatic');
  await expect.poll(look).toEqual({ antialias: false, smoothing: 'none', shadows: false });
  await choose('Performance');
  await expect.poll(look).toEqual({ antialias: false, smoothing: 'none', shadows: false });
  // The new canvas still shows the part and can be picked.
  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('viewport not visible');
  await expect(async () => {
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByTestId('selected-face')).toHaveAttribute('data-name', /^F\d+:/, { timeout: 1000 });
  }).toPass({ timeout: 30_000 });
  await choose('Quality');
  await expect.poll(look).toEqual({ antialias: false, smoothing: 'composer-msaa', shadows: true });

  // The projection and display mode the view starts with (A14) show at once in the view.
  await open();
  await dialog.getByTestId('settings-projection').getByText('Orthographic', { exact: true }).click();
  const mode = dialog.getByTestId('settings-display-mode').getByRole('button');
  await mode.click();
  await page.getByRole('option', { name: 'Wireframe' }).click();
  await expect(mode).toContainText('Wireframe');
  await expect(mode).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('projection')).toHaveAttribute('data-selected', 'true');
  await page.getByTestId('display-mode').click();
  await expect(page.getByRole('menuitemradio', { name: /Wireframe/ })).toHaveAttribute('aria-checked', 'true');
});

test('the graphics card and drawing without it are chosen in the settings and apply after a restart (issue 484)', async () => {
  launched = await launchApp();
  const { page } = launched;
  await page.getByTestId('settings').click();
  await page.getByTestId('settings-viewport').click();
  const dialog = page.getByTestId('settings-dialog');
  const hint = dialog.getByTestId('settings-graphics-restart');
  await expect(dialog.getByTestId('setting-gpuPreference-restart')).toBeVisible();
  await expect(hint).toHaveCount(0);
  const gpu = dialog.getByTestId('settings-gpu-preference');
  await gpu.getByRole('button').click();
  await page.getByRole('option', { name: 'High performance' }).click();
  await expect(hint).toBeVisible();
  // Back to what PartBuddy started with: nothing waits for a restart.
  await gpu.getByRole('button').click();
  await page.getByRole('option', { name: 'Automatic' }).click();
  await expect(hint).toHaveCount(0);
  await dialog.getByTestId('settings-software-rendering').click();
  await expect(hint).toBeVisible();
  await page.keyboard.press('Escape');
  // Kept: the settings open with it again.
  await page.getByTestId('settings').click();
  await page.getByTestId('settings-viewport').click();
  await expect(dialog.getByTestId('settings-graphics-restart')).toBeVisible();
});

test('the user undoes, redoes and exports without the assistant (ADR 0016)', async () => {
  launched = await launchApp();
  fake = new FakeSolidCraft({ controlDir: launched.controlDir });
  fake.undoDepth = 1;
  await fake.start();
  const { page, app } = launched;
  await lookAgain(page);
  await expect(page.getByTestId('connection-status')).toHaveAttribute('data-revision', '1');

  const undo = page.getByRole('button', { name: 'Undo' });
  const redo = page.getByRole('button', { name: 'Redo' });
  await expect(undo).toBeEnabled();
  await expect(redo).toBeDisabled();
  // Nothing is grey without a reason (UI 2027, A3): the locked button names it on hover and on keyboard focus,
  // with its keys, and stays out of reach of a click.
  const tooltip = page.getByRole('tooltip');
  const saysWhy = async () => {
    await expect(tooltip).toContainText('Redo');
    await expect(tooltip.getByTestId('tooltip-reason')).toHaveText('Nothing to redo');
    await expect(tooltip.locator('kbd kbd')).toHaveText(['Ctrl', 'Y']);
  };
  await hoverTip(page, redo);
  await saysWhy();
  await page.mouse.move(0, 0);
  await expect(tooltip).toHaveCount(0);
  await undo.focus();
  await page.keyboard.press('Tab');
  await expect(redo).toBeFocused();
  await saysWhy();
  await expect(redo).toHaveAttribute('aria-describedby', /.+/);
  expect(await axeAtRest(page, '[data-testid="design-actions"]')).toEqual([]);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('connection-status')).toHaveAttribute('data-revision', '1');
  await undo.click();
  await expect(page.getByTestId('connection-status')).toHaveAttribute('data-revision', '2', { timeout: 15_000 });
  await expect(undo).toBeDisabled();
  await expect(redo).toBeEnabled();
  // Ctrl+Y redoes, also from the keyboard.
  // Clear of the project panel's divider, which reaches 20 px into the view (UI 2027, A10).
  await page.getByTestId('viewport').click({ position: { x: 40, y: 200 } });
  await page.keyboard.press('Control+y');
  await expect(page.getByTestId('connection-status')).toHaveAttribute('data-revision', '3', { timeout: 15_000 });
  await expect(undo).toBeEnabled();
  // The light of revision 3 first: until it is there an export asks (audit X-1).
  await expect(page.getByTestId('print-check')).toHaveAttribute('data-revision', '3', { timeout: 15_000 });
  await expect(page.getByTestId('print-check')).not.toHaveAttribute('data-measuring');

  // The save dialog is the system's; the test answers it with a file in its own folder.
  const target = join(mkdtempSync(join(tmpdir(), 'partbuddy-e2e-export-')), 'clip.3mf');
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = () => Promise.resolve({ canceled: false, filePath });
  }, target);
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByTestId('export-3mf').click();
  await expect(page.getByTestId('notice')).toHaveText('Saved as clip.3mf');
  // The notice leads to the file (usability U-07; Explorer stays shut in tests).
  await page.getByTestId('notice-reveal').click();
  await expect(page.getByTestId('notice')).toHaveCount(0);
  expect(readFileSync(target, 'utf8')).toBe('fake 3mf');
  rmSync(dirname(target), { recursive: true, force: true });

  // "Open in SolidCraft" exists only while PartBuddy runs SolidCraft without a window.
  await expect(page.getByRole('button', { name: 'Open in SolidCraft' })).toHaveCount(0);
});

test('edges and vertices can be picked, and the view switches projection and standard views (M1a)', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('viewport not visible');
  const bar = page.getByTestId('selection-bar');
  // The camera frames the part as it arrives; points scanned before it stands still miss the part.
  await cameraSettled(page);

  // Scan across the middle of the part until an edge is under the pointer.
  const findKind = async (kind: string, points: { x: number; y: number }[]) => {
    for (const point of points) {
      await page.mouse.click(point.x, point.y);
      // Read without waiting: the bar is hidden while nothing is selected.
      const found = (await bar.count()) > 0 ? await bar.getAttribute('data-kind') : null;
      if (found === kind) return point;
    }
    return null;
  };
  const row = Array.from({ length: 200 }, (_, i) => ({ x: box.x + box.width * 0.2 + i * 3, y: box.y + box.height / 2 }));
  const edgeAt = await findKind('edge', row);
  expect(edgeAt, 'an edge on the middle row').not.toBeNull();
  await expect(page.getByTestId('selected-face')).toHaveAttribute('data-name', /^F\d+:[^|]+\|F\d+:/);
  await expect(page.getByTestId('selected-face')).toHaveText(/^Edge [\d.]+ mm$/);
  await expect(bar).toContainText(/Length/);
  await expect(page.getByTestId('composer-selection')).toHaveText(/Selected edge goes with the message: Edge [\d.]+ mm · CableClip/);
  await page.screenshot({ path: test.info().outputPath('edge-selected.png') });
  // Once, on the first pick: what the dock is for; "Got it" puts it away for good.
  await expect(page.getByTestId('dock-hint')).toBeVisible();
  await page.getByTestId('dock-hint-ok').click();
  await expect(page.getByTestId('dock-hint')).toHaveCount(0);
  // Folded to its head the dock leaves the part free, and opens again.
  await page.getByTestId('hud-fold').click();
  await expect(page.getByTestId('hud-wish')).toHaveCount(0);
  await expect(page.getByTestId('selected-face')).toBeVisible();
  await page.getByTestId('hud-fold').click();
  await expect(page.getByTestId('hud-wish')).toBeVisible();

  const grid: { x: number; y: number }[] = [];
  for (let y = 0.3; y <= 0.7; y += 0.025) for (let x = 0.25; x <= 0.75; x += 0.0125) grid.push({ x: box.x + box.width * x, y: box.y + box.height * y });
  expect(await findKind('vertex', grid), 'a visible vertex').not.toBeNull();
  await expect(page.getByTestId('composer-selection')).toHaveText(/Selected vertex goes with the message: Vertex · CableClip/);

  // Ctrl adds the edge: their distance shows at once from the view, SolidCraft's exact value when it answers.
  if (edgeAt) {
    await page.keyboard.down('Control');
    await page.mouse.click(edgeAt.x, edgeAt.y);
    await page.keyboard.up('Control');
    await expect(page.getByTestId('hud-measure')).toContainText(/Distance [\d.,]+ mm/);
    // Ctrl again takes it away; the vertex stays.
    await page.keyboard.down('Control');
    await page.mouse.click(edgeAt.x, edgeAt.y);
    await page.keyboard.up('Control');
    await expect(page.getByTestId('hud-measure')).toHaveCount(0);
  }

  // Shift+F fits the selection: the camera moves in on the vertex (viewport CAD round).
  const before = await cameraOf(page);
  await page.keyboard.press('Shift+F');
  await page.waitForTimeout(1200);
  const fitted = await cameraOf(page);
  expect(before && fitted).toBeTruthy();
  if (before && fitted) {
    const distance = (c: { position: number[]; target: number[] }) => Math.hypot(...c.position.map((v, i) => v - (c.target[i] ?? 0)));
    expect(distance(fitted)).toBeLessThan(distance(before));
  }

  // Escape clears the selection; a click into empty space too.
  await page.keyboard.press('Escape');
  await expect(bar).toBeHidden();

  // Orthographic projection with the 5 key, front view with 1.
  await page.keyboard.press('5');
  await expect(page.getByTestId('projection')).toHaveAttribute('data-selected', 'true');
  await page.keyboard.press('1');
  await page.waitForTimeout(800);
  expect(await countViewportPixels(page, '--cs-viewer-edge')).toBeGreaterThan(200);
  await page.screenshot({ path: test.info().outputPath('ortho-front.png') });
  await page.getByTestId('view-home').click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: test.info().outputPath('ortho-iso.png') });
  // The view cube: a click on its front face turns the camera to look from -Y, straight on.
  const cube = await page.locator('#view-cube').boundingBox();
  expect(cube).not.toBeNull();
  if (cube) {
    await page.getByTestId('view-home').click();
    await page.waitForTimeout(1200);
    await page.locator('#view-cube [data-face="front"] button').nth(4).click();
    await page.waitForTimeout(1500);
    const front = await cameraOf(page);
    expect(front && front.position[1] < front.target[1] && Math.abs(front.position[0] - front.target[0]) < 1 && Math.abs(front.position[2] - front.target[2]) < 1).toBe(true);
  }
  // Ctrl+1 looks from the back: the camera stands on the +Y side of what it looks at.
  await page.keyboard.press('Control+1');
  await page.waitForTimeout(1200);
  const back = await cameraOf(page);
  expect(back && back.position[1] > back.target[1]).toBe(true);
  // "Ansicht von oben" in the chat turns the camera as its key does, without a model turn (issue #446).
  const composer = page.getByRole('textbox', { name: 'Message to the assistant' });
  await composer.fill('Ansicht von oben');
  await composer.press('Enter');
  await page.waitForTimeout(1200);
  const top = await cameraOf(page);
  expect(top && top.position[2] > top.target[2] && Math.abs(top.position[0] - top.target[0]) < 1 && Math.abs(top.position[1] - top.target[1]) < 1).toBe(true);
  await expect(composer).toHaveValue('');
  await expect(page.getByTestId('assistant-text')).toHaveCount(0);
});

test('the view highlights the faces a step changed and can follow them', async () => {
  const { app, fake: solidcraft } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  // Triangles and mirror time are details for the curious, in the tooltip of the summary.
  await expect(await hoverTip(page, page.getByTestId('mesh-summary'))).toHaveText(/triangles · transferred in [\d,]+ ms$/);
  await page.mouse.move(0, 0);
  await expect(page.getByTestId('live-changes')).toBeHidden();

  // Each revision is mirrored in turn; under a busy CI runner that takes more than the default 5 s.
  solidcraft.change({ moveFaces: ['F1:+z', 'F1:-z'] });
  await expect(page.getByTestId('viewer')).toHaveAttribute('data-revision', '2', { timeout: 15_000 });
  await expect(page.getByTestId('live-changes')).toHaveText('2 faces changed');
  // The camera's follow toggle sits under the view cube.
  const follow = page.getByRole('button', { name: 'Camera follows changes' });
  await follow.click();
  await expect(follow).toHaveAttribute('aria-pressed', 'true');

  // Moving the faces back is a change again; a revision without geometry changes clears it.
  solidcraft.change();
  await expect(page.getByTestId('viewer')).toHaveAttribute('data-revision', '3', { timeout: 15_000 });
  await expect(page.getByTestId('live-changes')).toHaveText('2 faces changed');
  solidcraft.change();
  await expect(page.getByTestId('viewer')).toHaveAttribute('data-revision', '4', { timeout: 15_000 });
  await expect(page.getByTestId('live-changes')).toBeHidden();
});


test('a sketch without a body is drawn in the view (#21)', async () => {
  launched = await launchApp();
  fake = new FakeSolidCraft({ controlDir: launched.controlDir });
  fake.bodies = [];
  fake.sketches = [{ id: 1, name: 'Curves', visible: true }];
  fake.activeSketch = 1;
  await fake.start();
  const { page } = launched;
  await lookAgain(page);
  await expect(page.getByTestId('sketch-summary')).toHaveText('1 sketch · editing Curves');
  await expect(page.getByTestId('viewer')).toHaveAttribute('data-sketches', '1');
  await expect(page.getByTestId('viewport')).toBeVisible();
  await expect(page.getByTestId('mesh-summary')).toBeHidden();
  await expect(page.getByText('No body in the part')).toBeHidden();
  // The sketch is drawn: the canvas shows sketch-coloured pixels (software WebGL, so wait for frames).
  await expect(async () => {
    expect(await countViewportPixels(page, '--cs-viewer-sketch')).toBeGreaterThan(200);
  }).toPass({ timeout: 45_000 });
  await page.screenshot({ path: test.info().outputPath('sketch-only.png') });

  // Finishing the sketch and consuming it in a feature hides it, as SolidCraft does.
  fake.bodies = ['CableClip'];
  fake.sketches = [{ id: 1, name: 'Curves', visible: false }];
  fake.activeSketch = null;
  fake.change();
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  await expect(page.getByTestId('viewer')).toHaveAttribute('data-sketches', '0');
  await expect(page.getByTestId('sketch-summary')).toBeHidden();
});

test('a crashed interface says so and offers a reload instead of a blank window (UI 2027, A0c)', async () => {
  launched = await launchApp();
  const { page } = launched;
  await expect(page.getByTestId('connection-status')).toBeVisible();
  await forceRenderError(page);
  const screen = page.getByTestId('crash-screen');
  await expect(screen).toBeVisible();
  await expect(screen.getByRole('heading', { name: 'The interface crashed' })).toBeVisible();
  await expect(screen.getByRole('button', { name: 'Reload' })).toBeFocused();
  await expect(screen.getByRole('button', { name: 'Show log file' })).toBeVisible();
  // React empties its container afterwards; the screen lives outside it and stays.
  await page.waitForTimeout(500);
  await expect(screen).toBeVisible();
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.waitForTimeout(300);
    await page.screenshot({ path: test.info().outputPath(`crash-screen-${scheme}.png`) });
  }
});

test('a picked hole wall offers a standard part (UI 2027, A0c)', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('1 body');
  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('viewport not visible');
  const found = async () => (await page.getByTestId('action-part').count()) > 0;
  // The cable clip's mount holes: click across the view until a hole wall is picked.
  for (let y = 0.3; y <= 0.75 && !(await found()); y += 0.03) {
    for (let x = 0.2; x <= 0.8 && !(await found()); x += 0.015) {
      await page.keyboard.press('Escape');
      await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
      await page.waitForTimeout(40);
    }
  }
  // The tool opens; its form needs SolidCraft's parts library, which the stand-in does not have.
  await expect(page.getByTestId('action-part')).toBeEnabled();
  await page.getByTestId('action-part').click();
  await expect(page.getByTestId('part-panel')).toBeVisible();
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.waitForTimeout(300);
    await page.screenshot({ path: test.info().outputPath(`part-panel-${scheme}.png`) });
  }
});

test('a tool of a face opens on the first click after another one was open, and the keyboard goes back to it', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('1 body');
  await cameraSettled(page);
  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('viewport not visible');
  const flat = async () => (await page.getByTestId('block-tile-screwHole').count()) > 0 && (await page.getByTestId('action-extrude').count()) > 0;
  for (let y = 0.3; y <= 0.75 && !(await flat()); y += 0.05) {
    for (let x = 0.2; x <= 0.8 && !(await flat()); x += 0.05) {
      await page.keyboard.press('Escape');
      await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
      await page.waitForTimeout(40);
    }
  }
  const at = await pickFlatFace(page);
  // Each button is clicked once: a click that opens nothing is the fault.
  await page.getByTestId('action-extrude').click();
  await expect(page.getByTestId('action-field')).toBeVisible();
  // Esc goes back to the list, with the face still picked and the keyboard where it was.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('action-field')).toHaveCount(0);
  await expect(page.getByTestId('action-extrude')).toBeFocused();
  await page.getByTestId('block-tile-logo').click();
  await expect(page.getByTestId('block-form')).toBeVisible();
  await page.getByTestId('block-cancel').click();
  await expect(page.getByTestId('block-form')).toHaveCount(0);
  await page.getByTestId('action-extrude').click();
  await expect(page.getByTestId('action-field')).toBeVisible();
  // Another change from the 3D view's menu takes the open one's place.
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await page.getByTestId('view-tool-action.hole').click();
  await expect(page.getByTestId('face-tools')).toHaveAttribute('data-tool-open', 'hole');
  await expect(page.getByTestId('hole-position')).toBeVisible();
  // Esc goes to the list from a form without a field of its own to start in, and with the focus in the view.
  await openFaceTool(page, 'block-tile-screwHole');
  await expect(page.getByTestId('block-form')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('block-tile-screwHole')).toBeFocused();
  await page.getByTestId('action-mirror').click();
  await page.getByTestId('viewer').focus();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('face-tools-list')).toBeVisible();

  // The search finds by name and explanation; what it does not know goes to the assistant or into a note.
  const search = page.getByTestId('hud-ask');
  await search.fill('honey');
  await expect(page.locator('[data-testid="face-tools-list"] [data-tool]').first()).toHaveAttribute('data-tool', 'honeycomb');
  await search.press('ArrowDown');
  await expect(page.getByTestId('action-honeycomb')).toBeFocused();
  await search.fill('');
  await expect(search).toBeFocused();
  await expect(page.getByTestId('action-extrude')).toBeVisible();
  await search.fill('a lid with my name');
  await expect(page.getByTestId('hud-do')).toBeVisible();
  await expect(page.getByTestId('hud-note')).toBeVisible();
  await search.press('Escape');
  await expect(search).toHaveValue('');
  // Esc in the list puts the project back.
  await search.press('Escape');
  await expect(page.getByTestId('face-tools')).toHaveCount(0);
  await expect(page.getByTestId('project-tab-structure')).toBeVisible();
});

test('a face stays picked with its tools while a note is saved, changed and deleted, and goes with a change of the part', async () => {
  const { app, fake } = await connectedApp();
  const { page } = app;
  let metadata: Record<string, unknown> = {};
  fake.answers['document.metadata'] = () => ({ metadata });
  fake.answers['document.metadata.set'] = ({ values }) => {
    metadata = Object.fromEntries(Object.entries({ ...metadata, ...(values as Record<string, unknown>) }).filter(([, value]) => value !== null));
    setTimeout(() => {
      fake.change();
    }, 0);
    return {};
  };
  await expect(page.getByTestId('mesh-summary')).toContainText('1 body');
  await pickFlatFace(page);
  const name = (await page.getByTestId('selected-face').getAttribute('data-name')) ?? '';
  // Each revision is waited for, drawn: what is picked went with it, not with the command.
  const stays = async (revision: number) => {
    await expect(page.getByTestId('viewer')).toHaveAttribute('data-revision', String(revision), { timeout: 15_000 });
    await expect(page.getByTestId('selected-face')).toHaveAttribute('data-name', name);
    await expect(page.getByTestId('face-tools')).toBeVisible();
  };
  await page.getByTestId('hud-ask').fill('Wall 2 mm here');
  await page.getByTestId('hud-note').click();
  await expect(page.getByTestId('note-pin')).toHaveCount(1);
  await stays(2);
  await page.getByTestId('note-pin').click();
  await page.getByTestId('note-edit-start').click();
  await page.getByTestId('note-edit').getByRole('textbox').fill('Wall 3 mm here');
  await page.keyboard.press('Control+Enter');
  await expect(page.getByTestId('note-text')).toHaveText('Wall 3 mm here');
  await stays(3);
  await page.getByTestId('note-delete').click();
  await expect(page.getByTestId('note-pin')).toHaveCount(0);
  await stays(4);

  fake.change({ moveFaces: ['F1:+z'] });
  await expect(page.getByTestId('viewer')).toHaveAttribute('data-revision', '5', { timeout: 15_000 });
  await expect(page.getByTestId('selected-face')).toHaveCount(0);
  await expect(page.getByTestId('face-tools')).toHaveCount(0);
});

test('a click beside the part with Ctrl, Shift or Cmd keeps what is picked, a plain one lets go of it', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('1 body');
  // Narrow, where the part moves once a face's tools open and the second click easily misses it.
  await windowSize(app, 1024, 768);
  await expect(page.getByTestId('project-rail')).toBeVisible();
  await pickFlatFace(page);
  const name = (await page.getByTestId('selected-face').getAttribute('data-name')) ?? '';
  await cameraSettled(page);
  const click = async (x: number, y: number, key?: string) => {
    const view = await page.getByTestId('viewport').boundingBox();
    if (!view) throw new Error('viewport not visible');
    if (key) await page.keyboard.down(key);
    await page.mouse.click(view.x + view.width * x, view.y + view.height * y);
    if (key) await page.keyboard.up(key);
    await page.waitForTimeout(200);
  };
  for (const key of ['Control', 'Shift', 'Meta']) {
    await click(0.5, 0.9, key);
    await expect(page.getByTestId('selected-face'), key).toHaveAttribute('data-name', name);
    await expect(page.getByTestId('face-tools'), key).toBeVisible();
  }
  // The same spot without a key: nothing is there, so nothing stays picked.
  await click(0.5, 0.9);
  await expect(page.getByTestId('selected-face')).toHaveCount(0);

  // After a miss the next click with Ctrl adds to the face still picked.
  await pickFlatFace(page);
  await cameraSettled(page);
  await click(0.5, 0.9, 'Control');
  const both = page.getByTestId('hud-count');
  for (const [x, y] of [[0.5, 0.5], [0.45, 0.55], [0.55, 0.45], [0.6, 0.5], [0.4, 0.5], [0.55, 0.6]] as const) {
    await click(x, y, 'Control');
    if (await both.isVisible()) break;
  }
  await expect(both).toHaveText(/2/);
});

test("a face's tools take the chat's place in a narrow window and give it back", async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('1 body');
  await windowSize(app, 1024, 768);
  await expect(page.getByTestId('panel-assistant')).toBeVisible();
  // Folded for the narrow window: until then both panels are open and the view between them is half as wide (CI, 2027-01-02).
  await expect(page.getByTestId('project-rail')).toBeVisible();
  await pickFlatFace(page);
  await expect(page.getByTestId('face-tools')).toBeVisible();
  await expect(page.getByTestId('panel-assistant')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('panel-assistant')).toBeVisible();
  await expect(page.getByTestId('project-rail')).toBeVisible();
  // An edge has its tools in the view: the chat comes back for it too.
  await pickFlatFace(page);
  await expect(page.getByTestId('panel-assistant')).toBeHidden();
  // A face met on the way makes the view wider, so the spots are looked for with the chat there again.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('panel-assistant')).toBeVisible();
  await pickEdge(page, async () => {
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('panel-assistant')).toBeVisible();
  });
  await expect(page.getByTestId('panel-assistant')).toBeVisible();
});

test('the drag arrow of a small hole sits beside it and still changes the diameter when pulled (Nachtrag Zieh-Griff-Reste)', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('1 body');
  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('viewport not visible');
  const arrow = page.getByTestId('dimension-arrow');
  // Moved off its foot by the hole's outline (gripShift): a translate other than 0 0.
  const moved = async () => (await arrow.count()) > 0 && /translate\((?!0px, 0px)/.test((await arrow.getAttribute('style')) ?? '');
  // The cable clip's mount holes: click across the view until a hole wall with a moved arrow is picked.
  for (let y = 0.3; y <= 0.75 && !(await moved()); y += 0.03) {
    for (let x = 0.2; x <= 0.8 && !(await moved()); x += 0.015) {
      await page.keyboard.press('Escape');
      await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
      await page.waitForTimeout(40);
    }
  }
  expect(await moved(), 'a hole wall with its arrow beside the hole').toBe(true);
  const field = page.getByTestId('dimension-field').getByRole('textbox');
  const before = Number(await field.inputValue());
  const turn = Number(/rotate\((-?[\d.e-]+)rad\)/.exec((await arrow.locator('div').first().getAttribute('style')) ?? '')?.[1] ?? Number.NaN);
  expect(Number.isFinite(turn), 'the arrow faces out of the hole').toBe(true);
  const grip = await arrow.boundingBox();
  if (!grip) throw new Error('arrow not visible');
  const [gx, gy] = [grip.x + grip.width / 2, grip.y + grip.height / 2];
  await page.screenshot({ path: test.info().outputPath('moved-arrow.png') });
  await page.mouse.move(gx, gy);
  await page.mouse.down();
  for (let i = 1; i <= 10; i += 1) await page.mouse.move(gx + Math.cos(turn) * 6 * i, gy + Math.sin(turn) * 6 * i);
  await page.screenshot({ path: test.info().outputPath('dragged-arrow.png') });
  // Out of the hole makes it wider, in whole mm (a diameter: 2 mm for each mm the wall moves).
  await expect.poll(async () => Number(await field.inputValue())).toBeGreaterThan(before);
  expect(Number.isInteger(Number(await field.inputValue()))).toBe(true);
  await page.mouse.up();
});

test('the start page says when the project list cannot be read and loads it again (UI 2027, A0)', async () => {
  launched = await launchApp({ env: { PARTBUDDY_START_PAGE: '1' } });
  const { app, page } = launched;
  await expect(page.getByTestId('home-page')).toBeVisible();
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('project:list');
    ipcMain.handle('project:list', () => {
      throw new Error('projects folder not readable');
    });
  });
  await page.reload();
  await expect(page.getByTestId('home-load-failed')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('home-empty')).toHaveCount(0);
  // The keyboard reaches "Try again" from the folder button, with its focus ring in the pictures.
  await page.getByTestId('home-load-failed-retry').focus();
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('home-load-folder')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByTestId('home-load-failed-retry')).toBeFocused();
  // The folder is named; the raw message only under "Details" (A7). The templates stay: they need no folder.
  await expect(page.getByTestId('home-load-failed')).toContainText(/project folder .+ cannot be read/);
  await expect(page.getByTestId('home-load-failed')).not.toContainText('projects folder not readable');
  await expect(page.getByTestId('home-templates')).toBeVisible();
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.waitForTimeout(300);
    await page.screenshot({ path: test.info().outputPath(`home-load-failed-${scheme}.png`) });
  }
  await page.emulateMedia({ colorScheme: 'light' });
  // "Change folder" opens the setting where the projects folder is chosen.
  await page.getByTestId('home-load-folder').click();
  await expect(page.getByTestId('settings-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-dialog')).toBeHidden();
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('project:list');
    ipcMain.handle('project:list', () => []);
  });
  await page.getByTestId('home-load-failed-retry').click();
  await expect(page.getByTestId('home-load-failed')).toHaveCount(0);
});

test('a drawn sketch asks before it is discarded, an untouched one closes at once (UI 2027, A0)', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  const pad = page.getByTestId('sketch-pad');
  await page.getByTestId('composer-sketch-open').click();
  await pad.getByTestId('sketch-sheet-free').click();
  await pad.getByTestId('sketch-tool-line').click();
  const box = await pad.getByTestId('sketch-canvas').boundingBox();
  if (!box) throw new Error('sketch canvas not visible');
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.4);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.4, { steps: 8 });
  await page.mouse.up();
  // Seen, not only heard: the scale is optional (AS-299).
  await expect(pad.getByTestId('sketch-scale')).toHaveAccessibleName(/^1 square \(optional\) =/);
  // Without a mouse (AS-342): an arrow picks the last element, the next ones move it.
  await pad.getByTestId('sketch-tool-select').click();
  const canvas = pad.getByTestId('sketch-canvas');
  await canvas.focus();
  await page.keyboard.press('ArrowDown');
  await expect(canvas).toHaveAttribute('data-selected', '0');
  await page.keyboard.press('ArrowDown');
  await expect(pad.getByTestId('sketch-undo')).not.toHaveAttribute('aria-disabled', 'true');
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.waitForTimeout(300);
    await page.screenshot({ path: test.info().outputPath(`sketch-keys-${scheme}.png`) });
  }
  await page.emulateMedia({ colorScheme: 'light' });
  // The first Escape may only drop a picked line; the next one asks.
  const ask = page.getByTestId('sketch-discard');
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(ask).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.waitForTimeout(300);
    await page.screenshot({ path: test.info().outputPath(`sketch-discard-${scheme}.png`) });
  }
  await page.emulateMedia({ colorScheme: 'light' });
  await ask.getByRole('button', { name: 'Keep drawing' }).click();
  await expect(ask).toBeHidden();
  await expect(pad).toBeVisible();
  await pad.getByRole('button', { name: 'Cancel' }).click();
  await page.getByTestId('sketch-discard-confirm').click();
  await expect(pad).toBeHidden();

  await page.getByTestId('composer-sketch-open').click();
  await expect(pad).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(pad).toBeHidden();
  await expect(ask).toHaveCount(0);
});

test('a new chat puts the conversation away with an undo, earlier chats bring one back, a discarded waiting message comes back (A15a)', async () => {
  launched = await launchApp();
  const { app, page } = launched;
  // The project's chats as the main process keeps them (chatArchive.test); here its answers, recorded.
  const open = { version: 1, savedAt: '2026-12-01T09:30:00.000Z', items: [{ kind: 'user', text: 'A hook for the wall' }, { kind: 'assistant', text: 'Here is the hook.' }] };
  await app.evaluate(({ ipcMain }, chat) => {
    const calls: string[] = [];
    Object.assign(globalThis, { chatCalls: calls });
    const id = 'chat-1764581400000';
    const handlers: Record<string, (event: unknown, request: { id?: string }) => unknown> = {
      'chat:load': () => chat,
      'chat:save': () => undefined,
      'chat:new': () => {
        calls.push('new');
        return id;
      },
      'chat:earlier': () => [{ id, savedAt: chat.savedAt, title: 'A hook for the wall' }],
      'chat:reopen': (_event, request) => {
        calls.push(`reopen ${request.id ?? ''}`);
        return chat;
      },
    };
    for (const [channel, handle] of Object.entries(handlers)) {
      ipcMain.removeHandler(channel);
      ipcMain.handle(channel, handle);
    }
  }, open);
  fake = new FakeSolidCraft({ controlDir: launched.controlDir });
  await fake.start();
  await lookAgain(page);
  const earlier = page.getByTestId('earlier-session');
  await expect(earlier).toBeVisible({ timeout: 15_000 });
  const shots = async (name: string) => {
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.waitForTimeout(300);
      await page.screenshot({ path: test.info().outputPath(`${name}-${scheme}.png`) });
    }
    await page.emulateMedia({ colorScheme: 'light' });
  };
  await shots('chat-head');

  // A new chat: the conversation goes, the notice brings it back.
  await page.getByTestId('chat-new').click();
  await expect(earlier).toHaveCount(0);
  await expect(page.getByTestId('notice')).toHaveText('New chat started');
  await expect(page.getByTestId('chat-new')).toHaveAttribute('aria-disabled', 'true');
  // Undo before the pictures: the notice goes after 10 s, and on a busy server two pictures took longer.
  await page.getByTestId('notice-undo').click();
  await expect(earlier).toBeVisible();

  // The earlier chats, newest first, by their first request.
  await page.getByTestId('chat-history').click();
  const entry = page.getByTestId('chat-history-entry');
  await expect(entry).toContainText('A hook for the wall');
  await shots('chat-history');
  await entry.click();
  await expect(entry).toHaveCount(0);
  expect(await app.evaluate(() => (globalThis as unknown as { chatCalls: string[] }).chatCalls)).toEqual(['new', 'reopen chat-1764581400000', 'reopen chat-1764581400000']);
  await expect(earlier).toBeVisible();

  // The notice once more for its pictures; the chat comes back from the earlier ones.
  await page.getByTestId('chat-new').click();
  await expect(page.getByTestId('notice')).toHaveText('New chat started');
  await shots('chat-new-notice');
  await page.getByTestId('chat-history').click();
  await entry.click();
  await expect(earlier).toBeVisible();

  // While the assistant works a new chat waits, and a message written meanwhile waits too; discarded, Undo brings it back.
  const state = await page.evaluate(() => (globalThis as unknown as { partbuddy: { agent: { status: () => Promise<{ selected: string; agents: { agent: string; state: string }[] }> } } }).partbuddy.agent.status());
  const busy = { ...state, agents: state.agents.map((agent) => (agent.agent === state.selected ? { ...agent, state: 'busy' } : agent)) };
  await app.evaluate(({ BrowserWindow }, next) => BrowserWindow.getAllWindows()[0]?.webContents.send('agent:status-changed', next), busy);
  await expect(page.getByTestId('chat-new')).toHaveAttribute('aria-disabled', 'true');
  await page.getByRole('textbox', { name: 'Message to the assistant' }).fill('Make it 2 mm thicker');
  await page.getByTestId('composer-queue').click();
  const queued = page.getByTestId('chat-queued');
  await expect(queued).toContainText('Make it 2 mm thicker');
  await page.getByTestId('chat-queued-drop').click();
  await expect(queued).toHaveCount(0);
  await expect(page.getByTestId('notice')).toHaveText('Waiting message discarded');
  await page.getByTestId('notice-undo').click();
  await expect(queued).toContainText('Make it 2 mm thicker');
  await page.getByTestId('chat-queued-drop').click();
  await expect(page.getByTestId('notice')).toHaveText('Waiting message discarded');
  await shots('chat-queued-dropped');
});

/**
 * Versions need the engine PartBuddy runs without a window (ADR 0016); the test's stand-in is the window. The
 * window is told it runs headless, with the state it has otherwise.
 */
async function asHeadless(app: LaunchedApp): Promise<void> {
  await holdStatus(app, { engine: 'headless' });
  await expect(app.page.getByTestId('versions-button')).not.toHaveAttribute('aria-disabled', 'true');
}

test('notes: the card edits and deletes, the notice undoes it, the list changes a note without a place, pins hide (UI 2027, A18)', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('design-name')).toHaveText('Cable clip');
  // The calls the notes lead to, recorded in place of the notes service.
  await app.app.evaluate(({ ipcMain }) => {
    const calls: string[] = [];
    Object.assign(globalThis, { noteCalls: calls });
    for (const channel of ['notes:delete', 'notes:dismiss', 'notes:restore', 'notes:edit']) {
      ipcMain.removeHandler(channel);
      ipcMain.handle(channel, (_event, request: { id: string; text?: string }) => {
        calls.push(`${channel} ${request.id}${request.text ? ` ${request.text}` : ''}`);
      });
    }
  });
  const calls = () => app.app.evaluate(() => (globalThis as unknown as { noteCalls: string[] }).noteCalls);
  const base = { kind: 'face', body: 'CableClip', target: 'F1', world: [0, 0, 0], normal: [0, 0, 1], created: '2026-12-05T10:00:00Z' };
  await app.app.evaluate(({ BrowserWindow }, state) => BrowserWindow.getAllWindows()[0]?.webContents.send('notes:changed', state), {
    documentId: null,
    notes: [
      { ...base, id: 'note01', text: 'Wall 2 mm here', status: 'attached', own: true },
      { ...base, id: 'note03', text: 'Hole lost its face', status: 'orphaned', own: true },
    ],
    restorable: [{ id: 'note02', text: 'Old hint', target: null }],
    unreadable: 0,
  });
  await projectTab(page, 'notes');
  const rows = page.getByTestId('note-row');
  await expect(rows).toHaveCount(2);
  // Only the note that needs something has a second line: where it stands.
  await expect(page.getByTestId('note-status')).toHaveCount(1);
  await expect(page.getByTestId('note-status')).toHaveText(/Lost its place/);

  // A click opens the card at the pin and marks the row; the focus stays in the list.
  await rows.first().click();
  const card = page.getByTestId('note-card');
  await expect(card).toBeVisible();
  await expect(rows.first()).toHaveAttribute('aria-selected', 'true');
  await expect(rows.first()).toBeFocused();
  // Deleting asks nothing: the notice offers to undo it.
  await card.getByTestId('note-delete').click();
  await expect.poll(calls).toEqual(['notes:delete note01']);
  await expect(page.getByTestId('notice')).toHaveText('“Wall 2 mm here” deleted.');
  await page.getByTestId('notice-undo').click();
  await expect.poll(calls).toEqual(['notes:delete note01', 'notes:restore note01']);

  // A note without a place has no pin, but F2 changes it in the list (audit NO-032); Escape leaves it as it was.
  await rows.nth(1).focus();
  await page.keyboard.press('F2');
  const field = page.getByTestId('note-row-edit-text');
  await expect(field).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(field).toHaveCount(0);
  // The focus is back on the row, so F2 goes on from there.
  await expect(rows.nth(1)).toBeFocused();
  await page.keyboard.press('F2');
  await field.fill('Hole moved to the lid');
  await page.keyboard.press('Control+Enter');
  await expect.poll(calls).toEqual(['notes:delete note01', 'notes:restore note01', 'notes:edit note03 Hole moved to the lid']);

  // The pins go and come back with the toggle; hidden, no card stays open.
  await rows.first().click();
  await expect(card).toBeVisible();
  await expect(page.getByTestId('note-pin')).toHaveCount(1);
  await page.getByTestId('note-pins-toggle').click();
  await expect(page.getByTestId('note-pin')).toHaveCount(0);
  await expect(card).toHaveCount(0);
  await page.getByTestId('note-pins-toggle').click();
  await expect(page.getByTestId('note-pin')).toHaveCount(1);
  // A pin's card takes the focus (audit NO-002).
  await page.getByTestId('note-pin').click();
  await expect(card).toBeFocused();
  expect(await axeAtRest(page, '[data-testid="notes-tree"]')).toEqual([]);

  // Discarding a note undo removed takes it out of the restore list for good: asked first.
  await page.getByTestId('note-dismiss').click();
  const discard = page.getByTestId('note-dismiss-dialog');
  await expect(discard).toContainText('“Old hint” leaves the list to restore.');
  await expect(discard.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.getByTestId('note-dismiss-confirm').click();
  await expect.poll(calls).toContain('notes:dismiss note02');
});

test('versions: a list by day beside the chosen one, compare, name in place, restore after a question (UI 2027, A18)', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('design-name')).toHaveText('Cable clip');
  const now = Date.now();
  await app.app.evaluate(({ ipcMain }, created) => {
    const calls: string[] = [];
    const list = [
      { id: 'v-lid', created: created - 1000, reason: 'manual', label: 'Before the lid', preview: null },
      { id: 'v-export', created: created - 2000, reason: 'export', label: '', preview: null },
      { id: 'v-old', created: created - 2 * 86_400_000, reason: 'assistant', label: '', preview: null },
    ];
    Object.assign(globalThis, { versionCalls: calls, versionList: list });
    // A call without a request (the list) arrives without one.
    const handle = (channel: string, answer: () => unknown) => {
      ipcMain.removeHandler(channel);
      ipcMain.handle(channel, (_event, request: { id?: string; label?: string } | undefined) => {
        calls.push(`${channel} ${request?.id ?? ''}${request?.label ? ` ${request.label}` : ''}`.trim());
        return answer();
      });
    };
    handle('project:versions', () => list);
    handle('project:compare-version', () => ({
      bodies: [{ body: 'CableClip', status: 'changed', volumeBefore: 100, volumeAfter: 120, addedMm3: 20, removedMm3: 0, movedMm: 0, grams: [1.3, 1.5], regions: [{ side: 'added', volume: 20, center: [0, 0, 0] }] }],
    }));
    handle('project:name-version', () => undefined);
    handle('project:restore-version', () => undefined);
  }, now);
  const calls = () => app.app.evaluate(() => (globalThis as unknown as { versionCalls: string[] }).versionCalls);
  await asHeadless(app);
  await page.getByTestId('versions-button').click();
  const dialog = page.getByTestId('versions-dialog');
  await expect(dialog).toBeVisible();
  const rows = dialog.getByTestId('version');
  await expect(rows).toHaveCount(3);
  // Two days, newest first; the newest is chosen and shown beside the list.
  await expect(dialog.getByTestId('versions-day')).toHaveCount(2);
  await expect(rows.first()).toHaveAttribute('aria-selected', 'true');
  await expect(dialog.getByTestId('version-label')).toHaveText('Before the lid');
  expect(await axeAtRest(page, '[data-testid="versions-dialog"]')).toEqual([]);

  // The arrow keys choose; the detail follows.
  await rows.first().focus();
  await page.keyboard.press('ArrowDown');
  await expect(rows.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(dialog.getByTestId('version-label')).toHaveText('At export');

  // Milestones only: the named one; then all again.
  await dialog.getByTestId('versions-milestones').click();
  await expect(rows).toHaveCount(1);
  await dialog.getByTestId('versions-milestones').click();
  await expect(rows).toHaveCount(3);

  // Compare shows the difference below and hides it again (audit SH-138).
  await rows.nth(1).click();
  await dialog.getByTestId('version-compare').click();
  await expect(dialog.getByTestId('version-change')).toHaveText(/CableClip.*20 mm³ added/);
  await expect(dialog.getByTestId('version-compare')).toHaveText('Hide comparison');
  // With the mass the line is longer than the dialog: it wraps, and the name keeps its room.
  const detail = dialog.getByTestId('version-detail');
  expect(await detail.evaluate((element: { scrollWidth: number; clientWidth: number }) => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(await dialog.getByText('CableClip', { exact: true }).evaluate((element: { scrollWidth: number; clientWidth: number }) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await dialog.getByTestId('version-compare').click();
  await expect(dialog.getByTestId('version-change')).toHaveCount(0);

  // "More": an automatic version is kept as a milestone; Escape ends the form, not the dialog (audit SH-151).
  const more = async () => {
    await dialog.getByTestId('version-more').click();
    await page.getByTestId('version-rename').click();
    await expect(dialog.getByTestId('version-rename-input')).toBeFocused();
  };
  await more();
  await page.keyboard.press('Escape');
  await expect(dialog.getByTestId('version-rename-input')).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await more();
  await dialog.getByTestId('version-rename-input').fill('First print');
  await page.keyboard.press('Enter');
  await expect.poll(calls).toContain('project:name-version v-export First print');

  // Restore asks first, the safe choice focused; then the dialog closes with a notice.
  await dialog.getByTestId('version-restore').click();
  const ask = page.getByTestId('version-restore-dialog');
  await expect(ask).toHaveAttribute('role', 'alertdialog');
  await expect(ask).toContainText('keeps the current state as a version first');
  await expect(ask.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.getByTestId('version-restore-confirm').click();
  await expect.poll(calls).toContain('project:restore-version v-export');
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('notice')).toContainText('The version is open again');

  // Ctrl+H opens the versions again with the newest chosen, not the one chosen before (as Fusion's or Onshape's history).
  await app.app.evaluate(() => {
    (globalThis as unknown as { versionList: unknown[] }).versionList.unshift({ id: 'v-restore', created: Date.now(), reason: 'restore', label: '', preview: null });
  });
  await page.keyboard.press('Control+h');
  await expect(dialog).toBeVisible();
  await expect(rows).toHaveCount(4);
  await expect(rows.first()).toHaveAttribute('aria-selected', 'true');
  await expect(dialog.getByTestId('version-label')).toHaveText('Before restoring');
  // "Show on the model" closes them and lights up the changed faces (W6, SH-143).
  await dialog.getByTestId('version-compare').click();
  await dialog.getByTestId('version-change-show').click();
  await expect(dialog).toBeHidden();
  // The view says what the colour means, here only material added (W6b). Read before the picture: the light goes out
  // after 6 s, and a busy runner took longer than that for the picture alone (run 53147442088).
  await expect(page.getByTestId('version-shown-legend')).toContainText('added or changed');
  await expect(page.getByTestId('version-shown-removed')).toHaveCount(0);
  await expect.poll(() => countViewportPixels(page, '--cs-viewer-changed', 30)).toBeGreaterThan(100);
});

test('versions: a failed read says so and reads again, an empty list says what to do (UI 2027, A18)', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('design-name')).toHaveText('Cable clip');
  await app.app.evaluate(({ ipcMain }) => {
    let tries = 0;
    ipcMain.removeHandler('project:versions');
    ipcMain.handle('project:versions', () => {
      tries += 1;
      if (tries === 1) throw new Error('EBUSY: resource busy or locked');
      return [];
    });
  });
  await asHeadless(app);
  await page.getByTestId('versions-button').click();
  const dialog = page.getByTestId('versions-dialog');
  await expect(dialog.getByTestId('versions-load-failed')).toContainText('The versions could not be read.');
  await dialog.getByTestId('versions-load-failed-retry').click();
  await expect(dialog.getByTestId('versions-empty')).toContainText('Type a name above');
  // The save button says why it waits for a name.
  await expect(dialog.getByTestId('version-save')).toHaveAttribute('aria-disabled', 'true');
});

test('a failure says what happened and what to do, the raw message only under Details (UI 2027, A5)', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('design-name')).toHaveText('Cable clip');
  await app.app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('design:export');
    ipcMain.handle('design:export', () => {
      throw new Error("EBUSY: resource busy or locked, open 'Cable clip.3mf'");
    });
  });
  await page.getByTestId('export').click();
  await page.getByTestId('export-3mf').click();
  // A red print check asks first; the export goes on.
  const go = page.getByTestId('export-confirm-go');
  if (await go.isVisible().catch(() => false)) await go.click();
  const notice = page.getByTestId('notice');
  await expect(notice).toHaveText('Export failed. The file is locked or read-only. Close it in other programs or choose another place.');
  // The way on: the save dialog again, for another place.
  await expect(page.getByTestId('notice-retry')).toHaveText('Choose another place');
  await expect(page.getByRole('alert').filter({ has: notice })).toBeVisible();
  await expect(page.getByTestId('notice-detail')).toHaveCount(0);
  // Bottom right of the view, left of the chat (UI 2027 concept, section 10).
  const card = await page.getByTestId('notice-card').boundingBox();
  const chat = await page.getByTestId('assistant-panel').boundingBox();
  if (!card || !chat) throw new Error('notice or chat not visible');
  expect(card.x + card.width).toBeLessThanOrEqual(chat.x);
  expect(card.x + card.width).toBeGreaterThan(chat.x - 40);
  // The keyboard reaches "Details" and the close button.
  await page.getByTestId('notice-details').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('notice-detail')).toContainText('EBUSY: resource busy or locked');
  await expect(page.getByTestId('notice-details')).toHaveAttribute('aria-expanded', 'true');
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.waitForTimeout(300);
    await page.screenshot({ path: test.info().outputPath(`notice-error-${scheme}.png`) });
  }
  await page.emulateMedia({ colorScheme: 'light' });
  // A failure stays until it is closed.
  await page.waitForTimeout(7500);
  await expect(notice).toBeVisible();
  await page.getByTestId('notice-close').focus();
  await page.keyboard.press('Enter');
  await expect(notice).toHaveCount(0);
});

test('the camera keeps a growing design in view until the user moves it', async () => {
  // The assistant starts with a small sketch; what follows is much larger.
  launched = await launchApp();
  fake = new FakeSolidCraft({ controlDir: launched.controlDir });
  fake.bodies = [];
  fake.sketches = [{ id: 1, name: 'Curves', visible: true }];
  fake.activeSketch = 1;
  fake.sketchScale = 0.15;
  await fake.start();
  const { page } = launched;
  await lookAgain(page);
  await expect(page.getByTestId('viewer')).toHaveAttribute('data-sketches', '1');
  // Curves of a new revision are drawn in the colour of changes. One shot of the view per look, counted twice:
  // a shot took seconds on a loaded runner, and four per look let one look use up the 30 s (13 November 2026).
  const curves = ['--cs-viewer-sketch', '--cs-viewer-changed'];
  const sketchPixels = async () => {
    const png = await page.getByTestId('viewport').screenshot();
    return { all: await countViewportPixels(page, curves, 40, { png }), edge: await countViewportPixels(page, curves, 40, { png, border: 8 }) };
  };

  // The small first sketch fills the view instead of sitting as a speck in its middle.
  await expect(async () => {
    const pixels = await sketchPixels();
    expect(pixels.all).toBeGreaterThan(1500);
    expect(pixels.edge).toBe(0);
  }).toPass({ timeout: 30_000 });
  await page.getByTestId('viewport').screenshot({ path: test.info().outputPath('small-sketch.png') });

  // The design grows twentyfold: the camera follows, nothing touches the edges of the view.
  fake.sketchScale = 3;
  fake.change();
  await expect(page.getByTestId('viewer')).toHaveAttribute('data-revision', '2');
  await expect(async () => {
    const pixels = await sketchPixels();
    expect(pixels.all).toBeGreaterThan(1500);
    expect(pixels.edge).toBe(0);
  }).toPass({ timeout: 30_000 });
  await page.getByTestId('viewport').screenshot({ path: test.info().outputPath('grown-sketch.png') });

  // Once the user turns the view, the camera is theirs: growing further does not move it, so the
  // doubled sketch runs out of the view.
  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('viewport not visible');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.9);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 30, box.y + box.height * 0.9, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(1000);
  fake.sketchScale = 6;
  fake.change();
  await expect(page.getByTestId('viewer')).toHaveAttribute('data-revision', '3');
  await page.waitForTimeout(1500);
  expect((await sketchPixels()).edge).toBeGreaterThan(0);
});

/** The house tooltip of a tree row (A16: no native title), its lines as shown: focus and pointer leave first, then it hovers the row. */
async function rowTip(page: Page, row: Locator): Promise<string> {
  // A string: the e2e project has no DOM types.
  await page.evaluate('document.activeElement?.blur()');
  await page.mouse.move(0, 0);
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await row.hover();
  const tip = page.getByRole('tooltip');
  await expect(tip).toBeVisible();
  return (await tip.innerText()).trim();
}

test('an assumed size keeps the print check yellow until the user confirms it', async () => {
  const { app, fake: solidcraft } = await connectedApp();
  const { page } = app;
  const user = { source: 'user' as const, error: null, favorite: false, unit: 'mm', used_by: [] };
  solidcraft.parameters = [
    { ...user, name: 'tiefe', expression: '8.5 mm', value: 8.5, comment: '[Halter] Handytiefe [assumed]' },
    { ...user, name: 'breite', expression: '40 mm', value: 40, comment: '[Halter] Breite' },
  ];
  solidcraft.change();
  const light = page.getByTestId('print-check');
  await expect(light).toHaveAttribute('data-status', 'warn', { timeout: 15_000 });
  await projectTab(page, 'parameters');
  await expect(page.locator('[data-testid="parameter"][data-name="tiefe"]').getByTestId('parameter-assumed')).toHaveText('assumed');
  await expect(page.getByTestId('parameter-assumed')).toHaveCount(1);
  await light.click();
  const finding = page.locator('[data-testid="check-finding"][data-kind="assumed"]');
  await expect(finding).toContainText('1 size is only assumed');
  await expect(finding.getByTestId('check-assumed')).toHaveText(/Handytiefe8.5 mm/);
  expect(await axeAtRest(page, '[data-testid="print-check-panel"]')).toEqual([]);
  await page.screenshot({ path: test.info().outputPath('check-assumed.png') });
  await finding.getByRole('button', { name: 'It is right: Handytiefe' }).click();
  await expect(finding).toHaveCount(0, { timeout: 15_000 });
  expect(solidcraft.parameters.map((parameter) => parameter.comment)).toEqual(['[Halter] Handytiefe', '[Halter] Breite']);
  await expect(page.getByTestId('parameter-assumed')).toHaveCount(0);
});

test('the parameter panel lists the design parameters and changes a length with a preview first', async () => {
  const { app, fake: solidcraft } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('connection-status')).toHaveAttribute('data-revision', '1');
  const user = { source: 'user' as const, error: null, favorite: false, comment: '', unit: 'mm' };
  solidcraft.parameters = [
    { ...user, name: 'wand', expression: 'breite / 10', value: 4, used_by: ['d3'] },
    { ...user, name: 'breite', expression: '40 mm', value: 40, favorite: true, comment: 'Plate width [30..60]', used_by: ['d1', 'wand'] },
    // A size the assistant snapped to the printer (2026-11-07): the table names it instead of showing the mark.
    { ...user, name: 'boden', expression: '1 mm', value: 1, comment: 'Floor [auto 5×layer]', used_by: ['d3'] },
  ];
  solidcraft.change();

  // The parameters are a tab of the project panel (UI 2027, A10), one list without a head.
  await projectTab(page, 'parameters');
  const panel = page.getByTestId('parameters');
  await expect(panel).toHaveAccessibleName('Parameters (3)');
  // Favourites first, one row each (label, value, unit); comment, name, range and formula show in the row's tooltip.
  const rows = panel.getByTestId('parameter');
  await expect(rows.first()).toHaveAttribute('data-name', 'breite');
  await expect(rows.first()).toHaveAccessibleName('Favourite Plate width 40 mm');
  expect(await rowTip(page, rows.first())).toBe('Plate width\nIn formulas: breite\nRange 30 to 60 mm');
  // A formula waits folded under "Computed" (decided 2026-11-14).
  const wandRow = panel.locator('[data-testid="parameter"][data-name="wand"]');
  await expect(wandRow).toHaveCount(0);
  await panel.getByRole('treeitem', { name: 'Computed (1)' }).click();
  expect(await rowTip(page, wandRow)).toMatch(/^= breite \/ 10\n/);
  const floorRow = panel.locator('[data-testid="parameter"][data-name="boden"]');
  expect(await rowTip(page, floorRow)).toBe("Floor\nIn formulas: boden\nChosen by the assistant, follows the printer's nozzle and layer height");
  await page.mouse.move(0, 0);
  await expect(panel.getByRole('textbox')).toHaveCount(0);
  // A formula stays as it is: a double click opens no field.
  await wandRow.dblclick();
  await expect(panel.getByRole('textbox', { name: /^Change / })).toHaveCount(0);

  // A double click opens the value; a favourite with a range brings its slider while it is edited.
  await rows.first().dblclick();
  const field = panel.getByRole('textbox', { name: 'Change Plate width in mm' });
  await expect(field).toHaveValue('40');
  await expect(field).toBeFocused();
  await expect(panel.getByRole('slider', { name: 'Plate width, slider' })).toBeVisible();
  await field.fill('70');
  await expect(panel.getByText('Outside the intended range 30 to 60')).toBeVisible();

  // Typing tries the value in SolidCraft for the ghost; the design stays as it is.
  const ghosts = solidcraft.exports.length;
  await field.fill('50');
  await expect(panel.getByText('Preview in the view – Enter changes it, Esc cancels')).toBeVisible();
  await expect.poll(() => solidcraft.exports.length).toBeGreaterThan(ghosts);
  await page.screenshot({ path: test.info().outputPath('parameters-preview.png') });
  expect(solidcraft.parameters.find((entry) => entry.name === 'breite')?.value).toBe(40);

  await field.press('Enter');
  await expect.poll(() => solidcraft.parameters.find((entry) => entry.name === 'breite')?.value).toBe(50);
  await expect(rows.first()).toHaveAccessibleName('Favourite Plate width 50 mm');
  await expect(rows.first()).toBeFocused();

  // F2 opens it again; a value SolidCraft cannot build is refused before Enter; Escape keeps the current value.
  await page.keyboard.press('F2');
  await field.fill('2000');
  await expect(panel.getByText('SolidCraft cannot build this value. Try another one.')).toBeVisible();
  await field.press('Escape');
  await expect(field).toHaveCount(0);
  await expect(rows.first()).toHaveAccessibleName('Favourite Plate width 50 mm');

  // The user setting a snapped size makes it theirs: the mark goes, so a printer change leaves it alone.
  await floorRow.dblclick();
  const floor = panel.getByRole('textbox', { name: 'Change Floor in mm' });
  await floor.fill('2');
  await expect(panel.getByText('Preview in the view – Enter changes it, Esc cancels')).toBeVisible();
  await floor.press('Enter');
  await expect.poll(() => solidcraft.parameters.find((entry) => entry.name === 'boden')?.comment).toBe('Floor');
  // After typing, React Aria waits for the pointer before a hover shows a tooltip; keyboard focus shows it at once.
  await expect(floorRow).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowDown');
  // The tooltip of the row above may still be fading out (data-exiting); only the one that stays counts.
  await expect.poll(() => page.locator('[role="tooltip"]:not([data-exiting])').innerText()).toBe('Floor\nIn formulas: boden');
});

/** A stand like Manuel's "Monitor Halter Sim-Lab" (14 November 2026): many sizes, many formulas. */
function manyParameters(grouped: boolean) {
  const user = { source: 'user' as const, error: null, favorite: false, used_by: [] };
  const groups = ['Monitor', 'Kopf', 'Fuß', 'Arm'];
  return Array.from({ length: 88 }, (_, i) => {
    const group = groups[i % groups.length] ?? '';
    const formula = i % 3 === 2;
    const label = `${group}-Maß ${String(i + 1)}`;
    return {
      ...user,
      name: `${group.toLowerCase().replace('ß', 'ss')}_${String(i + 1)}`,
      expression: formula ? `p_${String(i - 1)} / 2` : `${String(10 + i)} mm`,
      value: formula ? (9 + i) / 2 : 10 + i,
      unit: 'mm',
      comment: grouped ? `[${group}] ${label}` : label,
    };
  });
}

test('the parameter panel groups many parameters, folds formulas and keeps every section in sight', async () => {
  const { app, fake: solidcraft } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('connection-status')).toHaveAttribute('data-revision', '1');
  const panel = page.getByTestId('parameters');
  const tree = page.getByRole('tree', { name: 'Structure' });

  // A design from before: no groups, the 59 values in one list, the 29 formulas folded at its end.
  solidcraft.parameters = manyParameters(false);
  solidcraft.change();
  await projectTab(page, 'parameters');
  await expect(panel).toHaveAccessibleName('Parameters (88)');
  await expect(panel.getByTestId('parameters-group')).toHaveCount(0);
  await expect(panel.getByTestId('parameter')).toHaveCount(59);
  await expect(panel.getByRole('treeitem', { name: 'Computed (29)' })).toHaveAttribute('aria-expanded', 'false');
  // The label in place of the name, which shows on hover.
  await expect(panel.getByTestId('parameter').first()).toHaveAccessibleName('Monitor-Maß 1 10 mm');
  // Structure, timeline, parameters and notes are the tabs of the project panel; the list scrolls in its tab.
  await expect(page.getByRole('tablist', { name: 'Project views' }).getByRole('tab')).toHaveText(['Structure', 'Timeline', 'Parameters', 'Notes']);
  expect(await panel.evaluate((element: { scrollHeight: number; clientHeight: number; scrollWidth: number; clientWidth: number }) => element.scrollHeight > element.clientHeight)).toBe(true);
  await page.screenshot({ path: test.info().outputPath('sidebar-88-ungrouped.png') });

  // Grouped by the assistant's comments: one folder each, their formulas folded inside.
  solidcraft.parameters = manyParameters(true);
  solidcraft.change();
  const groups = panel.getByTestId('parameters-group');
  await expect(groups).toHaveCount(4);
  await expect(groups.first()).toHaveAttribute('data-group', 'Monitor');
  const monitor = panel.getByRole('treeitem', { name: 'Monitor (22)' });
  await expect(monitor).toHaveAttribute('aria-expanded', 'true');
  await expect(monitor).toHaveAttribute('aria-level', '2');
  await expect(panel.getByTestId('parameter').first()).toHaveAttribute('aria-level', '3');
  await expect(panel.getByRole('treeitem', { name: /^Computed \(\d\)$/ })).toHaveCount(4);
  await page.screenshot({ path: test.info().outputPath('sidebar-88-grouped.png') });

  // Keyboard: Left folds a group, Right opens it and goes to its first row, Left goes back to the group.
  await monitor.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(monitor).toHaveAttribute('aria-expanded', 'false');
  await expect(panel.getByTestId('parameter').first()).toHaveAttribute('data-name', 'kopf_2');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(panel.locator('[data-testid="parameter"][data-name="monitor_1"]')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(monitor).toBeFocused();
  // Fold the other three, open Monitor's formulas: a short list.
  for (const name of ['Kopf (22)', 'Fuß (22)', 'Arm (22)']) await panel.getByRole('treeitem', { name }).click();
  await groups.first().getByRole('treeitem', { name: 'Computed (7)' }).click();
  await expect(panel.getByTestId('parameter')).toHaveCount(22);
  await page.screenshot({ path: test.info().outputPath('sidebar-groups-folded.png') });

  // In the structure tab an empty section opened by the user shows its hint, kept for the next start, as the folded
  // parameter groups are. The tree scrolls as one, its section heads stick on top (decided 2026-12-08).
  await projectTab(page, 'structure');
  await expect(tree.locator('[role="treeitem"][aria-level="1"]')).toHaveText([/^Bodies/, /^Sketches/]);
  await tree.getByRole('treeitem', { name: 'Sketches (0)' }).click();
  await expect(tree.getByRole('treeitem', { name: 'Sketches (0)' })).toHaveAttribute('aria-expanded', 'true');
  await expect(tree.getByTestId('structure-empty-sketch')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('connection-status')).toHaveAttribute('data-revision', /^\d+$/);
  await projectTab(page, 'structure');
  await expect(tree.getByRole('treeitem', { name: 'Sketches (0)' })).toHaveAttribute('aria-expanded', 'true');
  await expect(tree).toHaveCSS('overflow-y', 'auto');
  await expect(page.getByTestId('bodies-body')).toHaveCSS('overflow-y', 'visible');
  await expect(tree.getByRole('treeitem', { name: /^Bodies/ })).toHaveCSS('position', 'sticky');
  await expect(page.getByTestId('bodies-resizer')).toHaveCount(0);
  expect(await axeAtRest(page, '[data-testid="structure"]')).toEqual([]);
  await projectTab(page, 'parameters');
  await expect(panel).toHaveAccessibleName('Parameters (88)');
  await expect(panel.getByRole('treeitem', { name: 'Kopf (22)' })).toHaveAttribute('aria-expanded', 'false');
  await expect(panel.getByRole('treeitem', { name: 'Monitor (22)' })).toHaveAttribute('aria-expanded', 'true');
  expect(await axeAtRest(page, '[data-testid="parameters-tree"]')).toEqual([]);

  // Real labels: a 20-character label fits beside a value of four digits and a decimal at the standard width (320 px).
  const user = { source: 'user' as const, error: null, favorite: false, used_by: [], unit: 'mm' };
  solidcraft.parameters = [
    { ...user, name: 'uw_h', expression: '370 mm', value: 370, comment: '[Monitor] Ultrawide-Höhe [300..400]' },
    { ...user, name: 'uw_w', expression: '1229.5 mm', value: 1229.5, comment: '[Monitor] Ultrawide-Breite; Datenblatt https://maker.example/uw.pdf' },
    { ...user, name: 'vesa_w', expression: '100 mm', value: 100, comment: '[Monitor] VESA-Plattenbreite' },
    { ...user, name: 'vesa_mid', expression: 'vesa_w / 2', value: 50, comment: '[Monitor] VESA-Mitte' },
    { ...user, name: 'pin_gap', expression: '42.5 mm', value: 42.5, comment: '[Gelenk] Gelenkbolzen-Abstand' },
    { ...user, name: 'tilt', expression: '12 deg', value: 12, unit: 'deg', comment: '[Gelenk] Neigung' },
    { ...user, name: 'strut_d', expression: '16 mm', value: 16, comment: '[Basis] Querstrebe Ø' },
    { ...user, name: 'wall', expression: '3.2 mm', value: 3.2, comment: '[auto 7×line] [druck] Wandstärke' },
    { ...user, name: 'screw', expression: '3.4 mm', value: 3.4, comment: '[M3] Schraubenloch' },
  ];
  solidcraft.change();
  await expect(panel).toHaveAccessibleName('Parameters (9)');
  // The printer's fitted sizes come last, after those without a group; "[M3]" is a size, not a group.
  const order = ['Monitor', 'Gelenk', 'Basis', 'Other', 'druck'];
  await expect(groups).toHaveCount(order.length);
  for (const [i, name] of order.entries()) await expect(groups.nth(i)).toHaveAttribute('data-group', name);
  // Each value shows its unit, as in the target picture ("80 mm"); an angle its °.
  await expect(panel.locator('[data-testid="parameter"][data-name="uw_h"]')).toContainText('370 mm');
  await expect(panel.locator('[data-testid="parameter"][data-name="tilt"]')).toHaveAccessibleName('Neigung 12°');
  await expect(panel.locator('[data-testid="parameter"][data-name="uw_w"]')).toHaveAccessibleName('Ultrawide-Breite Open source: maker.example 1229.5 mm');
  // Only the value with a source has its link.
  await expect(panel.getByTestId('parameter-source')).toHaveCount(1);
  await expect(panel.getByRole('link', { name: 'Open source: maker.example' })).toHaveAttribute('href', 'https://maker.example/uw.pdf');
  const label = panel.locator('[data-testid="parameter"][data-name="pin_gap"] span').first();
  await expect(label).toHaveText('Gelenkbolzen-Abstand');
  expect(await label.evaluate((element: { scrollHeight: number; clientHeight: number; scrollWidth: number; clientWidth: number }) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.screenshot({ path: test.info().outputPath('sidebar-real-labels.png') });
});

test('a body picked in the tree moves and turns by numbers typed', async () => {
  const { app, fake: solidcraft } = await connectedApp();
  const { page } = app;
  const moves: Record<string, unknown>[] = [];
  solidcraft.answers['solid.move'] = (params) => {
    moves.push(params);
    return {};
  };
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces', { timeout: 15_000 });
  await expect(page.getByTestId('move-fields')).toHaveCount(0);
  await projectTab(page, 'structure');
  await page.getByRole('tree', { name: 'Structure' }).getByTestId('structure-body').first().click();
  const fields = page.getByTestId('move-fields');
  await expect(fields).toBeVisible();
  // Nothing typed, nothing to move; the turn's axis waits for an angle.
  await expect(fields.getByTestId('move-apply')).toBeDisabled();
  await expect(fields.getByTestId('move-axis-z')).toBeDisabled();
  await fields.getByTestId('move-x').getByRole('textbox').fill('5');
  await fields.getByTestId('move-angle').getByRole('textbox').fill('90');
  await fields.getByTestId('move-angle').getByRole('textbox').blur();
  await expect(fields.getByTestId('move-axis-z')).toHaveAttribute('aria-checked', 'true');
  await fields.getByTestId('move-apply').click();
  await expect.poll(() => moves.length).toBe(1);
  expect(moves[0]).toMatchObject({ translate: [5, 0, 0], axis: [0, 0, 1], angle: '90 deg' });
  await page.screenshot({ path: test.info().outputPath('move-fields.png') });
  delete solidcraft.answers['solid.move'];
});

test('view keys wait while a dialog is open, and Esc closes a menu before it clears the selection (UI 2027, A2)', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces', { timeout: 15_000 });
  const projection = page.getByTestId('projection');
  await expect(projection).not.toHaveAttribute('data-selected', 'true');
  // With the settings open, 5 leaves the view under them as it is.
  await page.keyboard.press('Control+Comma');
  const dialog = page.getByTestId('settings-dialog');
  await expect(dialog).toBeVisible();
  await page.getByTestId('settings-general').focus();
  await page.keyboard.press('5');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(projection).not.toHaveAttribute('data-selected', 'true');
  await page.keyboard.press('5');
  await expect(projection).toHaveAttribute('data-selected', 'true');

  // A body picked in the tree: the first Esc closes the open menu only, the second clears the selection.
  await projectTab(page, 'structure');
  await page.getByRole('tree', { name: 'Structure' }).getByTestId('structure-body').first().click();
  const fields = page.getByTestId('move-fields');
  await expect(fields).toBeVisible();
  await page.getByTestId('display-mode').click();
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(fields).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(fields).toHaveCount(0);
});

test('the structure tree folds, selects, frames, renames and hides by mouse and keyboard', async () => {
  const { app, fake: solidcraft } = await connectedApp();
  const { page } = app;
  solidcraft.sketches = [{ id: 1, name: 'Curves', visible: true }];
  solidcraft.change();
  await projectTab(page, 'structure');
  const tree = page.getByRole('tree', { name: 'Structure' });
  const body = tree.getByTestId('structure-body');
  const sketch = tree.getByTestId('structure-sketch');
  // The change is mirrored first (exports and all), which takes longer on a busy runner.
  await expect(sketch).toHaveCount(1, { timeout: 15_000 });
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  await expect(tree.getByRole('treeitem', { name: 'Bodies (1)' })).toHaveAttribute('aria-expanded', 'true');
  // A section that gets its first row opens.
  await expect(tree.getByRole('treeitem', { name: 'Sketches (1)' })).toHaveAttribute('aria-expanded', 'true');
  await page.screenshot({ path: test.info().outputPath('structure-tree.png') });
  // An empty tab says so in a line and offers one action (UI 2027, A10: the parameters have a tab of their own).
  await projectTab(page, 'parameters');
  await expect(page.getByTestId('parameters-ask')).toBeVisible();
  await projectTab(page, 'structure');

  // A click selects the body, a face picked in the view marks its row; a double click frames it.
  const before = await cameraOf(page);
  await body.click();
  await expect(body).toHaveAttribute('aria-selected', 'true');
  await body.dblclick();
  await expect.poll(async () => JSON.stringify(await cameraOf(page))).not.toBe(JSON.stringify(before));

  // Arrows move between rows (bodies, sketches), Left and Right fold a section, Space hides.
  await body.focus();
  await page.keyboard.press('ArrowDown');
  const sketches = tree.getByRole('treeitem', { name: 'Sketches (1)' });
  await expect(sketches).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(sketch).toHaveCount(0);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(sketch).toBeFocused();
  await page.keyboard.press(' ');
  await expect(sketch).toHaveAttribute('data-visible', 'false', { timeout: 15_000 });
  await page.keyboard.press('ArrowLeft');
  await expect(sketches).toBeFocused();

  // F2 renames a body in place.
  await body.focus();
  await page.keyboard.press('F2');
  await tree.getByTestId('tree-rename').fill('Clip');
  await page.keyboard.press('Enter');
  await expect(body).toHaveAttribute('aria-label', 'Clip', { timeout: 15_000 });
  expect(solidcraft.bodies).toEqual(['Clip']);

  // The context menu's symbol row hides it in the view only (B8): no revision, still mirrored and printed. Shift+F10
  // opens the menu from the keyboard, grouped (A4), with the keys of the register; the list does not repeat the symbol row.
  await body.click({ button: 'right' });
  await page.getByTestId('tree-tool-visibility').click();
  await expect(body).toHaveAttribute('data-visible', 'false');
  await expect(body).toHaveAttribute('data-printed', 'true');
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  // The menu closed and gave the focus back before the keys open it again (a late focus return took it, 1 in 4 runs).
  const treeMenu = page.getByTestId('tree-menu');
  await expect(treeMenu).toHaveCount(0);
  await body.focus();
  await page.keyboard.press('Shift+F10');
  await expect(treeMenu).toBeVisible();
  await expect(treeMenu.getByText('View', { exact: true })).toBeVisible();
  await expect(page.getByTestId('tree-tool-rename')).toBeVisible();
  await expect(page.getByTestId('tree-tool-isolate')).toBeVisible();
  await expect(treeMenu.getByRole('menuitem', { name: 'Rename' })).toHaveCount(0);
  await expect(treeMenu.getByRole('menuitem', { name: 'Zoom to fit' })).toBeVisible();
  await expect(treeMenu.getByRole('menuitem', { name: 'Delete' })).toHaveAttribute('aria-keyshortcuts', 'Delete');
  await expect(treeMenu.getByRole('menuitem').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(treeMenu).toHaveCount(0);
  await expect(body).toBeFocused();

  // A symbol's tooltip is open: one Esc still closes the menu, not the tooltip alone.
  await body.click({ button: 'right' });
  await expect(treeMenu).toBeVisible();
  await page.getByTestId('tree-tool-rename').hover();
  await expect(page.getByRole('tooltip')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(treeMenu).toHaveCount(0);
  await expect(body).toBeFocused();

  // In the view: Alt+H shows every body again, H hides the picked one, I brings it back as the only one.
  await page.getByTestId('viewport').hover();
  await page.keyboard.press('F6');
  await page.keyboard.press('Alt+H');
  await expect(body).toHaveAttribute('data-visible', 'true');
  await page.keyboard.press('h');
  await expect(body).toHaveAttribute('data-visible', 'false');
  await page.keyboard.press('i');
  await expect(body).toHaveAttribute('data-visible', 'true');

  // "Don't print" is the design's: SolidCraft hides it, so it is neither mirrored nor printed; the eye prints it again.
  await body.click({ button: 'right' });
  await page.getByRole('menuitem', { name: "Don't print", exact: true }).click();
  await expect(body).toHaveAttribute('data-printed', 'false', { timeout: 15_000 });
  await expect(body).toContainText('not printed');
  await page.getByTestId('structure').screenshot({ path: test.info().outputPath('structure-not-printed.png') });
  await expect(page.getByTestId('mesh-summary')).toBeHidden();
  await body.hover();
  await page.getByRole('button', { name: 'Print Clip again' }).click();
  await expect(body).toHaveAttribute('data-printed', 'true', { timeout: 15_000 });
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces', { timeout: 15_000 });
  await body.focus();

  // UI 2027, A16: a letter jumps to the next row whose name starts with it; leaving the name field keeps the name,
  // as in the explorer; the chevron at the start of a body opens its parts details.
  await page.keyboard.press('c');
  await expect(sketch).toBeFocused();
  await body.focus();
  await page.keyboard.press('F2');
  await tree.getByTestId('tree-rename').fill('Clamp');
  await page.locator('footer').click({ position: { x: 2, y: 2 } });
  await expect(body).toHaveAttribute('aria-label', 'Clamp', { timeout: 15_000 });
  await body.getByTestId('part-expand').click();
  await expect(page.getByTestId('part-details')).toBeVisible();
  expect(await axeAtRest(page, '[data-testid="structure"]')).toEqual([]);

  // B8: on a focused row H hides and I isolates that body, before the typeahead; picked in the tree while hidden, it
  // shows as a faint ghost in the view.
  await body.click();
  await page.keyboard.press('h');
  await expect(body).toHaveAttribute('data-visible', 'false');
  await expect(body).toBeFocused();
  const ghost = () => page.evaluate(`document.querySelector('[data-testid="viewport"] canvas')?.__r3f?.().scene.getObjectByName('hidden pick') !== undefined`);
  await expect.poll(ghost).toBe(true);
  await page.keyboard.press('i');
  await expect(body).toHaveAttribute('data-visible', 'true');
  await expect.poll(ghost).toBe(false);

  // A16: a sketch is renamed in place and deleted from its menu (SolidCraft's timeline.rename and timeline.delete).
  await sketch.focus();
  await page.keyboard.press('F2');
  await tree.getByTestId('tree-rename').fill('Outline');
  await page.keyboard.press('Enter');
  await expect(sketch).toHaveAttribute('aria-label', 'Outline', { timeout: 15_000 });
  // Deleting is the menu's last row, red, not in its symbol row.
  await sketch.click({ button: 'right' });
  const remove = page.getByTestId('tree-menu').getByRole('menuitem', { name: 'Delete' });
  await expect(remove).toBeVisible();
  await remove.click();
  await expect(sketch).toHaveCount(0, { timeout: 15_000 });
  // A body goes as a Remove step; the work log can bring it back. Delete on its row does what the menu row does (W4).
  await body.click({ button: 'right' });
  await expect(remove).toBeVisible();
  await expect(remove).toHaveAttribute('aria-keyshortcuts', 'Delete');
  // Esc again until the menu has the focus and closes (CI flake, #655).
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('tree-menu')).toHaveCount(0, { timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await body.focus();
  await page.keyboard.press('Delete');
  await expect(body).toHaveCount(0, { timeout: 15_000 });
  expect(solidcraft.bodies).toEqual([]);
});

test('the timeline lists the steps as rows, opens a step\'s menu by click, right click and keys, and rolls back (UI 2027, A16)', async () => {
  const { app, fake: solidcraft } = await connectedApp();
  const { page } = app;
  solidcraft.timeline = [
    { id: 1, name: 'Sketch1', type: 'Sketch', ms: 3 },
    { id: 2, name: 'Plate', type: 'ExtrudeFeature', ms: 12 },
    { id: 3, name: 'Edges', type: 'FilletFeature', warning: 'Radius larger than the edge allows', ms: 40 },
    { id: 4, name: 'Plane1', type: 'ConstructionPlane', ms: 1 },
  ];
  solidcraft.change();
  await projectTab(page, 'timeline');
  const steps = page.getByTestId('timeline-feature');
  await expect(steps).toHaveText(['Sketch 1', 'Plate', 'Edges', 'Plane1'], { timeout: 15_000 });
  await expect(steps.nth(2)).toHaveAttribute('data-state', 'warning');
  // A kind without its own text is a step, never the English type name (audit SH-493).
  await expect(steps.nth(3)).toHaveAccessibleName('Plane1, Construction plane');

  // A click opens the step's menu with its kind, the rebuild time and the problem; Esc closes it.
  await steps.nth(2).click();
  const menu = page.getByTestId('timeline-menu');
  await expect(menu).toBeVisible();
  await expect(page.getByTestId('menu-problem')).toHaveText('Radius larger than the edge allows');
  await expect(page.getByText('Rebuild < 0.1 s')).toBeVisible();
  await expect(menu.getByRole('menuitem').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(steps.nth(2)).toBeFocused();
  // One tab stop: the arrow keys move between the steps, a letter jumps to the next step starting with it.
  await page.keyboard.press('ArrowDown');
  await expect(steps.nth(3)).toBeFocused();
  await page.keyboard.press('s');
  await expect(steps.nth(0)).toBeFocused();
  await expect(steps.nth(1)).toHaveAttribute('tabindex', '-1');

  // Shift+F10 opens it from the keyboard; its values say there are none to change here.
  await page.keyboard.press('Shift+F10');
  await expect(menu.getByRole('menuitem').first()).toBeFocused();
  await page.getByTestId('timeline-tool-values').click();
  await expect(page.getByTestId('step-values-none')).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: test.info().outputPath('timeline-values.png') });
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('step-values')).toHaveCount(0);

  // A right click opens the same menu: rolling back to a step quiets the steps after it and offers "To the end".
  await steps.nth(1).click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Roll back to here' }).click();
  await expect(steps.nth(2)).toHaveAttribute('data-state', 'warning', { timeout: 15_000 });
  await expect(steps.nth(3)).toHaveAttribute('data-state', 'rolledBack');
  await expect(page.getByTestId('timeline')).toHaveAttribute('data-marker', '2');
  await page.screenshot({ path: test.info().outputPath('timeline-rolled-back.png') });
  await page.getByTestId('timeline-end').click();
  await expect(page.getByTestId('timeline')).toHaveAttribute('data-marker', 'end', { timeout: 15_000 });
  await expect(page.getByTestId('timeline-end')).toHaveCount(0);

  // Suppressing marks the step in its right column and strikes its name.
  await steps.nth(1).click();
  await page.getByTestId('timeline-tool-suppress').click();
  await expect(steps.nth(1)).toHaveAttribute('data-state', 'suppressed', { timeout: 15_000 });
  await steps.nth(1).click();
  await expect(page.getByTestId('timeline-tool-suppress')).toHaveAccessibleName('Unsuppress');
  // Esc once the focus is in the menu, so it closes the menu and nothing else.
  await expect(menu.getByRole('menuitem').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  expect(await axeAtRest(page, '[data-testid="timeline"]')).toEqual([]);

  // A16: F2 renames a step in place, the last row of its menu deletes it (timeline.rename, timeline.delete).
  await steps.nth(3).focus();
  await page.keyboard.press('F2');
  await page.getByTestId('tree-rename').fill('Mid plane');
  await page.keyboard.press('Enter');
  await expect(steps.nth(3)).toHaveText('Mid plane', { timeout: 15_000 });
  await expect(steps.nth(3)).toBeFocused();
  await steps.nth(3).click();
  await expect(menu.getByRole('menuitem', { name: 'Delete' })).toBeVisible();
  await menu.getByRole('menuitem', { name: 'Delete' }).click();
  await expect(steps).toHaveText(['Sketch 1', 'Plate', 'Edges'], { timeout: 15_000 });

  // W4: Delete on a step that later steps build on asks first, with their number and the Undo keys; Cancel keeps all.
  solidcraft.dependents = { 1: { deleted_with_it: ['Plate'], would_fail: ['Edges'] } };
  await steps.nth(0).focus();
  await page.keyboard.press('Delete');
  const ask = page.getByTestId('delete-step-dialog');
  await expect(ask).toBeVisible();
  await expect(ask).toContainText('Delete Sketch 1?');
  await expect(ask).toContainText('Also deletes 1 step built on it.');
  await expect(ask).toContainText('1 more step fails afterwards.');
  await expect(ask).toContainText('Ctrl+Z undoes the deletion.');
  await expect(page.getByTestId('delete-step-cancel')).toBeFocused();
  await page.screenshot({ path: test.info().outputPath('timeline-delete-ask.png') });
  await page.getByTestId('delete-step-cancel').click();
  await expect(ask).toHaveCount(0);
  await expect(steps).toHaveText(['Sketch 1', 'Plate', 'Edges']);
  await expect(steps.nth(0)).toBeFocused();
  // Confirming deletes it.
  await page.keyboard.press('Delete');
  await page.getByTestId('delete-step-confirm').click();
  await expect(steps).toHaveText(['Plate', 'Edges'], { timeout: 15_000 });
});

test('a named view asks for its name, keeps camera, display mode and a picture, is checked while on screen, Alt+1 brings it back, the dialog renames it (UI 2027, B9)', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  await cameraSettled(page);
  const before = await cameraOf(page);
  await page.getByTestId('saved-views').click();
  await expect(page.getByTestId('saved-view-edit')).toHaveAttribute('aria-disabled', 'true');
  await page.getByTestId('saved-view-save').click();
  // Saving asks for the name, "View 1" to type over (W5).
  const name = page.getByTestId('saved-view-new-name');
  await expect(name).toHaveValue('View 1');
  await expect(name).toBeFocused();
  await name.fill('Corner');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('saved-view-name-dialog')).toHaveCount(0);
  await page.getByTestId('saved-views').click();
  await expect(page.getByTestId('saved-view')).toHaveText(/Corner/);
  await expect(page.getByTestId('saved-view')).toHaveAttribute('aria-keyshortcuts', 'Alt+1');
  // With its picture, and checked: the camera still stands there.
  await expect(page.getByTestId('saved-view').getByTestId('menu-preview')).toBeVisible();
  await expect(page.getByTestId('saved-view')).toHaveAttribute('aria-checked', 'true');
  await page.screenshot({ path: test.info().outputPath('saved-views-current.png') });
  // Esc only once the focus is in the menu (CI flake, #655).
  await expect(page.getByTestId('saved-views-menu').locator(':focus')).toHaveCount(1);
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('saved-views-menu')).toHaveCount(0, { timeout: 1000 });
  }).toPass({ timeout: 10_000 });

  // Another look: X-ray, from the top.
  await page.keyboard.press('Shift+4');
  await page.keyboard.press('7');
  await expect.poll(async () => JSON.stringify(await cameraOf(page))).not.toBe(JSON.stringify(before));
  await cameraSettled(page);
  await page.getByTestId('saved-views').click();
  await expect(page.getByTestId('saved-view')).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByTestId('saved-views-menu').locator(':focus')).toHaveCount(1);
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('saved-views-menu')).toHaveCount(0, { timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await page.keyboard.press('Alt+1');
  await expect.poll(async () => {
    const now = await cameraOf(page);
    return now && before ? Math.hypot(...now.position.map((v, i) => v - (before.position[i] ?? 0))) : 999;
  }).toBeLessThan(0.5);
  await page.getByTestId('display-mode').click();
  await expect(page.getByRole('menuitemradio', { name: 'Shaded with edges' })).toHaveAttribute('aria-checked', 'true');
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0, { timeout: 1000 });
  }).toPass({ timeout: 10_000 });

  // The dialog renames it; the menu shows the new name.
  await page.getByTestId('saved-views').click();
  await page.getByTestId('saved-view-edit').click();
  const dialog = page.getByTestId('saved-views-dialog');
  // The field names its key from the register, not a key written into the text (A19b).
  await expect(dialog.getByTestId('saved-view-name')).toHaveAccessibleName('View 1 (Alt+1)');
  await dialog.getByTestId('saved-view-name').fill('Front');
  await dialog.getByRole('button', { name: 'Done' }).click();
  await page.getByTestId('saved-views').click();
  await expect(page.getByTestId('saved-view')).toHaveText(/Front/);
  await page.screenshot({ path: test.info().outputPath('saved-views.png') });
});

test('the measure tool snaps, draws a line with distance and axis parts, copies it, measures an angle, its labels stack with leaders, a named view keeps them, and they stay after Esc until removed (UI 2027, B11)', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  await cameraSettled(page);
  await page.keyboard.press('d');
  await expect(page.getByTestId('measure-panel')).toBeVisible();
  await expect(page.getByTestId('measure')).toHaveAttribute('aria-pressed', 'true');
  const view = await page.getByTestId('viewport').boundingBox();
  if (!view) throw new Error('viewport not visible');
  // Two points on the part: every click on it sets one, the second closes a measurement with its label.
  const at = async (x: number, y: number) => {
    await page.mouse.move(view.x + view.width * x, view.y + view.height * y);
    await expect(page.getByTestId('measure-snap')).toBeVisible();
    await page.mouse.click(view.x + view.width * x, view.y + view.height * y);
  };
  await at(0.3, 0.55);
  await expect(page.getByTestId('measure-start')).toBeVisible();
  await at(0.72, 0.6);
  const label = page.getByTestId('measure-label');
  await expect(label).toHaveText(/\d+[.,]\d mm/);
  await expect(page.getByTestId('measure-end')).toHaveCount(2);
  // A finished measure's ends are plain points; the snap's symbol only while placing or lit (B11, end marks).
  await expect(page.locator('[data-testid="measure-end"] svg')).toHaveCount(0);
  // A click while measuring picks nothing.
  await expect(page.getByTestId('selection-bar')).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('measure.png') });
  // Copied as it reads; caught in the page, so the test never touches the clipboard of the machine it runs on.
  await page.evaluate(() => {
    const w = globalThis as unknown as { copied?: string; navigator: { clipboard: { writeText: (text: string) => Promise<void> } } };
    w.navigator.clipboard.writeText = (text: string) => {
      w.copied = text;
      return Promise.resolve();
    };
  });
  // Copy and remove only take clicks while the label is hovered or focused (they stay clear of the view otherwise).
  await label.hover();
  // The hovered label's measure shows which it is: its two end marks filled (B11, a callout stack of measures alike).
  await expect(page.locator('[data-testid="measure-end"][data-hot]')).toHaveCount(2);
  await expect(page.locator('[data-testid="measure-end"][data-hot] svg')).toHaveCount(2);
  await label.getByTestId('measure-copy').click();
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { copied?: string }).copied)).toBe(await label.innerText());
  // An angle (W5): three points, the angle at the middle one, with its arc and label.
  await page.getByTestId('measure-mode-angle').click();
  await at(0.3, 0.55);
  await at(0.5, 0.6);
  await expect(page.getByTestId('measure-start')).toHaveCount(2);
  await at(0.72, 0.6);
  const angle = page.locator('[data-testid="measure-label"][data-kind="angle"]');
  await expect(angle).toHaveText(/^\d+[.,]\d°/);
  await page.screenshot({ path: test.info().outputPath('measure-angle.png') });
  // Esc drops a started point first, then ends the tool: the measures stay in the view.
  await at(0.5, 0.6);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('measure-start')).toHaveCount(0);
  await expect(page.getByTestId('measure-label')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('measure-panel')).toHaveCount(0);
  await expect(page.getByTestId('measure-label')).toHaveCount(2);
  // W5: the two labels stand apart (stacked), the distance's with a leader down to its line.
  const apart = async () => {
    const labels = page.getByTestId('measure-label');
    const [a, b] = await Promise.all([labels.nth(0).boundingBox(), labels.nth(1).boundingBox()]);
    return a && b ? a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y : false;
  };
  await expect.poll(apart).toBe(true);
  await expect(page.getByTestId('measure-leader').first()).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('measure-stacked.png') });
  // A named view keeps the measures standing in it (B9, W5): gone from the view, Alt+1 brings them back.
  await page.getByTestId('saved-views').click();
  await page.getByTestId('saved-view-save').click();
  await expect(page.getByTestId('saved-view-new-name')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('saved-view-name-dialog')).toHaveCount(0);
  await page.getByTestId('viewport').hover();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('measure-label')).toHaveCount(0);
  await page.keyboard.press('Alt+1');
  await expect(page.getByTestId('measure-label')).toHaveCount(2);
  await expect.poll(apart).toBe(true);
  // A click picks again; each measure has its own ×, and a later Esc with nothing picked removes the rest.
  await page.getByTestId('measure-label').first().hover();
  await page.getByTestId('measure-label').first().getByTestId('measure-remove').click();
  await expect(page.getByTestId('measure-label')).toHaveCount(1);
  await page.getByTestId('viewport').hover();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('measure-label')).toHaveCount(0);
});

test('a click or the arrow keys measure the wall at a point: at once from the mesh, then as SolidCraft has it, until the part changes', async () => {
  const { app, fake: solidcraft } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  await cameraSettled(page);
  await page.keyboard.press('w');
  await expect(page.getByTestId('measure-mode-wall')).toHaveAttribute('aria-checked', 'true');
  const view = await page.getByTestId('viewport').boundingBox();
  if (!view) throw new Error('viewport not visible');
  // A SolidCraft that does not know the command: the value from the mesh stays, and says that it is one.
  const label = page.getByTestId('measure-label');
  await page.mouse.click(view.x + view.width * 0.3, view.y + view.height * 0.55);
  await expect(label).toHaveText(/^≈ Wall \d+(\.\d+)? mm$/);
  await expect(label).not.toHaveAttribute('data-exact', 'true');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(label).toHaveCount(0);
  // One that does: its value takes the place of the first.
  let asked: Record<string, unknown> = {};
  solidcraft.answers['inspect.value_at'] = (params) => {
    asked = params;
    return { at: params.at, normal: [0, 0, 1], thickness_mm: 2.456 };
  };
  await page.keyboard.press('w');
  await page.mouse.click(view.x + view.width * 0.3, view.y + view.height * 0.55);
  await expect(label).toHaveText('Wall 2.46 mm');
  expect(asked).toMatchObject({ values: ['thickness'], method: 'ray' });
  await page.screenshot({ path: test.info().outputPath('wall.png') });
  // By keys: the point moves with the arrows, Enter measures there, and the value is said.
  const here = page.getByTestId('measure-wall-here');
  await here.focus();
  const first = asked.at;
  // The point starts in the middle of the view; the mark follows a frame later from where the mouse had it.
  const markAt = async () => {
    const box = await page.getByTestId('measure-snap').boundingBox();
    return box ? box.x + box.width / 2 : 0;
  };
  const middle = view.x + view.width / 2;
  await expect.poll(async () => Math.abs((await markAt()) - middle)).toBeLessThan(3);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Shift+ArrowLeft');
  await expect.poll(async () => Math.abs((await markAt()) - (middle - 46))).toBeLessThan(3);
  await page.keyboard.press('Enter');
  await expect(label).toHaveCount(2);
  await expect.poll(() => asked.at).not.toEqual(first);
  await expect(page.getByTestId('measure-wall-said')).toHaveText('Wall 2.46 mm');
  // A change may have made the wall another: the measures of it go.
  solidcraft.change();
  await expect(label).toHaveCount(0);
  // D goes on with distances, and closed the tool opens with them again.
  await page.getByTestId('viewport').hover();
  await page.keyboard.press('d');
  await expect(page.getByTestId('measure-mode-distance')).toHaveAttribute('aria-checked', 'true');
});

test('the printability colours show overhang by angle and thin walls with a legend, O turns them on and off (UI 2027, B12)', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  await page.getByTestId('viewport').hover();
  await page.keyboard.press('o');
  const legend = page.getByTestId('printability-legend');
  await expect(legend).toBeVisible();
  await expect(page.getByTestId('printability')).toHaveAttribute('aria-pressed', 'true');
  await expect(legend.getByTestId('printability-support')).toHaveText(/over \d+° support/);
  await expect(legend.getByTestId('printability-thin')).toHaveText(/Wall under [\d.]+ mm/);
  // The thickness map fades out above the minimum, measured while the view is idle (B12).
  await expect(legend.getByTestId('printability-wall')).toHaveText(/^Wall [\d.]+–[\d.]+ mm$/);
  await expect.poll(() => page.evaluate(() => performance.getEntriesByName('wall-thickness').length)).toBeGreaterThan(0);
  // What it stands on is marked too (W6).
  await expect(legend.getByTestId('printability-bed')).toHaveText('Lies on the bed');
  await page.getByTestId('viewport').screenshot({ path: test.info().outputPath('printability.png') });
  // The clip's jaws hang over: they show in the support and borderline colours.
  expect(await countViewportPixels(page, ['--cs-viewer-overhang-support', '--cs-viewer-overhang-borderline'], 30)).toBeGreaterThan(100);
  await page.keyboard.press('o');
  await expect(legend).toHaveCount(0);
});

/** What a PNG of the view holds, read in the main process: its size, the top left pixel's alpha, how many pixels show something. */
async function lookAtPng(app: LaunchedApp, png: Buffer): Promise<{ width: number; height: number; corner: number; drawn: number }> {
  return app.app.evaluate(({ nativeImage }, base64) => {
    const image = nativeImage.createFromBuffer(Buffer.from(base64, 'base64'));
    const { width, height } = image.getSize();
    // BGRA, one byte each: alpha is the fourth.
    const bitmap = image.toBitmap();
    let drawn = 0;
    for (let i = 3; i < bitmap.length; i += 4) if ((bitmap[i] ?? 0) > 0) drawn += 1;
    return { width, height, corner: bitmap[3] ?? -1, drawn };
  }, png.toString('base64'));
}

test('a screenshot of the view is copied and saved at 1× and 2×, transparent on request, and the choice is kept (UI 2027, B13)', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  // The clipboard is caught in the main process before anything is copied: the test never touches the machine's.
  await app.app.evaluate(({ clipboard }) => {
    const store = globalThis as unknown as { copied?: string };
    clipboard.write = async function caught(items) {
      const blob = await items[0]?.getType('image/png');
      store.copied = blob ? Buffer.from(await blob.arrayBuffer()).toString('base64') : '';
    };
  });
  expect(await app.app.evaluate(({ clipboard }) => clipboard.write.name)).toBe('caught');
  // The view at rest at its full resolution: a framing still running could change both.
  await cameraSettled(page);
  const copied = async () => {
    const base64 = await app.app.evaluate(() => (globalThis as unknown as { copied?: string }).copied ?? '');
    return Buffer.from(base64, 'base64');
  };
  const view = await page.locator('[data-testid="viewport"] canvas').evaluate((canvas) => ({ width: (canvas as unknown as { width: number }).width, height: (canvas as unknown as { height: number }).height }));
  const panel = page.getByTestId('screenshot-panel');
  // 1×, opaque, to the clipboard: the view's own pixels, the studio background behind the part.
  await page.getByTestId('screenshot').click();
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId('screenshot-size-1')).toHaveAttribute('aria-checked', 'true');
  await page.screenshot({ path: test.info().outputPath('screenshot-panel.png') });
  await panel.getByTestId('screenshot-copy').click();
  await expect(page.getByTestId('notice')).toHaveText('Screenshot copied to the clipboard.', { timeout: 30_000 });
  const opaque = await copied();
  writeFileSync(test.info().outputPath('screenshot-1x.png'), opaque);
  const one = await lookAtPng(app, opaque);
  expect(one).toMatchObject({ width: view.width, height: view.height, corner: 255, drawn: view.width * view.height });
  // 2×, transparent, saved: the save dialog is the system's; the test answers it with a file in its own folder.
  const folder = mkdtempSync(join(tmpdir(), 'partbuddy-e2e-shot-'));
  await app.app.evaluate(({ dialog }, target) => {
    dialog.showSaveDialog = () => Promise.resolve({ canceled: false, filePath: target });
  }, join(folder, 'clip.png'));
  await page.getByTestId('screenshot').click();
  await expect(panel).toBeVisible();
  await panel.getByTestId('screenshot-size-2').click();
  await panel.getByText('Transparent background').click();
  await expect(panel.getByRole('switch', { name: 'Transparent background' })).toBeChecked();
  await panel.getByTestId('screenshot-save').click();
  await expect(page.getByTestId('notice')).toHaveText('Saved as clip.png', { timeout: 60_000 });
  const saved = readFileSync(join(folder, 'clip.png'));
  copyFileSync(join(folder, 'clip.png'), test.info().outputPath('screenshot-2x-transparent.png'));
  // The PNG header's size, then the picture: no background in the corner, the part drawn.
  expect([saved.readUInt32BE(16), saved.readUInt32BE(20)]).toEqual([view.width * 2, view.height * 2]);
  const two = await lookAtPng(app, saved);
  expect(two.corner).toBe(0);
  expect(two.drawn).toBeGreaterThan(1000);
  expect(two.drawn).toBeLessThan(two.width * two.height);
  // S copies with the choice kept: 2× and transparent.
  await page.getByTestId('viewport').hover();
  await page.keyboard.press('s');
  await expect(page.getByTestId('notice')).toHaveText('Screenshot copied to the clipboard.', { timeout: 60_000 });
  expect(await lookAtPng(app, await copied())).toMatchObject({ width: view.width * 2, height: view.height * 2, corner: 0 });
  await page.getByTestId('screenshot').click();
  await expect(panel.getByTestId('screenshot-size-2')).toHaveAttribute('aria-checked', 'true');
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0, { timeout: 500 });
  }).toPass();
});

test('the presentation hides panels and tools, turns the model until Space or a drag, and Esc brings everything back (UI 2027, B13)', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  await cameraSettled(page);
  // A notice open when the presentation starts (a picture copied; the clipboard caught in the main process).
  await app.app.evaluate(({ clipboard }) => {
    clipboard.write = async function caught() {
      await Promise.resolve();
    };
  });
  expect(await app.app.evaluate(({ clipboard }) => clipboard.write.name)).toBe('caught');
  await page.getByTestId('viewport').hover();
  await page.keyboard.press('s');
  await expect(page.getByTestId('notice')).toHaveText('Screenshot copied to the clipboard.', { timeout: 30_000 });
  await page.getByTestId('present').click();
  // The view alone, as wide as the window; a hint says how to leave. The notice waits hidden.
  await expect(page.getByTestId('notice')).toHaveCount(0);
  await expect(page.getByTestId('view-tools')).toBeHidden();
  await expect(page.locator('#view-cube')).toBeHidden();
  await expect(page.getByTestId('panel-project')).toBeHidden();
  await expect(page.getByTestId('mesh-summary')).toHaveCount(0);
  await expect(page.getByTestId('present-hint')).toHaveText('Esc ends · Space pauses · S copies a picture');
  // Full screen (W5): the title bar steps aside. The test window beside the displays only answers as if, so it stays unseen.
  await expect(page.getByTestId('title-bar')).toBeHidden();
  const width = await page.evaluate(() => (globalThis as unknown as { innerWidth: number }).innerWidth);
  await expect.poll(async () => (await page.getByTestId('viewport').boundingBox())?.width).toBe(width);
  // The turntable turns around the upright axis: the camera moves, its height stays.
  const before = await cameraOf(page);
  await expect.poll(async () => JSON.stringify((await cameraOf(page))?.position)).not.toBe(JSON.stringify(before?.position));
  const turning = await cameraOf(page);
  expect(turning?.position[2]).toBeCloseTo(before?.position[2] ?? 0, 3);
  await page.screenshot({ path: test.info().outputPath('presentation.png') });
  // Space pauses: the camera stands still.
  await page.keyboard.press('Space');
  await cameraSettled(page);
  const paused = await cameraOf(page);
  await page.waitForTimeout(500);
  expect(await cameraOf(page)).toEqual(paused);
  // Esc ends it: tools, cube, title bar, status bar and the notice (its time stood still meanwhile) are back.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('view-tools')).toBeVisible();
  await expect(page.getByTestId('notice')).toHaveText('Screenshot copied to the clipboard.');
  await expect(page.getByTestId('title-bar')).toBeVisible();
  await expect(page.locator('#view-cube')).toBeVisible();
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  await expect(page.getByTestId('present-hint')).toHaveCount(0);
  // P presents again from the keyboard.
  await page.getByTestId('viewport').hover();
  await page.keyboard.press('p');
  await expect(page.getByTestId('view-tools')).toBeHidden();
  // S takes a picture while presenting (B13): the turntable holds still for it, the hint says it, then it turns on.
  await page.keyboard.press('s');
  await expect(page.getByTestId('present-hint')).toHaveText('Screenshot copied to the clipboard.', { timeout: 30_000 });
  await expect(page.getByTestId('notice')).toHaveCount(0);
  const shot = await cameraOf(page);
  await expect.poll(async () => JSON.stringify((await cameraOf(page))?.position)).not.toBe(JSON.stringify(shot?.position));
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('view-tools')).toBeVisible();
});

test('the view switches display modes and opens a section with its own controls', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  const shot = (name: string) => page.getByTestId('viewport').screenshot({ path: test.info().outputPath(`${name}.png`) });

  await page.getByTestId('display-mode').click();
  await expect(page.getByRole('menuitemradio', { name: 'Shaded with edges' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('menuitemradio', { name: 'X-ray' }).click();
  // Reopened only once it closed: a click during its closing loses the focus to the page.
  await expect(page.getByRole('menu')).toHaveCount(0);
  await page.getByTestId('display-mode').click();
  await expect(page.getByRole('menuitemradio', { name: 'X-ray' })).toHaveAttribute('aria-checked', 'true');
  // Esc right after the menu opened can come before React Aria moved the focus into it and then closes nothing;
  // a mode key under the still open menu is ignored on purpose (CI flake, #655).
  const closeMenu = () =>
    expect(async () => {
      await page.keyboard.press('Escape');
      await expect(page.getByRole('menu')).toHaveCount(0, { timeout: 1000 });
    }).toPass({ timeout: 10_000 });
  await closeMenu();
  await shot('xray');
  // Every mode has a key: Shift+3 shows the hidden edges, Shift+5 the wireframe (viewport CAD round).
  for (const [key, name] of [['Shift+3', 'Hidden edges'], ['Shift+5', 'Wireframe'], ['Shift+2', 'Shaded']] as const) {
    await page.keyboard.press(key);
    await page.getByTestId('display-mode').click();
    await expect(page.getByRole('menuitemradio', { name, exact: true })).toHaveAttribute('aria-checked', 'true');
    await closeMenu();
    await shot(name.toLowerCase().replace(' ', '-'));
  }
  expect(await countViewportPixels(page, '--cs-viewer-body', 30)).toBeGreaterThan(500);
  await page.getByTestId('display-mode').click();
  await page.getByRole('menuitemradio', { name: 'Shaded with edges' }).click();

  // A section across Z through the middle; the other side and another axis are one press away.
  await page.getByTestId('section').click();
  const panel = page.getByTestId('section-panel');
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('radio', { name: 'Cut across Z' })).toBeChecked();
  await shot('section-z');

  // B10b: the arrow at the middle of the cut pulls the plane along its normal (here down, to the kept side); the field follows.
  const at = panel.getByTestId('section-at').locator('input');
  const before = await at.inputValue();
  await expect(async () => {
    // The arrow stands on its foot (B10 fidelity).
    const box = await page.getByTestId('section-handle').boundingBox();
    if (!box) throw new Error('section handle not visible');
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y + 35);
    await page.mouse.down();
    await page.mouse.move(x, y + 75, { steps: 8 });
    await page.mouse.up();
    expect(await at.inputValue()).not.toBe(before);
  }).toPass({ timeout: 10_000 });
  // Over the arrow its row in the panel lights up with the plane (B10 fidelity).
  await expect(async () => {
    const foot = await page.getByTestId('section-handle').boundingBox();
    if (!foot) throw new Error('section handle not visible');
    await page.mouse.move(foot.x + foot.width / 2, foot.y + foot.height / 2 + 35);
    await expect(panel.getByTestId('section-row')).toHaveAttribute('data-lit', 'true', { timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await shot('section-pulled');

  // Two more planes at most; together they take away the corner on their cut sides.
  await panel.getByTestId('section-add').click();
  await expect(panel.getByTestId('section-row-2')).toBeVisible();
  await panel.getByTestId('section-add').click();
  await expect(panel.getByTestId('section-row-3')).toBeVisible();
  await expect(panel.getByTestId('section-add')).toHaveCount(0);
  await shot('section-three-planes');
  await panel.getByTestId('section-remove-3').click();
  await panel.getByTestId('section-remove-2').click();
  await expect(panel.getByTestId('section-row-2')).toHaveCount(0);
  // Off and on again starts in the middle once more.
  await page.getByTestId('section').click();
  await expect(panel).toHaveCount(0);
  await page.getByTestId('section').click();
  await expect(panel).toBeVisible();
  await panel.getByRole('radio', { name: 'Cut across X' }).click();
  await panel.getByTestId('section-flip').click();
  await expect(panel.getByRole('slider', { name: 'Where the section cuts' })).toHaveValue('50');
  await shot('section-x-flipped');

  // Aligned to a picked flat face: the cut starts at the face and moves along its normal.
  await page.getByTestId('section').click();
  const view = await page.getByTestId('viewport').boundingBox();
  if (!view) throw new Error('viewport not visible');
  for (const [x, y] of [[0.5, 0.6], [0.45, 0.65], [0.6, 0.6], [0.55, 0.7], [0.4, 0.6]] as const) {
    await page.mouse.click(view.x + view.width * x, view.y + view.height * y);
    await page.waitForTimeout(300);
    if ((await page.getByTestId('selected-face').count()) > 0 && / · face /.test((await page.getByTestId('selected-face').textContent()) ?? '')) break;
  }
  await page.getByTestId('section').click();
  await panel.getByTestId('section-face').click();
  await expect(panel.getByTestId('section-face')).toHaveAttribute('data-selected', 'true');
  await expect(panel.getByTestId('section-at')).toHaveText(/0 mm from the face/);
  await shot('section-face');

  // Off again: the panel goes.
  await page.getByTestId('section').click();
  await expect(panel).toHaveCount(0);
});

/** Clicks across the middle of the part until an edge is picked; `letGo` puts the view back after a face. */
async function pickEdge(page: Page, letGo?: () => Promise<void>): Promise<{ x: number; y: number }> {
  await cameraSettled(page);
  const view = await page.getByTestId('viewport').boundingBox();
  if (!view) throw new Error('viewport not visible');
  const bar = page.getByTestId('selection-bar');
  for (let x = view.x + view.width * 0.2; x < view.x + view.width * 0.8; x += 3) {
    const at = { x, y: view.y + view.height / 2 };
    await page.mouse.click(at.x, at.y);
    const kind = (await bar.count()) > 0 ? await bar.getAttribute('data-kind') : null;
    if (kind === 'edge') return at;
    if (kind !== null) await letGo?.();
  }
  throw new Error('no edge on the middle row');
}

/** Clicks spots on the part until a flat face is picked (CableClip: its large faces), for the flows below. */
async function pickFlatFace(page: Page): Promise<{ x: number; y: number }> {
  const found: { at?: { x: number; y: number } } = {};
  await expect(async () => {
    // Measured each round: panels that fold or open move the view, and spots of the one before miss the part.
    const view = await page.getByTestId('viewport').boundingBox();
    if (!view) throw new Error('viewport not visible');
    // What each click picked and where the camera stands: once, on a busy server, none of them hit for 45 s (#1035).
    const picked: string[] = [];
    for (const [x, y] of [[0.5, 0.6], [0.45, 0.65], [0.6, 0.6], [0.55, 0.7], [0.4, 0.6], [0.5, 0.5]] as const) {
      const at = { x: view.x + view.width * x, y: view.y + view.height * y };
      await page.mouse.click(at.x, at.y);
      await page.waitForTimeout(200);
      if ((await page.getByTestId('selected-face').count()) > 0 && / · face /.test((await page.getByTestId('selected-face').textContent()) ?? '')) {
        found.at = at;
        return;
      }
      picked.push((await page.getByTestId('selected-face').allTextContents())[0] ?? 'nothing');
    }
    throw new Error(`no flat face hit yet: picked ${picked.join(', ')}; camera ${JSON.stringify(await cameraOf(page))}`);
  }).toPass({ timeout: 45_000 });
  if (!found.at) throw new Error('no flat face');
  return found.at;
}

test('a pattern of openings is set by shape, slider, field and the grips on the part', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('1 body');
  await pickFlatFace(page);
  await page.getByTestId('action-honeycomb').click();
  const size = page.getByTestId('action-size');
  await expect(size).toHaveValue('8');
  // The arrow keys move a slider, and its field follows.
  const slider = page.getByTestId('action-size-slider').getByRole('slider');
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  await expect(size).toHaveValue('8.5');
  await expect(slider).toBeFocused();
  // A length beyond the track stays as typed.
  await size.fill('45');
  await expect(size).toHaveValue('45');
  await size.fill('8');
  // Each grip pulled along its line changes its own value.
  for (const id of ['size', 'web', 'rim']) {
    const field = page.getByTestId(`action-${id}`);
    const before = await field.inputValue();
    const grip = page.getByTestId(`action-arrow-${id}`);
    await expect(grip).toBeVisible();
    // The grip follows a typed value and turns to its line a few frames later: taken before that, the pull meets nothing.
    const standing = async () => ({ box: await grip.boundingBox(), turn: Number(/rotate\((-?[\d.e-]+)rad\)/.exec((await grip.locator('div').first().getAttribute('style')) ?? '')?.[1] ?? Number.NaN) });
    let { box, turn } = await standing();
    await expect(async () => {
      const last = { box, turn };
      await page.waitForTimeout(100);
      ({ box, turn } = await standing());
      expect({ box, turn }).toEqual(last);
      expect(box).not.toBeNull();
      expect(turn).not.toBeNaN();
    }).toPass({ timeout: 10_000 });
    if (!box) throw new Error(`no grip for ${id}`);
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 8; i += 1) await page.mouse.move(x + Math.cos(turn) * 5 * i, y + Math.sin(turn) * 5 * i);
    await page.mouse.up();
    expect(Number(await field.inputValue()), `${id} pulled outward`).toBeGreaterThan(Number(before));
  }
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.waitForTimeout(300);
    await page.screenshot({ path: test.info().outputPath(`openings-grips-${scheme}.png`) });
  }
  // The irregular pattern alone can be shuffled; the grips go with the form.
  await page.getByTestId('action-shape-voronoi').click();
  await expect(page.getByTestId('action-reroll')).toBeVisible();
  // The fake builds no sketch, so its trial is answered with the part itself (real openings: the contract tests).
  const tried = readFileSync(join(__dirname, '../../../packages/geometry/fixtures/cable-clip.3mf')).toString('base64');
  await app.app.evaluate(({ ipcMain }, file) => {
    ipcMain.removeHandler('design:preview-action');
    ipcMain.handle('design:preview-action', () => ({ ok: true, preview: new Uint8Array(Buffer.from(file, 'base64')) }));
  }, tried);
  await page.getByTestId('action-shape-circle').click();
  await expect(page.getByTestId('action-reroll')).toHaveCount(0);
  // The preview stands in the part's place, so its openings are open; without it the part is back.
  await expect.poll(() => drawnBodies(page), { timeout: 15_000 }).toEqual({ real: 0, previews: 1 });
  // As printed too, where the faces have a material of their own.
  await page.getByTestId('display-mode').click();
  await page.getByRole('menuitemradio', { name: /As printed/ }).click();
  await expect(page.getByTestId('display-mode')).toHaveAttribute('aria-expanded', 'false');
  await expect.poll(() => drawnBodies(page)).toEqual({ real: 0, previews: 1 });
  await page.screenshot({ path: test.info().outputPath('openings-printed.png') });
  await expect(page.getByTestId('action-cancel')).toBeVisible();
  await page.getByTestId('action-cancel').click();
  await expect(page.getByTestId('action-arrow-rim')).toHaveCount(0);
  await expect.poll(() => drawnBodies(page)).toEqual({ real: 1, previews: 0 });
});

test('a right click opens the menu of what it hits, a right drag still pans, the keys open it too (UI 2027, B6)', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  const menu = page.getByTestId('view-menu');
  const at = await pickFlatFace(page);
  await page.keyboard.press('Escape');

  // A right click on a face picks it and opens its menu: the head names it, the symbol row and the groups follow.
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await expect(menu).toBeVisible();
  await expect(page.getByTestId('selected-face')).toBeVisible();
  await expect(page.getByTestId('menu-head')).toContainText('1 face');
  await expect(page.getByTestId('context-menu-tools')).toBeVisible();
  // The symbol row leads with the dock's first changes; the list below does not repeat them.
  await expect(page.getByTestId('view-tool-action.extrude')).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: /^Extrude/ })).toHaveCount(0);
  await expect(menu.getByRole('menuitem', { name: /^Shell/ })).toBeVisible();
  await expect(page.getByTestId('view-menu-paper-template')).toBeVisible();
  await expect(page.getByTestId('view-menu-fit-test')).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: /^Fit the selection/ })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('menu-face.png') });
  // "Section here" cuts at the face: the section panel opens, aligned to it.
  await page.getByTestId('view-tool-view.sectionHere').click();
  await expect(menu).toHaveCount(0);
  await expect(page.getByTestId('section-face')).toHaveAttribute('data-selected', 'true');
  await page.getByTestId('section').click();
  await expect(page.getByTestId('section-panel')).toHaveCount(0);

  // A change from the menu opens in the face's tools.
  await page.keyboard.press('Escape');
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await expect(menu).toBeVisible();
  await page.getByTestId('view-tool-action.extrude').click();
  await expect(page.getByTestId('face-tools')).toHaveAttribute('data-tool-open', 'extrude');
  await page.getByTestId('action-cancel').click();
  // A pattern of openings starts at a cell size that bridges in a standing wall (built for real in the contract test).
  await page.getByTestId('action-honeycomb').click();
  await expect(page.getByTestId('action-size')).toHaveValue('8');
  // The wall between cells follows the cell size until it is typed; a wall that does not print is refused at its field.
  await expect(page.getByTestId('action-web')).toHaveValue('1.6');
  await page.getByTestId('action-size').fill('10');
  await expect(page.getByTestId('action-web')).toHaveValue('2');
  await expect(page.getByTestId('action-rim')).toHaveValue('3');
  await page.getByTestId('action-web').fill('0.2');
  await expect(page.getByTestId('action-web-error')).toContainText('Too thin to print');
  await expect(page.getByTestId('action-apply')).toBeDisabled();
  await page.getByTestId('action-web').fill('1.4');
  await expect(page.getByTestId('action-web-error')).toHaveCount(0);
  await page.getByTestId('action-deep').click();
  await page.getByTestId('action-depth').fill('900');
  await expect(page.getByTestId('action-depth-error')).toContainText('must be between');
  await page.screenshot({ path: test.info().outputPath('openings-errors.png') });
  await page.getByTestId('action-through').click();
  await expect(page.getByTestId('action-depth')).toHaveCount(0);
  await expect(page.getByTestId('action-reroll')).toHaveCount(0);
  await openFaceTool(page, 'action-voronoi');
  await expect(page.getByTestId('action-web')).toHaveValue('1.6');
  await page.getByTestId('action-reroll').click();
  await page.screenshot({ path: test.info().outputPath('openings-voronoi.png') });
  await page.getByTestId('action-cancel').click();
  await page.keyboard.press('Escape');

  // A right drag pans the view and opens nothing.
  const before = await cameraOf(page);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(at.x + 60, at.y + 20, { steps: 6 });
  await page.mouse.up({ button: 'right' });
  await page.waitForTimeout(400);
  await expect(menu).toHaveCount(0);
  const after = await cameraOf(page);
  expect(before && after && Math.hypot(...after.target.map((v, i) => v - (before.target[i] ?? 0)))).toBeGreaterThan(0.1);

  // In the empty view: the view's own rows, a locked one with its reason; Esc closes the menu, not the selection.
  const view = await page.getByTestId('viewport').boundingBox();
  if (!view) throw new Error('viewport not visible');
  // The face went along with the pan: at its old spot a click met the edge beside it (2027-01-02).
  await page.mouse.click(at.x + 60, at.y + 20);
  await expect(page.getByTestId('face-tools')).toBeVisible();
  await page.mouse.click(view.x + 24, view.y + 120, { button: 'right' });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: /^Fit all/ })).toBeVisible();
  await expect(menu.getByRole('menuitemcheckbox', { name: /^Exploded view/ })).toHaveAttribute('aria-disabled', 'true');
  await expect(menu.getByRole('menuitemcheckbox', { name: /^Exploded view/ })).toContainText('Needs at least two bodies');
  await page.screenshot({ path: test.info().outputPath('menu-empty.png') });
  // Esc in the submenu closes the submenu only, with a tooltip in the page too (no row of it has one yet, so it is put there).
  await page.getByTestId('view-menu-display').focus();
  await page.keyboard.press('ArrowRight');
  const perspective = page.getByTestId('menu-perspective');
  await expect(perspective).toBeVisible();
  await expect(page.getByRole('menuitemradio').first()).toBeFocused();
  await page.evaluate(`document.body.insertAdjacentHTML('beforeend', '<div role="tooltip" id="test-tooltip"></div>')`);
  await page.keyboard.press('Escape');
  await expect(perspective).toHaveCount(0);
  await expect(menu).toBeVisible();
  await page.evaluate(`document.getElementById('test-tooltip').remove()`);
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0, { timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await expect(page.getByTestId('face-tools')).toBeVisible();

  // Shift+F10 on the focused view opens the menu with its first row reached; the section switch runs from it.
  await page.getByTestId('viewer').focus();
  await page.keyboard.press('Shift+F10');
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitem').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
});

test('the navigation of another program moves the view with its buttons, and the shortcuts show them (UI 2027, B14)', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  await cameraSettled(page, 15_000);
  const view = await page.getByTestId('viewport').boundingBox();
  if (!view) throw new Error('viewport not visible');

  // Blender in the settings: the shortcut overview names its buttons at once.
  await page.keyboard.press('Control+Comma');
  const dialog = page.getByTestId('settings-dialog');
  await page.getByTestId('settings-viewport').click();
  await dialog.getByTestId('settings-navigation').getByRole('button').click();
  await page.getByRole('option', { name: 'Blender' }).click();
  await expect(dialog.getByTestId('settings-navigation')).toContainText('Blender');
  await dialog.getByTestId('settings-touchpad-gestures').scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('settings-navigation.png') });
  await page.getByTestId('settings-shortcuts').click();
  await expect(dialog.getByTestId('shortcut-view.rotate')).toHaveText('Middle-drag');
  await expect(dialog.getByTestId('shortcut-view.pan')).toContainText('Shift');
  await expect(dialog.getByTestId('shortcut-view.pan')).toContainText('Middle-drag');
  await expect(dialog.getByTestId('shortcut-view.zoom')).toContainText('Ctrl');
  await page.screenshot({ path: test.info().outputPath('shortcuts-blender.png') });
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0, { timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  // The status bar's hint names the buttons too (it may be hidden in a narrow window; its text is there).
  await expect(page.getByTestId('view-hint')).toHaveText('Click: select · Left-drag: box select · Middle-drag: orbit · Shift+Middle-drag: pan · Mouse wheel: zoom');

  const centre = { x: view.x + view.width / 2, y: view.y + view.height / 2 };
  const drag = async (button: 'left' | 'middle', shift = false) => {
    const before = await cameraOf(page);
    if (shift) await page.keyboard.down('Shift');
    await page.mouse.move(centre.x, centre.y);
    await page.mouse.down({ button });
    await page.mouse.move(centre.x + 80, centre.y + 30, { steps: 8 });
    await page.mouse.up({ button });
    if (shift) await page.keyboard.up('Shift');
    await cameraSettled(page);
    const after = await cameraOf(page);
    if (!before || !after) throw new Error('no camera');
    const apart = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - (b[i] ?? 0)));
    return { position: apart(after.position, before.position), target: apart(after.target, before.target) };
  };
  // The left button only picks in Blender; the middle one turns, with Shift it pans.
  expect((await drag('left')).position).toBeLessThan(0.01);
  expect((await drag('middle')).position).toBeGreaterThan(1);
  expect((await drag('middle', true)).target).toBeGreaterThan(0.1);
});

/* eslint-disable no-restricted-syntax -- filament colours as the design stores them */
test('bodies get a colour at their dot, several at once, and lose it again', async () => {
  launched = await launchApp();
  fake = new FakeSolidCraft({ controlDir: launched.controlDir });
  const solidcraft = fake;
  solidcraft.bodies = ['CableClip', 'Second clip'];
  await solidcraft.start();
  const { page } = launched;
  await lookAgain(page);
  await expect(page.getByTestId('mesh-summary')).toContainText('2 bodies');
  await projectTab(page, 'structure');
  const tree = page.getByRole('tree', { name: 'Structure' });
  const rows = tree.getByTestId('structure-body');
  const dots = tree.getByTestId('structure-body-colour');
  const popover = page.getByTestId('body-colour');
  const colours = async () => Promise.all((await dots.all()).map((dot) => dot.getAttribute('data-colour')));

  // One body by its dot; the panel stays open for the next try.
  await dots.first().click();
  await expect(popover.getByRole('heading', { name: 'CableClip' })).toBeVisible();
  await popover.getByTestId('colour-palette').getByRole('option', { name: 'Orange' }).click();
  await expect.poll(() => solidcraft.colours.get('CableClip')).toBe('#d9541e');
  await expect.poll(colours).toEqual(['#d9541e', '']);
  await expect(popover.getByTestId('colour-used').getByRole('option', { name: 'Orange' })).toHaveAttribute('aria-selected', 'true');
  await expect(popover).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('colour-one.png') });
  await page.keyboard.press('Escape');
  await expect(popover).toHaveCount(0);

  // Both by the keyboard alone: Ctrl adds the second row, the row's menu opens the colours, the arrows choose.
  await rows.first().focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Control+Enter');
  await expect(tree.locator('[data-testid="structure-body"][aria-selected="true"]')).toHaveCount(2);
  await page.keyboard.press('Shift+F10');
  await page.getByRole('menuitem', { name: 'Colour and filament …' }).press('Enter');
  await expect(popover.getByRole('heading', { name: '2 bodies' })).toBeVisible();
  const palette = popover.getByTestId('colour-palette');
  await expect(async () => {
    await page.keyboard.press('Tab');
    await expect(palette.locator(':focus')).toHaveCount(1, { timeout: 200 });
  }).toPass({ timeout: 5000 });
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect.poll(colours).toEqual(['#9bbf3b', '#9bbf3b']);
  const steps = solidcraft.undoDepth;

  // The same colour again is no step; an own one is, once per release.
  await page.keyboard.press('Enter');
  await popover.getByTestId('colour-own-toggle').click();
  const hex = popover.getByTestId('colour-hex');
  await hex.fill('#123456');
  await hex.press('Enter');
  await expect.poll(colours).toEqual(['#123456', '#123456']);
  expect(solidcraft.undoDepth).toBe(steps + 1);
  await page.screenshot({ path: test.info().outputPath('colour-own.png') });
  const shades = popover.getByTestId('colour-own').locator('.react-aria-ColorArea, [role="group"]').first();
  const box = await shades.boundingBox();
  if (!box) throw new Error('no field of shades');
  await page.mouse.move(box.x + 20, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 10, box.y + 10, { steps: 6 });
  // Shown while it is dragged, before the design has it.
  await expect.poll(async () => (await colours())[0]).not.toBe('#123456');
  expect(solidcraft.colours.get('CableClip')).toBe('#123456');
  await page.mouse.up();
  await expect.poll(() => solidcraft.undoDepth).toBe(steps + 2);

  // One Undo takes both back, and Reset leaves none.
  await page.keyboard.press('Escape');
  await expect(popover).toHaveCount(0);
  await page.keyboard.press('Control+Z');
  await expect.poll(colours).toEqual(['#123456', '#123456']);
  await dots.first().click();
  await popover.getByTestId('colour-reset').click();
  await expect.poll(colours).toEqual(['', '']);
  expect(solidcraft.colours.size).toBe(0);

  // The own colour's fields follow the palette and Reset, so the same value can be given again.
  await popover.getByTestId('colour-own-toggle').click();
  await hex.fill('#123456');
  await hex.press('Enter');
  await expect.poll(() => solidcraft.colours.get('CableClip')).toBe('#123456');
  await palette.getByRole('option', { name: 'Orange' }).click();
  await expect(hex).toHaveValue(/^#d9541e$/i);
  await hex.fill('#123456');
  await hex.press('Enter');
  await expect.poll(() => solidcraft.colours.get('CableClip')).toBe('#123456');
  await popover.getByTestId('colour-reset').click();
  await expect.poll(() => solidcraft.colours.size).toBe(0);
  await expect(hex).toHaveValue(/^#d9541e$/i);
  await hex.fill('#123456');
  await hex.press('Enter');
  await expect.poll(() => solidcraft.colours.get('CableClip')).toBe('#123456');
});
/* eslint-enable no-restricted-syntax */

test('a left drag in the Fusion navigation frames whole bodies: rightwards what lies inside, leftwards what it touches (UI 2027, B14)', async () => {
  launched = await launchApp();
  fake = new FakeSolidCraft({ controlDir: launched.controlDir });
  fake.bodies = ['CableClip', 'Second clip'];
  await fake.start();
  const { page } = launched;
  await lookAgain(page);
  await expect(page.getByTestId('mesh-summary')).toContainText('2 bodies');
  await page.keyboard.press('Control+Comma');
  const dialog = page.getByTestId('settings-dialog');
  await page.getByTestId('settings-viewport').click();
  await dialog.getByTestId('settings-navigation').getByRole('button').click();
  await page.getByRole('option', { name: 'Fusion' }).click();
  await expect(dialog.getByTestId('settings-navigation')).toContainText('Fusion');
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0, { timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await projectTab(page, 'structure');
  const rows = page.getByRole('tree', { name: 'Structure' }).getByTestId('structure-body');
  await expect(rows).toHaveCount(2);
  await cameraSettled(page, 15_000);
  const view = await page.getByTestId('viewport').boundingBox();
  if (!view) throw new Error('viewport not visible');
  const selected = () => page.getByRole('tree', { name: 'Structure' }).locator('[data-testid="structure-body"][aria-selected="true"]').count();
  const frame = page.getByTestId('selection-frame');
  const at = (x: number, y: number) => ({ x: view.x + view.width * x, y: view.y + view.height * y });
  // The frame shows while the button is held (photographed then) and goes on release; the camera stays.
  const drag = async (from: { x: number; y: number }, to: { x: number; y: number }, name: string, crossing: boolean) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await expect(frame).toHaveAttribute('data-crossing', String(crossing));
    await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
    await page.mouse.up();
    await expect(frame).toHaveCount(0);
  };
  const before = JSON.stringify(await cameraOf(page));

  // A window round both parts takes both as whole bodies: both rows marked, the offers for several bodies.
  await drag(at(0.06, 0.95), at(0.985, 0.16), 'frame-window', false);
  await expect.poll(selected).toBe(2);
  // A thin window through the middle holds no part wholly: nothing is selected.
  await drag(at(0.06, 0.48), at(0.94, 0.52), 'frame-window-thin', false);
  await expect.poll(selected).toBe(0);
  // The same band leftwards crosses: it takes what it touches.
  await drag(at(0.94, 0.48), at(0.06, 0.52), 'frame-crossing', true);
  await expect.poll(selected).toBeGreaterThan(0);
  // Dark, for the review photos (before the Esc below gives the view a keyboard focus ring).
  await page.emulateMedia({ colorScheme: 'dark' });
  await drag(at(0.06, 0.95), at(0.985, 0.16), 'frame-window-dark', false);
  await drag(at(0.94, 0.48), at(0.06, 0.52), 'frame-crossing-dark', true);
  await page.emulateMedia({ colorScheme: null });
  // Esc drops a frame being drawn and keeps the selection.
  const kept = await selected();
  await page.mouse.move(at(0.06, 0.48).x, at(0.06, 0.48).y);
  await page.mouse.down();
  await page.mouse.move(at(0.94, 0.52).x, at(0.94, 0.52).y, { steps: 8 });
  await expect(frame).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(frame).toHaveCount(0);
  await page.mouse.up();
  expect(await selected()).toBe(kept);
  expect(JSON.stringify(await cameraOf(page))).toBe(before);

  // The same frames in another navigation that leaves the left button free (SOLIDWORKS).
  await page.keyboard.press('Escape');
  await expect.poll(selected).toBe(0);
  await page.keyboard.press('Control+Comma');
  await page.getByTestId('settings-viewport').click();
  await dialog.getByTestId('settings-navigation').getByRole('button').click();
  await page.getByRole('option', { name: 'SOLIDWORKS' }).click();
  await expect(dialog.getByTestId('settings-navigation')).toContainText('SOLIDWORKS');
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0, { timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await drag(at(0.06, 0.95), at(0.985, 0.16), 'frame-window-solidworks', false);
  await expect.poll(selected).toBe(2);
  await drag(at(0.94, 0.48), at(0.06, 0.52), 'frame-crossing-solidworks', true);
  await expect.poll(selected).toBeGreaterThan(0);
});

test('a 3D mouse turns the view and shows as connected in the settings (UI 2027, B15)', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  await cameraSettled(page, 15_000);
  // No device in the test: a SpaceMouse Compact made up in the page, plugged in through WebHID's own connect event.
  await page.evaluate(() => {
    const hid = (globalThis as unknown as { navigator: { hid?: EventTarget } }).navigator.hid;
    if (!hid) throw new Error('no WebHID in this build');
    const device = Object.assign(new EventTarget(), {
      opened: false,
      vendorId: 0x256f,
      productId: 0xc635,
      productName: 'SpaceMouse Compact',
      collections: [],
      open: () => Promise.resolve(),
      close: () => Promise.resolve(),
    });
    (globalThis as unknown as { fakeSpaceMouse: EventTarget }).fakeSpaceMouse = device;
    hid.dispatchEvent(Object.assign(new Event('connect'), { device }));
  });
  const report = (reportId: number, values: number[]) =>
    page.evaluate(
      ([id, counts]) => {
        const device = (globalThis as unknown as { fakeSpaceMouse: EventTarget }).fakeSpaceMouse;
        device.dispatchEvent(Object.assign(new Event('inputreport'), { device, reportId: id, data: new DataView(new Int16Array(counts).buffer) }));
      },
      [reportId, values] as [number, number[]],
    );
  // Twisting the cap (report 2: rx, ry, rz) turns the camera about the pivot while it is held, and stops at rest.
  const before = await cameraOf(page);
  if (!before) throw new Error('no camera');
  const moved = async () => {
    const now = await cameraOf(page);
    return now ? Math.hypot(...now.position.map((v, i) => v - (before.position[i] ?? 0))) : 0;
  };
  await report(2, [0, 0, 300]);
  // The test window may draw only a few frames a second: held until the camera has turned.
  await expect.poll(moved).toBeGreaterThan(1);
  await report(2, [0, 0, 0]);
  await cameraSettled(page);
  const after = await cameraOf(page);
  await page.waitForTimeout(300);
  expect(await cameraOf(page)).toEqual(after);

  await page.keyboard.press('Control+Comma');
  const dialog = page.getByTestId('settings-dialog');
  await page.getByTestId('settings-viewport').click();
  await expect(dialog.getByTestId('settings-space-mouse-state')).toHaveText('Connected: SpaceMouse Compact');
  await dialog.getByTestId('settings-space-mouse-invert-pan').scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('settings-space-mouse.png') });
});

test('the bar at the selection floats beside the pick with what can run, and "More" opens the menu (UI 2027, B6)', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  const bar = page.getByTestId('selection-bar-actions');
  // One face has its tools in the project panel, not a second time at the face.
  await pickFlatFace(page);
  await expect(page.getByTestId('face-tools')).toBeVisible();
  await expect(bar).toHaveCount(0);
  await page.keyboard.press('Escape');
  const at = await pickEdge(page);
  await expect(bar).toBeVisible();
  await expect(page.getByTestId('selection-bar-title')).toHaveText('1 edge');
  // Not over the pick, inside the view.
  const box = await bar.boundingBox();
  const view = await page.getByTestId('viewport').boundingBox();
  expect(box && view).toBeTruthy();
  if (box && view) {
    expect(at.x >= box.x && at.x <= box.x + box.width && at.y >= box.y && at.y <= box.y + box.height).toBe(false);
    expect(box.x).toBeGreaterThanOrEqual(view.x);
    expect(box.x + box.width).toBeLessThanOrEqual(view.x + view.width);
    expect(box.y + box.height).toBeLessThanOrEqual(view.y + view.height);
  }
  // Its offers run as everywhere: the first change opens in the dock.
  await bar.getByTestId('bar-action.fillet').click();
  await expect(page.getByTestId('action-fillet')).toHaveAttribute('data-selected', 'true');
  await page.getByTestId('action-cancel').click();
  await page.getByTestId('selection-bar-more').click();
  await expect(page.getByTestId('view-menu')).toBeVisible();
  await expect(page.getByTestId('view-menu').getByRole('menuitem').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('view-menu')).toHaveCount(0);
  // Esc clears the selection and the bar goes.
  await page.keyboard.press('Escape');
  await expect(bar).toHaveCount(0);
});

test('the view cube has 24 px zones, a home view and the projection beside it (UI 2027, B6)', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  // Every zone at least 24 px (WCAG 2.5.8) before it is turned.
  const sizes = await page.locator('#view-cube [data-face="top"] button').evaluateAll((cells) =>
    cells.map((cell) => {
      const box = cell as unknown as { offsetWidth: number; offsetHeight: number };
      return [box.offsetWidth, box.offsetHeight];
    }),
  );
  expect(sizes).toHaveLength(9);
  expect(Math.min(...sizes.flat())).toBeGreaterThanOrEqual(24);
  // No card (Manuel, 31.12.2026): the buttons are out of sight at rest, come with the pointer on the cube or the keyboard
  // on them, and hang clear of the cube and the view tools.
  const buttons = page.getByTestId('view-cube-tools');
  await expect(buttons).toHaveCSS('opacity', '0');
  await page.locator('#view-cube [data-face="front"] [data-centre]').hover();
  await expect(buttons).toHaveCSS('opacity', '1');
  const cube = await page.locator('#view-cube').boundingBox();
  const row = await buttons.boundingBox();
  const bar = await page.getByTestId('view-tools').boundingBox();
  expect(cube && row && bar && row.x + row.width <= cube.x && row.y >= bar.y + bar.height).toBe(true);
  await page.locator('footer').click({ position: { x: 2, y: 2 } });
  await expect(buttons).toHaveCSS('opacity', '0');
  // The start view looks at a corner: no triangles to neighbouring faces, no quarter turns.
  await expect(page.getByTestId('cube-turnUp')).toBeHidden();
  // A face names itself and its key.
  await expect(await hoverTip(page, page.locator('#view-cube [data-face="front"] button').nth(4))).toContainText('Front');
  // The front face, then home: back to the start view.
  const start = await cameraOf(page);
  await page.locator('#view-cube [data-face="front"] button').nth(4).click();
  await page.waitForTimeout(1200);
  await page.getByTestId('view-home').click();
  await page.waitForTimeout(1200);
  const home = await cameraOf(page);
  expect(start && home).toBeTruthy();
  if (start && home) {
    const dir = (c: { position: number[]; target: number[] }) => {
      const d = c.position.map((v, i) => v - (c.target[i] ?? 0));
      const n = Math.hypot(...d);
      return d.map((v) => v / n);
    };
    const [a, b] = [dir(start), dir(home)];
    expect(a.reduce((sum, v, i) => sum + v * (b[i] ?? 0), 0)).toBeGreaterThan(0.99);
  }
  await expect(await hoverTip(page, page.getByTestId('view-home'))).toContainText('Home view');
  // The arrow keys reach a face's edges and corners (W5); Enter turns the view there.
  const front = page.locator('#view-cube [data-face="front"] button').nth(4);
  await front.focus();
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('#view-cube [data-face="front"] [data-cell="-1,0"]')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  const corner = page.locator('#view-cube [data-face="front"] [data-cell="-1,1"]');
  await expect(corner).toBeFocused();
  await expect(corner).toHaveAccessibleName(/^Corner /);
  const beforeCorner = await cameraOf(page);
  await page.keyboard.press('Enter');
  await expect.poll(async () => JSON.stringify((await cameraOf(page))?.position)).not.toBe(JSON.stringify(beforeCorner?.position));
  await page.waitForTimeout(1200);
  // Dragging the cube turns the view.
  const dragFrom = await cameraOf(page);
  const cubeBox = await page.locator('#view-cube [data-face="front"]').boundingBox();
  if (cubeBox) {
    await page.mouse.move(cubeBox.x + cubeBox.width / 2, cubeBox.y + cubeBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(cubeBox.x + cubeBox.width / 2 + 30, cubeBox.y + cubeBox.height / 2, { steps: 5 });
    await page.mouse.up();
  }
  await expect.poll(async () => JSON.stringify((await cameraOf(page))?.position)).not.toBe(JSON.stringify(dragFrom?.position));
  // Looking straight at a face, the pointer on the cube shows triangles to the neighbouring faces and two quarter turns
  // (B6, as Fusion 360); they turn the view.
  const frontCentre = page.locator('#view-cube [data-face="front"] [data-centre]');
  await frontCentre.click();
  await cameraSettled(page);
  await frontCentre.hover();
  const turnUp = page.getByTestId('cube-turnUp');
  await expect(turnUp).toHaveCSS('opacity', '1');
  await expect(turnUp).toHaveAccessibleName('To the face above');
  const look = async () => {
    const c = await cameraOf(page);
    const d = (c?.position ?? [0, 0, 0]).map((v, i) => v - (c?.target[i] ?? 0));
    const n = Math.hypot(...d) || 1;
    return d.map((v) => v / n);
  };
  const up = () =>
    page.evaluate(() => {
      type Canvas = { __r3f?: () => { camera: { up: { toArray(): number[] } } } };
      const browser = globalThis as unknown as { document: { querySelector(selector: string): Canvas | null } };
      return browser.document.querySelector('[data-testid="viewport"] canvas')?.__r3f?.().camera.up.toArray() ?? [];
    });
  await turnUp.click();
  // The top: the camera above the part.
  await expect.poll(async () => (await look())[2] ?? 0).toBeGreaterThan(0.999);
  await cameraSettled(page);
  // A quarter turn clockwise about the line of sight: the part turns clockwise, so the left (-X) becomes the screen's top.
  await page.getByTestId('cube-rollRight').click();
  await expect.poll(async () => (await up())[0] ?? 0).toBeLessThan(-0.999);
  expect((await look())[2]).toBeGreaterThan(0.999);
  // Home stands the view upright again.
  await page.getByTestId('view-home').click();
  await expect.poll(async () => (await up())[2] ?? 0).toBeGreaterThan(0.999);
  await cameraSettled(page);
  // By keyboard (B6 rests): past the front face's rim the arrow keys go on to the triangle there; Enter turns the view and
  // the triangle keeps the focus through the turn.
  await frontCentre.click();
  await cameraSettled(page);
  await page.mouse.move(5, 5);
  // Settled is not yet drawn under software rendering (a slow frame looks like a still camera): the cube marks the face.
  const aligned = page.locator('#view-cube [data-aligned]');
  await expect(aligned).toHaveCount(1);
  await frontCentre.focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(turnUp).toBeFocused();
  await expect(turnUp).toHaveCSS('opacity', '1');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await look())[2] ?? 0).toBeGreaterThan(0.999);
  await cameraSettled(page);
  // The top, not still the front's mark from before a slow frame: the arrows are hidden during the turn and take no focus.
  await expect(page.locator('#view-cube [data-aligned] [data-face="top"] [data-centre][tabindex="0"]')).toHaveCount(1);
  await expect(turnUp).toBeFocused();
  // Round to the quarter turn: Space turns the part counter-clockwise, so the right (+X) becomes the screen's top.
  await page.keyboard.press('ArrowLeft');
  const rollLeft = page.getByTestId('cube-rollLeft');
  await expect(rollLeft).toBeFocused();
  await expect(rollLeft).toHaveAccessibleName('Turn 90° counter-clockwise');
  await page.keyboard.press('Space');
  await expect.poll(async () => (await up())[0] ?? 0).toBeGreaterThan(0.999);
  // And back to the face looked at.
  await page.keyboard.press('ArrowDown');
  await expect(page.getByTestId('cube-turnLeft')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#view-cube [data-face="top"] [data-centre]')).toBeFocused();
  // The projection beside it; the new camera keeps the quarter turn.
  await page.getByTestId('projection').click();
  await expect(page.getByTestId('projection')).toHaveAttribute('data-selected', 'true');
  await expect.poll(async () => (await up())[0] ?? 0).toBeGreaterThan(0.999);
  expect((await look())[2]).toBeGreaterThan(0.999);
  await page.getByTestId('projection').click();
  await expect(page.getByTestId('projection')).not.toHaveAttribute('data-selected', 'true');
  await expect.poll(async () => (await up())[0] ?? 0).toBeGreaterThan(0.999);
  // By keyboard the buttons show themselves.
  await page.getByTestId('view-home').focus();
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('projection')).toBeFocused();
  await expect(buttons).toHaveCSS('opacity', '1');
  // Always in the "Display" menu, for a finger that cannot hover.
  await page.getByTestId('display-mode').click();
  await expect(page.getByTestId('menu-home')).toBeVisible();
  await page.getByTestId('menu-follow').click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('follow-changes')).toHaveAttribute('data-selected', 'true');
  await page.getByTestId('display-mode').click();
  await page.getByTestId('menu-orthographic').click();
  await expect(page.getByTestId('projection')).toHaveAttribute('data-selected', 'true');
  await page.keyboard.press('Escape');
  await page.getByTestId('projection').click();
  await expect(page.getByTestId('projection')).not.toHaveAttribute('data-selected', 'true');
  await expect(page.getByRole('menu')).toHaveCount(0);
});

test('a tooltip leaves the page when Shift+Tab takes the focus out of the view tools', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  await page.locator('footer').click({ position: { x: 2, y: 2 } });
  // The focus passes the bar's first tool on its way out: the first tooltip lost the end of its fade and stayed, unseen.
  await page.keyboard.press('Tab');
  await page.getByTestId('dimensions').focus();
  const dimensions = page.getByRole('tooltip').filter({ hasText: 'Dimensions' });
  await expect(dimensions).toHaveCount(1);
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByTestId('dimensions')).not.toBeFocused();
  await expect(dimensions).toHaveCount(0);
  await page.locator('footer').click({ position: { x: 2, y: 2 } });
  await expect(page.getByRole('tooltip')).toHaveCount(0);
});

test('the view tools keep one row at 1024 px and put what does not fit under "More" (UI 2027, B6)', async () => {
  launched = await launchApp();
  fake = new FakeSolidCraft({ controlDir: launched.controlDir });
  fake.bodies = ['CableClip', 'Second clip'];
  fake.joints = [{ id: 9, name: 'Hinge', type: 'revolute', values: [{ name: 'angle', unit: 'deg', value: 0, limits: [-180, 0] }] }];
  await fake.start();
  const { page } = launched;
  await lookAgain(page);
  await expect(page.getByTestId('mesh-summary')).toContainText('2 bodies');
  await windowSize(launched, 1024, 640);
  // The chat as wide as it gets: the view at its narrowest.
  await showAssistant(page);
  await page.getByRole('separator', { name: 'Chat width' }).focus();
  await page.keyboard.press('End');
  const tools = page.getByTestId('view-tools');
  await expect(page.getByTestId('view-tools-more')).toBeVisible();
  // One row, clear of the view cube: the bar gives up one tool per frame until it fits (B9 added one), so wait for it.
  const cube = await page.locator('#view-cube').boundingBox();
  expect(cube).toBeTruthy();
  await expect.poll(async () => {
    const bar = await tools.boundingBox();
    return bar && cube ? bar.x + bar.width - cube.x : 999;
  }).toBeLessThanOrEqual(0);
  expect((await tools.boundingBox())?.height).toBeLessThan(44);
  await page.getByTestId('view-tools-more').click();
  const more = page.getByTestId('view-tools-more-menu');
  await expect(more).toBeVisible();
  await expect(more.getByTestId('more-plate')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('tools-more-1024.png') });
  // A switch from "More" works as in the bar.
  await more.getByTestId('more-plate').click();
  await expect(page.getByTestId('plate-bar')).toBeVisible({ timeout: 20_000 });
  await page.getByTestId('view-tools-more').click();
  await expect(page.getByTestId('view-tools-more-menu').getByTestId('more-plate')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('view-tools-more-menu').getByTestId('more-plate').click();
  await expect(page.getByTestId('plate-bar')).toHaveCount(0);
  // Wider again, everything is back in the bar; with the chat at its widest that takes more than 1440 px since the
  // output tools came (B13).
  await windowSize(launched, 1680, 900);
  await expect(page.getByTestId('view-tools-more')).toHaveCount(0);
  await expect(page.getByTestId('view-plate')).toBeVisible();
});

test('a picked place leaves each named view tool the room of its name', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  await windowSize(app, 2000, 1000);
  const tools = page.getByTestId('view-tools');
  await expect(tools).toHaveAttribute('data-words', 'true');
  // Off they had the room; on (a place picked, dimensions shown) they shrank to the symbol and their names ran into their neighbours.
  await expect(async () => {
    await page.getByTestId('viewport').click();
    await expect(page.getByTestId('selected-face')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 45_000 });
  await page.getByTestId('dimensions').click();
  await expect(tools).toHaveAttribute('data-words', 'true');
  for (const slot of ['selection', 'dimensions-all']) {
    const button = tools.locator(`[data-slot="${slot}"]`);
    await expect(button).not.toHaveAttribute('aria-disabled', 'true');
    expect(await button.evaluate((element: { scrollWidth: number; clientWidth: number }) => element.scrollWidth - element.clientWidth), slot).toBeLessThanOrEqual(0);
  }
});

test('a design without a body gets no print verdict', async () => {
  const { app, fake: solidcraft } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('print-check')).toBeVisible({ timeout: 20_000 });
  solidcraft.bodies = [];
  solidcraft.change();
  await expect(page.getByTestId('viewer')).toHaveAttribute('data-revision', '2');
  await expect(page.getByTestId('print-check')).toHaveCount(0);
  // The export says why it waits.
  await expect(await hoverTip(page, page.getByTestId('export'))).toContainText('No body to export yet');
});

test('the view\'s panels scroll at 1024 × 640 and their scrollbar can be dragged', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  await windowSize(app, 1024, 640);
  await page.getByTestId('viewport').hover();
  await page.keyboard.press('o');
  await page.keyboard.press('d');
  await page.getByTestId('section').click();
  const panels = page.getByTestId('view-panels');
  await expect(page.getByTestId('measure-panel')).toBeVisible();
  // Only a scrolling area takes the pointer: at rest the room around the panels stays part of the view.
  await expect(panels).toHaveAttribute('data-scrolls', '');
  const box = await panels.boundingBox();
  if (!box) throw new Error('panels not visible');
  // The bar lies at the area's right edge; under it the view's canvas took the press and turned the view (#769).
  const edge = box.x + box.width - 4;
  expect(await page.evaluate(([x, y]) => (globalThis as unknown as { document: { elementFromPoint(x: number, y: number): { closest(s: string): unknown } | null } }).document.elementFromPoint(x ?? 0, y ?? 0)?.closest('[data-testid="view-panels"]') != null, [edge, box.y + 40])).toBe(true);
  expect(await panels.evaluate((element: { scrollTop: number }) => element.scrollTop)).toBe(0);
  await page.mouse.move(edge, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(edge, box.y + 120, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => panels.evaluate((element: { scrollTop: number }) => element.scrollTop)).toBeGreaterThan(0);
  // With room again it scrolls no more and lets the pointer through.
  await windowSize(app, 1440, 900);
  await expect(panels).not.toHaveAttribute('data-scrolls');
});

test('a joint moves with its slider and goes back to as designed (ADR 0027)', async () => {
  launched = await launchApp();
  fake = new FakeSolidCraft({ controlDir: launched.controlDir });
  hingedClips(fake);
  // On its way to the lower limit the second clip meets the first.
  fake.sweepStops.set(-180, { stopped_at: -28.07, stopped_by: { a: 'Second clip:1', b: 'CableClip:1', at: [10, 5, 2] } });
  await fake.start();
  const { page } = launched;
  await lookAgain(page);
  await expect(page.getByTestId('mesh-summary')).toContainText('2 bodies');
  await page.getByTestId('joints').click();
  const slider = () => page.getByTestId('joint-panel').getByRole('slider', { name: 'Hinge' });
  await expect(slider()).toHaveValue('0');
  await expect(page.getByTestId('joint-reset')).toBeDisabled();
  // The light ran the joint through its range: it does not reach the limit.
  await page.getByTestId('print-check').click();
  const findings = page.getByTestId('print-check-panel');
  await expect(findings.locator('[data-kind="blocked"]')).toContainText('Hinge: Second clip and CableClip touch at -28.1° – the joint does not reach its limit of -180°');
  await expect(findings.getByTestId('print-check-rested')).toHaveCount(0);
  // Escape reaches the findings only once they have the focus: again until they are gone.
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(findings).toBeHidden({ timeout: 1000 });
  }).toPass({ timeout: 45_000 });
  // The lower limit is the slider's end; SolidCraft is driven once, when the key is let go.
  await slider().focus();
  await page.keyboard.press('Home');
  await expect.poll(() => fake?.joints[0]?.values[0]?.value).toBe(-180);
  await expect(slider()).toHaveValue('-180');
  // Left at the limit, the design is still checked and printed as designed, and the check says so without a finding.
  await page.getByTestId('print-check').click();
  await expect(findings.getByTestId('print-check-rested')).toContainText('Hinge stands at -180°. It is checked and exported for printing (3MF, STL, slicer) as designed');
  await expect(findings.locator('[data-kind="posed"]')).toHaveCount(0);
  // The run is that of the design, wherever the slider stands.
  await expect(findings.locator('[data-kind="blocked"]')).toHaveCount(1);
  // Escape reaches the findings only once they have the focus: again until they are gone.
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(findings).toBeHidden({ timeout: 1000 });
  }).toPass({ timeout: 45_000 });
  await page.getByTestId('joint-reset').click();
  await expect.poll(() => fake?.joints[0]?.values[0]?.value).toBe(0);
  await expect(slider()).toHaveValue('0');
  await expect(page.getByTestId('joint-error')).toHaveCount(0);
});

/** A hinge between the two clips that the mirror can show moving: `a` and `b` name their occurrences. */
function hingedClips(target: FakeSolidCraft): void {
  target.bodies = ['CableClip', 'Second clip'];
  target.occurrences = new Map([
    [1, 'CableClip'],
    [2, 'Second clip'],
  ]);
  target.joints = [{ id: 9, name: 'Hinge', type: 'revolute', a: 1, b: 2, frame_a: { origin: [0, 0, 0], z: [0, 1, 0] }, values: [{ name: 'angle', unit: 'deg', value: 0, limits: [-180, 0] }] }];
}

test('a joint plays in the view only, keeps its position when asked and stays as it was when the panel closes', async () => {
  launched = await launchApp();
  fake = new FakeSolidCraft({ controlDir: launched.controlDir });
  hingedClips(fake);
  await fake.start();
  const { page } = launched;
  await lookAgain(page);
  await expect(page.getByTestId('mesh-summary')).toContainText('2 bodies');
  await page.getByTestId('joints').click();
  const panel = page.getByTestId('joint-panel');
  const shown = async () => Number(await panel.getByTestId('joint-value').getAttribute('data-shown'));
  const play = panel.getByTestId('joint-play');
  await expect(play).toHaveAccessibleName('Play Hinge');
  await expect(panel.getByTestId('joint-play-all')).toHaveCount(0);
  await expect(panel.getByTestId('joint-keep')).toHaveCount(0);
  // Faster, and starting over at the end instead of turning round.
  await panel.getByRole('radio', { name: '2×' }).click();
  await panel.getByTestId('joint-mode-loop').click();
  await expect(panel.getByTestId('joint-mode-loop')).toHaveAttribute('aria-checked', 'true');
  await play.click();
  await expect(play).toHaveAttribute('data-playing', 'true');
  await expect(play).toHaveAccessibleName('Pause Hinge');
  // The tool in the toolbar shows that it plays, too.
  await expect(page.getByTestId('joints-play')).toHaveAttribute('data-playing', 'true');
  // The part moves in the view, and keeps moving.
  await expect.poll(shown).toBeLessThan(-5);
  await page.getByTestId('viewer').screenshot({ path: test.info().outputPath('joint-playing.png') });
  const first = await shown();
  await expect.poll(shown).not.toBe(first);
  // Paused, it stays where the view shows it, and the design is as it was: the panel says so.
  // Starting over, the joint stands one frame where it started (JointPanel, one after the other): paused just then
  // it is as designed and the panel rightly says nothing, so it plays on and pauses again (red 3 of 10 times locally).
  for (let tries = 1; ; tries += 1) {
    await play.click();
    await expect(play).toHaveAttribute('data-playing', 'false');
    if ((await shown()) !== 0 || tries === 3) break;
    await play.click();
    await expect.poll(shown).toBeLessThan(-5);
  }
  await expect(panel.getByTestId('joint-view-only')).toBeVisible();
  const paused = await shown();
  expect(paused).toBeLessThan(0);
  await page.waitForTimeout(400);
  expect(await shown()).toBe(paused);
  expect(fake.joints[0]?.values[0]?.value).toBe(0);
  await page.getByTestId('viewer').screenshot({ path: test.info().outputPath('joint-paused.png') });
  // Keeping the position drives SolidCraft to what the panel reads (a tenth of a degree), and the light says it is not as designed.
  // What the panel reads is its own rounding of the value: `data-shown` has two decimals of it, and a value ending in 5 there rounds either way.
  // The panel writes a true minus (U+2212).
  const reads = Number.parseFloat((await panel.getByTestId('joint-value').locator('output').textContent())?.replace('−', '-') ?? '');
  expect(Math.abs(reads - paused)).toBeLessThanOrEqual(0.06);
  await panel.getByTestId('joint-keep').click();
  await expect.poll(() => fake?.joints[0]?.values[0]?.value).toBe(reads);
  await expect(panel.getByTestId('joint-value').locator('output')).toHaveText(`${String(reads).replace('-', '−')}°`);
  await expect(panel.getByTestId('joint-keep')).toHaveCount(0);
  await expect(panel.getByTestId('joint-view-only')).toHaveCount(0);
  await page.getByTestId('print-check').click();
  const findings = page.getByTestId('print-check-panel');
  await expect(findings.getByTestId('print-check-rested')).toContainText(`Hinge stands at ${String(reads)}°`);
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(findings).toBeHidden({ timeout: 1000 });
  }).toPass({ timeout: 45_000 });
  await panel.getByTestId('joint-reset').click();
  await expect.poll(() => fake?.joints[0]?.values[0]?.value).toBe(0);
  await expect(panel.getByRole('slider', { name: 'Hinge' })).toHaveValue('0');
  // Closing the panel while it plays leaves the joint as it was.
  await play.click();
  await expect.poll(shown).toBeLessThan(-5);
  await page.getByTestId('joints').click();
  await expect(panel).toHaveCount(0);
  await expect(page.getByTestId('joints-play')).toHaveAttribute('data-playing', 'false');
  await page.getByTestId('joints').click();
  await expect(panel.getByRole('slider', { name: 'Hinge' })).toHaveValue('0');
  await expect(play).toHaveAttribute('data-playing', 'false');
  // Another view of the parts closes the panel with what played in it.
  await play.click();
  await expect(play).toHaveAttribute('data-playing', 'true');
  await page.getByTestId('explode').click();
  await expect(panel).toHaveCount(0);
  await expect(page.getByTestId('joints-play')).toHaveAttribute('data-playing', 'false');
  // And opening the panel closes that view.
  await page.getByTestId('joints').click();
  await expect(page.getByTestId('explode-panel')).toHaveCount(0);
  await expect(panel.getByRole('slider', { name: 'Hinge' })).toHaveValue('0');
  expect(fake.joints[0]?.values[0]?.value).toBe(0);
  await expect(panel.getByTestId('joint-error')).toHaveCount(0);
});

test('the playback stops where the check found parts in the joint\'s way, and goes back from there', async () => {
  launched = await launchApp();
  fake = new FakeSolidCraft({ controlDir: launched.controlDir });
  hingedClips(fake);
  // On its way to the lower limit the second clip meets the first.
  fake.sweepStops.set(-180, { stopped_at: -28.07, stopped_by: { a: 'Second clip:1', b: 'CableClip:1', at: [10, 5, 2] } });
  await fake.start();
  const { page } = launched;
  await lookAgain(page);
  await expect(page.getByTestId('mesh-summary')).toContainText('2 bodies');
  // The light has run the joint through its range.
  await page.getByTestId('print-check').click();
  const findings = page.getByTestId('print-check-panel');
  await expect(findings.locator('[data-kind="blocked"]')).toContainText('touch at -28.1°');
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(findings).toBeHidden({ timeout: 1000 });
  }).toPass({ timeout: 45_000 });
  await page.getByTestId('joints-play').click();
  const panel = page.getByTestId('joint-panel');
  const play = panel.getByTestId('joint-play');
  const shown = async () => Number(await panel.getByTestId('joint-value').getAttribute('data-shown'));
  // It stops at the touch by itself, says which parts meet, and drives nothing. A runner that draws a few frames a second takes its time to get there.
  const stopped = panel.getByTestId('joint-stopped');
  await expect(stopped).toHaveText('Second clip and CableClip touch here: at −28.1°. Playing goes back from there.', { timeout: 30_000 });
  await expect(play).toHaveAttribute('data-playing', 'false');
  await expect(page.getByTestId('joints-play')).toHaveAttribute('data-playing', 'false');
  expect(await shown()).toBeCloseTo(-28.1);
  expect(fake.joints[0]?.values[0]?.value).toBe(0);
  await expect(panel.getByTestId('joint-view-only')).toBeVisible();
  await page.getByTestId('viewer').screenshot({ path: test.info().outputPath('joint-stopped.png') });
  await panel.getByTestId('joint-stopped-show').click();
  // Playing again goes back from the touch, and stops there again on its way back down. At half speed, so the way is seen.
  await panel.getByRole('radio', { name: '0.5×' }).click();
  // The whole way there and back takes 1.6 s: watched in the page from before the press, as a busy machine asks too late.
  const wentBack = page.waitForFunction(() => {
    const { document } = globalThis as unknown as { document: { querySelector(selector: string): { getAttribute(name: string): string | null } | null } };
    const value = document.querySelector('[data-testid="joint-panel"] [data-testid="joint-value"]')?.getAttribute('data-shown');
    return value != null && Number(value) > -20 && !document.querySelector('[data-testid="joint-stopped"]');
  }, undefined, { timeout: 30_000 });
  await play.click();
  await wentBack;
  await expect(stopped).toBeVisible({ timeout: 30_000 });
  expect(await shown()).toBeCloseTo(-28.1);
  // As designed: back in the view, nothing to drive.
  await panel.getByTestId('joint-reset').click();
  await expect(stopped).toHaveCount(0);
  await expect(panel.getByRole('slider', { name: 'Hinge' })).toHaveValue('0');
  expect(fake.joints[0]?.values[0]?.value).toBe(0);
});

test('a moving part is pulled in the view: it follows its joint, stops where parts touch, and the view still turns and picks (G4b)', async () => {
  // Every pull is drawn in software on a CI runner: 41 to 84 s in green runs, past 90 s beside the other jobs.
  test.setTimeout(240_000);
  launched = await launchApp();
  fake = new FakeSolidCraft({ controlDir: launched.controlDir });
  hingedClips(fake);
  // The clips lie on one another here and a ray meets the first one: that is the one that moves.
  const [hinge] = fake.joints;
  if (!hinge) throw new Error('no joint');
  Object.assign(hinge, { a: 2, b: 1 });
  fake.sweepStops.set(-180, { stopped_at: -28.07, stopped_by: { a: 'CableClip:1', b: 'Second clip:1', at: [10, 5, 2] } });
  await fake.start();
  const { page } = launched;
  await lookAgain(page);
  await expect(page.getByTestId('mesh-summary')).toContainText('2 bodies');
  await page.getByTestId('print-check').click();
  const findings = page.getByTestId('print-check-panel');
  await expect(findings.locator('[data-kind="blocked"]')).toContainText('touch at -28.1°');
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(findings).toBeHidden({ timeout: 1000 });
  }).toPass({ timeout: 45_000 });
  await page.getByTestId('joints').click();
  const panel = page.getByTestId('joint-panel');
  const shown = async () => Number(await panel.getByTestId('joint-value').getAttribute('data-shown'));
  const driven = () => fake?.joints[0]?.values[0]?.value;
  const canvas = page.getByTestId('viewport').locator('canvas').first();
  const cursor = () => canvas.evaluate((element) => (element as unknown as { style: { cursor: string } }).style.cursor);
  await cameraSettled(page);
  // A place of the part, found by the hand the pointer becomes over it.
  const box = await canvas.boundingBox();
  if (!box) throw new Error('no canvas');
  const [middleX, middleY] = [box.x + box.width / 2, box.y + box.height / 2];
  let [x, y] = [0, 0];
  await expect(async () => {
    for (const [dx, dy] of [[0, 0], [40, 0], [-40, 0], [0, 40], [0, -40], [80, 20], [-80, -20]] as const) {
      await page.mouse.move(middleX + dx, middleY + dy);
      // The hand of the place before may still show on a slow runner: long enough for this one's.
      await page.waitForTimeout(700);
      if ((await cursor()) !== 'grab') continue;
      [x, y] = [middleX + dx, middleY + dy];
      return;
    }
    throw new Error('no place of the part under the pointer');
  }).toPass();
  /** Whether every body is drawn exactly in its place: after Escape the part glides back over several frames. */
  const atHome = () =>
    page.evaluate(() => {
      interface Node3 { isMesh?: boolean; userData: { body?: number }; matrixWorld: { elements: number[] } }
      const view = (globalThis as unknown as { document: { querySelector(selector: string): { __r3f?: () => { scene: { traverse(visit: (node: Node3) => void): void } } } | null } }).document.querySelector('[data-testid="viewport"] canvas');
      const places: number[][] = [];
      view?.__r3f?.().scene.traverse((node) => {
        if (node.isMesh && node.userData.body !== undefined) places.push(node.matrixWorld.elements);
      });
      return places.length > 0 && places.every((place) => place.every((value, i) => value === (i % 5 === 0 ? 1 : 0)));
    });
  const pull = async (dx: number, dy: number) => {
    // Still 0.06° away, the clip that rests lies a hair in front where the two coincide: the press then takes that one, which
    // no joint moves, and turns the view (CI, 31.12.2026).
    await expect(async () => {
      expect(await atHome()).toBe(true);
      await page.mouse.move(x + 1, y);
      await page.mouse.move(x, y);
      await page.waitForTimeout(300);
      expect(await cursor()).toBe('grab');
    }).toPass();
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 12 });
  };
  const camera = await cameraOf(page);
  // Which way opens the hinge depends on where the part was taken: each way is a pull of its own until one does.
  let way: [number, number] = [0, 0];
  for (const [dx, dy] of [[0, 200], [200, 200], [200, 0], [200, -200], [0, -200], [-200, -200], [-200, 0], [-200, 200]] as const) {
    way = [dx, dy];
    await pull(dx, dy);
    // A runner that draws a few frames a second takes its time to show it.
    const opened = await expect.poll(shown, { timeout: 2000 }).toBe(-28).then(() => true, () => false);
    if (opened) break;
    await page.keyboard.press('Escape');
    await page.mouse.up();
  }
  // As far as the check found the way clear, short of the touch it names.
  await expect.poll(shown).toBe(-28);
  await expect(panel.getByTestId('joint-stopped')).toContainText('touch here: at −28.1°');
  expect(await cursor()).toBe('grabbing');
  expect(driven()).toBe(0);
  await page.getByTestId('viewer').screenshot({ path: test.info().outputPath('joint-pulled.png') });
  // Escape puts it back, and the rest of that press does nothing.
  await page.keyboard.press('Escape');
  await expect.poll(shown).toBe(0);
  await expect(panel).toBeVisible();
  await page.mouse.move(x + way[0] / 2, y + way[1] / 2, { steps: 4 });
  await page.mouse.up();
  expect(await shown()).toBe(0);
  expect(driven()).toBe(0);
  // Let go, SolidCraft is driven there, in the slider's whole degrees or to where the way ends.
  await pull(...way);
  await expect.poll(shown).toBe(-28);
  await page.mouse.up();
  await expect.poll(driven).toBe(-28);
  await expect(panel.getByTestId('joint-error')).toHaveCount(0);
  // The camera took no part in it, nor the point the next turn goes round.
  expect(await cameraOf(page)).toEqual(camera);
  await panel.getByTestId('joint-reset').click();
  await expect.poll(driven).toBe(0);
  await expect(panel.getByRole('slider', { name: 'Hinge' })).toHaveValue('0');
  // A click picks as before, and a drag beside the part turns the view.
  await expect(panel.getByRole('slider', { name: 'Hinge' })).toBeEnabled();
  await page.mouse.click(x, y);
  await expect(page.getByTestId('selection-bar')).toBeVisible();
  expect(driven()).toBe(0);
  // The selection's card lies over the middle of the view: gone with it.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('selection-bar')).toHaveCount(0);
  // Low in the view, beside the part: no hand there.
  let beside: [number, number] | null = null;
  for (const [across, down] of [[0.08, 0.6], [0.15, 0.85], [0.9, 0.85], [0.92, 0.6]] as const) {
    const [left, top] = [box.x + box.width * across, box.y + box.height * down];
    await page.mouse.move(left, top);
    await page.waitForTimeout(700);
    const over = await page.evaluate(([at, from]) => (globalThis as unknown as { document: { elementFromPoint(x: number, y: number): { tagName: string } | null } }).document.elementFromPoint(at, from)?.tagName, [left, top] as const);
    if (over === 'CANVAS' && (await cursor()) === '') beside = [left, top];
    if (beside) break;
  }
  if (!beside) throw new Error('no free place in the view');
  await page.mouse.down();
  await page.mouse.move(beside[0] + 60, beside[1] + 20, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => JSON.stringify((await cameraOf(page))?.position.map(Math.round))).not.toBe(JSON.stringify(camera?.position.map(Math.round)));
  expect(driven()).toBe(0);
  // With the panel closed the part is no handle: a drag on it turns the view.
  await page.getByTestId('joints').click();
  await expect(panel).toHaveCount(0);
  await cameraSettled(page);
  const before = JSON.stringify((await cameraOf(page))?.position.map(Math.round));
  await page.mouse.move(middleX, middleY);
  expect(await cursor()).toBe('');
  await page.mouse.down();
  await page.mouse.move(middleX + 100, middleY, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => JSON.stringify((await cameraOf(page))?.position.map(Math.round))).not.toBe(before);
  expect(driven()).toBe(0);
});

test('the joints playing are saved as a video file', async () => {
  launched = await launchApp();
  fake = new FakeSolidCraft({ controlDir: launched.controlDir });
  hingedClips(fake);
  await fake.start();
  const { app, page } = launched;
  await lookAgain(page);
  await expect(page.getByTestId('mesh-summary')).toContainText('2 bodies');
  // The save dialog is the system's; the test answers it with a file in its own folder, with the format's ending.
  const folder = mkdtempSync(join(tmpdir(), 'partbuddy-e2e-video-'));
  await app.evaluate(({ dialog }, target) => {
    dialog.showSaveDialog = (...args: unknown[]) => {
      const options = args[args.length - 1] as { filters?: { extensions: string[] }[] };
      return Promise.resolve({ canceled: false, filePath: `${target}.${options.filters?.[0]?.extensions[0] ?? 'bin'}` });
    };
  }, join(folder, 'hinge'));
  await page.getByTestId('joints').click();
  const panel = page.getByTestId('joint-panel');
  const video = panel.getByTestId('joint-video');
  // Twice as fast, so the way there and back takes two and a half seconds. Recording starts the playback itself.
  await panel.getByRole('radio', { name: '2×' }).click();
  await panel.getByTestId('joint-record').click();
  await expect(video).toHaveText('Recording …');
  await expect(panel.getByTestId('joint-play')).toHaveAttribute('data-playing', 'true');
  await expect(video).toHaveText(/^Saved as hinge\.(mp4|webm)$/, { timeout: 45_000 });
  const file = join(folder, (await video.textContent())?.replace('Saved as ', '') ?? '');
  const bytes = readFileSync(file);
  expect(bytes.length).toBeGreaterThan(2000);
  // An MP4 starts with its ftyp box, a WebM with the EBML mark.
  expect(file.endsWith('.mp4') ? bytes.subarray(4, 8).toString('latin1') : bytes.subarray(0, 4).toString('hex')).toBe(file.endsWith('.mp4') ? 'ftyp' : '1a45dfa3');
  // Kept for a look outside the app (ffprobe, a player) when asked for.
  if (process.env.PARTBUDDY_KEEP_VIDEO) copyFileSync(file, join(process.env.PARTBUDDY_KEEP_VIDEO, file.endsWith('.mp4') ? 'hinge.mp4' : 'hinge.webm'));
  console.log(`recorded ${file} (${String(bytes.length)} bytes)`);
  // The playback goes on; nothing was driven.
  await expect(panel.getByTestId('joint-play')).toHaveAttribute('data-playing', 'true');
  expect(fake.joints[0]?.values[0]?.value).toBe(0);
  // Pausing ends a recording early; a save dialog closed without a file says that nothing was saved.
  await app.evaluate(({ dialog }) => {
    dialog.showSaveDialog = () => Promise.resolve({ canceled: true, filePath: '' });
  });
  await panel.getByTestId('joint-record').click();
  await expect(video).toHaveText('Recording …');
  await page.waitForTimeout(600);
  await panel.getByTestId('joint-play').click();
  await expect(video).toHaveText('The video was not saved.', { timeout: 45_000 });
});

test('one click plays the joints one after the other as the check ran them, together on request, and nothing changes until a position is kept', async () => {
  launched = await launchApp();
  fake = new FakeSolidCraft({ controlDir: launched.controlDir });
  hingedClips(fake);
  fake.joints.push({ id: 10, name: 'Slide', type: 'slider', a: 1, b: 2, frame_a: { origin: [0, 0, 0], z: [1, 0, 0] }, values: [{ name: 'distance', unit: 'mm', value: 0, limits: [0, 20] }] });
  await fake.start();
  const { page } = launched;
  await lookAgain(page);
  await expect(page.getByTestId('mesh-summary')).toContainText('2 bodies');
  // The play tool is in the view's toolbar: one click, and the parts move.
  const tool = page.getByTestId('joints-play');
  await expect(tool).toHaveAccessibleName('Play the motion');
  await tool.click();
  await expect(tool).toHaveAccessibleName('Pause the motion');
  const panel = page.getByTestId('joint-panel');
  const all = panel.getByTestId('joint-play-all');
  await expect(all).toHaveAttribute('data-playing', 'true');
  await expect(all).toHaveText('Pause all');
  const shown = (name: string) => async () => Number(await panel.getByTestId('joint-value').filter({ has: page.getByRole('slider', { name }) }).getAttribute('data-shown'));
  // One after the other is the way the check ran them: the hinge goes first, the slide waits where it stands.
  await expect(panel.getByTestId('joint-order-in-turn')).toHaveAttribute('aria-checked', 'true');
  // On a loaded runner no picture was drawn for 15 s, so the hinge stood at 0 (2026-12-31).
  await expect.poll(shown('Hinge'), { timeout: 30_000 }).toBeLessThan(-5);
  expect(await shown('Slide')()).toBe(0);
  await expect(panel.getByTestId('joint-unchecked')).toHaveCount(0);
  // Together, both move at once, and the panel says that touches are not checked that way.
  await panel.getByTestId('joint-order-together').click();
  await expect(panel.getByTestId('joint-unchecked')).toBeVisible();
  await expect.poll(shown('Slide'), { timeout: 30_000 }).toBeGreaterThan(0.5);
  // The tool pauses them where they are; SolidCraft was not driven. Paused at once: a screenshot in between took so long
  // on a loaded runner that the slide was back at 0 (2026-11-12).
  await tool.click();
  await page.getByTestId('viewer').screenshot({ path: test.info().outputPath('joints-playing.png') });
  await expect(all).toHaveAttribute('data-playing', 'false');
  await expect(panel.getByTestId('joint-unchecked')).toHaveCount(0);
  expect(fake.joints.map((joint) => joint.values[0]?.value)).toEqual([0, 0]);
  // Keeping the position drives every joint the view shows away from the design.
  // The view shows two decimals and the app keeps a tenth of the value itself: 13.749 shows as 13.75 and is kept as 13.7.
  const reads = [await shown('Hinge')(), await shown('Slide')()];
  expect(reads[1]).toBeGreaterThan(0);
  await panel.getByTestId('joint-keep').click();
  await expect.poll(() => fake?.joints.map((joint, i) => Math.abs((joint.values[0]?.value ?? 0) - (reads[i] ?? 0)) <= 0.06)).toEqual([true, true]);
  expect(fake.joints.map((joint) => joint.values[0]?.value)).not.toContain(0);
  await expect(panel.getByTestId('joint-keep')).toHaveCount(0);
  await panel.getByTestId('joint-reset').click();
  // Two joints are driven back one after the other; on a loaded runner that took more than the 5 s a poll waits (2026-11-11).
  await expect.poll(() => fake?.joints.map((joint) => joint.values[0]?.value), { timeout: 30_000 }).toEqual([0, 0]);
  await expect(panel.getByRole('slider', { name: 'Slide' })).toHaveValue('0');
  await expect(panel.getByTestId('joint-error')).toHaveCount(0);
});

test('"As designed" takes back a joint the view does not show moved yet', async () => {
  launched = await launchApp();
  const target = (fake = new FakeSolidCraft({ controlDir: launched.controlDir }));
  hingedClips(target);
  target.joints.push({ id: 10, name: 'Slide', type: 'slider', a: 1, b: 2, frame_a: { origin: [0, 0, 0], z: [1, 0, 0] }, values: [{ name: 'distance', unit: 'mm', value: 0, limits: [0, 20] }] });
  // The reading after the slide's move is still on its way: the app knows the hinge moved and the slide at 0, as on 2027-01-02.
  target.answers['joint.list'] = () => ({ joints: target.joints.map((joint) => (joint.name === 'Slide' ? { ...joint, values: [{ ...joint.values[0], value: 0 }] } : joint)), conflicts: [], errors: [], floating: [], links: [] });
  await target.start();
  const { page } = launched;
  await lookAgain(page);
  await expect(page.getByTestId('mesh-summary')).toContainText('2 bodies');
  await page.getByTestId('joints').click();
  const panel = page.getByTestId('joint-panel');
  for (const [name, key] of [['Hinge', 'Home'], ['Slide', 'End']] as const) {
    const slider = panel.getByRole('slider', { name });
    await expect(slider).toBeEnabled();
    await slider.focus();
    await page.keyboard.press(key);
    await expect.poll(() => target.joints.find((joint) => joint.name === name)?.values[0]?.value).not.toBe(0);
  }
  await expect(panel.getByRole('slider', { name: 'Hinge' })).toHaveValue('-180');
  await panel.getByTestId('joint-reset').click();
  await expect.poll(() => target.joints.map((joint) => joint.values[0]?.value), { timeout: 30_000 }).toEqual([0, 0]);
  await expect(panel.getByTestId('joint-error')).toHaveCount(0);
});

test('a gear\'s mate follows its driver in the panel, the playback and what is kept; it has no handle of its own', async () => {
  launched = await launchApp();
  fake = new FakeSolidCraft({ controlDir: launched.controlDir });
  fake.bodies = ['CableClip', 'Second clip'];
  fake.occurrences = new Map([
    [1, 'CableClip'],
    [2, 'Second clip'],
  ]);
  // Two axles on a ground that is no body here (occurrence 0), linked 2 : 1 the other way round, as joint.gear lists it.
  fake.joints = [
    { id: 13, name: 'Small axle', type: 'revolute', a: 0, b: 1, frame_a: { origin: [0, 0, 0], z: [0, 0, 1] }, values: [{ name: 'angle', unit: 'deg', value: 0, limits: [-90, 90] }] },
    { id: 14, name: 'Large axle', type: 'revolute', a: 0, b: 2, frame_a: { origin: [30, 0, 0], z: [0, 0, 1] }, values: [{ name: 'angle', unit: 'deg', value: 0, limits: null }] },
  ];
  fake.links = [{ a: 13, b: 14, ia: 0, ib: 0, ratio: -0.5, offset: 0, unit: 'deg' }];
  await fake.start();
  const { page } = launched;
  await lookAgain(page);
  await expect(page.getByTestId('mesh-summary')).toContainText('2 bodies');
  await page.getByTestId('joints').click();
  const panel = page.getByTestId('joint-panel');
  const row = (name: string) => panel.getByTestId('joint-value').filter({ has: page.getByRole('slider', { name, exact: true }) });
  const shown = (name: string) => async () => Number(await row(name).getAttribute('data-shown'));
  // The mate says whom it follows, cannot be taken, and has no play button; one value plays, so there is no "play all".
  const mate = panel.getByRole('slider', { name: 'Large axle (follows Small axle, coupled in the view only)' });
  await expect(mate).toBeDisabled();
  await expect(panel.getByTestId('joint-play')).toHaveCount(1);
  await expect(panel.getByTestId('joint-play-all')).toHaveCount(0);
  // Played, the mate turns half as far the other way.
  await panel.getByTestId('joint-play').click();
  await expect.poll(async () => Math.abs(await shown('Small axle')()), { timeout: 30_000 }).toBeGreaterThan(10);
  await panel.getByTestId('joint-play').click();
  const driver = await shown('Small axle')();
  expect(await shown('Large axle (follows Small axle, coupled in the view only)')()).toBeCloseTo(-0.5 * driver, 1);
  await page.getByTestId('viewer').screenshot({ path: test.info().outputPath('gear-paused.png') });
  expect(fake.joints.map((joint) => joint.values[0]?.value)).toEqual([0, 0]);
  // Kept, only the driver is driven; SolidCraft moves the mate along.
  // The view shows two decimals and the app keeps a tenth of the value itself: 39.149 shows as 39.15 and is kept as 39.1 (found 2026-11-11).
  await panel.getByTestId('joint-keep').click();
  await expect.poll(() => Math.abs((fake?.joints[0]?.values[0]?.value ?? 0) - driver) <= 0.06).toBe(true);
  const reads = fake.joints[0]?.values[0]?.value ?? 0;
  await expect.poll(() => fake?.joints[1]?.values[0]?.value).toBeCloseTo(-0.5 * reads);
  await expect(panel.getByTestId('joint-keep')).toHaveCount(0);
  // The check names the driver as moved, not the mate as well.
  await page.getByTestId('print-check').click();
  const findings = page.getByTestId('print-check-panel');
  await expect(findings.getByTestId('print-check-rested')).toHaveCount(1);
  await expect(findings.getByTestId('print-check-rested')).toContainText('Small axle stands at');
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(findings).toBeHidden({ timeout: 1000 });
  }).toPass({ timeout: 45_000 });
  await panel.getByTestId('joint-reset').click();
  await expect.poll(() => fake?.joints.map((joint) => joint.values[0]?.value)).toEqual([0, 0]);
  await expect(panel.getByTestId('joint-error')).toHaveCount(0);
});

test('a print of two parts switches to the plate, explodes along its assembly and plays the assembly', async () => {
  launched = await launchApp();
  fake = new FakeSolidCraft({ controlDir: launched.controlDir });
  fake.bodies = ['CableClip', 'Second clip'];
  await fake.start();
  const { page } = launched;
  await lookAgain(page);
  await expect(page.getByTestId('mesh-summary')).toContainText('2 bodies');
  // Nothing of the moving parts shows in a design without a joint.
  await expect(page.getByTestId('view-tools')).toBeVisible();
  await expect(page.getByTestId('joints')).toHaveCount(0);
  await expect(page.getByTestId('joints-play')).toHaveCount(0);
  const shot = (name: string) => page.getByTestId('viewer').screenshot({ path: test.info().outputPath(`${name}.png`) });

  // The plate: both clips laid out on the printer's bed in a worker, with the bed's size.
  await page.getByTestId('view-plate').click();
  await expect(page.getByTestId('plate-label')).toHaveText('Plate 1 of 1', { timeout: 20_000 });
  await expect(page.getByTestId('plate-bed')).toContainText(/\d+ × \d+ × \d+ mm/);
  await expect(page.getByTestId('bed-width')).toBeVisible();
  await expect(page.getByTestId('plate-misfits')).toHaveCount(0);
  await page.waitForTimeout(800);
  await shot('plate');
  // Back to assembled: the bar goes, the selection works again.
  await page.getByTestId('view-plate').click();
  await expect(page.getByTestId('plate-bar')).toHaveCount(0);

  // Exploded along the joining directions; closing it glides the parts back.
  await page.getByTestId('explode').click();
  await expect(page.getByTestId('explode-panel')).toBeVisible();
  await page.waitForTimeout(800);
  await shot('exploded');
  await page.getByTestId('explode').click();

  // The assembly plays at once, step by step, with the steps named; back and forward land on steps.
  await page.getByTestId('assembly').click();
  const panel = page.getByTestId('assembly-panel');
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId('assembly-step')).toHaveCount(2);
  await expect(panel.getByTestId('assembly-source')).toHaveAttribute('data-source', 'suggested');
  await expect(panel.getByTestId('assembly-play')).toHaveAttribute('data-playing', 'false', { timeout: 30_000 });
  await expect(panel).toHaveAttribute('data-position', '2.00');
  await panel.getByTestId('assembly-prev').click();
  await expect(panel).toHaveAttribute('data-position', '1.00');
  await expect(panel.getByTestId('assembly-step').first()).toHaveAttribute('data-active', 'true');
  await shot('assembly');
  await panel.getByTestId('assembly-next').click();
  await expect(panel).toHaveAttribute('data-position', '2.00');
  await page.getByTestId('assembly').click();
  await expect(panel).toHaveCount(0);
});

test('the colour theme can be chosen in the settings and is kept', async () => {
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-e2e-theme-'));
  const dark = (page: LaunchedApp['page']) =>
    page.evaluate(() => (globalThis as unknown as { matchMedia(query: string): { matches: boolean } }).matchMedia('(prefers-color-scheme: dark)').matches);
  try {
    launched = await launchApp({ work, colorScheme: null });
    let { page } = launched;
    await page.getByTestId('settings').click();
    let themes = page.getByTestId('settings-theme');
    await expect(themes.getByRole('radio', { name: 'System' })).toBeChecked();
    await themes.getByText('Dark').click();
    await expect.poll(() => dark(page)).toBe(true);
    await page.screenshot({ path: test.info().outputPath('theme-dark.png') });
    expect(await axeAtRest(page, '[data-testid="settings-dialog"]')).toEqual([]);

    // The choice survives a restart.
    await launched.close();
    launched = await launchApp({ work, colorScheme: null });
    ({ page } = launched);
    await expect.poll(() => dark(page)).toBe(true);
    await page.getByTestId('settings').click();
    themes = page.getByTestId('settings-theme');
    await expect(themes.getByRole('radio', { name: 'Dark' })).toBeChecked();
    await themes.getByText('Light').click();
    await expect.poll(() => dark(page)).toBe(false);
  } finally {
    await launched?.close();
    launched = null;
    rmSync(work, { recursive: true, force: true });
  }
});

test('the settings switch the language at once and show the project folder and the licence (B6)', async () => {
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-e2e-settings-'));
  try {
    launched = await launchApp({ work });
    const { page } = launched;
    await page.getByTestId('settings').click();
    const dialog = page.getByTestId('settings-dialog');
    await expect(dialog.getByRole('heading', { name: 'Settings' })).toBeVisible();
    // Tests set the project folder themselves, so it cannot be changed here.
    await expect(dialog.getByTestId('settings-projects-folder')).toHaveText(join(work, 'projects'));
    await expect(dialog.getByTestId('settings-projects-choose')).toBeDisabled();
    // "Show in Explorer" opens the folder (a test run opens nothing) and reports no failure.
    await dialog.getByTestId('settings-projects-reveal').click();
    await expect(page.getByTestId('notice')).toHaveCount(0);
    await dialog.getByTestId('settings-language').getByRole('button').click();
    await page.getByRole('option', { name: 'Deutsch' }).click();
    await expect(dialog.getByRole('heading', { name: 'Einstellungen' })).toBeVisible();
    await expect(page.getByTestId('settings-about')).toHaveText('Über');
    // A reload (the crash screen's "Reload") keeps the language chosen in this session.
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
    await page.getByTestId('settings').click();
    await expect(dialog.getByRole('heading', { name: 'Einstellungen' })).toBeVisible();
    await page.getByTestId('settings-about').click();
    await expect(dialog.getByTestId('settings-version')).toHaveText(/^Version \d/);
    await expect(dialog.getByTestId('settings-sponsor')).toHaveAttribute('href', 'https://ko-fi.com/partbuddy');
    // A development build does not update itself (B10).
    await expect(dialog.getByTestId('updates')).toHaveAttribute('data-state', 'unavailable');
    // So it has no update switch either (SH-347), and the search does not offer one.
    await expect(dialog.getByTestId('settings-check-updates')).toHaveCount(0);
    // The version is copied for a problem report; caught in the page, the machine's clipboard stays untouched.
    await page.evaluate(() => {
      const w = globalThis as unknown as { copied?: string; navigator: { clipboard: { writeText: (text: string) => Promise<void> } } };
      w.navigator.clipboard.writeText = (text: string) => {
        w.copied = text;
        return Promise.resolve();
      };
    });
    await dialog.getByTestId('settings-version-copy').click();
    await expect.poll(() => page.evaluate(() => (globalThis as unknown as { copied?: string }).copied)).toMatch(/^PartBuddy \d+\.\d+\.\d+.* \((win32|darwin|linux)\)$/);
    await page.screenshot({ path: test.info().outputPath('settings-about.png') });
    await page.getByTestId('settings-general').click();
    await dialog.getByTestId('settings-language').getByRole('button').click();
    await page.getByRole('option', { name: 'English' }).click();
    await expect(dialog.getByRole('heading', { name: 'Settings' })).toBeVisible();
    await expect(dialog.getByTestId('settings-language').getByRole('button')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  } finally {
    await launched?.close();
    launched = null;
    rmSync(work, { recursive: true, force: true });
  }
});

test('the settings sit in the middle of the window, and the update notice goes once the download runs', async () => {
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-e2e-update-notice-'));
  try {
    launched = await launchApp({ work });
    const { app, page } = launched;
    // What the updater of an installed app reports; a development build never looks itself.
    const report = (state: { state: string; version?: string; percent?: number }) =>
      app.evaluate(({ BrowserWindow }, next) => {
        for (const window of BrowserWindow.getAllWindows()) window.webContents.send('updates:state-changed', next);
      }, state);
    // Sent again until the page listens: right after the start its subscription may not stand yet.
    await expect(async () => {
      await report({ state: 'available', version: '9.9.9' });
      await expect(page.getByTestId('notice-update')).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 30_000 });
    // The download started from the settings: the notice would offer it again and do nothing (Manuel, 12.12.2026).
    await page.getByTestId('settings').click();
    const dialog = page.getByTestId('settings-dialog');
    await expect(dialog).toBeVisible();
    await report({ state: 'downloading', percent: 10 });
    await expect(page.getByTestId('notice-update')).toHaveCount(0);
    const box = await dialog.boundingBox();
    const height = await page.evaluate(() => (globalThis as unknown as { innerHeight: number }).innerHeight);
    expect(box).not.toBeNull();
    if (box) expect(Math.abs(box.y + box.height / 2 - height / 2)).toBeLessThan(4);
  } finally {
    await launched?.close();
    launched = null;
    rmSync(work, { recursive: true, force: true });
  }
});

test('the first start walks through SolidCraft, assistant, printer and project folder once (B9)', async () => {
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-e2e-first-'));
  try {
    launched = await launchApp({ work, env: { PARTBUDDY_FIRST_START: '1' } });
    let { page } = launched;
    const setup = page.getByTestId('first-start');
    await expect(setup).toHaveAttribute('data-step', 'solidcraft');
    // SolidCraft found: the step says done, no download offered (A13).
    await expect(setup.getByTestId('first-start-state')).toHaveAttribute('data-state', 'done');
    await expect(setup.getByTestId('first-start-download')).toHaveCount(0);
    expect(await axeAtRest(page, '[data-testid="first-start"]')).toEqual([]);
    await page.screenshot({ path: test.info().outputPath('first-start.png') });
    await setup.getByTestId('first-start-next').click();
    await expect(setup).toHaveAttribute('data-step', 'assistant');
    await expect(setup.getByRole('radio', { name: /^Claude Code/ })).toBeChecked();
    // Signed in, the step says so; the model per step waits folded under "Advanced" (usability U-01).
    await expect(setup.getByTestId('agent-detail')).toContainText('Signed in');
    await expect(setup.getByTestId('first-start-models')).not.toHaveAttribute('open');
    await expect(setup.getByTestId('first-start-state')).toHaveAttribute('data-state', 'done');
    // Every step opens from the stepper; one jumped over says it was skipped (A13).
    await setup.getByTestId('first-start-step-projects').click();
    await expect(setup).toHaveAttribute('data-step', 'projects');
    await expect(setup.getByTestId('first-start-step-print')).toHaveAttribute('data-state', 'skipped');
    await expect(setup.getByTestId('first-start-step-solidcraft')).toHaveAttribute('data-state', 'done');
    await setup.getByTestId('first-start-step-print').click();
    await expect(setup).toHaveAttribute('data-step', 'print');
    // No tolerance assistant inside the setup's own steps; it waits in the settings (A13).
    await setup.getByTestId('print-tab-material').click();
    await expect(setup.getByTestId('materials-list')).toBeVisible();
    await expect(setup.getByTestId('tolerance-start')).toHaveCount(0);
    await setup.getByTestId('print-tab-printer').click();
    // A question asked inside the first start sits above it, not hidden beneath (the click checks what is on top).
    await setup.getByTestId('printers-copy').click();
    await expect(setup.getByTestId('printers-list').getByRole('option')).toHaveCount(2);
    await setup.getByTestId('printers-delete').click();
    await page.getByTestId('printers-delete-confirm').click();
    await expect(setup.getByTestId('printers-list').getByRole('option')).toHaveCount(1);
    await setup.getByTestId('printer-name').getByRole('textbox').fill('Werkstatt');
    await setup.getByTestId('first-start-next').click();
    await expect(setup).toHaveAttribute('data-step', 'projects');
    await expect(setup.getByTestId('first-start-step-print')).toHaveAttribute('data-state', 'done');
    await expect(setup.getByTestId('settings-projects-folder')).toHaveText(join(work, 'projects'));
    await setup.getByTestId('first-start-back').click();
    await expect(setup).toHaveAttribute('data-step', 'print');
    await setup.getByTestId('first-start-next').click();
    await setup.getByTestId('first-start-next').click();
    await expect(setup).toHaveCount(0);
    await expect
      .poll(() => page.evaluate(() => (globalThis as unknown as { partbuddy: { print: { part: () => Promise<{ printer: { name: string } }> } } }).partbuddy.print.part().then((part) => part.printer.name)))
      .toBe('Werkstatt');

    // Once done, it does not come back.
    await launched.close();
    launched = await launchApp({ work, env: { PARTBUDDY_FIRST_START: '1' } });
    ({ page } = launched);
    await expect(page.getByTestId('connection-status')).toBeVisible();
    await expect(page.getByTestId('first-start')).toHaveCount(0);
  } finally {
    await launched?.close();
    launched = null;
    rmSync(work, { recursive: true, force: true });
  }
});

test('the first start without SolidCraft offers the download, and Escape asks before it skips the setup (A13)', async () => {
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-e2e-first-esc-'));
  // A program that is not there: the search finds no SolidCraft.
  const env = { PARTBUDDY_FIRST_START: '1', PARTBUDDY_SOLIDCRAFT_EXE: join(work, 'missing', 'solidcraft.exe') };
  try {
    launched = await launchApp({ work, env });
    let { page } = launched;
    await windowSize(launched, 1024, 640);
    const setup = page.getByTestId('first-start');
    await expect(setup).toHaveAttribute('data-step', 'solidcraft');
    await expect(setup.getByTestId('first-start-engine-missing')).toBeVisible();
    await expect(setup.getByTestId('first-start-download')).toHaveAttribute('href', `https://github.com/tangency-labs/solidcraft/releases/tag/v${RECOMMENDED_VERSION}`);
    await expect(setup.getByTestId('first-start-state')).toHaveAttribute('data-state', 'open');
    await expect(setup.getByTestId('first-start-state')).toHaveAttribute('data-engine', 'missing');
    // The buttons stay in sight in the smallest window; the body scrolls.
    await expect(setup.getByTestId('first-start-next')).toBeInViewport();
    expect(await axeAtRest(page, '[data-testid="first-start"]')).toEqual([]);

    // Escape asks; Escape again (or "Continue setup") keeps the setup where it was.
    await setup.getByTestId('first-start-next').focus();
    await page.keyboard.press('Escape');
    const question = page.getByTestId('first-start-skip-question');
    await expect(question).toBeVisible();
    await expect(question.getByTestId('first-start-skip-cancel')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(question).toHaveCount(0);
    await expect(setup).toHaveAttribute('data-step', 'solidcraft');

    // Left without SolidCraft, its step counts as skipped.
    await setup.getByTestId('first-start-next').click();
    await expect(setup).toHaveAttribute('data-step', 'assistant');
    await expect(setup.getByTestId('first-start-step-solidcraft')).toHaveAttribute('data-state', 'skipped');

    // Installed while the setup is open, SolidCraft runs only after a restart: "Look again" finds it, the step says so
    // and offers the restart (A13). The test points the main process at an existing program instead of installing one.
    await setup.getByTestId('first-start-step-solidcraft').click();
    await launched.app.evaluate((_electron, exe) => {
      process.env.PARTBUDDY_SOLIDCRAFT_EXE = exe;
    }, process.execPath);
    await setup.getByTestId('first-start-search').click();
    await expect(setup.getByTestId('first-start-state')).toHaveAttribute('data-engine', 'restart');
    await expect(setup.getByTestId('first-start-state')).toContainText('Restart needed');
    await expect(setup.getByTestId('first-start-engine-missing')).toHaveCount(0);
    await expect(setup.getByTestId('engine-restart-hint')).toBeVisible();
    await expect(setup.getByTestId('engine-restart')).toBeVisible();
    await expect(setup.getByTestId('first-start-step-solidcraft')).toHaveAttribute('data-state', 'skipped');

    await setup.getByTestId('first-start-next').focus();
    await page.keyboard.press('Escape');
    await question.getByTestId('first-start-skip-confirm').click();
    await expect(setup).toHaveCount(0);

    // Skipped is skipped for good.
    await launched.close();
    launched = await launchApp({ work, env });
    ({ page } = launched);
    await expect(page.getByTestId('connection-status')).toBeVisible();
    await expect(page.getByTestId('first-start')).toHaveCount(0);
  } finally {
    await launched?.close();
    launched = null;
    rmSync(work, { recursive: true, force: true });
  }
});

test('the settings open with Ctrl+comma, find every option by search and open one directly', async () => {
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-e2e-settings-search-'));
  try {
    launched = await launchApp({ work });
    const { page } = launched;
    const dialog = page.getByTestId('settings-dialog');
    await expect(page.getByTestId('settings')).toBeVisible();
    await page.keyboard.press('Control+Comma');
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId('settings-general')).toHaveAttribute('aria-selected', 'true');
    // The arrow keys move through the sections.
    await page.getByTestId('settings-general').focus();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByTestId('settings-assistant')).toHaveAttribute('aria-selected', 'true');

    // Search across sections; Ctrl+F goes there from anywhere in the settings, Enter opens the first hit and highlights it.
    const search = dialog.getByTestId('settings-search');
    await expect(page.getByTestId('settings-assistant')).toBeFocused();
    await page.keyboard.press('Control+f');
    await expect(search).toBeFocused();
    await search.fill('dark');
    const results = dialog.getByTestId('settings-search-results');
    await expect(results.locator('[data-setting]')).toHaveCount(1);
    // The row itself, with its control and the match in bold, named with its section and group.
    await expect(results.locator('[data-setting="theme"]')).toContainText('Theme');
    await expect(results.getByTestId('settings-theme')).toBeVisible();
    await expect(results.getByRole('heading', { name: 'General › Language and appearance' })).toBeVisible();
    // No section is marked while the results from all of them show (audit N-04).
    await expect(page.getByTestId('settings-general')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await search.press('Enter');
    await expect(page.getByTestId('settings-general')).toHaveAttribute('aria-selected', 'true');
    await expect(dialog.locator('[data-setting="theme"]')).toHaveAttribute('data-highlighted', 'true');
    await expect(dialog.locator('[data-setting="theme"]')).not.toHaveAttribute('data-highlighted', 'true', { timeout: 5000 });

    // Down from the field reaches the first control among the results; a hit changes right there.
    await search.fill('web');
    await expect(results.locator('[data-setting="research"]').getByTestId('setting-match').first()).toHaveText(/^web$/i);
    await search.press('ArrowDown');
    const research = results.getByTestId('research').getByRole('switch');
    await expect(research).toBeFocused();
    await expect(research).toBeChecked();
    await page.keyboard.press('Space');
    await expect(research).not.toBeChecked();
    await page.keyboard.press('Space');
    await expect(research).toBeChecked();
    // Enter in the field opens the first hit in its section.
    await search.press('Enter');
    await expect(page.getByTestId('settings-assistant')).toHaveAttribute('aria-selected', 'true');
    await expect(dialog.locator('[data-setting="research"]')).toBeInViewport();
    await search.fill('nothing like this');
    await expect(dialog.getByTestId('settings-search-empty')).toBeVisible();
    // The empty result offers to clear the search.
    await dialog.getByTestId('settings-search-empty').getByRole('button', { name: 'Clear search' }).click();
    await expect(search).toHaveValue('');
    await search.fill('nothing like this');
    // Esc clears the search first, then closes the settings.
    await search.press('Escape');
    await expect(search).toHaveValue('');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    // Every option opens directly from anywhere in the app (deep link).
    await page.keyboard.press('Control+Comma');
    // The section of the best hit comes first, the one Enter opens.
    await search.fill('printer');
    await expect(results.locator('[data-section]').first()).toHaveAttribute('data-section', 'print');
    await search.fill('materials');
    await search.press('Enter');
    await expect(page.getByTestId('settings-print')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('print-tab-material')).toHaveAttribute('aria-selected', 'true');
    await dialog.getByTestId('dialog-close').click();
    await expect(dialog).toHaveCount(0);
    // The assistant chip links to its options in the settings.
    await page.getByTestId('agent-status').click();
    await page.getByTestId('agent-settings').click();
    await expect(page.getByTestId('settings-assistant')).toHaveAttribute('aria-selected', 'true');
    await expect(dialog.locator('[data-setting="research"]')).toHaveAttribute('data-highlighted', 'true');
    await expect(dialog.getByTestId('research').getByRole('switch')).toBeFocused();

    // Focused, the close button shows its tooltip; Escape still closes the settings (usability U-03).
    await dialog.getByTestId('dialog-close').focus();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    // "?" outside a text field lists the shortcuts (U-20).
    await page.getByTestId('settings').focus();
    await page.keyboard.press('Shift+?');
    await expect(page.getByTestId('settings-shortcuts')).toHaveAttribute('aria-selected', 'true');
  } finally {
    await launched?.close();
    launched = null;
    rmSync(work, { recursive: true, force: true });
  }
});

test('the command search finds and runs commands, explains locked ones and opens a setting (UI 2027, A8)', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  const search = page.getByTestId('command-search');
  const input = page.getByTestId('command-search-input');
  const rows = search.getByTestId('command-search-row');

  // The field in the title bar opens it; Esc closes it and the focus goes back to the field.
  const field = page.getByTestId('command-search-field');
  await field.click();
  await expect(search).toBeVisible();
  await expect(input).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(search).toHaveCount(0);
  await expect(field).toBeFocused();

  // Ctrl+K: "schn" finds the section (German search words in the English interface); Enter runs it.
  await page.keyboard.press('Control+k');
  await expect(input).toBeFocused();
  await input.fill('schn');
  await expect(rows.first()).toContainText('Section view');
  await expect(rows.first()).toHaveAttribute('data-entry', 'command:view.section');
  await page.keyboard.press('Enter');
  await expect(search).toHaveCount(0);
  await expect(page.getByTestId('section-panel')).toBeVisible();

  // Ctrl+Shift+P too; a command that cannot run now shows why and runs nothing.
  await page.keyboard.press('Control+Shift+P');
  await input.fill('undo');
  const undo = search.locator('[data-entry="command:design.undo"]').first();
  await expect(undo).toContainText('Nothing to undo');
  await expect(undo).toHaveAttribute('aria-disabled', 'true');
  // ">" lists commands only: no settings.
  await input.fill('>appearance');
  await expect(search.locator('[data-section="settings"]')).toHaveCount(0);
  // "?" explains the check levels.
  await input.fill('?tg');
  await expect(rows.first()).toContainText('What does TG mean?');
  // With a section open, ending it fits the moment.
  await input.fill('');
  await expect(rows.first()).toHaveAttribute('data-entry', 'command:view.section');
  await expect(rows.first()).toHaveAttribute('data-section', 'fits');

  // A setting opens at its place in the settings.
  await input.fill('appearance');
  const theme = search.locator('[data-entry="setting:theme"]');
  await expect(theme).toBeVisible();
  await theme.click();
  const dialog = page.getByTestId('settings-dialog');
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId('settings-general')).toHaveAttribute('aria-selected', 'true');
  await expect(dialog.locator('[data-setting="theme"]')).toHaveAttribute('data-highlighted', 'true');

  // What ran is under "Recent", and Delete takes it out again.
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0, { timeout: 500 });
  }).toPass();
  await page.keyboard.press('Control+k');
  const recent = search.locator('[data-section="recent"][data-entry="setting:theme"]');
  await expect(recent).toBeVisible();
  // Keys only: a pointer resting on another row would move the focus there.
  await page.mouse.move(0, 0);
  while ((await recent.getAttribute('data-focused')) !== 'true') await input.press('ArrowDown');
  await input.press('Delete');
  await expect(recent).toHaveCount(0);
});

test('an old profile opens with its settings, and reset puts a section back to the defaults', async () => {
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-e2e-settings-old-'));
  const profile = join(work, 'profile');
  mkdirSync(profile, { recursive: true });
  // The three files of PartBuddy before one settings file, with a value from a newer version.
  writeFileSync(join(profile, 'general.json'), JSON.stringify({ language: 'de', setupDone: true }));
  writeFileSync(join(profile, 'appearance.json'), JSON.stringify({ theme: 'dark' }));
  writeFileSync(join(profile, 'assistant-settings.json'), JSON.stringify({ webResearch: false, models: { chatgpt: { model: 'from-the-future', effort: null } } }));
  try {
    launched = await launchApp({ work });
    let { page } = launched;
    const dialog = page.getByTestId('settings-dialog');
    await page.getByTestId('settings').click();
    // The test launcher fixes the window language with --lang; the choice itself is what was stored.
    await expect(dialog.getByTestId('settings-language').getByRole('button')).toContainText('Deutsch');
    await expect(dialog.getByTestId('settings-theme').getByRole('radio', { name: 'Dark' })).toBeChecked();
    await page.getByTestId('settings-assistant').click();
    await expect(dialog.getByTestId('research').getByRole('switch')).not.toBeChecked();
    const stored = JSON.parse(readFileSync(join(profile, 'settings.json'), 'utf8')) as Record<string, unknown>;
    expect(stored).toMatchObject({ language: 'de', theme: 'dark', webResearch: false, models: { chatgpt: { model: 'from-the-future', effort: null } } });
    expect(existsSync(join(profile, 'general.json'))).toBe(true);

    // Reset of the general section: language and theme back, the assistant untouched; asked first.
    await page.getByTestId('settings-general').click();
    await dialog.getByTestId('settings-reset-general').click();
    await expect(page.getByTestId('settings-reset-confirm')).toContainText('project folder');
    await page.getByTestId('settings-reset-go').click();
    // "System language" may now show in German, as the system's own language.
    await expect(dialog.getByTestId('settings-language').getByRole('button')).toContainText(/System language|Systemsprache/);
    await expect(dialog.getByTestId('settings-theme').getByRole('radio').last()).toBeChecked();

    // Survives a restart.
    await launched.close();
    launched = await launchApp({ work });
    ({ page } = launched);
    const again = page.getByTestId('settings-dialog');
    await page.getByTestId('settings').click();
    await expect(again.getByTestId('settings-theme').getByRole('radio').last()).toBeChecked();
    await page.getByTestId('settings-assistant').click();
    await expect(again.getByTestId('research').getByRole('switch')).not.toBeChecked();
    await again.getByTestId('settings-reset-assistant').click();
    await page.getByTestId('settings-reset-go').click();
    await expect(again.getByTestId('research').getByRole('switch')).toBeChecked();
    await expect(again.getByTestId('design-rounding').getByRole('switch')).toBeChecked();
  } finally {
    await launched?.close();
    launched = null;
    rmSync(work, { recursive: true, force: true });
  }
});

test('interface size, start behaviour and update check are kept, and the shortcuts are listed', async () => {
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-e2e-settings-basics-'));
  const zoom = (app: LaunchedApp['app']) => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.webContents.getZoomFactor());
  try {
    launched = await launchApp({ work });
    let { app, page } = launched;
    await expect(page.getByTestId('settings')).toBeVisible();
    await page.keyboard.press('Control+Comma');
    let dialog = page.getByTestId('settings-dialog');
    // A number in 10 % steps, as in the target picture: typed, or one step up.
    const size = dialog.getByTestId('settings-zoom').getByRole('textbox');
    await size.fill('110');
    await size.press('Enter');
    await expect.poll(() => zoom(app)).toBe(1.1);
    // The stored value is back in the field before the next step counts from it.
    await expect(size).toHaveValue('110');
    await size.press('ArrowUp');
    await expect.poll(() => zoom(app)).toBe(1.2);
    await dialog.getByTestId('settings-start-page').getByText('Last project').click();

    // The shortcuts, found by what they do.
    await dialog.getByTestId('settings-search').fill('undo');
    await expect(dialog.getByTestId('settings-search-results').getByTestId('shortcut-design.undo')).toContainText('Ctrl');
    await dialog.getByTestId('settings-search').press('Enter');
    await expect(page.getByTestId('settings-shortcuts')).toHaveAttribute('aria-selected', 'true');
    await expect(dialog.getByTestId('shortcut-design.redo')).toContainText('Ctrl');
    await page.screenshot({ path: test.info().outputPath('settings-shortcuts.png') });

    await launched.close();
    launched = await launchApp({ work });
    ({ app, page } = launched);
    await expect.poll(() => zoom(app)).toBe(1.2);
    await page.getByTestId('settings').click();
    dialog = page.getByTestId('settings-dialog');
    await expect(dialog.getByTestId('settings-zoom').getByRole('textbox')).toHaveValue('120');
    await expect(dialog.getByTestId('settings-start-page').getByRole('radio', { name: 'Last project' })).toBeChecked();
    // Reset of the general section brings the size back at once.
    await page.getByTestId('settings-general').click();
    await dialog.getByTestId('settings-reset-general').click();
    await page.getByTestId('settings-reset-go').click();
    await expect.poll(() => zoom(app)).toBe(1);
  } finally {
    await launched?.close();
    launched = null;
    rmSync(work, { recursive: true, force: true });
  }
});

test('the settings show which SolidCraft runs and its version (R0)', async () => {
  launched = await launchApp();
  const { page } = launched;
  await page.getByTestId('settings').click();
  await page.getByTestId('settings-solidcraft').click();
  const dialog = page.getByTestId('solidcraft-engine');
  await expect(dialog).toBeVisible();
  // The test environment names the program; it is no SolidCraft, so its version stays unknown.
  await expect(dialog.getByText('Set from outside – cannot be changed here')).toBeVisible();
  await expect(page.getByTestId('engine-version')).toHaveText('Unknown');
  await expect(page.getByTestId('engine-support')).toHaveCount(0);
  await expect(page.getByTestId('engine-choose')).toBeDisabled();
  await expect(page.getByTestId('engine-restart')).toHaveCount(0);
  expect(await axeAtRest(page, '[data-testid="solidcraft-engine"]')).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('the chat is as wide as the user drags it, by mouse or keyboard, and stays so', async () => {
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-e2e-chat-width-'));
  // Rounded: with display scaling the box measures a fraction of a pixel off (580.00006).
  const width = async (page: LaunchedApp['page']) => Math.round((await page.getByTestId('panel-assistant').boundingBox())?.width ?? 0);
  try {
    launched = await launchApp({ work });
    let { page } = launched;
    // Wide enough for both panels: below 1280 px one folds to a rail and the chat may not grow past 480 (A10; the CI runner's window is 1024).
    await windowSize(launched, 1440, 900);
    await showAssistant(page);
    const handle = page.getByRole('separator', { name: 'Chat width' });
    await expect(handle).toHaveAttribute('aria-valuenow', '400');
    const box = await handle.boundingBox();
    if (!box) throw new Error('no handle');
    // Dragging left widens the chat, as far as the window leaves the view its room.
    await page.mouse.move(box.x + box.width / 2, box.y + 200);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 - 160, box.y + 200, { steps: 8 });
    await page.mouse.up();
    const max = Number(await handle.getAttribute('aria-valuemax'));
    expect(max).toBeGreaterThan(500);
    await expect.poll(() => width(page)).toBe(Math.min(560, max));
    await page.screenshot({ path: test.info().outputPath('chat-wide.png') });
    // The keyboard narrows it; it never gets narrower than the minimum.
    await handle.focus();
    await page.keyboard.press('End');
    await expect(handle).toHaveAttribute('aria-valuenow', String(max));
    await page.keyboard.press('Home');
    await expect(handle).toHaveAttribute('aria-valuenow', '320');
    await page.keyboard.press('ArrowLeft');
    await expect(handle).toHaveAttribute('aria-valuenow', '336');

    // The width survives a restart; a double-click brings back the standard width.
    await launched.close();
    launched = await launchApp({ work });
    ({ page } = launched);
    await showAssistant(page);
    await expect(page.getByRole('separator', { name: 'Chat width' })).toHaveAttribute('aria-valuenow', '336');
    await page.getByRole('separator', { name: 'Chat width' }).dblclick();
    await expect(page.getByRole('separator', { name: 'Chat width' })).toHaveAttribute('aria-valuenow', '400');
  } finally {
    await launched?.close();
    launched = null;
    rmSync(work, { recursive: true, force: true });
  }
});

/**
 * The window's inner size in CSS px, set and waited for (UI 2027, A10). A test window off screen counts its hidden
 * frame into the page (8 px each side), so the size is corrected by what the page got, below the minimum if need be.
 */
async function windowSize(app: LaunchedApp, width: number, height: number) {
  await app.app.evaluate(
    ({ BrowserWindow }, [w = 0, h = 0]) => {
      const window = BrowserWindow.getAllWindows()[0];
      if (!window) return;
      window.setSize(w, h);
      const [cw = w, ch = h] = window.getContentSize();
      if (cw === w && ch === h) return;
      window.setMinimumSize(Math.min(1024, w - (cw - w)), Math.min(640, h - (ch - h)));
      window.setSize(w - (cw - w), h - (ch - h));
    },
    [width, height],
  );
  await expect.poll(() => app.page.evaluate(() => (globalThis as unknown as { innerWidth: number }).innerWidth)).toBe(width);
}

const viewWidth = async (page: Page) => Math.round((await page.getByTestId('viewer').boundingBox())?.width ?? 0);

test('the panels fold to rails and back by button and key, are dragged, kept and reset (UI 2027, A10)', async () => {
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-e2e-layout-'));
  try {
    launched = await launchApp({ work });
    await windowSize(launched, 1280, 800);
    let { page } = launched;
    const project = page.getByTestId('panel-project');
    const chat = page.getByTestId('panel-assistant');
    await expect(project).toHaveAttribute('data-width', '320');
    await expect(chat).toHaveAttribute('data-width', '400');
    // Without a part the tabs stay and say why they are empty.
    await expect(project.getByText('No part open yet')).toBeVisible();

    // Folded, the project is a 48 px rail with its tabs as icons; an icon opens the panel at that tab.
    await page.getByTestId('project-collapse').click();
    const rail = page.getByTestId('project-rail');
    await expect(rail).toBeVisible();
    expect(Math.round((await rail.boundingBox())?.width ?? 0)).toBe(48);
    await page.screenshot({ path: test.info().outputPath('layout-project-folded.png') });
    await rail.getByTestId('project-rail-timeline').click();
    await expect(project).toBeVisible();
    await expect(page.getByTestId('project-tab-timeline')).toHaveAttribute('aria-selected', 'true');
    await page.getByTestId('project-tab-structure').click();

    // The keys of the register fold and open them: Ctrl+B the project, Ctrl+J the assistant.
    await page.keyboard.press('Control+b');
    await expect(rail).toBeVisible();
    await page.keyboard.press('Control+j');
    await expect(page.getByTestId('assistant-rail')).toBeVisible();
    expect(await viewWidth(page)).toBe(1280 - 2 * 48);
    await page.keyboard.press('Control+b');
    await page.keyboard.press('Control+j');
    await expect(project).toBeVisible();
    await expect(chat).toBeVisible();

    // The divider is dragged and goes back to the standard width on a double click; it is 24 px wide to grab.
    const handle = page.getByTestId('project-resizer');
    const box = await handle.boundingBox();
    if (!box) throw new Error('no divider');
    expect(Math.round(box.width)).toBe(24);
    await page.mouse.move(box.x + box.width / 2, box.y + 300);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 60, box.y + 300, { steps: 6 });
    await page.mouse.up();
    await expect(project).toHaveAttribute('data-width', '380');
    // The chat's widest leaves the view 480 px beside the project as wide as it is now.
    const chatHandle = page.getByTestId('chat-resizer');
    await chatHandle.focus();
    await page.keyboard.press('End');
    await expect(chatHandle).toHaveAttribute('aria-valuenow', String(1280 - 380 - 480));
    expect(await viewWidth(page)).toBe(480);
    await page.screenshot({ path: test.info().outputPath('layout-widest.png') });
    await handle.dblclick();
    await expect(project).toHaveAttribute('data-width', '320');

    // Widths and folding are kept for the next start.
    await page.keyboard.press('Control+b');
    await expect(rail).toBeVisible();
    await launched.close();
    launched = await launchApp({ work });
    await windowSize(launched, 1280, 800);
    ({ page } = launched);
    await expect(page.getByTestId('project-rail')).toBeVisible();
    await expect(page.getByTestId('panel-assistant')).toHaveAttribute('data-width', String(1280 - 380 - 480));

    // Settings › Panels puts the standard layout back.
    await page.keyboard.press('Control+Comma');
    await page.getByTestId('settings-layout-reset').click();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('panel-project')).toHaveAttribute('data-width', '320');
    await expect(page.getByTestId('panel-assistant')).toHaveAttribute('data-width', '400');
  } finally {
    await launched?.close();
    launched = null;
    rmSync(work, { recursive: true, force: true });
  }
});

test('F6 and Shift+F6 go round project, view, assistant and status bar with a visible focus (UI 2027, A10)', async () => {
  const { app } = await connectedApp();
  await windowSize(app, 1280, 800);
  const { page } = app;
  const focused = () =>
    page.evaluate(() => {
      // Runs in the renderer; typed loosely because this file is compiled for Node.
      interface Focused {
        getAttribute(name: string): string | null;
      }
      const view = globalThis as unknown as { document: { activeElement: Focused | null }; getComputedStyle(element: Focused, pseudo?: string): { outlineStyle: string } };
      const element = view.document.activeElement;
      // The view draws its ring on a layer over the canvas (::after).
      const ring = element ? [view.getComputedStyle(element).outlineStyle, view.getComputedStyle(element, '::after').outlineStyle].find((style) => style !== 'none') : undefined;
      return { region: element?.getAttribute('data-region') ?? null, ring: ring ?? 'none' };
    });
  await page.getByTestId('viewer').click({ position: { x: 300, y: 300 } });
  for (const region of ['assistant', 'status', 'project', 'viewport']) {
    await page.keyboard.press('F6');
    await expect.poll(focused).toEqual({ region, ring: 'solid' });
  }
  await page.keyboard.press('Shift+F6');
  await expect.poll(focused).toEqual({ region: 'project', ring: 'solid' });
  await page.screenshot({ path: test.info().outputPath('layout-f6-project.png') });
  // From the message field F6 goes on too: it is no text key.
  const composer = page.getByRole('textbox', { name: 'Message to the assistant' });
  await expect(composer).toBeEnabled({ timeout: 15_000 });
  await composer.focus();
  await page.keyboard.press('F6');
  await expect.poll(focused).toEqual({ region: 'status', ring: 'solid' });
});

test('a window of 1024 × 640 keeps one panel open and the view at least 480 px wide (UI 2027, A10)', async () => {
  launched = await launchApp();
  const { app, page } = launched;
  expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.getMinimumSize())).toEqual([1024, 640]);
  await windowSize(launched, 1024, 640);
  // The assistant was used last: it stays open, the project is a rail.
  await expect(page.getByTestId('project-rail')).toBeVisible();
  await expect(page.getByTestId('panel-assistant')).toBeVisible();
  expect(await viewWidth(page)).toBeGreaterThanOrEqual(480);
  await page.screenshot({ path: test.info().outputPath('layout-1024.png') });
  // Opening the project folds the assistant to its rail; wider again, both are open.
  await page.getByTestId('project-expand').click();
  await expect(page.getByTestId('assistant-rail')).toBeVisible();
  await expect(page.getByTestId('panel-project')).toBeVisible();
  expect(await viewWidth(page)).toBeGreaterThanOrEqual(480);
  await windowSize(launched, 1280, 800);
  await expect(page.getByTestId('panel-project')).toBeVisible();
  await expect(page.getByTestId('panel-assistant')).toBeVisible();
});

test('title bar and status bar keep the order of the target picture and fit a window of 1024 × 640 (UI 2027, A11)', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await windowSize(app, 1440, 900);
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  await expect(page.getByTestId('print-check')).toBeVisible({ timeout: 15_000 });
  const left = async (testId: string) => (await page.getByTestId(testId).boundingBox())?.x ?? Number.NaN;
  const inOrder = async (ids: string[]) => {
    const xs = await Promise.all(ids.map(left));
    expect(xs.every((x, i) => i === 0 || x > (xs[i - 1] ?? Number.POSITIVE_INFINITY)), `${ids.join(' < ')}: ${xs.join(', ')}`).toBe(true);
  };
  // Logo | project, versions | undo, redo … print check, export, search, the assistant (A15b), settings.
  await inOrder(['home-button', 'project-menu', 'versions-button', 'undo', 'redo', 'print-check', 'export', 'command-search-field', 'agent-status', 'settings']);
  // The search's words, long or short, show whole inside the field or not at all, never cut to "S…".
  const field = await page.getByTestId('command-search-field').boundingBox();
  if (!field) throw new Error('search field not measured');
  for (const id of ['command-search-words', 'command-search-short']) {
    const words = await page.getByTestId(id).boundingBox();
    if (words) expect(words.y >= field.y + field.height || words.x + words.width <= field.x + field.width).toBe(true);
  }
  // So are its keys, and its icon always shows whole (A17 review: a long print chip cut "Strg K" and the icon).
  const searchWhole = async () => {
    const width = (await page.getByTestId('command-search-field').boundingBox())?.width ?? 0;
    expect(width).toBeGreaterThanOrEqual(34);
    // Inside the clipping row whole, or wrapped onto its hidden second line.
    type Rect = { top: number; bottom: number; left: number; right: number };
    const keys = await page.getByTestId('command-search-keys').evaluate((element: { getBoundingClientRect(): Rect; parentElement: { getBoundingClientRect(): Rect } | null }) => {
      const own = element.getBoundingClientRect();
      const row = element.parentElement?.getBoundingClientRect() ?? own;
      return own.top >= row.bottom ? 'hidden' : own.left >= row.left - 0.5 && own.right <= row.right + 0.5 ? 'whole' : 'cut';
    });
    expect(keys).not.toBe('cut');
    // Without its keys the field is the icon's square, not an empty field (A17 rests: 75 px at 1024).
    if (keys === 'hidden') expect(width).toBeLessThan(35);
  };
  await searchWhole();
  // Connection | bodies and faces | how to pick … unit; material and printer moved into the print check (A17).
  const status = page.locator('footer');
  await expect(status.getByTestId('connection-status')).toHaveText('SolidCraft connected');
  await expect(status.getByTestId('view-hint')).toBeVisible();
  await inOrder(['connection-status', 'mesh-summary', 'view-hint', 'status-material']);
  await expect(status).toHaveCSS('font-size', '12px');
  await page.screenshot({ path: test.info().outputPath('bars-1440.png') });

  const fits = () =>
    page.evaluate(() => {
      // Runs in the renderer; typed loosely because this file is compiled for Node.
      const view = globalThis as unknown as { document: { querySelectorAll(selector: string): ArrayLike<{ scrollWidth: number; clientWidth: number; outerHTML: string }> } };
      return Array.from(view.document.querySelectorAll('header[data-testid="title-bar"], footer, header[data-testid="title-bar"] > :not(.sr-only), footer > :not(.sr-only)'))
        .filter((element) => element.scrollWidth > element.clientWidth + 1)
        .map((element) => `${element.outerHTML.slice(0, 120)} (${String(element.scrollWidth)} > ${String(element.clientWidth)})`);
    });
  expect(await fits()).toEqual([]);
  // At the smallest window the hint goes first; nothing is cut or scrolls, the search gives way to its icon and keys.
  await windowSize(app, 1024, 640);
  await expect(status.getByTestId('view-hint')).toBeHidden();
  await expect(page.getByTestId('print-check')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Export', exact: true })).toBeVisible();
  // The versions give their word first; the save state keeps its own (A11 review).
  await expect.poll(async () => (await page.getByTestId('versions-button').boundingBox())?.width).toBeLessThanOrEqual(28);
  // Without its word the button keeps its name as tooltip (A11 review, round 2).
  await expect(await hoverTip(page, page.getByTestId('versions-button'))).toContainText('Versions');
  await page.mouse.move(500, 300);
  // The assistant keeps its dot and its model whole; the provider gives way (A15b).
  await expect(page.getByTestId('agent-status')).toBeVisible();
  expect(await page.getByTestId('agent-status').locator('.truncate').evaluate((model: { scrollWidth: number; clientWidth: number }) => model.scrollWidth - model.clientWidth)).toBeLessThanOrEqual(0);
  // A short project name stays whole.
  expect(await page.getByTestId('design-name').evaluate((name: { scrollWidth: number; clientWidth: number }) => name.scrollWidth - name.clientWidth)).toBeLessThanOrEqual(0);
  expect(await fits()).toEqual([]);
  await searchWhole();
  const titleRight = await page.getByTestId('settings').boundingBox();
  const overlay = await page.evaluate(() => (globalThis as unknown as { navigator: { windowControlsOverlay?: { getTitlebarAreaRect(): { x: number; width: number } } } }).navigator.windowControlsOverlay?.getTitlebarAreaRect());
  if (titleRight && overlay && overlay.width > 0) expect(titleRight.x + titleRight.width).toBeLessThanOrEqual(overlay.x + overlay.width);
  await page.screenshot({ path: test.info().outputPath('bars-1024.png') });
  // In German too, with a pick named in the status bar: the material stays whole.
  await page.getByTestId('settings').click();
  const dialog = page.getByTestId('settings-dialog');
  await dialog.getByTestId('settings-language').locator('select').selectOption('de');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  const view = await page.getByTestId('viewport').boundingBox();
  if (!view) throw new Error('viewport not visible');
  await page.mouse.click(view.x + view.width / 2, view.y + view.height / 2);
  await expect(status.getByTestId('focus-name')).toBeVisible();
  const material = status.getByTestId('status-material');
  await expect(material).toHaveText('Druckprüfung: PLA');
  const [own, bar] = [await material.boundingBox(), await status.boundingBox()];
  if (!own || !bar) throw new Error('status bar not measured');
  expect(own.x + own.width).toBeLessThan(bar.x + bar.width);
  expect(await fits()).toEqual([]);
  await expect(await hoverTip(page, material)).toContainText('Damit rechnet die Druckprüfung; das Filament der Körper steht in der Struktur');
  await page.screenshot({ path: test.info().outputPath('bars-1024-de.png') });
});

test('a test window made wider than the screen stays beside all displays', async () => {
  launched = await launchApp();
  // A photo spec set 1920 px with the window's left edge still at −1848: it reached 88 px into the screen (2026-12-05).
  const outside = () =>
    launched?.app.evaluate(({ BrowserWindow, screen }) => {
      const bounds = BrowserWindow.getAllWindows()[0]?.getBounds();
      const left = Math.min(...screen.getAllDisplays().map((display) => display.bounds.x));
      return bounds ? bounds.x + bounds.width <= left : false;
    });
  await expect.poll(outside).toBe(true);
  await launched.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(2600, 1100));
  await expect.poll(outside).toBe(true);
});

test('the title bar is part of the window, with the system window buttons beside it', async () => {
  launched = await launchApp();
  const { page } = launched;
  await expect(page.getByTestId('title-bar')).toContainText('PartBuddy');
  const overlay = await page.evaluate(() => {
    // Runs in the renderer; typed loosely because this file is compiled for Node.
    const view = globalThis as unknown as {
      innerWidth: number;
      navigator: { windowControlsOverlay?: { visible: boolean; getTitlebarAreaRect(): { width: number; height: number } } };
    };
    const overlay = view.navigator.windowControlsOverlay;
    return { visible: overlay?.visible ?? false, width: overlay?.getTitlebarAreaRect().width ?? 0, viewport: view.innerWidth };
  });
  expect(overlay.visible).toBe(true);
  // Test windows open beside all displays, without focus: nothing of a test run is seen.
  const bounds = await launched.app.evaluate(({ BrowserWindow, screen }) => {
    const window = BrowserWindow.getAllWindows()[0];
    return {
      right: (window?.getBounds().x ?? 0) + (window?.getBounds().width ?? 0),
      leftmost: Math.min(...screen.getAllDisplays().map((display) => display.bounds.x)),
      focused: window?.isFocused() ?? true,
    };
  });
  if (process.env.PARTBUDDY_WINDOW_DISPLAY !== 'leftmost') expect(bounds.right).toBeLessThan(bounds.leftmost);
  expect(bounds.focused).toBe(false);
  // The window buttons take room at the side; the title bar keeps clear of them.
  expect(overlay.width).toBeGreaterThan(0);
  expect(overlay.width).toBeLessThan(overlay.viewport);
});

test('every connection state explains itself', async () => {
  launched = await launchApp();
  const { page } = launched;
  await expect(page.getByTestId('connection-status')).toHaveText('SolidCraft not running');
  await expect(page.getByText('SolidCraft is not running')).toBeVisible();
  await expect(page.getByTestId('viewer').getByRole('button', { name: 'Start SolidCraft' })).toBeVisible();
  // The status bar names the next step beside the state, and says it to a screen reader (UI 2027, A11).
  await expect(page.getByTestId('connection-action')).toHaveText('Start');
  await expect(page.getByTestId('connection-action')).toHaveAccessibleName('Start SolidCraft');
  await expect(page.locator('footer [role="status"]').first()).toHaveText('SolidCraft not running');

  fake = new FakeSolidCraft({ controlDir: launched.controlDir });
  await fake.start();
  await lookAgain(page);
  await expect(page.getByTestId('connection-status')).toHaveAttribute('data-revision', '1');
  // The mesh comes after the revision: stopped before it arrived, there was no model to keep (CI under load, PR #543).
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces', { timeout: 15_000 });

  await expect(page.getByTestId('connection-action')).toHaveCount(0);

  await fake.stop();
  // The lost state stands about 2 s before the look again reads "not running": under CI load the check came after it
  // (red at #734 and #745), so either of the two may show here.
  await expect(page.getByText(/^(The connection to SolidCraft was lost|SolidCraft is not running)$/).first()).toBeVisible();
  // A lost connection is looked for again after 2 s and then reads "not running": either step names its own next step.
  await expect
    .poll(async () => `${await page.getByTestId('connection-status').textContent()}: ${await page.getByTestId('connection-action').textContent()}`)
    .toMatch(/^(Connection to SolidCraft lost: Look again|SolidCraft not running: Start)$/);
  // The last model stays visible while SolidCraft is away.
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
});

test('the renderer sees only the typed bridge', async () => {
  launched = await launchApp();
  const globals = await launched.page.evaluate(() => {
    // Runs in the renderer; typed loosely because this file is compiled for Node.
    const page = globalThis as unknown as { partbuddy?: { solidcraft?: object }; require?: unknown; process?: unknown };
    return {
      bridge: Object.keys(page.partbuddy ?? {}).sort(),
      solidcraft: Object.keys(page.partbuddy?.solidcraft ?? {}).sort(),
      require: typeof page.require,
      process: typeof page.process,
    };
  });
  expect(globals).toEqual({
    bridge: ['agent', 'appInfo', 'assembly', 'chat', 'design', 'mirror', 'notes', 'print', 'project', 'relaunch', 'scans', 'settings', 'sketches', 'solidcraft', 'updates', 'viewer', 'window'],
    solidcraft: ['chooseEngine', 'engine', 'onStatus', 'retry', 'start', 'status'],
    require: 'undefined',
    process: 'undefined',
  });
  const csp = await launched.page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("script-src 'self'");
  expect(csp).not.toContain('unsafe-eval');
});

test('OpenCode is a route of its own, with its models and the way to connect a provider (issue 489)', async () => {
  launched = await launchApp();
  const { page } = launched;
  await page.getByTestId('agent-status').click();
  await page.getByTestId('agent-menu').getByText('OpenCode', { exact: true }).click();
  // Ready without a sign-in: the free models need none.
  await expect(page.getByTestId('agent-status')).toHaveText('OpenCode · opencode/Big Pickle', { timeout: 30_000 });
  // The menu stays open after the choice.
  await expect(page.getByTestId('agent-detail')).toContainText('OpenCode 2.3.2');
  await expect(page.getByTestId('opencode-connect')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('opencode-menu.png') });
});

test('the assistant shows the signed-in plan and needs SolidCraft', async () => {
  launched = await launchApp();
  const { page } = launched;
  await windowSize(launched, 1440, 900);
  // The assistant sits in the title bar (A15b): provider and model; the effort in its tooltip, the plan in its menu.
  const chip = page.getByTestId('agent-status');
  await expect(chip).toHaveText('Claude · Opus 9');
  await expect(chip).toHaveAttribute('data-label', 'Claude Code · Opus 9 · Medium');
  await expect(page.getByTestId('title-bar').getByTestId('agent-status')).toBeVisible();
  await chip.click();
  await expect(page.getByTestId('agent-detail')).toHaveText('Signed in · Claude Code 9.9.9 · Claude subscription');
  await expect(page.getByRole('radio', { name: /^Claude Code/ })).toBeChecked();
  // At 900 px the menu fits without scrolling: the models per step are folded (A15b).
  const overflow = await page.getByTestId('agent-menu').evaluate((menu) => {
    const box = menu as unknown as { scrollHeight: number; clientHeight: number };
    return box.scrollHeight - box.clientHeight;
  });
  expect(overflow).toBeLessThanOrEqual(0);
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.waitForTimeout(300);
    await page.screenshot({ path: test.info().outputPath(`agent-menu-${scheme}.png`) });
  }
  await page.emulateMedia({ colorScheme: 'light' });
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('agent-menu')).toBeHidden();
  await expect(page.getByText('Connect SolidCraft first; the assistant works on the open part.')).toBeVisible();
  // The way to SolidCraft where it is missing (AS-163).
  await expect(page.getByTestId('composer-connection-action')).toBeVisible();
  await page.mouse.move(700, 500);
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.waitForTimeout(300);
    await page.screenshot({ path: test.info().outputPath(`composer-locked-${scheme}.png`) });
  }
  await expect(page.getByRole('textbox', { name: 'Message to the assistant' })).toBeDisabled();
});

test('the chip names the model that builds as soon as a part with bodies is open', async () => {
  launched = await launchApp();
  const { page } = launched;
  const chip = page.getByTestId('agent-status');
  await chip.click();
  const menu = page.getByTestId('agent-menu');
  await menu.getByTestId('agent-phases-toggle').click();
  await menu.getByTestId('phase-build').getByRole('button').click();
  await page.getByRole('option', { name: 'Sonnet 9 · Low' }).click();
  await expect(menu.getByTestId('phase-build')).toContainText('Sonnet 9 · Low');
  await page.keyboard.press('Escape');
  // Nothing open: the next message asks and plans.
  await expect(chip).toHaveAttribute('data-label', 'Claude Code · Opus 9 · Medium');
  fake = new FakeSolidCraft({ controlDir: launched.controlDir });
  await fake.start();
  await lookAgain(page);
  await expect(page.getByTestId('mesh-summary')).toContainText('1 body');
  await expect(chip).toHaveAttribute('data-label', 'Claude Code · Sonnet 9 · Low');
  await expect(chip).toHaveText('Claude · Sonnet 9');
});

test('model and effort are chosen at the chip and kept for new chats (B1)', async () => {
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-e2e-model-'));
  try {
    launched = await launchApp({ work });
    let { page } = launched;
    let chip = page.getByTestId('agent-status');
    await chip.click();
    const menu = page.getByTestId('agent-menu');
    // Only what the plan offers: the aliases, without pinned older versions.
    await expect(menu.getByTestId('model-option')).toHaveText([/^Opus 9/, /^Sonnet 9/, /^Haiku 9/]);
    // Automatic per step (issue #446): Opus plans and builds, Haiku reviews, until a model pins the chat. Folded (A15b).
    await expect(menu.getByTestId('agent-phases-models')).toHaveText('Opus 9 · Haiku 9');
    await menu.getByTestId('agent-phases-toggle').click();
    await expect(menu.getByTestId('phase-plan')).toContainText('Opus 9 · Medium');
    await expect(menu.getByTestId('phase-build')).toContainText('Opus 9 · Medium');
    await expect(menu.getByTestId('phase-review')).toContainText('Haiku 9 · Medium');
    await expect(menu.getByTestId('effort-option')).toHaveCount(0);
    await menu.getByTestId('model-option').filter({ hasText: 'Sonnet 9' }).click();
    await expect(menu.getByTestId('agent-pinned')).toBeVisible();
    await menu.getByTestId('effort-option').filter({ hasText: /^Low$/ }).click();
    await expect(menu.getByRole('radio', { name: 'Low' })).toBeChecked();
    await expect(chip).toHaveText('Claude · Sonnet 9');
    await expect(chip).toHaveAttribute('data-label', 'Claude Code · Sonnet 9 · Low');
    // The chip stays on one line.
    expect((await chip.boundingBox())?.height ?? 99).toBeLessThan(40);
    await menu.getByTestId('model-keep').click();
    await expect(menu.getByTestId('model-is-default')).toBeVisible();
    expect(await axeAtRest(page, '[data-testid="agent-menu"]')).toEqual([]);
    await page.screenshot({ path: test.info().outputPath('agent-model.png') });

    // Another model keeps the effort where it takes it; Haiku takes no "max". That a running
    // session switches mid-conversation is covered by the agent tests with the stream-json protocol.
    await menu.getByTestId('model-option').filter({ hasText: 'Haiku 9' }).click();
    await expect(menu.getByTestId('effort-option')).toHaveText(['Low', 'Medium', 'High']);
    await expect(menu.getByTestId('model-keep')).toBeVisible();
    await menu.getByTestId('agent-automatic').click();
    await expect(menu.getByTestId('agent-phases')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(chip).toHaveAttribute('data-label', 'Claude Code · Haiku 9 · Low');

    // A new start begins with the choice kept for new chats.
    await launched.close();
    launched = await launchApp({ work });
    ({ page } = launched);
    chip = page.getByTestId('agent-status');
    await expect(chip).toHaveAttribute('data-label', 'Claude Code · Sonnet 9 · Low', { timeout: 15_000 });
  } finally {
    await launched?.close();
    launched = null;
    rmSync(work, { recursive: true, force: true });
  }
});

for (const [lang, names] of [
  ['de-DE', ['Aus', 'Minimal', 'Niedrig', 'Mittel', 'Hoch', 'Sehr hoch', 'Maximum']],
  ['en-US', ['Off', 'Minimal', 'Low', 'Medium', 'High', 'Extra high', 'Max']],
] as const) {
  test(`seven effort levels are all readable and chosen by mouse and keys in a narrow window (${lang})`, async () => {
    launched = await launchApp({ args: [`--lang=${lang}`], env: { FAKE_CLAUDE_EFFORTS: 'none,minimal,low,medium,high,xhigh,max' } });
    const { page } = launched;
    await windowSize(launched, 1024, 768);
    const chip = page.getByTestId('agent-status');
    await chip.click();
    const menu = page.getByTestId('agent-menu');
    await menu.getByTestId('model-option').filter({ hasText: 'Sonnet 9' }).click();
    const trigger = menu.getByTestId('effort-select').getByRole('button');
    const cut = (element: { scrollWidth: number; clientWidth: number }) => element.scrollWidth - element.clientWidth;
    await trigger.click();
    const options = page.getByTestId('effort-option');
    await expect(options).toHaveText([...names]);
    for (const option of await options.all()) {
      await expect(option).toBeInViewport({ ratio: 1 });
      expect(await option.evaluate(cut)).toBeLessThanOrEqual(0);
    }
    await page.screenshot({ path: test.info().outputPath('effort-levels.png') });
    await options.last().click();
    await expect(chip).toHaveAttribute('data-label', `Claude Code · Sonnet 9 · ${names[6]}`);
    expect(await menu.evaluate(cut)).toBeLessThanOrEqual(0);

    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(options.last()).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    await expect(chip).toHaveAttribute('data-label', `Claude Code · Sonnet 9 · ${names[5]}`);
    await expect(trigger).toContainText(names[5]);
    expect(await axeAtRest(page, '[data-testid="agent-menu"]')).toEqual([]);
  });
}

test('Claude Code with an API key runs only when the user allows it', async () => {
  launched = await launchApp({ env: { FAKE_CLAUDE_API_KEY: '1' } });
  const { page } = launched;
  const chip = page.getByTestId('agent-status');
  await expect(chip).toHaveText('Claude · no subscription');
  await expect(page.getByText('Sign in to Claude Code with your Claude subscription')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Message to the assistant' })).toBeDisabled();

  // Allowed on purpose, the API key is used and clearly labelled; it can be taken back in the menu.
  await page.getByRole('button', { name: 'Use the API key anyway (billed separately)' }).click();
  await expect(chip).toHaveText('Claude · API key · Opus 9');
  await chip.click();
  await expect(page.getByTestId('agent-detail')).toContainText('API key, billed separately');
  await page.getByRole('button', { name: 'Use the subscription only' }).click();
  await expect(page.getByTestId('agent-detail')).toHaveText('Claude Code is not using a Claude subscription');
  await expect(chip).toHaveText('Claude · no subscription');
});

test('the ChatGPT route offers the sign-in when no account is stored', async () => {
  launched = await launchApp();
  const { page } = launched;
  await page.getByTestId('agent-status').click();
  await page.getByTestId('agent-menu').getByText('ChatGPT', { exact: true }).click();
  await expect(page.getByTestId('agent-detail')).toHaveText('Not signed in to ChatGPT');
  // The menu shows the sign-in too (A15b); Esc can come before the focus is inside it, so it is pressed until it closed.
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('agent-menu')).toHaveCount(0, { timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await expect(page.getByTestId('agent-status')).toHaveText('ChatGPT · not signed in');
  await expect(page.getByTestId('chat-setup').getByRole('button', { name: 'Continue with ChatGPT' })).toBeVisible();
});

test('the main view has no WCAG 2.2 AA violations that axe can detect', async () => {
  const { app } = await connectedApp();
  await expect(app.page.getByTestId('mesh-summary')).toBeVisible();
  expect(await axeAtRest(app.page)).toEqual([]);
});

test('the part material is chosen in the print check and the profiles are edited in the settings (M7, A17)', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await expect(page.getByTestId('mesh-summary')).toContainText('41 faces');
  const chip = page.getByTestId('print-check');
  await expect(chip).toHaveAttribute('data-material', 'pla', { timeout: 15_000 });
  await expect(page.getByTestId('material-chip')).toHaveCount(0);
  const panel = page.getByTestId('print-check-panel');
  const closePanel = async () => {
    await expect(async () => {
      await page.keyboard.press('Escape');
      await expect(panel).toBeHidden({ timeout: 1000 });
    }).toPass({ timeout: 15_000 });
  };
  // The window never scrolls.
  const overflow = await page.evaluate(() => {
    const root = (globalThis as unknown as { document: { documentElement: { scrollHeight: number; clientHeight: number } } }).document.documentElement;
    return root.scrollHeight - root.clientHeight;
  });
  expect(overflow).toBe(0);

  // The part's material from the print check's popover (A17); the list says each one's overhang.
  await chip.click();
  await panel.getByTestId('check-material').getByRole('button').click();
  await expect(page.getByTestId('check-material-option').first()).toContainText('Overhang up to');
  await page.getByTestId('check-material-option').filter({ hasText: /^PETG(?!-)/ }).click();
  await expect(chip).toHaveAttribute('data-material', 'petg');
  // The status bar shows it, without a way to change it there (A17), and says whose it is: a body may have a filament of its own.
  await expect(page.getByTestId('status-material')).toHaveText('Print check: PETG');
  await expect(panel.getByTestId('check-printer').getByRole('button')).toContainText('My printer');
  expect(await axeAtRest(page, '[data-testid="print-check-panel"]')).toEqual([]);
  await closePanel();

  // The profiles in their dialog, opened from the settings; changes apply on save.
  await page.getByTestId('settings').click();
  await page.getByTestId('settings-print').click();
  const dialog = page.getByTestId('print-profiles');
  await expect(dialog).toBeVisible();
  expect(await axeAtRest(page, '[data-testid="print-profiles"]')).toEqual([]);
  await dialog.getByTestId('printer-name').getByRole('textbox').fill('Werkstatt');
  await dialog.getByTestId('print-tab-material').click();
  await expect(dialog.getByTestId('materials-list').getByRole('option', { selected: true })).toContainText('PETG');
  const overhang = dialog.getByTestId('material-overhang').getByRole('textbox');
  await overhang.fill('35');
  await overhang.press('Tab');
  await page.screenshot({ path: test.info().outputPath('print-profiles.png') });
  // Every change applies at once (audit A-23); closing the settings writes what still waits.
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await chip.click();
  await expect(panel.getByTestId('check-printer').getByRole('button')).toContainText('Werkstatt');
  await closePanel();

  // The design rule groups sit with the assistant (B6).
  await page.getByTestId('settings').click();
  await page.getByTestId('settings-assistant').click();
  const assistant = page.getByTestId('settings-assistant-panel');
  // The design rule groups (2026-11-07) are on from the start; each turns off on its own.
  for (const rule of ['rounding', 'printInPlace', 'details', 'snap', 'economy']) await expect(assistant.getByTestId(`design-${rule}`).getByRole('switch')).toBeChecked();
  const rounding = assistant.getByTestId('design-rounding').getByRole('switch', { name: 'Fillets and chamfers' });
  await rounding.press('Space');
  await expect(rounding).not.toBeChecked();
  await expect(assistant.getByTestId('design-snap').getByRole('switch')).toBeChecked();

  // A profile without a name is not saved and says so; the last saved one stays, the switch too.
  await page.getByTestId('settings-print').click();
  await dialog.getByTestId('printer-name').getByRole('textbox').fill('');
  await expect(dialog.getByTestId('print-unsaved')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await chip.click();
  await expect(panel.getByTestId('check-printer').getByRole('button')).toContainText('Werkstatt');
  await closePanel();
  await page.getByTestId('settings').click();
  await page.getByTestId('settings-assistant').click();
  await expect(page.getByTestId('settings-assistant-panel').getByTestId('design-rounding').getByRole('switch')).not.toBeChecked();
  await expect(page.getByTestId('settings-assistant-panel').getByTestId('design-details').getByRole('switch')).toBeChecked();
  await page.keyboard.press('Escape');
});

test('a full menu and a full list scroll inside their popover in the smallest window', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await app.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1024, 640));
  // As many materials as the profiles hold: the select's list is taller than the room below it.
  await page.evaluate(async (max) => {
    type Settings = { materials: { id: string; name: string }[] };
    const print = (globalThis as unknown as { partbuddy: { print: { settings(): Promise<Settings>; saveSettings(settings: Settings): Promise<unknown> } } }).partbuddy.print;
    const stored = await print.settings();
    const first = stored.materials[0];
    if (!first) throw new Error('no material');
    const materials = Array.from({ length: max }, (_, i) => stored.materials[i] ?? { ...first, id: `extra-${String(i)}`, name: `Extra ${String(i)}` });
    await print.saveSettings({ ...stored, materials });
  }, MAX_MATERIALS);
  // The content scrolls and ends inside the popover React Aria fitted into the window: a list with its own
  // max-h-menu-max ran 11 px past it, the assistant's menu 1 px past its border (popover measures, 09.12.2026).
  const scrollsInside = async (content: Locator) => {
    const popover = page.locator('[data-placement]', { has: content });
    await expect(popover).not.toHaveAttribute('style', /opacity: 0/);
    expect(await content.evaluate((element: { scrollHeight: number; clientHeight: number }) => element.scrollHeight > element.clientHeight)).toBe(true);
    const [inner, outer] = [await content.boundingBox(), await popover.boundingBox()];
    expect((inner?.y ?? 0) + (inner?.height ?? Infinity)).toBeLessThanOrEqual((outer?.y ?? 0) + (outer?.height ?? 0));
  };
  await page.getByTestId('agent-status').click();
  await scrollsInside(page.getByTestId('agent-menu'));
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('agent-menu')).toBeHidden();
  await page.getByTestId('print-check').click();
  await page.getByTestId('print-check-panel').getByTestId('check-material').getByRole('button').click();
  await scrollsInside(page.getByRole('listbox'));
});

test('a printer from the catalog becomes an ordinary profile that can be changed', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await page.getByTestId('settings').click();
  await page.getByTestId('settings-print').click();
  const dialog = page.getByTestId('print-profiles');
  await dialog.getByTestId('printers-add').click();
  const catalog = page.getByTestId('printer-catalog');
  // The search has the focus as the list comes in.
  await expect(catalog.getByTestId('printer-catalog-search')).toBeFocused();
  // The full list scrolls; the keyboard reaches its region too (axe scrollable-region-focusable, usability run).
  await expect(page.locator('[data-placement]', { has: catalog })).not.toHaveAttribute('style', /opacity: 0/);
  expect(await axeAtRest(page, '[data-testid="printer-catalog"]')).toEqual([]);
  // The full list ends inside the popover and scrolls there: it ran out past its bottom into the settings (usability run t6).
  const region = catalog.getByRole('region');
  expect(await region.evaluate((element: { scrollHeight: number; clientHeight: number }) => element.scrollHeight > element.clientHeight)).toBe(true);
  const bottom = async (locator: typeof catalog) => {
    const box = await locator.boundingBox();
    return box ? box.y + box.height : Infinity;
  };
  const popoverBottom = await bottom(page.locator('[data-placement]', { has: catalog }));
  expect(await bottom(region)).toBeLessThanOrEqual(popoverBottom);
  expect(await bottom(catalog.locator(':scope > p'))).toBeLessThanOrEqual(popoverBottom);
  await page.keyboard.type('prusa');
  await expect(catalog.getByTestId('printer-catalog-option')).toHaveCount(6);
  // React Aria hides a popover while placing it; focusing too early used to leave it hidden.
  await expect(page.locator('[data-placement]', { has: catalog })).not.toHaveAttribute('style', /opacity: 0/);
  await page.screenshot({ path: test.info().outputPath('printer-catalog.png') });
  await catalog.getByTestId('printer-catalog-search').fill('prusa mk4');
  await expect(catalog.getByTestId('printer-catalog-option')).toHaveCount(1);
  await catalog.getByTestId('printer-catalog-search').press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(catalog).toHaveCount(0);

  await expect(dialog.getByTestId('printers-list').getByRole('option', { selected: true })).toContainText('Prusa MK4S');
  // Added from the list, it is one more profile; which printer is in use is chosen above it (A17, audit DR-093).
  // The select's own button: the list beside it holds every printer's name.
  const inUse = dialog.getByTestId('printer-in-use').getByRole('button');
  await expect(inUse).toHaveText('My printer');
  await inUse.click();
  await page.getByTestId('printer-in-use-option').filter({ hasText: 'Prusa MK4S' }).click();
  await expect(inUse).toHaveText('Prusa MK4S');
  await expect(dialog.getByTestId('printer-name').getByRole('textbox')).toHaveValue('Prusa MK4S');
  await expect(dialog.getByTestId('printer-bed-x').getByRole('textbox')).toHaveValue('250');
  await expect(dialog.getByTestId('printer-bed-y').getByRole('textbox')).toHaveValue('210');
  await expect(dialog.getByTestId('printer-bed-z').getByRole('textbox')).toHaveValue('220');
  await expect(dialog.getByTestId('printer-layer').getByRole('textbox')).toHaveValue('0.2');
  const nozzle = dialog.getByTestId('printer-nozzle').getByRole('textbox');
  await expect(nozzle).toHaveValue('0.4');
  await nozzle.fill('0.6');
  await nozzle.press('Tab');
  // A layer thicker than the nozzle is not saved and the field says why (audit D28, T32).
  const layer = dialog.getByTestId('printer-layer').getByRole('textbox');
  await layer.fill('0.8');
  await layer.press('Tab');
  await expect(dialog.getByTestId('printer-layer')).toContainText('Thicker than the nozzle');
  await expect(dialog.getByTestId('print-unsaved')).toContainText('The layer height of Prusa MK4S is thicker than its nozzle');
  await layer.fill('0.6');
  await layer.press('Tab');
  await expect(dialog.getByTestId('print-unsaved')).toHaveCount(0);
  await layer.fill('0.2');
  await layer.press('Tab');
  // A nozzle outside its range stays in the field, red, with the range below it, and is not taken (UI 2027, A6).
  await nozzle.fill('5');
  await nozzle.press('Tab');
  await expect(dialog.getByTestId('printer-nozzle-error')).toHaveText('Value must be between 0.1 mm and 2 mm');
  await expect(nozzle).toHaveValue('5');
  await expect(nozzle).toHaveAttribute('aria-invalid', 'true');
  await expect(nozzle).toHaveAttribute('aria-describedby', /\S/);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  const saved = await page.evaluate(() => (globalThis as unknown as { partbuddy: { print: { settings: () => Promise<{ printer: string; printers: { id: string; name: string; nozzle: number; layer: number }[] }> } } }).partbuddy.print.settings());
  expect(saved.printers).toHaveLength(2);
  expect(saved.printers.find((item) => item.id === saved.printer)).toMatchObject({ name: 'Prusa MK4S', nozzle: 0.6, layer: 0.2 });

  // Resetting the section brings back the starting printer only (audit A-23).
  await page.getByTestId('settings').click();
  await page.getByTestId('settings-print').click();
  await dialog.getByTestId('settings-reset-print').click();
  await page.getByTestId('settings-reset-go').click();
  await expect(dialog.getByTestId('printers-list').getByRole('option')).toHaveCount(1);
  await page.keyboard.press('Escape');
  const reset = await page.evaluate(() => (globalThis as unknown as { partbuddy: { print: { settings: () => Promise<{ printers: unknown[] }> } } }).partbuddy.print.settings());
  expect(reset.printers).toHaveLength(1);
});

test('the tolerance assistant reads the test pieces into the material in place of the profiles', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  await page.getByTestId('settings').click();
  await page.getByTestId('settings-print').click();
  const dialog = page.getByTestId('print-profiles');
  await dialog.getByTestId('print-tab-material').click();
  await dialog.getByTestId('materials-list').getByRole('option', { name: /^PLA( |$)/ }).click();
  const assistant = page.getByTestId('tolerance-assistant');

  // It takes the place of the profiles, not a second dialog (audit N-05); back leaves the material as it was.
  await dialog.getByTestId('tolerance-start').click();
  await expect(assistant).toHaveAttribute('data-step', 'material');
  await expect(dialog.getByTestId('materials-list')).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await assistant.getByTestId('tolerance-cancel').click();
  await expect(assistant).toHaveCount(0);
  await expect(dialog.getByTestId('tolerance-start')).toBeFocused();
  await expect(dialog.getByTestId('material-overhang').getByRole('textbox')).toHaveValue('45');
  // Escape in the assistant goes back to the materials, then closes the settings, as anywhere else in them.
  await dialog.getByTestId('tolerance-start').click();
  await page.keyboard.press('Escape');
  await expect(assistant).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.getByTestId('settings').click();
  await page.getByTestId('settings-print').click();
  await dialog.getByTestId('print-tab-material').click();

  await dialog.getByTestId('tolerance-start').click();
  await expect(assistant.getByTestId('tolerance-material')).toContainText('PLA');
  await assistant.getByTestId('tolerance-next').click();
  await expect(assistant).toHaveAttribute('data-step', 'pieces');
  await expect(assistant.getByTestId('tolerance-save')).toBeVisible();
  await assistant.getByTestId('tolerance-next').click();
  await expect(assistant).toHaveAttribute('data-step', 'results');
  // Nothing read: the preview says that nothing changes.
  await assistant.getByTestId('tolerance-next').click();
  await expect(assistant.getByTestId('tolerance-apply-hint')).toContainText('nothing changes');
  await assistant.getByTestId('tolerance-back').click();
  await expect(assistant).toHaveAttribute('data-step', 'results');
  const pick = async (testId: string, option: string) => {
    await assistant.getByTestId(testId).getByRole('button').click();
    await page.getByRole('option', { name: option, exact: true }).click();
    await expect(page.getByRole('option', { name: option, exact: true })).toHaveCount(0);
    await expect(assistant.getByTestId(testId)).toContainText(option);
  };
  await pick('tolerance-fit-clamp', '-0.05 mm');
  await pick('tolerance-fit-push', '0.1 mm');
  await pick('tolerance-fit-slide', '0.2 mm');
  // The comb was drilled with PLA's 0.15 mm allowance and the plate reads 0.25: each step is 0.05 mm a side less room (BC-16
  // review S3), so turn read at 0.35 stays PLA's 0.3.
  await pick('tolerance-fit-turn', '0.35 mm');
  for (const [size, measured] of [['3', '2.75'], ['5', '4.75'], ['8', '7.75'], ['10', '9.75']] as const) {
    const field = assistant.getByTestId(`tolerance-hole-${size}`).getByRole('textbox');
    await field.fill(measured);
    await field.press('Tab');
  }
  await pick('tolerance-overhang', '50°');
  await assistant.getByTestId('tolerance-next').click();
  await expect(assistant).toHaveAttribute('data-step', 'preview');
  await expect(assistant.getByTestId('tolerance-row-overhang')).toContainText('45°');
  await expect(assistant.getByTestId('tolerance-row-overhang')).toContainText('50°');
  await expect(assistant.getByTestId('tolerance-row-hole')).toContainText('0.25 mm');
  await expect(assistant.getByTestId('tolerance-row-turn')).toHaveAttribute('data-changed', 'false');
  await page.screenshot({ path: test.info().outputPath('tolerance-preview.png') });
  await assistant.getByTestId('tolerance-next').click();
  await expect(assistant).toHaveCount(0);

  await expect(dialog.getByTestId('material-overhang').getByRole('textbox')).toHaveValue('50');
  await expect(dialog.getByTestId('material-hole').getByRole('textbox')).toHaveValue('0.25');
  await expect(dialog.getByTestId('material-fit-clamp').getByRole('textbox')).toHaveValue('-0.1');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  const saved = await page.evaluate(() => (globalThis as unknown as { partbuddy: { print: { settings: () => Promise<{ materials: { id: string; overhang: number; holeShrink: number; clearance: Record<string, number> }[] }> } } }).partbuddy.print.settings());
  expect(saved.materials.find((item) => item.id === 'pla')).toMatchObject({ overhang: 50, holeShrink: 0.25, clearance: { clamp: -0.1, push: 0.05, slide: 0.15, turn: 0.3 }, fitsAfterPrint: true });
});

test('a printer saved before with a layer over its nozzle gets no test pieces and is told why (BC-14 review S1)', async () => {
  const { app } = await connectedApp();
  const { page } = app;
  // As a file saved before the editor held such a layer back: it still loads and saves.
  await page.evaluate(async () => {
    const print = (globalThis as unknown as { partbuddy: { print: { settings: () => Promise<{ printers: { layer: number }[] }>; saveSettings: (settings: unknown) => Promise<unknown> } } }).partbuddy.print;
    const settings = await print.settings();
    await print.saveSettings({ ...settings, printers: settings.printers.map((printer) => ({ ...printer, layer: 0.8 })) });
  });
  await page.getByTestId('settings').click();
  await page.getByTestId('settings-print').click();
  const dialog = page.getByTestId('print-profiles');
  await expect(dialog.getByTestId('printer-layer')).toContainText('Thicker than the nozzle');
  await expect(dialog.getByTestId('print-unsaved')).toContainText('thicker than its nozzle');
  await dialog.getByTestId('print-tab-material').click();
  await dialog.getByTestId('tolerance-start').click();
  const assistant = page.getByTestId('tolerance-assistant');
  await assistant.getByTestId('tolerance-next').click();
  await expect(assistant).toHaveAttribute('data-step', 'pieces');
  await expect(assistant.getByTestId('tolerance-layer')).toContainText('(0.8 mm) is thicker than the nozzle (0.4 mm)');
  await expect(assistant.getByTestId('tolerance-save')).toBeDisabled();
  await expect(assistant.getByTestId('tolerance-picture')).toHaveCount(0);
  await expect(assistant.getByTestId('tolerance-status')).toHaveCount(0);
});

test('a material from the catalog becomes an ordinary profile with its starting values', async () => {
  const entry = MATERIAL_CATALOG.find((item) => item.name === 'PETG-CF');
  if (!entry) throw new Error('PETG-CF is missing from the catalog');
  const { app } = await connectedApp();
  const { page } = app;
  await page.getByTestId('settings').click();
  await page.getByTestId('settings-print').click();
  const dialog = page.getByTestId('print-profiles');
  await dialog.getByTestId('print-tab-material').click();
  await dialog.getByTestId('materials-add').click();
  const catalog = page.getByTestId('material-catalog');
  await expect(catalog.getByTestId('material-catalog-search')).toBeFocused();
  await expect(page.locator('[data-placement]', { has: catalog })).not.toHaveAttribute('style', /opacity: 0/);
  await page.keyboard.type('petg-cf');
  await expect(catalog.getByTestId('material-catalog-option')).toHaveCount(1);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(catalog).toHaveCount(0);

  // A second copy of a material the defaults already have: a new profile, the old one untouched.
  await expect(dialog.getByTestId('materials-list').getByRole('option', { selected: true })).toContainText('PETG-CF');
  await expect(dialog.getByTestId('material-name').getByRole('textbox')).toHaveValue('PETG-CF');
  await expect(dialog.getByTestId('material-overhang').getByRole('textbox')).toHaveValue(String(entry.overhang));
  await expect(dialog.getByTestId('material-hole').getByRole('textbox')).toHaveValue(String(entry.holeShrink));
  for (const fit of ['clamp', 'push', 'slide', 'turn'] as const) {
    await expect(dialog.getByTestId(`material-fit-${fit}`).getByRole('textbox')).toHaveValue(String(entry.clearance[fit]));
  }
  const slide = dialog.getByTestId('material-fit-slide').getByRole('textbox');
  await slide.fill('0.45');
  await slide.press('Tab');
  // Looser than turn: not saved until the fits grow again from clamp to turn (audit T33).
  await expect(dialog.getByTestId('material-fit-order')).toBeVisible();
  await expect(dialog.getByTestId('print-unsaved')).toContainText('clamp to turn');
  const turn = dialog.getByTestId('material-fit-turn').getByRole('textbox');
  await turn.fill('0.5');
  await turn.press('Tab');
  await expect(dialog.getByTestId('material-fit-order')).toHaveCount(0);
  await expect(dialog.getByTestId('print-unsaved')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  const saved = await page.evaluate(() => (globalThis as unknown as { partbuddy: { print: { settings: () => Promise<{ materials: { id: string; name: string; overhang: number; holeShrink: number; clearance: Record<string, number> }[] }> } } }).partbuddy.print.settings());
  const added = saved.materials.filter((item) => item.name === 'PETG-CF');
  expect(added).toHaveLength(2);
  expect(added[0]?.id).toBe('petg-cf');
  expect(added[1]).toMatchObject({ overhang: entry.overhang, holeShrink: entry.holeShrink, clearance: { ...entry.clearance, slide: 0.45, turn: 0.5 } });
});

test('the ready-to-print light follows the printer, points at its findings and asks before a red export (M7)', async () => {
  const { app, fake: solidcraft } = await connectedApp();
  const { page } = app;
  const light = page.getByTestId('print-check');
  // The light comes with the first check of the mirrored part, later on a busy runner.
  await expect(light).toHaveAttribute('data-status', 'ready', { timeout: 15_000 });
  await expect(light).toHaveText('Ready to print');
  // Green, the panel offers the next step: the export for the slicer (usability U-15).
  await light.click();
  await expect(page.getByTestId('print-check-export')).toBeVisible();
  await expect(page.getByTestId('print-check-banner')).toHaveText('Ready to print – nothing found');
  await expect(page.getByTestId('print-check-passed')).toContainText('Fits the build volume');
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('print-check-panel')).toBeHidden({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });

  // A hidden body is neither checked nor exported: the light says so, the panel names it (audit D24).
  solidcraft.bodies = ['CableClip', 'Spacer'];
  solidcraft.hidden.add('Spacer');
  solidcraft.change();
  await expect(light).toHaveText('Ready to print, 1 body hidden', { timeout: 15_000 });
  await light.click();
  await expect(page.getByTestId('print-check-hidden')).toHaveText('Hidden, so neither checked nor exported: Spacer');
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('print-check-panel')).toBeHidden({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  // The export menu says so before an export too (audit SH-112).
  await page.getByTestId('export').click();
  await expect(page.getByTestId('export-hidden')).toContainText('1 hidden body stays out');
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('export-hidden')).toHaveCount(0, { timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  solidcraft.hidden.delete('Spacer');
  solidcraft.bodies = ['CableClip'];
  solidcraft.change();
  await expect(light).toHaveText('Ready to print', { timeout: 15_000 });

  // A printer too small for the 64 mm clip turns it red.
  await page.getByTestId('settings').click();
  await page.getByTestId('settings-print').click();
  const dialog = page.getByTestId('print-profiles');
  for (const axis of ['x', 'y']) {
    const field = dialog.getByTestId(`printer-bed-${axis}`).getByRole('textbox');
    await field.fill('50');
    await field.press('Tab');
  }
  await page.keyboard.press('Escape');
  await expect(light).toHaveAttribute('data-status', 'block');
  await expect(light).toHaveText('Not ready to print · 1 finding');
  // With the assistant folded the status bar offers the fix, a text action in the accent like every action of a note
  // (target picture toast-status: blue on a red toast too; the red chip carries the state; A17 rests).
  await page.keyboard.press('Control+J');
  await expect(page.getByTestId('status-offer')).toHaveAttribute('data-offer', 'fixFindings');
  await page.keyboard.press('Control+J');
  // The tree in sight and the view scrolled away, for "Show on the part" below.
  await projectTab(page, 'structure');
  const view = await page.getByTestId('viewport').boundingBox();
  if (!view) throw new Error('viewport not visible');
  await page.mouse.move(view.x + view.width * 0.5, view.y + view.height * 0.5);
  await page.mouse.wheel(0, 1200);
  await cameraSettled(page);
  await light.click();
  const panel = page.getByTestId('print-check-panel');
  await expect(panel.getByTestId('print-check-banner')).toHaveText('Not ready to print: 1 finding stops the print');
  await expect(panel.getByTestId('check-finding').first()).toHaveAttribute('data-kind', 'size');
  // No export while red; the finding's own way out goes to the assistant's input (Manuel, 2026-12-04).
  await expect(page.getByTestId('print-check-export')).toHaveCount(0);
  await expect(panel.getByTestId('check-fix')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('check-placeless.png') });
  // No place on the model, but a body: "Show on the part" picks it whole and frames it as "Fit selection" does (Manuel 2026-12-07).
  const show = panel.getByTestId('check-show');
  await expect(show).toHaveAccessibleName('Show on the part: CableClip is too large for the build volume');
  const away = await cameraOf(page);
  await show.click();
  await expect(page.getByRole('tree', { name: 'Structure' }).getByTestId('structure-body').filter({ hasText: 'CableClip' })).toHaveAttribute('aria-selected', 'true');
  await cameraSettled(page);
  const framed = await cameraOf(page);
  if (!away || !framed) throw new Error('no camera');
  const distance = (c: { position: number[]; target: number[] }) => Math.hypot(...c.position.map((v, i) => v - (c.target[i] ?? 0)));
  expect(distance(framed)).toBeLessThan(distance(away));
  // Like the button of a finding with a place, it leaves the popover open; showing opens nothing to edit.
  await expect(panel).toBeVisible();
  await expect(page.getByTestId('move-fields')).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('check-placeless-shown.png') });
  // The body leads the head, so two bodies too large read apart (A17 review).
  await expect(panel).toContainText('CableClip is too large for the build volume: 64 × 32 × 20 mm, the printer takes 50 × 50 × 256 mm');
  expect(await axeAtRest(page, '[data-testid="print-check-panel"]')).toEqual([]);
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });

  // Exporting while red asks once; cancelling exports nothing. The menu says when no slicer is found (audit SH-105).
  await page.getByTestId('export').click();
  await expect(page.getByTestId('export-slicer-none')).toBeVisible({ timeout: 15_000 });
  await page.getByTestId('export-3mf').click();
  const confirm = page.getByTestId('export-confirm');
  await expect(confirm).toContainText('is too large for the build volume');
  await expect(confirm).toContainText('The print check reports findings');
  await page.screenshot({ path: test.info().outputPath('export-confirm.png') });
  await confirm.getByTestId('export-confirm-cancel').click();
  await expect(confirm).toHaveCount(0);
});

test('the light says when it still measures or a measure failed, and an export asks then (audit X-1)', async () => {
  launched = await launchApp();
  fake = new FakeSolidCraft({ controlDir: launched.controlDir });
  fake.joints = [{ id: 9, name: 'Hinge', type: 'revolute', values: [{ name: 'angle', unit: 'deg', value: 0, limits: [-180, 0] }] }];
  const solidcraft = fake;
  // SolidCraft takes its time over a command (the joint's way, the mirror's export), until the test lets it go.
  const hold = (command = 'joint.sweep') => {
    let release: () => void = () => undefined;
    solidcraft.held[command] = new Promise<void>((done) => {
      release = done;
    });
    return () => {
      release();
    };
  };
  let measured = hold();
  await solidcraft.start();
  const { page } = launched;
  await lookAgain(page);
  const light = page.getByTestId('print-check');
  const confirm = page.getByTestId('export-confirm');
  await expect(light).toHaveAttribute('data-measuring', 'true', { timeout: 15_000 });
  // The label follows by a timer, 500 ms after the measure began so that a quick check does not blink. A loaded runner
  // delays timers: measured under load, the 500 ms one fired after up to 1.4 s and the check's own 250 ms one after
  // 4.3 s; on CI the light stayed "Ready to print" with data-measuring set past 5 s. The state is asserted above.
  await expect(light).toHaveText('Checking', { timeout: 45_000 });

  // An export now asks: a blocked joint may still turn up.
  await page.getByTestId('export').click();
  await page.getByTestId('export-3mf').click();
  await expect(confirm).toContainText('The print check has not finished yet.');
  // The dialog follows the light: the measure comes in while it stands open.
  measured();
  await expect(confirm).toContainText('The check has finished in the meantime');
  await confirm.getByTestId('export-confirm-cancel').click();
  await expect(confirm).toHaveCount(0);
  await expect(light).toHaveText('Ready to print');
  await expect(light).not.toHaveAttribute('data-measuring');

  // After a change the green of the revision before no longer holds: an export at once asks, and the measure
  // that comes in while the dialog is open brings a finding.
  measured = hold();
  solidcraft.sweepStops.set(-180, { stopped_at: -28.07, stopped_by: { a: 'CableClip:1', b: 'CableClip:1', at: [10, 5, 2] } });
  solidcraft.change();
  await expect(light).toHaveAttribute('data-measuring', 'true', { timeout: 15_000 });
  await page.getByTestId('export').click();
  await page.getByTestId('export-3mf').click();
  await expect(confirm).toContainText('The print check has not finished yet.');
  measured();
  // Hints still print: the chip says so first (UI 2027, A11).
  await expect(light).toHaveText('Ready to print · 1 finding');
  await expect(confirm).toContainText('The check has finished in the meantime');
  await confirm.getByTestId('export-confirm-cancel').click();
  await expect(confirm).toHaveCount(0);
  solidcraft.sweepStops.clear();

  // A measure that fails is no green: the light says what is missing, and sharing asks as well.
  solidcraft.answers['joint.sweep'] = () => {
    throw new Error('the measure ran out of time');
  };
  solidcraft.change();
  await expect(light).toHaveAttribute('data-unmeasured', 'joints', { timeout: 15_000 });
  await expect(light).toHaveText('Not fully checked');
  await light.click();
  await expect(page.getByTestId('print-check-unmeasured')).toHaveText('Not measured, or not all of it: the travel of the joints. Findings there may be missing.');
  await expect(page.getByTestId('print-check-banner')).toContainText('Not fully checked – no findings so far');
  // A measure that failed can be run again from here (audit DR-062).
  await expect(page.getByTestId('print-check-retry')).toBeVisible();
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('print-check-panel')).toBeHidden({ timeout: 1000 });
  }).toPass({ timeout: 45_000 });
  await page.getByTestId('export').click();
  await page.getByTestId('export-share').click();
  await expect(confirm).toContainText('Not measured, or not all of it: the travel of the joints. Findings there may be missing.');
  await expect(confirm).not.toContainText('finished in the meantime');
  await confirm.getByTestId('export-confirm-cancel').click();
  await expect(confirm).toHaveCount(0);

  // Measured again, the light is green again.
  delete solidcraft.answers['joint.sweep'];
  solidcraft.change();
  await expect(light).toHaveText('Ready to print', { timeout: 15_000 });
  await expect(light).not.toHaveAttribute('data-unmeasured');

  // Nor is a run whose time ran out green: SolidCraft answers, but did not get to the limit (#36789).
  solidcraft.answers['joint.sweep'] = () => ({ stopped_at: null, stopped_by: null, budget_exceeded: true, budget_ran_out: 'time' });
  solidcraft.change();
  await expect(light).toHaveAttribute('data-unmeasured', 'joints', { timeout: 15_000 });
  delete solidcraft.answers['joint.sweep'];
  solidcraft.change();
  await expect(light).toHaveText('Ready to print', { timeout: 15_000 });

  // While the main process still mirrors a change the light of the revision before does not hold either; nor after a
  // mirror that failed.
  const mirrored = hold('file.export');
  solidcraft.change();
  await expect(light).toHaveAttribute('data-measuring', 'true', { timeout: 15_000 });
  await page.getByTestId('export').click();
  await page.getByTestId('export-3mf').click();
  await expect(confirm).toContainText('The print check has not finished yet.');
  await confirm.getByTestId('export-confirm-cancel').click();
  await expect(confirm).toHaveCount(0);
  solidcraft.answers['file.export'] = () => {
    throw new Error('the export failed');
  };
  mirrored();
  // SolidCraft is further on than the light now: not fully checked, and an export asks.
  await expect(light).toHaveAttribute('data-unmeasured', 'mirror', { timeout: 15_000 });
  await expect(light).not.toHaveAttribute('data-measuring');
  await expect(light).toHaveText('Not fully checked');
  await page.getByTestId('export').click();
  await page.getByTestId('export-3mf').click();
  await expect(confirm).toContainText('The view could not read the newest state; it is not checked.');
  await confirm.getByTestId('export-confirm-cancel').click();
  await expect(confirm).toHaveCount(0);
  // The next change that comes through lets it go.
  delete solidcraft.answers['file.export'];
  solidcraft.change();
  await expect(light).toHaveAttribute('data-revision', String(solidcraft.revision), { timeout: 15_000 });
  await expect(light).toHaveText('Ready to print');
  await expect(light).not.toHaveAttribute('data-unmeasured');

  // Two parts whose gaps SolidCraft fails to measure (the fake does not measure them at all): said the same way.
  solidcraft.bodies = ['CableClip', 'Second clip'];
  solidcraft.joints = [];
  solidcraft.change();
  await expect(light).toHaveAttribute('data-unmeasured', 'clearance', { timeout: 15_000 });
  await page.getByTestId('export').click();
  await page.getByTestId('export-stl').click();
  await expect(confirm).toContainText('Not measured, or not all of it: the gaps between the parts.');
  await confirm.getByTestId('export-confirm-cancel').click();
  await expect(confirm).toHaveCount(0);
});

test('a file dragged over the window says where it goes, and one without a place on disk is refused (B4)', async () => {
  launched = await launchApp();
  const { page } = launched;
  const drag = (type: string, name: string) =>
    page.evaluate(
      ({ kind, file }) => {
        // Runs in the renderer; typed loosely because this file is compiled for Node.
        const view = globalThis as unknown as {
          DataTransfer: new () => { items: { add(file: unknown): void } };
          File: new (parts: string[], name: string) => unknown;
          DragEvent: new (type: string, init: { dataTransfer: unknown; bubbles: boolean; cancelable: boolean }) => unknown;
          dispatchEvent(event: unknown): boolean;
        };
        const data = new view.DataTransfer();
        data.items.add(new view.File(['solid x'], file));
        view.dispatchEvent(new view.DragEvent(kind, { dataTransfer: data, bubbles: true, cancelable: true }));
      },
      { kind: type, file: name },
    );
  await expect(page.getByTestId('connection-status')).toBeVisible();
  await drag('dragenter', 'Platine.step');
  await expect(page.getByTestId('file-drop')).toHaveText(/Drop to insert into this project/);
  await drag('drop', 'Platine.step');
  await expect(page.getByTestId('file-drop')).toHaveCount(0);
  // A file made in the page has no path on disk, like one dragged out of a browser.
  await expect(page.getByTestId('notice')).toHaveText(/Save it first/);
  await drag('dragenter', 'notes.txt');
  await drag('drop', 'notes.txt');
  await expect(page.getByTestId('notice')).toHaveText(/PartBuddy imports STEP/);
});

test('while scans are read the view says which one and how many follow, over a shown one as a line', async () => {
  launched = await launchApp();
  const { app, page } = launched;
  // The files are held back: each read waits until the test lets it go.
  await app.evaluate(({ ipcMain }) => {
    const held: (() => void)[] = [];
    Object.assign(globalThis, { held });
    const ply = ['ply', 'format ascii 1.0', 'element vertex 4', 'property float x', 'property float y', 'property float z', 'element face 4', 'property list uchar int vertex_indices', 'end_header', '0 0 0', '20 0 0', '0 20 0', '0 0 20', '3 0 2 1', '3 0 1 3', '3 1 2 3', '3 0 3 2', ''].join('\n');
    ipcMain.removeHandler('scan:list');
    ipcMain.handle('scan:list', () => ['front', 'back', 'side'].map((name, i) => ({ id: `scan-${String(i)}`, name, format: 'ply', unit: 'mm' })));
    ipcMain.removeHandler('scan:read');
    ipcMain.handle('scan:read', () => new Promise((done) => held.push(() => { done(new TextEncoder().encode(ply)); })));
  });
  const letGo = async () => {
    await expect.poll(() => app.evaluate(() => (globalThis as unknown as { held: unknown[] }).held.length)).toBe(1);
    await app.evaluate(() => (globalThis as unknown as { held: (() => void)[] }).held.pop()?.());
  };
  fake = new FakeSolidCraft({ controlDir: launched.controlDir });
  fake.bodies = [];
  await fake.start();
  await lookAgain(page);
  const reading = page.getByTestId('scan-reading');
  await expect(reading).toContainText('Reading the 3D scan "front" …');
  await expect(reading).toContainText('2 more scans follow.');
  await expect(reading).toContainText('half a minute');
  await expect(page.getByTestId('viewport')).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('reading-card.png') });
  await letGo();
  await expect(reading).toContainText('Reading the 3D scan "back" …');
  await expect(reading).toContainText('1 more scan follows.');
  await expect(reading).not.toContainText('half a minute');
  await expect(page.getByTestId('viewport')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('reading-line.png') });
  await letGo();
  await expect(reading).toHaveText('Reading the 3D scan "side" …');
  await letGo();
  await expect(reading).toHaveCount(0);
  // A step on a scan says so too, not only greys its tools: keeping the edited scan is held back.
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('scan:keep');
    ipcMain.handle('scan:keep', () => new Promise<void>((done) => (globalThis as unknown as { held: (() => void)[] }).held.push(done)));
  });
  await page.getByTestId('scans').getByText('front').click();
  await scanTool(page, 'straight');
  await expect(reading).toContainText('Standing the scan up …');
  await page.screenshot({ path: test.info().outputPath('working-line.png') });
  await letGo();
  await expect(reading).toHaveCount(0);
  // Closed while it is written, the window says what it waits for and then goes by itself.
  await page.getByTestId('scan-undo').click();
  await expect(reading).toBeVisible();
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
  await expect(page.getByTestId('notice')).toContainText('The scan is still being written, then the window closes');
  const gone = page.waitForEvent('close');
  await letGo();
  await gone;
});

test('several files dropped at once all go into the project, and one that cannot is named (B4)', async () => {
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-e2e-drop-'));
  const files = ['side-1.ply', 'notes.txt', 'side-2.ply', 'side-3.ply'].map((name) => join(work, name));
  for (const file of files) writeFileSync(file, 'x');
  try {
    launched = await launchApp({ work });
    const { app, page } = launched;
    await expect(page.getByTestId('connection-status')).toBeVisible();
    // SolidCraft's part is left out: what the window asks for is what is tested.
    await app.evaluate(({ ipcMain }) => {
      const asked: string[] = [];
      (globalThis as unknown as { asked: string[] }).asked = asked;
      ipcMain.removeHandler('design:insert');
      ipcMain.handle('design:insert', (_event, { path }: { path: string }) => {
        if (path.endsWith('.txt')) throw new Error('PartBuddy cannot import this kind of file');
        asked.push(path);
        return { inserted: true, name: path, bodies: [], scan: true };
      });
    });
    // Files picked in a field have a place on disk, as ones dragged from the Explorer.
    await page.evaluate("document.body.append(Object.assign(document.createElement('input'), { type: 'file', multiple: true, id: 'picked' }))");
    await page.locator('#picked').setInputFiles(files);
    await page.evaluate("{ const data = new DataTransfer(); for (const file of document.getElementById('picked').files) data.items.add(file); window.dispatchEvent(new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true })); }");
    await expect(page.getByTestId('notice')).toContainText('Not inserted: notes.txt.');
    expect(await app.evaluate(() => (globalThis as unknown as { asked: string[] }).asked)).toEqual(files.filter((file) => file.endsWith('.ply')));
  } finally {
    await launched?.close();
    launched = null;
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});

test('PartBuddy starts on the start page with the projects, which searches and closes again (B3)', async () => {
  const work = mkdtempSync(join(tmpdir(), 'partbuddy-e2e-home-'));
  const projects = join(work, 'projects');
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
  const seed = (name: string, ageMinutes: number, check?: string) => {
    mkdirSync(join(projects, name), { recursive: true });
    const design = join(projects, name, `${name}.sc`);
    writeFileSync(design, 'design');
    const time = (Date.now() - ageMinutes * 60_000) / 1000;
    utimesSync(design, time, time);
    if (check) {
      writeFileSync(join(projects, name, 'preview.png'), png);
      writeFileSync(join(projects, name, 'preview.json'), JSON.stringify({ check }));
    }
  };
  seed('Wall holder', 5, 'ready');
  seed('Cable clip', 60 * 30, 'block');
  seed('Übersicht', 60 * 24 * 3);
  try {
    launched = await launchApp({ work, env: { PARTBUDDY_START_PAGE: '1' } });
    const { page } = launched;
    // The window opens on the start page, without the logo.
    const home = page.getByTestId('home-page');
    await expect(home.getByRole('heading', { name: 'Start page', level: 1 })).toBeAttached();
    const tiles = home.getByTestId('home-tile');
    await expect(tiles).toHaveCount(3);
    // Without SolidCraft the question to the assistant waits, and says why (UI 2027, A12).
    await expect(page.getByTestId('home-ask')).toBeDisabled();
    await expect(await hoverTip(page, page.getByTestId('home-ask'))).toContainText('SolidCraft is not connected');
    await expect(page.getByTestId('home-ask-send')).toHaveAttribute('aria-disabled', 'true');
    // Every tile has the same build: a tile without a print check says so.
    await expect(tiles.nth(2)).toContainText('Not checked');
    // Newest first, with the last change and the light at the last preview.
    await expect(tiles.nth(0)).toHaveAttribute('data-name', 'Wall holder');
    await expect(tiles.nth(0)).toContainText('5 minutes ago');
    await expect(tiles.nth(0)).toContainText('Ready to print');
    await expect(tiles.nth(0).getByTestId('home-preview')).toBeVisible();
    await expect(tiles.nth(1)).toContainText('Not ready to print');
    await expect(tiles.nth(2)).toHaveAttribute('data-name', 'Übersicht');
    await expect(tiles.nth(2).getByTestId('home-preview')).toHaveCount(0);
    await page.screenshot({ path: test.info().outputPath('home.png') });

    // The search ignores case and accents; nothing found says so.
    await page.getByTestId('home-search').fill('ubersicht');
    await expect(tiles).toHaveCount(1);
    await page.getByTestId('home-search').fill('lamp');
    await expect(page.getByTestId('home-no-match')).toContainText('No project matches “lamp”.');
    await page.getByTestId('home-search').fill('');
    await expect(tiles).toHaveCount(3);

    // Sorting by name (P1), and a tile renamed and duplicated without opening it.
    await page.getByTestId('home-sort').getByRole('button').click();
    await page.locator('[data-testid="home-sort-option"][data-id="name"]').click();
    await expect(tiles.nth(0)).toHaveAttribute('data-name', 'Cable clip');
    await expect(tiles.nth(2)).toHaveAttribute('data-name', 'Wall holder');
    // The order in force is named, and a press turns it round (HO-009).
    const order = page.getByTestId('home-sort-reverse');
    await expect(order).toHaveAccessibleName('Order: A to Z');
    await order.click();
    await expect(order).toHaveAccessibleName('Order: Z to A');
    await expect(tiles.nth(0)).toHaveAttribute('data-name', 'Wall holder');
    await order.click();
    await expect(tiles.nth(0)).toHaveAttribute('data-name', 'Cable clip');
    const menuOf = async (name: string) => {
      const tile = home.locator('li', { has: page.locator(`[data-testid="home-tile"][data-name="${name}"]`) });
      await tile.hover();
      await tile.getByTestId('home-tile-menu').click();
    };
    await menuOf('Cable clip');
    await page.getByTestId('home-tile-rename').click();
    await page.getByTestId('project-name-input').fill('Cable holder');
    await page.getByTestId('project-rename-save').click();
    await expect(home.locator('[data-testid="home-tile"][data-name="Cable holder"]')).toBeVisible();
    expect(existsSync(join(projects, 'Cable holder', 'Cable holder.sc'))).toBe(true);
    await menuOf('Cable holder');
    await page.getByTestId('home-tile-duplicate').click();
    await expect(tiles).toHaveCount(4);
    await expect(home.locator('[data-testid="home-tile"][data-name="Cable holder copy"]')).toBeVisible();
    await expect(home).toBeVisible();

    // Deleted into PartBuddy's recycle bin (P2) and restored with everything in it.
    writeFileSync(join(projects, 'Cable holder copy', 'Cable holder copy.chat.json'), '[]');
    await menuOf('Cable holder copy');
    await page.getByTestId('home-tile-trash').click();
    await expect(tiles).toHaveCount(3);
    // No question before the bin: the notice offers Undo for 10 s (UI 2027, A5).
    await expect(page.getByTestId('notice')).toHaveText('“Cable holder copy” is in the recycle bin.');
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.waitForTimeout(300);
      await page.screenshot({ path: test.info().outputPath(`notice-undo-${scheme}.png`) });
    }
    await page.emulateMedia({ colorScheme: 'light' });
    await page.getByTestId('notice-undo').click();
    await expect(tiles).toHaveCount(4);
    await expect(page.getByTestId('notice')).toHaveText('“Cable holder copy” is back.');
    expect(readFileSync(join(projects, 'Cable holder copy', 'Cable holder copy.chat.json'), 'utf8')).toBe('[]');
    await menuOf('Cable holder copy');
    await page.getByTestId('home-tile-trash').click();
    await expect(tiles).toHaveCount(3);
    expect(existsSync(join(projects, 'Cable holder copy'))).toBe(false);
    await page.getByTestId('notice-close').click();
    await page.getByTestId('home-trash-toggle').click();
    const deleted = page.getByTestId('home-trash-entry');
    await expect(deleted).toHaveCount(1);
    await expect(deleted).toHaveAttribute('data-name', 'Cable holder copy');
    await deleted.getByTestId('home-trash-restore').click();
    await expect(tiles).toHaveCount(4);
    await expect(page.getByTestId('home-trash')).toHaveCount(0);
    // React Aria announced the busy Restore by its id; the entry goes with the button, so no nameless image stays (axe role-img-alt).
    expect(await axeAtRest(page, '[role="log"]')).toEqual([]);
    expect(readFileSync(join(projects, 'Cable holder copy', 'Cable holder copy.chat.json'), 'utf8')).toBe('[]');

    // A favourite stays on top in every order; tags are kept in project.json and filter (P5).
    const tileOf = (name: string) => home.locator('li', { has: page.locator(`[data-testid="home-tile"][data-name="${name}"]`) });
    await tileOf('Wall holder').hover();
    await tileOf('Wall holder').getByTestId('home-tile-favorite').click();
    await expect(tiles.nth(0)).toHaveAttribute('data-name', 'Wall holder');
    await menuOf('Übersicht');
    await page.getByTestId('home-tile-tags').click();
    await page.getByTestId('project-tags-input').fill('Garage, Küche');
    await page.getByTestId('project-tags-save').click();
    await expect(tileOf('Übersicht').getByTestId('home-tile-tags')).toHaveText('Garage · Küche');
    expect(JSON.parse(readFileSync(join(projects, 'Übersicht', 'project.json'), 'utf8'))).toMatchObject({ tags: ['Garage', 'Küche'] });
    await page.getByTestId('home-tag-filter').getByRole('button').click();
    await page.locator('[data-testid="home-tag"][data-id="Küche"]').click();
    await expect(tiles).toHaveCount(1);
    await page.getByTestId('home-tag-filter').getByRole('button').click();
    await page.locator('[data-testid="home-tag"][data-id="*"]').click();
    await expect(tiles).toHaveCount(4);
    await page.getByTestId('home-search').fill('garage');
    await expect(tiles).toHaveCount(1);
    await page.getByTestId('home-search').fill('');
    // The favourites alone (A12).
    await page.getByTestId('home-filter-favorites').click();
    await expect(tiles).toHaveCount(1);
    await expect(tiles.first()).toHaveAttribute('data-name', 'Wall holder');
    await page.getByTestId('home-filter-all').click();
    await expect(tiles).toHaveCount(4);

    expect(await axeAtRest(page, '[data-testid="home-page"]')).toEqual([]);

    // The context menu of a tile (A4): a right click opens it at the pointer.
    const context = page.getByTestId('home-tile-context');
    const wall = home.locator('[data-testid="home-tile"][data-name="Wall holder"]');
    // The menu once stayed shut after a click on a spot measured before (#841). Hovering waits until the tile stands
    // still; force, as the tile is locked without SolidCraft and its menu opens all the same.
    const rightClick = async () => {
      await wall.hover({ position: { x: 40, y: 30 } });
      await wall.click({ button: 'right', position: { x: 40, y: 30 }, force: true });
    };
    // Measured against the click itself, until it settles: right after opening, tile or menu once lay 46 px off (CI, #922).
    await page.evaluate(`addEventListener('contextmenu', (event) => { document.body.dataset.pointer = JSON.stringify([event.clientX, event.clientY]); }, { capture: true, once: true })`);
    await rightClick();
    await expect(context).toBeVisible();
    const [clickX, clickY] = JSON.parse((await page.locator('body').getAttribute('data-pointer')) ?? '[]') as number[];
    if (clickX === undefined || clickY === undefined) throw new Error('no right click seen');
    await expect.poll(async () => {
      const box = await context.boundingBox();
      return box ? Math.max(Math.abs(box.x - clickX), Math.abs(box.y - clickY)) : Infinity;
    }).toBeLessThan(12);
    // Rows with their keys beside them, as in the target picture (A12), the bin last.
    await expect(context.getByTestId('home-tile-rename')).toContainText('F2');
    await expect(context.getByTestId('home-tile-duplicate')).toContainText('Ctrl');
    await expect(context.getByTestId('home-tile-trash')).toContainText('Del');
    await expect(context.getByRole('menuitem').last()).toHaveAttribute('data-testid', 'home-tile-trash');
    // Pointed at, the red row keeps 4.5:1 (axe color-contrast, usability run).
    await context.getByTestId('home-tile-trash').hover();
    expect(await axeAtRest(page, '[data-testid="home-tile-context"]')).toEqual([]);
    // Without SolidCraft, opening is locked: the row stays, says why in its second line, and a press does nothing.
    const openRow = context.getByTestId('home-tile-open');
    await expect(openRow).toHaveAttribute('aria-disabled', 'true');
    await expect(openRow.getByTestId('menu-reason')).toHaveText(/SolidCraft/);
    await openRow.hover();
    await openRow.click({ force: true });
    await expect(context).toBeVisible();
    // Typing a letter jumps to the row; Escape closes and gives the focus back to the tile.
    await page.keyboard.press('t');
    await expect(context.getByTestId('home-tile-tags')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(context).toHaveCount(0);
    await expect(wall).toBeFocused();
    // Shift+F10 and the menu key open it at the focused tile, F2 renames.
    await page.keyboard.press('Shift+F10');
    await expect(context).toBeVisible();
    await expect(context.getByRole('menuitem').first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(context).toHaveCount(0);
    await expect(wall).toBeFocused();
    // Chromium sends a contextmenu event after the key too; the open menu stays at the tile.
    await page.keyboard.press('ContextMenu');
    await expect(context).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(wall).toBeFocused();
    await page.keyboard.press('F2');
    await expect(page.getByTestId('project-rename-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('project-rename-dialog')).toHaveCount(0);
    // The menu duplicates, and says so.
    await rightClick();
    await context.getByTestId('home-tile-duplicate').click();
    await expect(context).toHaveCount(0);
    await expect(home.locator('[data-testid="home-tile"][data-name="Wall holder copy"]')).toBeVisible();
    await expect(page.getByTestId('notice')).toHaveText(/Copy of “Wall holder” created/);

    // Grid or list, kept over a reload (A12).
    await page.getByTestId('home-layout-list').click();
    await expect(page.getByTestId('home-projects')).toHaveAttribute('data-layout', 'list');
    await expect(tiles).toHaveCount(5);
    await page.reload();
    await expect(page.getByTestId('home-projects')).toHaveAttribute('data-layout', 'list');
    await expect(tiles).toHaveCount(5);
    await page.getByTestId('home-layout-grid').click();
    await expect(page.getByTestId('home-projects')).toHaveAttribute('data-layout', 'grid');

    // Ctrl+D duplicates and Delete moves to the recycle bin from the focused tile, as the menu's keys say (A12).
    const copy = home.locator('[data-testid="home-tile"][data-name="Wall holder copy"]');
    await copy.focus();
    await page.keyboard.press('Delete');
    await expect(copy).toHaveCount(0);
    await expect(page.getByTestId('notice')).toHaveText('“Wall holder copy” is in the recycle bin.');
    await page.getByTestId('notice-undo').click();
    await expect(copy).toBeVisible();
    await copy.focus();
    await page.keyboard.press('Control+d');
    await expect(tiles).toHaveCount(6);
    // The arrow keys move between the tiles (A12); Ctrl+F goes to the search (HO-002).
    await tiles.first().focus();
    await page.keyboard.press('ArrowRight');
    await expect(tiles.nth(1)).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(tiles.nth(0)).toBeFocused();
    await page.keyboard.press('End');
    await expect(tiles.last()).toBeFocused();
    await page.keyboard.press('ArrowUp');
    const above = await home.locator('[data-testid="home-tile"]:focus').boundingBox();
    expect(above?.y ?? Infinity).toBeLessThan((await tiles.last().boundingBox())?.y ?? 0);
    await page.keyboard.press('Home');
    await expect(tiles.nth(0)).toBeFocused();
    await page.keyboard.press('Control+f');
    await expect(page.getByTestId('home-search')).toBeFocused();

    // Escape and the logo both go back to the work area.
    await page.mouse.move(0, 0);
    await page.keyboard.press('Escape');
    await expect(home).toHaveCount(0);
    await page.getByTestId('home-button').click();
    await expect(home).toBeVisible();
    await page.getByTestId('home-button').click();
    await expect(home).toHaveCount(0);
  } finally {
    await launched?.close();
    launched = null;
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
});
