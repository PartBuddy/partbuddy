import { expect, type Page } from '@playwright/test';

/** Opens "All tools" of the scan panel and presses one; from the settings of another tool it goes back first. */
export async function scanTool(page: Page, id: string): Promise<void> {
  await scanTools(page);
  const tool = page.getByTestId(`scan-tool-${id}`);
  if (!(await tool.count())) await page.getByTestId('scan-guide-tools').click();
  await tool.click();
}

/** Opens "All tools" of the scan panel, where "Step back" and "As scanned" are too; the settings of a tool stay open. */
export async function scanTools(page: Page): Promise<void> {
  const open = page.getByTestId('scan-guide-tool');
  if (!(await open.count())) await page.getByTestId('scan-guide-tools').click();
  await expect(open).toBeVisible();
}
