import { expect, type Page } from '@playwright/test';

/** Opens "All tools" of the scan panel and presses one; from the settings of another tool it goes back first. */
export async function scanTool(page: Page, id: string): Promise<void> {
  await scanTools(page);
  const back = page.getByTestId('scan-tools-back');
  if (await back.count()) await back.click();
  await page.getByTestId(`scan-tool-${id}`).click();
}

/** Opens "All tools" of the scan panel, where "Step back" and "As scanned" are too. */
export async function scanTools(page: Page): Promise<void> {
  const tools = page.getByTestId('scan-guide-tools');
  if ((await tools.getAttribute('aria-expanded')) !== 'true') await tools.click();
  await expect(tools).toHaveAttribute('aria-expanded', 'true');
}
