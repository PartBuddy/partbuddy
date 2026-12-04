import type { Page } from '@playwright/test';

/**
 * Makes the interface crash as a render error does: the first function component with a state hook throws on its next
 * render, and a state update makes React render it (UI 2027 audit and A0c).
 */
export async function forceRenderError(page: Page): Promise<void> {
  await page.evaluate(() => {
    interface Fiber { tag: number; type: unknown; alternate: Fiber | null; child: Fiber | null; sibling: Fiber | null; memoizedState: unknown }
    interface Hook { queue?: { dispatch?: (action: () => object) => void } | null; next: Hook | null }
    // This file compiles for Node; the page's document is typed here.
    const doc = (globalThis as unknown as { document: { getElementById(id: string): unknown } }).document;
    const root = doc.getElementById('root') as Record<string, Fiber> | null;
    const key = root ? Object.keys(root).find((name) => name.startsWith('__reactContainer$')) : undefined;
    const queue: (Fiber | null)[] = [key && root ? (root[key] ?? null) : null];
    while (queue.length > 0) {
      const fiber = queue.shift();
      if (!fiber) continue;
      queue.push(fiber.child, fiber.sibling);
      if (fiber.tag !== 0) continue;
      let hook = fiber.memoizedState as Hook | null;
      while (hook && !hook.queue?.dispatch) hook = hook.next;
      const dispatch = hook?.queue?.dispatch;
      if (!dispatch) continue;
      const broken = () => {
        throw new Error('test: forced render error');
      };
      fiber.type = broken;
      if (fiber.alternate) fiber.alternate.type = broken;
      dispatch(() => ({}));
      return;
    }
    throw new Error('no React component with state found');
  });
}
