/* eslint-disable no-restricted-syntax -- the drawing's own colours are looked for */
import { join } from 'node:path';

import { expect, test } from '@playwright/test';

import { launchApp, showAssistant } from './launch';

const fixture = (name: string) => join(__dirname, '..', 'test', 'fixtures', 'svg', name);
/** Pictures of the editor, only where a folder for them is given. */
const shots = process.env.PARTBUDDY_EDITOR_SHOTS;

test('a drawing is adjusted before it goes along', async () => {
  const launched = await launchApp();
  const { page } = launched;
  const stage = page.getByTestId('editor-stage');
  const shot = async (name: string) => {
    if (!shots) return;
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.waitForTimeout(600);
      await page.screenshot({ path: join(shots, `${name}-${scheme}.png`) });
    }
    await page.emulateMedia({ colorScheme: 'light' });
  };
  try {
    await showAssistant(page);
    await page.getByTestId('composer-photo-input').setInputFiles(fixture('twemoji-fox.svg'));
    const thumbnail = page.getByTestId('composer-drawing').locator('img');
    const before = await thumbnail.getAttribute('src');
    // What is too fine is measured a moment later, and its note moves the button up: a click just then missed it (CI, 31.12.2026).
    await expect(page.getByTestId('drawing-detail')).toBeVisible();
    await page.getByTestId('composer-drawing-adjust').click();
    await expect(stage).toBeFocused();
    const parts = Number(await stage.getAttribute('data-parts'));
    expect(parts).toBeGreaterThan(3);
    await expect(page.getByTestId('editor-fine')).toBeVisible();
    await shot('1-open');

    // Part by part with the keyboard, then delete.
    await page.keyboard.press('Tab');
    await expect(stage).toHaveAttribute('data-selected', '1');
    await shot('2-selected');
    await page.keyboard.press('Delete');
    await expect(stage).toHaveAttribute('data-parts', String(parts - 1));

    // A click picks a part; its actions stand by it.
    await stage.locator('path[data-shape="1"]').click({ force: true });
    await expect(page.getByTestId('editor-actions')).toBeVisible();
    await page.getByTestId('editor-colour').click();
    await shot('3-colours');
    await page.locator('[data-testid="editor-swatch"][data-fill="#1d71b8"]').click();
    await expect(stage.locator('path[fill="#1d71b8"]')).not.toHaveCount(0);

    await page.getByTestId('editor-simplify').getByRole('slider').focus();
    await page.keyboard.press('End');
    await shot('4-simplified');
    await page.getByTestId('editor-backing').getByRole('slider').focus();
    for (let i = 0; i < 15; i += 1) await page.keyboard.press('ArrowRight');
    await page.getByTestId('editor-printable').click();
    await expect(page.getByTestId('editor-report')).toBeVisible();
    await shot('5-printable');

    await stage.focus();
    const made = await stage.locator('path[data-shape]').count();
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Delete');
    await expect(stage).toHaveAttribute('data-parts', '0');
    await page.keyboard.press('Control+z');
    await expect(stage).toHaveAttribute('data-parts', String(made));

    // Leaving with changes asks first.
    await page.getByTestId('editor-cancel').click();
    await expect(page.getByTestId('editor-discard')).toBeVisible();
    await page.getByRole('button', { name: 'Keep adjusting' }).click();
    await page.getByTestId('editor-apply').click();
    await expect(page.getByTestId('drawing-editor')).toHaveCount(0);
    await expect(thumbnail).not.toHaveAttribute('src', before ?? '');

    // A simple drawing: opened and closed untouched, nothing is asked.
    await page.getByTestId('composer-drawing-remove').click();
    await page.getByTestId('composer-photo-input').setInputFiles(fixture('two-colours.svg'));
    await page.getByTestId('composer-drawing-adjust').click();
    await expect(stage).toBeFocused();
    await stage.locator('path[data-shape="0"]').click({ position: { x: 3, y: 3 } });
    await shot('6-simple');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('drawing-editor')).toHaveCount(0);
  } finally {
    await launched.close();
  }
});

