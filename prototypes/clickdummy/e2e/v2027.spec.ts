import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { command, commandEntries, rank, type Ctx } from '../src/v2027/commands';
import { offers } from '../src/v2027/offers';

/**
 * Klickdummy UI 2027 (docs/ui-2027/klickdummy.md).
 * Logic checks always run; photos + axe (WCAG 2.2 AA) only with PB_V2027_FOTOS=<folder>, light and dark at 1440 × 900.
 */
const base: Ctx = {
  project: true,
  bodies: 4,
  selection: 'none',
  assistant: 'done',
  check: 'ok',
  canUndo: true,
  canRedo: false,
  section: false,
  solidcraft: true,
  next: true,
  changed: true,
};

test.describe('logic', () => {
  test('offers follow the concept table and the place limits', () => {
    const chat = offers(base, 'chat');
    expect(chat.map((o) => o.id)).toEqual(['project.slicer', 'project.export3mf', 'assistant.next']);
    expect(offers({ ...base, assistant: 'question' }, 'chat')).toEqual([]);
    expect(offers({ ...base, bodies: 0, check: 'none', changed: false, next: false, assistant: 'idle' }, 'empty').map((o) => o.id)).toEqual([
      'assistant.focus',
      'template.pick',
    ]);
    const face = offers({ ...base, selection: 'face' }, 'selection');
    expect(face).toHaveLength(4);
    expect(face[0]?.id).toBe('view.measure');
    // Selection offers stay out of the chat bar; a warning check comes before "ready" offers.
    expect(offers({ ...base, selection: 'face', check: 'warn', next: false }, 'chat')[0]?.id).toBe('check.fix');
    expect(offers({ ...base, solidcraft: false }, 'status')[0]?.id).toBe('solidcraft.start');
    // Never an offer that would not work now.
    for (const o of offers({ ...base, selection: 'body' }, 'palette')) expect(command(o.id).enabled?.({ ...base, selection: 'body' }) ?? true).toBe(true);
  });

  test('search ranks alias > prefix > fuzzy > synonym, recency breaks ties', () => {
    const entries = commandEntries(base);
    expect(rank(entries, '3mf', [])[0]?.id).toBe('project.export3mf');
    expect(rank(entries, 'schn', [])[0]?.id).toBe('view.section');
    expect(rank(entries, 'section', [])[0]?.id).toBe('view.section');
    expect(rank(entries, 'mesen', []).map((e) => e.id)).toContain('view.measure');
    expect(rank(entries, 'querschnitt', [])[0]?.id).toBe('view.section');
    expect(rank(entries, 'uberhang', [])[0]?.id).toBe('view.overhang');
    const tie = rank(entries, 'exportieren', ['project.exportStep']);
    expect(tie[0]?.id).toBe('project.exportStep');
  });
});

const folder = process.env.PB_V2027_FOTOS;

/** The 3D view has its first frame and its soft shadow sum (SwiftShader is slow; capped). */
async function settle(page: Page) {
  await page
    .waitForFunction(
      () => {
        const vp = (window as { __vp?: { ready: boolean; shadowDone: boolean } }).__vp;
        return !document.querySelector('main canvas') || (vp?.ready === true && vp.shadowDone);
      },
      null,
      { timeout: 40_000 },
    )
    .catch(() => undefined);
}

interface Shot {
  name: string;
  query: string;
  act?: (page: Page) => Promise<void>;
}

