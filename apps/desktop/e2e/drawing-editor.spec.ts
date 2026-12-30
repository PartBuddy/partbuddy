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
    await stage.locator('path[data-shape="0"]').click({ force: true, position: { x: 3, y: 3 } });
    await shot('6-simple');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('drawing-editor')).toHaveCount(0);
  } finally {
    await launched.close();
  }
});