test('parts are moved, resized and picked with the mouse; every drag is one undo step', async () => {
  const launched = await launchApp();
  const { page } = launched;
  const stage = page.getByTestId('editor-stage');
  const part = (i: number) => stage.locator(`path[data-shape="${String(i)}"]`);
  const undo = page.getByTestId('editor-undo');
  const boxOf = async (i: number) => {
    const box = await part(i).boundingBox();
    if (!box) throw new Error(`part ${String(i)} is not shown`);
    return box;
  };
  const middle = async (i: number) => {
    const box = await boxOf(i);
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const drag = async (from: { x: number; y: number }, dx: number, dy: number) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + dx, from.y + dy, { steps: 8 });
  };
  try {
    await showAssistant(page);
    const squares = [0, 20, 40].map((x) => `<rect x="${String(x)}" y="0" width="10" height="10"/>`).join('');
    await page.getByTestId('composer-photo-input').setInputFiles({ name: 'three.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50 10">${squares}</svg>`) });
    await page.getByTestId('composer-drawing-adjust').click();
    await expect(stage).toHaveAttribute('data-parts', '3');
    // Waits until the dialog has stopped moving in.
    await part(0).hover();
    await expect
      .poll(async () => {
        const first = JSON.stringify(await boxOf(0));
        await page.waitForTimeout(200);
        return JSON.stringify(await boxOf(0)) === first;
      })
      .toBe(true);
    const start = await boxOf(0);
    // Picking a part must not resize the stage, or the drawing would jump from under the pointer.
    // The layout height: the dialog easing in scales what boundingBox sees.
    const height = () => stage.evaluate((node) => (node as unknown as { clientHeight: number }).clientHeight);
    const tall = await height();

    // Dragged: one step, taken back by one undo.
    await drag(await middle(0), 10, 60);
    await page.mouse.up();
    // About the way dragged: the picture fits itself anew once the part is dropped.
    await expect.poll(async () => (await boxOf(0)).y - (await boxOf(1)).y).toBeGreaterThan(40);
    await undo.click();
    await expect.poll(async () => (await boxOf(0)).y).toBeCloseTo(start.y, -1);
    await expect(undo).toBeDisabled();

    // Resized by its lower right corner; the upper left one stays.
    await part(0).click();
    await expect.poll(height).toBe(tall);
    const corner = await stage.locator('rect[data-corner="11"]').boundingBox();
    if (!corner) throw new Error('no corner handle');
    await drag({ x: corner.x + corner.width / 2, y: corner.y + corner.height / 2 }, 40, 40);
    await page.mouse.up();
    const grown = await boxOf(0);
    expect(grown.width / grown.height).toBeCloseTo(1, 1);
    expect(grown.width).toBeGreaterThan((await boxOf(1)).width + 20);
    await undo.click();
    await expect(undo).toBeDisabled();

    // Esc during a drag takes it back and leaves the dialog open.
    await drag(await middle(1), 0, 60);
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect(page.getByTestId('drawing-editor')).toBeVisible();
    await expect.poll(async () => Math.round((await boxOf(1)).y)).toBe(Math.round((await boxOf(0)).y));
    await expect(undo).toBeDisabled();

    // Dragged out of the stage and let go there: still one step, and the pointer is free again.
    await drag(await middle(2), 900, 0);
    await page.mouse.up();
    await page.mouse.move(5, 5);
    await undo.click();
    await expect(undo).toBeDisabled();
    await expect.poll(async () => Math.round((await boxOf(2)).y)).toBe(Math.round((await boxOf(0)).y));

    // A frame on empty ground picks what lies in it; Shift+click adds and takes away.
    const [second, third] = [await boxOf(1), await boxOf(2)];
    await drag({ x: second.x - 8, y: second.y - 30 }, third.x + third.width - second.x + 16, second.height + 60);
    await page.mouse.up();
    await expect(stage).toHaveAttribute('data-selected', '2');
    await part(0).click({ modifiers: ['Shift'] });
    await expect(stage).toHaveAttribute('data-selected', '3');
    await part(0).click({ modifiers: ['Shift'] });
    await expect(stage).toHaveAttribute('data-selected', '2');

    // The free colour for one part, then for another: the first keeps its colour.
    for (const [i, fill] of [[0, '#1d71b8'], [1, '#e02424']] as const) {
      await part(i).click();
      await page.getByTestId('editor-colour').click();
      await page.getByTestId('editor-colour-free').fill(fill);
      await page.keyboard.press('Escape');
      await expect(part(i)).toHaveAttribute('fill', fill);
    }
    await expect(part(0)).toHaveAttribute('fill', '#1d71b8');
  } finally {
    await launched.close();
  }
});
