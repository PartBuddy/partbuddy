import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { launchApp, projectTab } from './launch';
import { scanTool } from './scanTools';
import { brokenBracketScan, leverScan } from './siteScans';
import { cameraSettled, spotOf } from './view';

// The pictures of the website (partbuddy.github.io), taken from the running app: English UI,
// 1440 × 900 at device scale 2, light and dark, SolidCraft headless in its own folders, the scripted assistant of
// test/siteClaude.mjs and the synthetic cable clip of tools/fixtures. Run with `pnpm site:shots`
// (tools/site-shots.mjs), which sets PARTBUDDY_SITE_SHOTS to the folder the pictures go to.
// Each picture is tried on its own; what fails is listed at the end instead of stopping the run.
const folder = process.env.PARTBUDDY_SITE_SHOTS;
test.skip(!folder, 'needs SolidCraft; run pnpm site:shots');
// `pnpm site:shots --only clarify,view`: just these pictures and the steps they build on.
const ONLY = new Set((process.env.PARTBUDDY_SITE_SHOTS_ONLY ?? '').split(',').map((part) => part.trim()).filter(Boolean));
// What a step leaves behind for later pictures: the template projects, the cable clip and its
// version, the first note, the inserted board, the answered questions, the seated screw.
const LATER: Record<string, string[]> = {
  projects: ['start', 'import', 'printed'],
  clip: ['params', 'blocks', 'section', 'export', 'share', 'versions', 'model', 'start', 'view'],
  versions: ['start', 'view'],
  view: ['notes'],
  import: ['clarify', 'research'],
  clarify: ['research'],
  research: ['explode', 'plate', 'assembly'],
  sketch: ['sketch-chat'],
};
// PARTBUDDY_SITE_REAL_CLAUDE=1: the research picture from a real web search by the user's own Claude Code (it uses
// the subscription, so only on request). The scripted questions before it would make the real assistant build, so they stay out.
const REAL = process.env.PARTBUDDY_SITE_REAL_CLAUDE === '1';
const wanted = (step: string): boolean => !(REAL && step === 'clarify') && (ONLY.size === 0 || ONLY.has(step) || (LATER[step] ?? []).some(wanted));

// Its own port, beside the contract tests (7881–7930) and other sessions' SolidCraft.
const PORT = '7951';
const CLI = process.env.SOLIDCRAFT_CLI ?? 'C:\\Program Files\\SolidCraft\\solidcraft-cli.exe';
// With the cable clip, four projects fill one row of the start page.
const TEMPLATES = [
  ['housing', 'Housing'],
  ['hingedBox', 'Hinged box'],
  ['wallHolder', 'Wall holder'],
] as const;
// A synthetic circuit board of 50 × 30 mm with mounting holes, chips, a pin header and two capacitors,
// placed to sit in the middle of the housing template.
const onBoard = { operation: 'join', targets: ['Circuit board'] };
const BOARD = [
  { command: 'solid.box', params: { length: 50, width: 30, height: 1.6, corner: [15, 15, 2], operation: 'new', body_name: 'Circuit board', name: 'Board' } },
  { command: 'solid.fillet', params: { edges: [[15, 15, 2.8], [65, 15, 2.8], [15, 45, 2.8], [65, 45, 2.8]], radius: 2, body: 'Circuit board', name: 'Board corners' } },
  ...[[18, 18], [62, 18], [18, 42], [62, 42]].map(([x, y], i) => ({ command: 'solid.cylinder', params: { diameter: 2.7, height: 3, base: [x, y, 1], operation: 'cut', targets: ['Circuit board'], name: `Mounting hole ${i + 1}` } })),
  { command: 'solid.box', params: { length: 12, width: 12, height: 1.2, corner: [34, 24, 3.6], ...onBoard, name: 'Chip' } },
  { command: 'solid.box', params: { length: 7.5, width: 9, height: 3.2, corner: [15, 25.5, 3.6], ...onBoard, name: 'USB-C' } },
  { command: 'solid.box', params: { length: 25.4, width: 2.5, height: 2.5, corner: [27.3, 40, 3.6], ...onBoard, name: 'Header' } },
  ...Array.from({ length: 10 }, (_, i) => ({ command: 'solid.box', params: { length: 0.64, width: 0.64, height: 6, corner: [28.25 + i * 2.54, 40.93, 3.6], ...onBoard, name: `Pin ${i + 1}` } })),
  ...[[56, 24], [56, 33]].map(([x, y], i) => ({ command: 'solid.cylinder', params: { diameter: 5, height: 7, base: [x, y, 3.6], ...onBoard, name: `Capacitor ${i + 1}` } })),
  ...[[26, 20], [26, 23], [26, 26], [49, 20], [49, 36]].map(([x, y], i) => ({ command: 'solid.box', params: { length: 2, width: 1.25, height: 0.6, corner: [x, y, 3.6], ...onBoard, name: `Resistor ${i + 1}` } })),
  { command: 'solid.box', params: { length: 5, width: 5, height: 2, corner: [26, 30, 3.6], ...onBoard, name: 'Sensor' } },
];

type Bridge = { partbuddy: { project: { import(path: string): Promise<unknown> }; design: { insert(path?: string): Promise<unknown>; insertPart(part: unknown): Promise<{ body: string | null }> } } };
type Shape = { tool: 'line' | 'rect' | 'circle' | 'dimension' | 'text'; from: [number, number]; to?: [number, number]; value?: string };
// Two sheets (F9, F10): the side view bent with R 3, then a 40 mm plate with an Ø 8 hole and an
// M3 hole on the free sheet, which the picture shows.
const SHEETS: { sheet: 'side' | 'free'; shapes: Shape[] }[] = [
  {
    sheet: 'side',
    shapes: [
      { tool: 'line', from: [0.4, 0.15], to: [0.4, 0.75] },
      { tool: 'line', from: [0.4, 0.75], to: [0.7, 0.75] },
      { tool: 'dimension', from: [0.4, 0.67], to: [0.45, 0.75], value: 'R 3' },
    ],
  },
  {
    sheet: 'free',
    shapes: [
      { tool: 'rect', from: [0.2, 0.2], to: [0.68, 0.7] },
      { tool: 'circle', from: [0.35, 0.45], to: [0.41, 0.45] },
      { tool: 'circle', from: [0.55, 0.45], to: [0.58, 0.45] },
      { tool: 'dimension', from: [0.2, 0.8], to: [0.68, 0.8], value: '40' },
      { tool: 'dimension', from: [0.29, 0.3], to: [0.41, 0.3], value: 'Ø 8' },
      { tool: 'text', from: [0.52, 0.56], value: 'M3 hole' },
    ],
  },
];