const shots: Shot[] = [
  // Views
  { name: 'start', query: 'view=start' },
  { name: 'start-leer', query: 'view=start&state=empty' },
  { name: 'start-laedt', query: 'view=start&state=loading' },
  { name: 'start-fehler', query: 'view=start&state=error' },
  { name: 'start-suche', query: 'view=start&state=search' },
  { name: 'arbeitsbereich', query: 'view=workspace&state=done' },
  { name: 'arbeitsbereich-leer', query: 'view=workspace&state=empty' },
  { name: 'arbeitsbereich-arbeitet', query: 'view=workspace&state=working' },
  { name: 'arbeitsbereich-rueckfrage', query: 'view=workspace&state=question' },
  { name: 'arbeitsbereich-kontingent', query: 'view=workspace&state=quota' },
  { name: 'arbeitsbereich-flaeche', query: 'view=workspace&state=face' },
  { name: 'arbeitsbereich-koerper', query: 'view=workspace&state=body' },
  { name: 'arbeitsbereich-druckpruefung', query: 'view=workspace&state=checkWarn&open=check' },
  { name: 'einstellungen', query: 'view=settings' },
  {
    name: 'einstellungen-suche',
    query: 'view=settings',
    act: async (page) => {
      await page.getByRole('searchbox', { name: /Einstellungen durchsuchen/ }).fill('dunkel');
    },
  },
  { name: 'erststart', query: 'view=firstrun&step=2' },
  // Component representatives
  {
    name: 'menue',
    query: 'view=workspace&state=done',
    act: async (page) => {
      await page.getByRole('button', { name: 'Akkuschrauber-Halter', exact: true }).click();
      await page.getByRole('menuitem', { name: /Zuletzt/ }).hover();
    },
  },
  {
    name: 'kontextmenue-baum',
    query: 'view=workspace&state=done',
    act: async (page) => {
      await page.getByRole('row', { name: 'Haken' }).click({ button: 'right' });
      await settle(page);
      await page.getByRole('menuitem', { name: /Material/ }).hover();
    },
  },
  {
    name: 'kontextmenue-viewport',
    query: 'view=workspace&state=face',
    act: async (page) => {
      const box = await page.locator('main canvas').boundingBox();
      if (box) await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.42, { button: 'right' });
    },
  },
  { name: 'dialog', query: 'view=workspace&state=done&dialog=saveVersion' },
  {
    name: 'alertdialog',
    query: 'view=workspace&state=done&dialog=deleteForever',
    act: async (page) => {
      await page.keyboard.press('Tab');
      await page.keyboard.press('Shift+Tab');
    },
  },
  {
    name: 'formular',
    query: 'view=start&dialog=template',
    act: async (page) => {
      await page.getByRole('textbox', { name: 'Plattenhöhe' }).fill('220');
      await page.keyboard.press('Tab');
    },
  },
  {
    name: 'toast',
    query: 'view=workspace&state=body',
    act: async (page) => {
      // Undo toast (delete), info (undo), progress (export) and error (STEP export from the search).
      await page.locator('main').focus();
      await page.keyboard.press('Delete');
      await page.keyboard.press('Control+z');
      await page.keyboard.press('Control+e');
      await page.keyboard.press('Control+k');
      await page.keyboard.type('als step');
      await page.keyboard.press('Enter');
    },
  },
  {
    name: 'tooltip',
    query: 'view=workspace&state=done',
    act: async (page) => {
      await page.getByRole('button', { name: 'Wiederholen' }).focus();
    },
  },
  {
    name: 'befehlssuche',
    query: 'view=workspace&state=face',
    act: async (page) => {
      await page.keyboard.press('Control+k');
      await page.keyboard.type('schn');
    },
  },
];

test.describe('photos', () => {
  test.skip(!folder, 'PB_V2027_FOTOS=<folder> takes the photos');
  test.setTimeout(1_800_000);

  test('every view and component, light and dark, with axe', async ({ page }) => {
    const out = path.resolve(folder ?? '.');
    mkdirSync(out, { recursive: true });
    const report: { shot: string; id: string; impact: string; help: string; nodes: string[] }[] = [];
    for (const theme of ['light', 'dark'] as const) {
      for (const shot of shots) {
        await page.goto(`/v2027.html?bar=0&lang=de&theme=${theme}&${shot.query}`);
        await page.evaluate(() => document.fonts.ready);
        // Still photos: SwiftShader starves CSS animations, so overlays would be caught half faded in.
        await page.addStyleTag({ content: '*, *::before, *::after { animation: none !important; transition: none !important; }' });
        await settle(page);
        if (shot.act) await shot.act(page);
        await settle(page);
        await page.waitForTimeout(900);
        await page.screenshot({ path: path.join(out, `${shot.name}-${theme === 'light' ? 'hell' : 'dunkel'}.png`) });
        const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
        for (const v of axe.violations) {
          report.push({ shot: `${shot.name}-${theme}`, id: v.id, impact: v.impact ?? '', help: v.help, nodes: v.nodes.map((n) => n.target.join(' ')).slice(0, 5) });
        }
      }
    }
    writeFileSync(path.join(out, 'axe.json'), JSON.stringify(report, null, 2));
    const lines = report.map((r) => `- ${r.shot}: ${r.id} (${r.impact}) – ${r.help} – ${r.nodes.join(', ')}`);
    writeFileSync(path.join(out, 'axe.md'), `# axe WCAG 2.2 AA – ${report.length} Verstöße\n\n${lines.join('\n')}\n`);
    console.log(`axe: ${report.length} violations`);
  });
});