test('website pictures', async () => {
  test.setTimeout(20 * 60 * 1000);
  const out = folder ?? '';
  mkdirSync(out, { recursive: true });
  // The long form of the temp folder: SolidCraft refuses short (8.3) names such as ADMINI~1.
  const work = mkdtempSync(join(realpathSync.native(tmpdir()), 'partbuddy-site-'));
  const projects = join(work, 'projects');
  const board = join(work, 'Circuit board.step');
  writeFileSync(join(work, 'board.json'), JSON.stringify({ commands: [...BOARD, { command: 'file.export', params: { path: board, format: 'step' } }] }));
  execFileSync(CLI, ['run', join(work, 'board.json'), '--quiet'], { stdio: ['ignore', 'ignore', 'inherit'] });
  // The SolidCraft the app is tested on: SOLIDCRAFT_EXE names it, else the installed one.
  const solidcraft = process.env.SOLIDCRAFT_EXE ?? String.raw`C:\Program Files\SolidCraft\solidcraft.exe`;
  if (existsSync(solidcraft)) {
    mkdirSync(join(work, 'profile'), { recursive: true });
    writeFileSync(join(work, 'profile', 'solidcraft-settings.json'), JSON.stringify({ path: solidcraft }));
  }
  const launched = await launchApp({
    isolated: false,
    work,
    env: {
      SOLIDCRAFT_CONTROL_DIR: join(work, 'control'),
      PARTBUDDY_SOLIDCRAFT_PORT: PORT,
      PARTBUDDY_PROJECTS_DIR: projects,
      PARTBUDDY_START_PAGE: '1',
      PARTBUDDY_KEYRING_SERVICE: 'PartBuddy-e2e',
      ...(REAL ? {} : { PARTBUDDY_CLAUDE_COMMAND: JSON.stringify([process.execPath, join(__dirname, '..', 'test', 'siteClaude.mjs')]) }),
    },
  });
  const { page } = launched;
  const report: Record<string, string> = {};
  // The dock's one-time hint is for a first start; the pictures show the dock as it is used.
  await page.evaluate(() => {
    (globalThis as unknown as { localStorage: { setItem: (key: string, value: string) => void } }).localStorage.setItem('partbuddy.dockHintSeen', '1');
  });
  const home = page.getByTestId('home-page');
  const name = page.getByTestId('design-name');
  const logs: string[] = [];
  launched.app.process().stdout?.on('data', (chunk: Buffer) => logs.push(String(chunk)));

  // The window itself may be smaller than 1440 × 900 on this display; the renderer is told the size,
  // and CDP takes the picture at that scale (Playwright's screenshot uses the display's own).
  const cdp = await page.context().newCDPSession(page);
  // Every picture light and dark (`<name>-dark.png`): the website follows the viewer's theme.
  const shot = async (file: string) => {
    // A step that runs only for a later picture takes none of its own.
    if (ONLY.size > 0 && !ONLY.has(file)) return;
    await page.mouse.move(0, 450);
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.waitForTimeout(900);
      // A fixed wait once caught the switch halfway (light 3D view in a dark picture, 2026-11-08):
      // take pictures until two in a row are the same, at most ten times.
      let { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
      for (let i = 0; i < 10; i += 1) {
        await page.waitForTimeout(400);
        const next = (await cdp.send('Page.captureScreenshot', { format: 'png' })).data;
        if (next === data) break;
        data = next;
      }
      writeFileSync(join(out, `${file}${scheme === 'dark' ? '-dark' : ''}.png`), Buffer.from(data, 'base64'));
    }
    await page.emulateMedia({ colorScheme: 'light' });
  };
  const step = async (file: string, run: () => Promise<void>) => {
    if (!wanted(file)) return;
    try {
      // An error card stays until it is closed (since the audit, #262) and would cover the toolbar in every later picture.
      if ((await page.getByTestId('notice-close').count()) > 0) await page.getByTestId('notice-close').click();
      await run();
      report[file] = 'ok';
    } catch (error) {
      // eslint-disable-next-line no-control-regex -- Playwright colours its messages
      const lines = (error as Error).message.replace(/\u001b\[\d+m/g, '').split('\n');
      // The call log names the control that timed out; the first line alone does not.
      const target = lines.find((line) => line.includes('waiting for'))?.trim();
      report[file] = [lines[0], target].filter(Boolean).join(' – ').slice(0, 300) || 'failed';
      await page.screenshot({ path: test.info().outputPath(`${file}-failed.png`) }).catch(() => undefined);
      await page.keyboard.press('Escape').catch(() => undefined);
    }
  };
  // The part panned left of the dock (right-drag, left of the dock, which can reach the view's top),
  // so the dock covers none of it; `out` scrolls the view out a little first.
  const panBesideDock = (out = 0) => pan([0.42, 0.5], [0.25, 0.5], out);
  // Drags the view from one place of it to another (shares of its width and height), free of the panels.
  const pan = async (from: readonly [number, number], to: readonly [number, number], out = 0) => {
    const view = await page.getByTestId('viewport').boundingBox();
    if (!view) throw new Error('viewport not visible');
    await page.mouse.move(view.x + view.width * from[0], view.y + view.height * from[1]);
    if (out) await page.mouse.wheel(0, out);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(view.x + view.width * to[0], view.y + view.height * to[1], { steps: 12 });
    await page.mouse.up({ button: 'right' });
    await page.waitForTimeout(800);
  };
  /** Opens a form of the dock; a click right after the pick sometimes goes by without opening it. */
  const openForm = async (button: string, form: string) => {
    await expect(async () => {
      if ((await page.getByTestId(form).count()) === 0) await page.getByTestId(button).click();
      await expect(page.getByTestId(form)).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 30_000 });
  };
  /** Takes the count of changed faces off the view. */
  const clearChanges = async () => {
    const clear = page.getByTestId('live-changes').getByRole('button');
    if ((await clear.count()) > 0) await clear.last().click();
  };
  /** Turns the view by a drag over this share of its width and height. */
  const orbit = async (across: number, down: number) => {
    const view = await page.getByTestId('viewport').boundingBox();
    if (!view) throw new Error('viewport not visible');
    const [x, y] = [view.x + view.width * 0.55, view.y + view.height * (down > 0 ? 0.8 : 0.93)];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + view.width * across, y + view.height * down, { steps: 10 });
    await page.mouse.up();
    await cameraSettled(page);
  };
  /**
   * The scan's panel is taller than the view: scrolled so the lower edge of this part of it stands at `bottom`, inside the
   * website's crop whatever sections are added above it, and pictured without the bar.
   */
  const panelShot = async (file: string, part: string, bottom: number) => {
    await cdp.send('Emulation.setScrollbarsHidden', { hidden: true });
    await page.getByTestId(part).evaluate((element, y) => {
      type Box = { getBoundingClientRect(): { bottom: number }; closest(selector: string): { scrollTop: number } | null };
      const box = element as unknown as Box;
      const column = box.closest('[data-testid="view-panels"]');
      if (column) column.scrollTop += box.getBoundingClientRect().bottom - y;
    }, bottom);
    await shot(file);
    await cdp.send('Emulation.setScrollbarsHidden', { hidden: false });
  };
  /** No focus ring in the picture. */
  const blur = () => page.evaluate(() => (globalThis as unknown as { document: { activeElement: { blur?: () => void } | null } }).document.activeElement?.blur?.());
  const send = async (text: string) => {
    await page.getByRole('textbox', { name: 'Message to the assistant' }).fill(text);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    // A real assistant (PARTBUDDY_SITE_REAL_CLAUDE) searches for minutes.
    await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible({ timeout: REAL ? 10 * 60_000 : 120_000 });
  };
  const open = async (title: string) => {
    if ((await home.count()) === 0) await page.getByTestId('home-button').click();
    await home.getByTestId('home-tile').filter({ hasText: title }).click();
    // Right after another project SolidCraft starts again with this design, which took over 30 s.
    await expect(name).toHaveText(title, { timeout: 90_000 });
    await page.waitForTimeout(1000);
  };
  const fresh = async () => {
    if ((await home.count()) === 0) await page.getByTestId('home-button').click();
    await home.getByTestId('home-new').click();
    await expect(name).toHaveText(/^New part/, { timeout: 30_000 });
  };
  // Only a project with a design can be renamed; its chat so far then shows as an earlier session.
  const rename = async (title: string) => {
    // PartBuddy names a new project after its first body; renaming before that is overwritten.
    await expect(name).not.toHaveText(/^New part/, { timeout: 30_000 });
    await page.getByTestId('project-menu').click();
    await page.getByTestId('project-rename').click();
    await page.getByTestId('project-name-input').fill(title);
    await page.getByTestId('project-rename-save').click();
    await expect(name).toHaveText(title, { timeout: 15_000 });
  };
  const sketch = async () => {
    await page.getByTestId('composer-sketch-open').click();
    const pad = page.getByTestId('sketch-pad');
    const box = await pad.getByTestId('sketch-canvas').boundingBox();
    if (!box) throw new Error('sketch canvas not visible');
    const at = ([x, y]: [number, number]) => [box.x + box.width * x, box.y + box.height * y] as const;
    for (const { sheet, shapes } of SHEETS) {
      await pad.getByTestId(`sketch-sheet-${sheet}`).click();
      for (const shape of shapes) {
        await pad.getByTestId(`sketch-tool-${shape.tool}`).click();
        await page.mouse.move(...at(shape.from));
        await page.mouse.down();
        await page.mouse.move(...at(shape.to ?? shape.from), { steps: 8 });
        await page.mouse.up();
        if (shape.value) {
          await pad.getByTestId('sketch-value').fill(shape.value);
          await page.keyboard.press('Enter');
        }
      }
      await expect(pad.getByTestId(`sketch-sheet-${sheet}`)).toContainText(String(shapes.length));
    }
    // A scale makes the squares a length: one square is 5 mm.
    await pad.getByTestId('sketch-scale').fill('5');
    await page.mouse.move(0, 450);
  };

  try {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-engine', 'headless', { timeout: 90_000 });
    // The title bar keeps clear of the window buttons by the real window's width, which the emulation leaves as it is: in
    // a smaller window the bar lost its name and search words (2026-12-30). The room it takes now stays.
    await page.getByTestId('title-bar').evaluate((bar: { style: { paddingRight: string } }) => {
      bar.style.paddingRight = (globalThis as unknown as { getComputedStyle: (element: unknown) => { paddingRight: string } }).getComputedStyle(bar).paddingRight;
    });
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
    await page.waitForTimeout(500);
    const size = await page.evaluate(() => {
      const view = globalThis as unknown as { innerWidth: number; innerHeight: number; devicePixelRatio: number };
      return [view.innerWidth, view.innerHeight, Math.round(view.devicePixelRatio * 100) / 100];
    });
    expect(size, 'window 1440 × 900 at scale 2').toEqual([1440, 900, 2]);

    await step('templates', async () => {
      await expect(home.getByTestId('home-template')).toHaveCount(5);
      await expect(home.getByTestId('home-empty')).toBeVisible();
      await shot('templates');
    });

    // A few projects from the templates, each with its picture for the start page.
    for (const [id, title] of wanted('projects') ? TEMPLATES : []) {
      if ((await home.count()) === 0) await page.getByTestId('home-button').click();
      await home.locator(`[data-template="${id}"]`).click();
      await expect(name).toHaveText(title, { timeout: 60_000 });
      await expect(page.getByTestId('print-check')).not.toHaveAttribute('data-status', 'block', { timeout: 60_000 });
      await expect.poll(() => existsSync(join(projects, title, 'preview.png')), { timeout: 30_000 }).toBe(true);
      // And its light: leaving before the check is done leaves the tile without one (the hinged box in 0.3.17).
      const light = () => { try { return (JSON.parse(readFileSync(join(projects, title, 'preview.json'), 'utf8')) as { check?: unknown }).check ?? null; } catch { return null; } };
      await expect.poll(light, { timeout: 60_000 }).not.toBeNull();
    }

    // The cable clip, built by the assistant step by step.
    if (wanted('clip')) {
      await fresh();
      await send('Build a cable clip for a 12 mm cable that I can screw under my desk');
      await expect(page.getByTestId('mesh-summary')).toContainText('1 body', { timeout: 60_000 });
      // The whole answer: renaming stops a turn still at work, and the 0.3.17 shots got a clip cut off after five steps.
      await expect(page.getByTestId('composer-stop')).toHaveCount(0, { timeout: 3 * 60_000 });
      await rename('Cable clip');
      await page.keyboard.press('0');
    }

    await step('params', async () => {
      // A favourite opened for editing shows its slider, as the website's picture of the parameters.
      await projectTab(page, 'parameters');
      await page.getByTestId('parameters').getByTestId('parameter').first().dblclick();
      await expect(page.getByTestId('parameters').getByTestId('parameter-slider')).not.toHaveCount(0);
      await shot('params');
    });
    await step('blocks', async () => {
      // The top of the base plate, as in the view picture: a seat for an insert belongs there.
      await pickFace(page, PLATE_TOP);
      await page.getByTestId('block-tile-insertSeat').click();
      await expect(page.getByTestId('block-status')).toHaveAttribute('data-ok', 'true', { timeout: 30_000 });
      await shot('blocks');
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
    });
    await step('section', async () => {
      await page.getByTestId('section').click();
      await expect(page.getByTestId('section-panel')).toBeVisible();
      await page.getByTestId('section-panel').getByRole('radio', { name: 'Cut across Y' }).click();
      await shot('section');
      await page.getByTestId('section').click();
    });
    await step('export', async () => {
      await page.getByTestId('export').click();
      await expect(page.getByTestId('export-share')).toBeVisible();
      await expect(page.getByTestId('export-slicer')).not.toHaveCount(0);
      await shot('export');
      await page.keyboard.press('Escape');
    });
    // The package itself: its description goes beside the pictures, the notice is the picture.
    await step('share', async () => {
      // Measured first: until then the export asks (audit X-1).
      await expect(page.getByTestId('print-check')).not.toHaveAttribute('data-measuring', 'true', { timeout: 60_000 });
      await page.getByTestId('export').click();
      await page.getByTestId('export-share').click();
      await expect(page.getByText(/Sharing package saved in exports/)).toBeVisible({ timeout: 60_000 });
      await shot('share');
      const exports = join(projects, 'Cable clip', 'exports');
      const [made] = readdirSync(exports);
      copyFileSync(join(exports, made ?? '', 'description.md'), join(out, 'share-description.md'));
      copyFileSync(join(exports, made ?? '', 'Cable clip-iso.png'), join(out, 'share-iso.png'));
    });
    await step('versions', async () => {
      const dialog = page.getByTestId('versions-dialog');
      await page.getByTestId('versions-button').click();
      await dialog.getByTestId('version-name').fill('First print');
      await dialog.getByTestId('version-save').click();
      await page.keyboard.press('Escape');
      await projectTab(page, 'parameters');
      const lengthRow = page.locator('[data-testid="parameter"][data-name="base_length"]');
      await lengthRow.dblclick();
      const length = lengthRow.getByTestId('parameter-field').getByRole('textbox');
      await length.fill('80');
      await length.press('Enter');
      await expect(lengthRow).toContainText('80', { timeout: 30_000 });
      await page.waitForTimeout(1500);
      await page.getByTestId('versions-button').click();
      await dialog.getByTestId('version').filter({ hasText: 'First print' }).click();
      await dialog.getByTestId('version-compare').click();
      await expect(dialog.getByTestId('version-change')).not.toHaveCount(0, { timeout: 60_000 });
      await shot('versions');
      // Escape alone left the dialog open once; its close button always shuts it.
      await dialog.getByTestId('dialog-close').click();
      await expect(dialog).toHaveCount(0);
    });
    await step('model', async () => {
      await page.getByTestId('agent-status').click();
      await expect(page.getByTestId('agent-menu').getByTestId('model-option')).toHaveCount(3);
      await expect(page.getByTestId('agent-usage')).toBeVisible();
      await shot('model');
      await page.keyboard.press('Escape');
    });
    // Before any note: its pin would show through the start page.
    await step('start', async () => {
      await page.getByTestId('home-button').click();
      await expect(home.getByTestId('home-tile')).toHaveCount(4);
      await expect(home.getByTestId('home-preview')).toHaveCount(4, { timeout: 30_000 });
      // Each tile's light too: the 0.3.17 shot caught the hinged box before its check was written.
      await expect(home.getByTestId('home-tile').filter({ hasText: /Ready to print|Hints|Not ready to print/ })).toHaveCount(4, { timeout: 30_000 });
      await shot('start');
    });
    await step('view', async () => {
      await open('Cable clip');
      await pickFace(page);
      await page.getByTestId('hud-ask').fill('Keep 3 mm of wall here – the screw head sits on it.');
      const revision = (await page.getByTestId('viewer').getAttribute('data-revision')) ?? '';
      await page.getByTestId('hud-note').click();
      await expect(page.getByTestId('note-pin')).toHaveCount(1, { timeout: 15_000 });
      // The note is saved in the design, and the face noted stays picked through the revision that makes.
      await expect(page.getByTestId('viewer')).not.toHaveAttribute('data-revision', revision, { timeout: 15_000 });
      // The plate's top, for which every tool shows, right of the snap and clear of the screw hole.
      await page.keyboard.press('Escape');
      await page.mouse.click(...(await spotOf(page, [34, -10, 4])));
      await expect(page.getByTestId('selected-face')).toContainText('78.4 × 30.4 mm');
      await expect(page.getByTestId('print-check')).toContainText('Ready to print', { timeout: 30_000 });
      // The face's tools stand in the project panel, so the clip keeps the middle; no focus ring round the view.
      await blur();
      await shot('view');
      await page.keyboard.press('Escape');
    });
    // Notes on the model (ADR 0006, 0020): one more on an edge and one on the plate's top, all three in the list.
    await step('notes', async () => {
      const note = async (text: string) => {
        await page.getByTestId('hud-ask').fill(text);
        await page.getByTestId('hud-note').click();
      };
      await pickFace(page, EDGE_SWEEP, 'edge');
      await note('This edge R2 instead of R1.');
      await expect(page.getByTestId('note-pin')).toHaveCount(2, { timeout: 15_000 });
      await pickFace(page, [...FACE_GRID].reverse());
      await note('Make this plate 1 mm thicker.');
      await expect(page.getByTestId('note-pin')).toHaveCount(3, { timeout: 15_000 });
      await page.keyboard.press('Escape');
      await projectTab(page, 'notes');
      await page.getByTestId('notes').scrollIntoViewIfNeeded();
      await expect(page.getByTestId('note-row')).toHaveCount(3);
      await shot('notes');
    });

    // The housing around an imported circuit board.
    await step('import', async () => {
      await open('Housing');
      await projectTab(page, 'structure');
      const bodies = await page.getByTestId('structure-body').count();
      await page.evaluate((path) => (globalThis as unknown as Bridge).partbuddy.design.insert(path), board);
      await expect(page.getByTestId('structure-body')).toHaveCount(bodies + 1, { timeout: 30_000 });
      await page.keyboard.press('0');
      // No focus ring left on the Structure tab.
      await blur();
      // The lid would cover the board; the pictures after this one need it again.
      const lid = page.getByTestId('structure-body').filter({ hasText: 'Lid' }).first();
      await lid.hover();
      await lid.getByRole('button', { name: 'Hide Lid' }).click();
      await clearChanges();
      await orbit(0, 0.12);
      await blur();
      await shot('import');
      await page.keyboard.press('0');
      await lid.hover();
      await lid.getByRole('button', { name: 'Show Lid' }).click();
    });
    await step('clarify', async () => {
      await send('Fit this housing to the circuit board');
      await expect(page.getByTestId('question-card')).toHaveAttribute('data-kind', 'ask', { timeout: 30_000 });
      await shot('clarify');
    });
    await step('research', async () => {
      await send('Research the M3 screws for the lid');
      if (REAL) {
        // Right after the click Send still shows for a moment, so send() may return early: the turn has
        // ended once Stop is gone and an answer stands. A real answer is long: the chat goes back to its
        // first source card, so the picture shows the searches and the start of the answer.
        await expect
          .poll(async () => (await page.getByTestId('composer-stop').count()) === 0 && (await page.getByTestId('assistant-text').count()) > 0, { timeout: 10 * 60_000, intervals: [2000] })
          .toBe(true);
        console.log(`research: ${String(await page.getByTestId('source-card').count())} source cards`);
      } else await expect(page.getByTestId('source-card')).toHaveCount(2, { timeout: 30_000 });
      // The standard parts the answer speaks of: the template seats an M3 screw in each lid hole.
      await expect(page.getByTestId('structure-body').filter({ hasText: 'standard part' })).toHaveCount(4, { timeout: 30_000 });
      if (REAL) {
        // The seated screw took the chat to its end; the website's crop (crops.ts: x 560–1440, y 300–720 at
        // 1440 × 900) shows the chat's middle, so the first search card goes there.
        await page.waitForTimeout(1000);
        await page.getByTestId('source-card').first().evaluate((card) => {
          (card as unknown as { scrollIntoView: (options: { block: string }) => void }).scrollIntoView({ block: 'center' });
        });
        await page.waitForTimeout(800);
      }
      await shot('research');
    });
    await step('explode', async () => {
      await page.getByTestId('explode').click();
      await page.getByTestId('explode-panel').getByRole('slider').focus();
      await page.keyboard.press('End');
      // The view is not fitted to the parts apart; far enough away they all stand in the website's wide tile.
      const view = await page.getByTestId('viewport').boundingBox();
      if (view) await page.mouse.move(view.x + view.width / 2, view.y + view.height / 2);
      await page.mouse.wheel(0, 1000);
      await page.waitForTimeout(1000);
      await shot('explode');
      await page.getByTestId('explode').click();
    });
    // Viewport CAD round (2026-11-07): the parts nested on the printer's bed, and the assembly halfway.
    await step('plate', async () => {
      await page.getByTestId('view-plate').click();
      await expect(page.getByTestId('plate-label')).toContainText(/Plate 1 of/, { timeout: 30_000 });
      await page.waitForTimeout(1500);
      await shot('plate');
      await page.getByTestId('view-plate').click();
      await page.waitForTimeout(800);
    });
    await step('assembly', async () => {
      await page.getByTestId('assembly').click();
      const panel = page.getByTestId('assembly-panel');
      await expect(panel).toBeVisible();
      await panel.getByTestId('assembly-play').click();
      const steps = await panel.getByTestId('assembly-step').count();
      // Paused in the middle of the last step but one: earlier parts placed, one coming in.
      await panel.getByTestId('assembly-timeline').getByRole('slider').focus();
      await page.keyboard.press('Home');
      // The timeline counts hundredths of a step.
      await page.keyboard.press('ArrowRight', { delay: 0 });
      for (let i = 1; i < Math.max(1, (steps - 1.5) * 100); i += 1) await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(1500);
      await shot('assembly');
      await page.getByTestId('assembly').click();
      await page.waitForTimeout(800);
    });

    await step('printready', async () => {
      await fresh();
      await send('Build a case and a lid for it');
      await expect(page.getByTestId('mesh-summary')).toContainText('2 bodies', { timeout: 60_000 });
      await page.keyboard.press('0');
      await expect(page.getByTestId('print-check')).not.toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
      // Beside the check's panel.
      await cameraSettled(page);
      await pan([0.6, 0.85], [0.7, 0.9], 600);
      await page.getByTestId('print-check').click();
      await expect(page.getByTestId('print-check-panel').locator('[data-kind="tight"], [data-kind="overlap"]')).not.toHaveCount(0, { timeout: 30_000 });
      await shot('printready');
      await page.keyboard.press('Escape');
    });
    // Release 0.2.1: a second message waits while the assistant still works on the first (#281).
    // Release 0.3.0: a hinge the assistant built with one call, and the check that ran it through its range.
    const hingedBox = async () => {
      await fresh();
      await send('Build a box with a hinged lid');
      await expect(page.getByTestId('mesh-summary')).toContainText('2 bodies', { timeout: 60_000 });
      // The joint moves only once the turn is over (its final review runs after the build).
      await expect(page.getByTestId('composer-stop')).toHaveCount(0, { timeout: 3 * 60_000 });
      await page.keyboard.press('0');
      await page.waitForTimeout(1200);
    };
    await step('motion-check', async () => {
      await hingedBox();
      await page.getByTestId('print-check').click();
      await expect(page.getByTestId('print-check-panel').locator('[data-kind="blocked"]')).toHaveCount(1, { timeout: 30_000 });
      await page.waitForTimeout(1500);
      await shot('motion-check');
      await page.keyboard.press('Escape');
    });

    await step('queue', async () => {
      await fresh();
      await send('Build a cable clip for a 12 mm cable that I can screw under my desk');
      await expect(page.getByTestId('mesh-summary')).toContainText('1 body', { timeout: 60_000 });
      await page.keyboard.press('0');
      await panBesideDock();
      // "Send" is there while it still works, but then it queues.
      await expect(page.getByTestId('composer-stop')).toHaveCount(0, { timeout: 3 * 60_000 });
      const box = page.getByRole('textbox', { name: 'Message to the assistant' });
      await box.fill('Make the snap opening 1 mm wider');
      await page.getByTestId('composer-send').click();
      await expect(page.getByTestId('composer-stop')).toBeVisible({ timeout: 15_000 });
      await box.fill('Then add a third screw hole in the middle');
      await page.getByTestId('composer-queue').click();
      await expect(page.getByTestId('chat-queued')).toBeVisible({ timeout: 15_000 });
      await page.waitForTimeout(1500);
      await shot('queue');
      await page.getByTestId('chat-queued-drop').click();
      await page.getByTestId('composer-stop').click();
      await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible({ timeout: 60_000 });
    });
    // Release 0.2.1: one message with three photos (#280). The "photos" are the clip's own views,
    // taken from the app, so they need no licence.
    await step('photos', async () => {
      await fresh();
      await send('Build a cable clip for a 12 mm cable that I can screw under my desk');
      await expect(page.getByTestId('mesh-summary')).toContainText('1 body', { timeout: 60_000 });
      await expect(page.getByTestId('composer-stop')).toHaveCount(0, { timeout: 3 * 60_000 });
      const views: string[] = [];
      for (const key of ['0', '1', '7']) {
        await page.keyboard.press(key);
        await page.waitForTimeout(900);
        const file = join(work, `clip-${key}.png`);
        await page.getByTestId('viewport').screenshot({ path: file });
        views.push(file);
      }
      await page.keyboard.press('0');
      await panBesideDock();
      await page.getByTestId('composer-photo-input').setInputFiles(views);
      await expect(page.getByTestId('composer-photo')).toHaveCount(3, { timeout: 15_000 });
      await page.getByRole('textbox', { name: 'Message to the assistant' }).fill("Here's the clip from three sides – make the snap 1 mm stronger.");
      await page.getByRole('button', { name: 'Send', exact: true }).click();
      await expect(page.getByTestId('assistant-text').last()).toContainText('three views', { timeout: 30_000 });
      await page.waitForTimeout(1000);
      await shot('photos');
    });
    await step('photo', async () => {
      await fresh();
      // No photo of a real object here; a rendered template picture stands in for one.
      await page.getByTestId('composer-photo-input').setInputFiles(join(__dirname, '..', 'src', 'renderer', 'src', 'home', 'templates', 'housing.png'));
      await page.getByRole('button', { name: 'Send', exact: true }).click();
      await expect(page.getByTestId('question-card')).toHaveAttribute('data-kind', 'ask', { timeout: 30_000 });
      await shot('photo');
    });
    await step('sketch', async () => {
      await fresh();
      await sketch();
      await shot('sketch');
    });
    await step('sketch-chat', async () => {
      await page.getByTestId('sketch-pad').getByTestId('sketch-attach').click();
      await page.getByRole('button', { name: 'Send', exact: true }).click();
      await expect(page.getByTestId('question-card')).toHaveAttribute('data-kind', 'ask', { timeout: 30_000 });
      await shot('sketch-chat');
    });
    await step('tolerance', async () => {
      await page.getByTestId('settings').click();
      await page.getByTestId('settings-print').click();
      const profiles = page.getByTestId('print-profiles');
      await profiles.getByTestId('print-tab-material').click();
      await profiles.getByTestId('tolerance-start').click();
      const assistant = page.getByTestId('tolerance-assistant');
      await assistant.getByTestId('tolerance-next').click();
      await expect(assistant.getByTestId('tolerance-picture')).toBeVisible({ timeout: 120_000 });
      await shot('tolerance');
      await assistant.getByTestId('tolerance-cancel').click();
      await expect(assistant).toHaveCount(0);
      await page.getByTestId('dialog-close').click();
      await expect(profiles).toHaveCount(0);
    });
    // Release 0.3.19. The scans are computed (siteScans.ts); the website says so.
    const design = async (title: string, commands: { command: string; params: Record<string, unknown> }[]) => {
      const [script, file] = [join(work, `${title}.json`), join(work, `${title}.sc`)];
      writeFileSync(script, JSON.stringify(commands));
      execFileSync(CLI, ['run', script, '--save', file, '--quiet'], { windowsHide: true, stdio: ['ignore', 'ignore', 'inherit'] });
      // From a new project: importing leaves neither the start page nor the chat of the project before.
      await fresh();
      // Imported at once, the new project took the chat of the one before along.
      await expect(page.getByTestId('assistant-text')).toHaveCount(0, { timeout: 15_000 });
      await page.waitForTimeout(1000);
      await page.evaluate((path) => (globalThis as unknown as Bridge).partbuddy.project.import(path), file);
      await expect(name).toHaveText(title, { timeout: 90_000 });
      await expect(page.getByTestId('mesh-summary')).toContainText('bod', { timeout: 60_000 });
      await page.getByTestId('viewport').hover();
      await page.keyboard.press('0');
      await cameraSettled(page);
    };
    const scan = async (title: string, ply: Buffer) => {
      const file = join(work, `${title}.ply`);
      writeFileSync(file, ply);
      await projectTab(page, 'structure');
      // The new project shows its name a moment before its folder is open.
      await expect(() => page.evaluate((path) => (globalThis as unknown as Bridge).partbuddy.design.insert(path), file)).toPass({ timeout: 30_000 });
      await expect(page.getByTestId('structure-scan')).toHaveAttribute('data-status', 'ready', { timeout: 60_000 });
      await page.getByTestId('structure-scan').click();
      if ((await page.getByTestId('notice-close').count()) > 0) await page.getByTestId('notice-close').click();
      await scanTool(page, 'face');
      await page.getByTestId('scan-control-skip').click();
      await cameraSettled(page);
    };
    // The scan's panel stands left in the view; fitted, the part comes to lie beside it.
    const besidePanel = async () => {
      await page.getByTestId('viewport').hover({ position: { x: 600, y: 700 } });
      await page.keyboard.press('f');
      await cameraSettled(page);
    };
    await step('scan-pocket', async () => {
      await design('Lever holder', [
        { command: 'solid.box', params: { length: 86, width: 46, height: 14, corner: [-24, -23, 0], operation: 'new', body_name: 'Holder' } },
        { command: 'solid.fillet', params: { edges: [[-24, -23, 7], [62, -23, 7], [-24, 23, 7], [62, 23, 7]], radius: 5, body: 'Holder', name: 'Corners' } },
      ]);
      await scan('Test scan lever', leverScan(false));
      await scanTool(page, 'pocket');
      await page.getByTestId('scan-pocket-hull').click();
      await expect(page.getByTestId('scan-hull')).toBeVisible({ timeout: 60_000 });
      await page.getByTestId('scan-pocket-cut').click();
      await expect(page.getByTestId('scan-room')).toHaveAttribute('data-state', 'free', { timeout: 120_000 });
      await besidePanel();
      await clearChanges();
      await panelShot('scan-pocket', 'scan-room', 790);
    });
    await step('scan-deviation', async () => {
      await fresh();
      await scan('Test scan lever', leverScan(true));
      await scanTool(page, 'section');
      await expect(page.getByTestId('scan-cut')).toHaveAttribute('data-loops', '3');
      await page.getByTestId('scan-cut-body').click();
      await expect(page.getByTestId('notice')).toContainText('from the section', { timeout: 60_000 });
      await page.getByTestId('notice-close').click();
      await page.getByTestId('structure-scan').click();
      await scanTool(page, 'compare');
      await page.getByTestId('scan-deviation').click();
      await expect(page.getByTestId('scan-deviation-result')).toBeVisible({ timeout: 60_000 });
      await expect(page.getByTestId('scan-worst-mark').first()).toBeVisible();
      await besidePanel();
      await clearChanges();
      await panelShot('scan-deviation', 'scan-deviation-result', 686);
    });
    await step('scan-restore', async () => {
      await fresh();
      await scan('Test scan bracket', brokenBracketScan());
      await scanTool(page, 'restore');
      await page.getByTestId('scan-break').click();
      // The view stands front right above: the broken face lies open to it.
      await page.mouse.click(...(await spotOf(page, [14, 1, 11])));
      await expect(page.getByTestId('scan-restore')).toContainText('Mirrored from the other side', { timeout: 60_000 });
      await besidePanel();
      await panelShot('scan-restore', 'scan-restore', 790);
    });
    await step('fit-test', async () => {
      await design('Shelf peg', [
        { command: 'solid.box', params: { length: 60, width: 40, height: 10, operation: 'new', body_name: 'Shelf' } },
        { command: 'solid.cylinder', params: { diameter: 16.4, height: 10, base: [30, 20, 0], operation: 'cut', targets: ['Shelf'], name: 'Hole' } },
        { command: 'solid.box', params: { length: 36, width: 40, height: 6, corner: [72, 0, 0], operation: 'new', body_name: 'Foot' } },
        { command: 'solid.cylinder', params: { diameter: 16, height: 16, base: [90, 20, 6], operation: 'join', targets: ['Foot'], name: 'Peg' } },
      ]);
      // Up and left, clear of the dock and the menu; then the wall of the hole and the side of the peg that look to the camera.
      await pan([0.5, 0.6], [0.29, 0.42], 500);
      await page.mouse.click(...(await spotOf(page, [30 - 5.8, 20 + 5.8, 8])));
      const peg = await spotOf(page, [90 + 5, 20 - 6.2, 14]);
      await page.keyboard.down('Control');
      await page.mouse.click(...peg);
      await page.keyboard.up('Control');
      // The dock folded, and the menu opened at the peg's right side: beside it, not over it.
      await page.getByTestId('hud-fold').click();
      await page.mouse.click(...(await spotOf(page, [90 + 7.5, 20 + 2.6, 14])), { button: 'right' });
      await expect(page.getByTestId('menu-head')).toContainText('2 faces');
      await page.getByTestId('view-menu-fit-test').hover();
      // The menu from its top: the highlight stays on the entry.
      await page.mouse.wheel(0, -500);
      await page.waitForTimeout(300);
      await page.getByTestId('view-menu-fit-test').hover();
      await shot('fit-test');
      await page.keyboard.press('Escape');
      await page.getByTestId('hud-fold').click();
    });
    await step('repeat', async () => {
      await design('Tray', [
        { command: 'solid.box', params: { length: 95, width: 40, height: 10, operation: 'new', body_name: 'Tray' } },
        { command: 'solid.box', params: { length: 17, width: 28, height: 4, corner: [6, 6, 6], operation: 'cut', targets: ['Tray'], name: 'Pocket' } },
        { command: 'solid.fillet', params: { edges: [[6, 6, 8], [6, 34, 8], [23, 6, 8], [23, 34, 8]], radius: 4, body: 'Tray', name: 'Pocket corners' } },
      ]);
      // The row runs to the right, beside its form in the project panel; +X is the form's first direction.
      await page.keyboard.press('0');
      await cameraSettled(page);
      // A little smaller, clear of the view's edges.
      await pan([0.5, 0.8], [0.48, 0.82], 250);
      await page.mouse.click(...(await spotOf(page, [14.5, 20, 6])));
      await openForm('action-repeat', 'action-repeat-way');
      await page.getByTestId('action-count').getByRole('textbox').fill('4');
      await page.getByTestId('action-count').getByRole('textbox').press('Tab');
      await expect(page.getByTestId('action-status')).toHaveAttribute('data-ok', 'true', { timeout: 30_000 });
      await blur();
      await shot('repeat');
      await page.keyboard.press('Escape');
    });
    // Release 0.3.21: a vent cover with its pattern of openings being set, by the form or by the grips on the face.
    await step('openings', async () => {
      const corners = [[0, 0], [90, 0], [0, 60], [90, 60]] as const;
      await design('Vent cover', [
        { command: 'solid.box', params: { length: 90, width: 60, height: 4, operation: 'new', body_name: 'Vent cover' } },
        { command: 'solid.fillet', params: { edges: corners.map(([x, y]) => [x, y, 2]), radius: 8, body: 'Vent cover', name: 'Corners' } },
        ...corners.map(([x, y], i) => ({ command: 'solid.cylinder', params: { diameter: 3.4, height: 4, base: [x ? 83 : 7, y ? 53 : 7, 0], operation: 'cut', targets: ['Vent cover'], name: `Screw hole ${String(i + 1)}` } })),
      ]);
      await page.keyboard.press('0');
      await cameraSettled(page);
      await page.mouse.click(...(await spotOf(page, [45, 30, 4])));
      await openForm('action-honeycomb', 'action-size');
      await expect(page.getByTestId('action-status')).toHaveAttribute('data-ok', 'true', { timeout: 60_000 });
      await expect(page.getByTestId('action-arrow-rim')).toBeVisible();
      await clearChanges();
      await blur();
      await shot('openings');
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
    });
    // Release 0.3.21: the housing as printed, its two parts in a filament and a colour of their own.
    await step('printed', async () => {
      await open('Housing');
      await projectTab(page, 'structure');
      const popover = page.getByTestId('body-colour');
      for (const [body, kind, colour] of [['Housing', 'petg', ORANGE], ['Lid', 'matt', BLACK]] as const) {
        await page.getByTestId('structure-body').filter({ hasText: body }).first().getByTestId('structure-body-colour').click();
        await popover.locator(`[data-kind="${kind}"]`).click();
        await expect(popover.locator(`[data-kind="${kind}"]`)).toHaveAttribute('aria-selected', 'true');
        await popover.getByTestId('colour-palette').locator(`[data-fill="${colour}"]`).click();
        await page.keyboard.press('Escape');
        await expect(popover).toHaveCount(0);
      }
      await page.getByTestId('display-mode').click();
      await page.getByRole('menuitemradio', { name: /As printed/ }).click();
      await page.keyboard.press('0');
      await cameraSettled(page);
      await clearChanges();
      await blur();
      await shot('printed');
      await page.getByTestId('display-mode').click();
      await page.getByRole('menuitemradio', { name: 'Shaded with edges' }).click();
    });
    // 0.2.0's main feature: a logo and a text on the wall holder's plate, each picked with its own
    // controls in the dock. The fox is Twemoji (CC-BY 4.0, test/fixtures/svg/twemoji-fox.LICENSE).
    const wallHolder = async () => {
      const before = (await name.textContent()) ?? '';
      if ((await home.count()) === 0) await page.getByTestId('home-button').click();
      await home.locator('[data-template="wallHolder"]').click();
      // A new project each time ("Wall holder", then "Wall holder 2"), in the template's own slanted view.
      await expect(name).toHaveText(/^Wall holder/, { timeout: 60_000 });
      await expect(name).not.toHaveText(before, { timeout: 60_000 });
      await page.getByTestId('viewport').hover();
      await page.keyboard.press('0');
      // The template's own slanted view shows the whole plate beside the dock.
      await page.waitForTimeout(1500);
    };
    // The fox flush in the plate, `width` mm wide: the form up to its preview.
    const fox = join(work, 'Fox.svg');
    copyFileSync(join(__dirname, '..', 'test', 'fixtures', 'svg', 'twemoji-fox.svg'), fox);
    const foxForm = async (width: number) => {
      await wallHolder();
      await pickFace(page, PLATE_FRONT);
      await openForm('block-tile-logo', 'block-logo');
      await page.getByTestId('block-logo').locator('input[type=file]').setInputFiles(fox);
      await page.getByTestId('block-mode-inlay').click();
      await page.getByTestId('block-width').getByRole('textbox').fill(String(width));
      await page.getByTestId('block-width').getByRole('textbox').press('Tab');
    };
    await step('svg-editor', async () => {
      // Small enough that some of its parts are too fine for a 0.4 mm nozzle.
      await foxForm(20);
      await page.getByTestId('block-logo-more-button').click();
      await page.getByTestId('block-logo-adjust').click();
      const editor = page.getByTestId('drawing-editor');
      await expect(editor.getByTestId('editor-marks')).toBeAttached({ timeout: 30_000 });
      // A part picked: its colour and the others to choose from show beside it.
      const stage = await editor.getByTestId('editor-stage').boundingBox();
      if (!stage) throw new Error('editor stage not visible');
      await page.mouse.click(stage.x + stage.width / 2, stage.y + stage.height * 0.4);
      await editor.getByTestId('editor-colour').click();
      await expect(page.getByTestId('editor-swatch')).not.toHaveCount(0);
      await shot('svg-editor');
      await page.keyboard.press('Escape');
      await editor.getByTestId('editor-cancel').click();
      await expect(editor).toHaveCount(0);
      await page.keyboard.press('Escape');
    });
    await step('logo', async () => {
      await foxForm(44);
      await page.getByTestId('block-centre-both').click();
      await expect(page.getByTestId('block-status')).toHaveAttribute('data-ok', 'true', { timeout: 180_000 });
      await page.getByTestId('block-apply').click();
      await expect(page.getByTestId('step-text').and(page.getByText(/^Logo “Fox”/)).first()).toBeVisible({ timeout: 60_000 });
      await page.waitForTimeout(1500);
      // Nothing picked, so its colours show.
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      await cameraSettled(page);
      await clearChanges();
      await shot('logo');
      await page.keyboard.press('Escape');
    });
    await step('text', async () => {
      await wallHolder();
      await pickFace(page, PLATE_FRONT);
      await page.getByTestId('block-tile-text').click();
      await page.getByTestId('block-text').getByRole('textbox').fill('Workshop');
      await page.getByTestId('block-mode').getByRole('button').click();
      await page.getByRole('option', { name: 'Embossed' }).click();
      await page.getByTestId('block-height').getByRole('textbox').fill('6');
      await page.getByTestId('block-font').getByRole('combobox').fill('Segoe UI');
      await page.getByRole('option', { name: 'Segoe UI', exact: true }).click();
      await page.getByTestId('block-centre-both').click();
      await expect(page.getByTestId('block-status')).toHaveAttribute('data-ok', 'true', { timeout: 180_000 });
      await page.getByTestId('block-apply').click();
      await expect(page.getByText('Text Workshop', { exact: true }).first()).toBeVisible({ timeout: 60_000 });
      await page.waitForTimeout(1500);
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      await clearChanges();
      await cameraSettled(page);
      await shot('text');
      await page.keyboard.press('Escape');
    });
    await step('measure-sheet', async () => {
      await wallHolder();
      await send('Make this holder fit my mug');
      const card = page.getByTestId('question-card');
      await expect(card.getByTestId('measure-field')).toHaveCount(3, { timeout: 30_000 });
      await shot('measure-sheet');
    });
    // Release 0.3.14: a name engraved round the wall of a pen cup, by the assistant with its text block.
    await step('cup', async () => {
      await fresh();
      await send('Build a pen cup, 70 mm across and 100 mm high, with the name Anna engraved on it');
      await expect(page.getByTestId('mesh-summary')).toContainText('1 body', { timeout: 60_000 });
      await expect(page.getByTestId('composer-stop')).toHaveCount(0, { timeout: 3 * 60_000 });
      await expect(page.getByText('Text Anna', { exact: true }).first()).toBeVisible({ timeout: 30_000 });
      await page.getByTestId('viewport').hover();
      await page.keyboard.press('0');
      await page.waitForTimeout(1500);
      await shot('cup');
    });
    // The hinge moved with its slider. Behind every picture that builds: with SolidCraft 0.77.0 the check of the
    // moved hinge kept the engine busy for minutes (2026-12-30, stopped after seconds since #904), and the next projects timed out.
    await step('motion', async () => {
      await hingedBox();
      await page.getByTestId('joints').click();
      const slider = page.getByTestId('joint-panel').getByRole('slider', { name: 'Lid hinge' });
      await expect(slider).toHaveValue('0');
      const track = await page.getByTestId('joint-value').locator('.relative').first().boundingBox();
      if (!track) throw new Error('the joint slider has no track');
      // 0° is the left end, 180° the right: let go at about 115°, the lid well on its way.
      await page.mouse.move(track.x + 2, track.y + track.height / 2);
      await page.mouse.down();
      await page.mouse.move(track.x + track.width * 0.64, track.y + track.height / 2, { steps: 10 });
      await page.mouse.up();
      await expect(page.getByTestId('joint-reset')).toBeEnabled({ timeout: 30_000 });
      await page.keyboard.press('f');
      await expect(page.getByTestId('print-check')).not.toHaveAttribute('data-measuring', 'true', { timeout: 90_000 });
      await page.waitForTimeout(2000);
      await clearChanges();
      // From behind on the right, where the hinge shows, and beside the slider's panel.
      await page.keyboard.press('0');
      await cameraSettled(page);
      await orbit(-0.24, 0);
      await pan([0.5, 0.93], [0.62, 0.86], 150);
      await blur();
      await shot('motion');
    });
    await step('settings', async () => {
      await page.getByTestId('settings').click();
      // The assistant's page: the general page shows the projects folder with the account's name.
      await page.getByTestId('settings-assistant').click();
      await expect(page.getByTestId('settings-assistant-panel')).toBeVisible();
      await shot('settings');
      await page.keyboard.press('Escape');
    });
    // Last: it switches the assistant to the local model server of this computer.
    await step('local', async () => {
      await page.getByTestId('agent-status').click();
      await page.getByTestId('agent-menu').getByText('Local model', { exact: true }).click();
      // The chip cuts its text in a narrow chat; its label holds all of it.
      await expect(page.getByTestId('agent-status')).toHaveAttribute('data-label', /Local model · \S+/, { timeout: 30_000 });
      await shot('local');
      await page.keyboard.press('Escape');
    });
  } finally {
    const missing = Object.entries(report).filter(([, result]) => result !== 'ok');
    writeFileSync(test.info().outputPath('site-shots.json'), JSON.stringify(report, null, 2));
    writeFileSync(test.info().outputPath('main.log'), logs.join(''));
    await page.screenshot({ path: test.info().outputPath('last.png') }).catch(() => undefined);
    console.log(`site shots in ${out}:\n${Object.entries(report).map(([file, result]) => `  ${file}: ${result}`).join('\n')}`);
    await launched.close();
    // The app's own log, to tell why a picture failed (also on the CI runner).
    if (existsSync(join(work, 'partbuddy.log'))) copyFileSync(join(work, 'partbuddy.log'), test.info().outputPath('app.log'));
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
    expect(missing, 'pictures that failed').toEqual([]);
  }
});

/* eslint-disable-next-line no-restricted-syntax -- two colours of the palette in BodyColour.tsx, as the design stores them */
const [ORANGE, BLACK] = ['#d9541e', '#2b2e33'] as const;
/** The wall holder's plate in its template view, beside the dock. */
const PLATE_FRONT = [[0.36, 0.5], [0.38, 0.45], [0.34, 0.55]] as const;
const PLATE_TOP = [[0.62, 0.72], [0.7, 0.74], [0.45, 0.74]] as const;
// Down the middle of the view in small steps, until a click lands on an edge.
const EDGE_SWEEP = Array.from({ length: 80 }, (_, i) => [0.5, 0.4 + i * 0.005] as const);
const SPOTS = [[0.5, 0.62], [0.42, 0.6], [0.6, 0.62], [0.5, 0.55], [0.35, 0.55], [0.65, 0.55]] as const;
// Across the middle of the view, for a second face once the pin and the dock take the usual spots.
const FACE_GRID = Array.from({ length: 63 }, (_, i) => [0.3 + (i % 9) * 0.05, 0.45 + Math.floor(i / 9) * 0.05] as const);

/** Clicks across the view until a face (or the given kind) is selected. */
async function pickFace(page: Page, points: readonly (readonly [number, number])[] = SPOTS, kind: 'face' | 'edge' = 'face'): Promise<void> {
  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('viewport not visible');
  const bar = page.getByTestId('selection-bar');
  for (const [x, y] of points) {
    await page.keyboard.press('Escape');
    await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
    await page.waitForTimeout(400);
    if ((await bar.count()) > 0 && (await bar.getAttribute('data-kind')) === kind) return;
  }
  throw new Error(`no ${kind} found`);
}
