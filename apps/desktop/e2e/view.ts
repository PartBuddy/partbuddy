import type { Page } from '@playwright/test';

type Vec2 = [number, number];
type Vec3 = [number, number, number];

interface CameraWindow {
  document: {
    querySelector(selector: string): {
      __r3f?: () => { controls: { getPosition(out: unknown): { toArray(): Vec3 }; getTarget(out: unknown): { toArray(): Vec3 } } | null; camera: { position: { clone(): unknown } } };
    } | null;
  };
}

/** Opens a tool of the picked face in the project panel, from the list or from another tool's form. */
export async function openFaceTool(page: Page, testId: string, timeout = 30_000): Promise<void> {
  const back = page.getByTestId('face-tools-back');
  if ((await back.count()) > 0) await back.click({ timeout });
  await page.getByTestId(testId).click({ timeout });
}

/** Waits until the camera stands still, e.g. after it framed a part that just arrived (at most `timeoutMs`). */
export async function cameraSettled(page: Page, timeoutMs = 5000): Promise<void> {
  const end = Date.now() + timeoutMs;
  let last = JSON.stringify(await cameraOf(page));
  while (Date.now() < end) {
    await page.waitForTimeout(250);
    const now = JSON.stringify(await cameraOf(page));
    if (now === last && now !== 'null') return;
    last = now;
  }
}

/** Where the 3D view's camera stands and looks at, read from the canvas (Viewer exposes its R3F state). */
export async function cameraOf(page: Page): Promise<{ position: Vec3; target: Vec3 } | null> {
  return page.evaluate(() => {
    const browser = globalThis as unknown as CameraWindow;
    const state = browser.document.querySelector('[data-testid="viewport"] canvas')?.__r3f?.();
    if (!state?.controls) return null;
    const scratch = state.camera.position.clone();
    const position = state.controls.getPosition(scratch).toArray();
    const target = state.controls.getTarget(scratch).toArray();
    return { position, target };
  });
}

/** The drawn points (to 0.01 mm) of the previews or the real bodies that lie strictly inside the body's own box, such as a logo's floor. */
export async function innerPoints(page: Page, previews: boolean): Promise<string[]> {
  return page.evaluate((wanted) => {
    interface Drawn { userData: { body?: number }; material?: { visible: boolean }; geometry?: { getAttribute(name: string): { array: ArrayLike<number> } } }
    const browser = globalThis as unknown as { document: { querySelector(selector: string): { __r3f?: () => { scene: { traverse(visit: (object: Drawn) => void): void } } } | null } };
    const points = new Set<string>();
    browser.document.querySelector('[data-testid="viewport"] canvas')?.__r3f?.().scene.traverse(({ userData, material, geometry }) => {
      if (userData.body === undefined || !material?.visible || userData.body < 0 !== wanted || !geometry) return;
      const { array } = geometry.getAttribute('position');
      const all = Array.from({ length: array.length / 3 }, (_, i) => [0, 1, 2].map((k) => array[i * 3 + k] ?? 0));
      const [low, high] = [Math.min, Math.max].map((end) => [0, 1, 2].map((k) => all.reduce((best, at) => end(best, at[k] ?? 0), all[0]?.[k] ?? 0)));
      for (const at of all) if (at.every((value, k) => value > (low?.[k] ?? 0) + 0.01 && value < (high?.[k] ?? 0) - 0.01)) points.add(at.map((value) => (Math.round(value * 100) / 100 + 0).toFixed(2)).join());
    });
    return [...points];
  }, previews);
}

/** What the 3D view draws of the bodies: the real ones, and the previews standing in their place. */
export async function drawnBodies(page: Page): Promise<{ real: number; previews: number }> {
  return page.evaluate(() => {
    interface Drawn { userData: { body?: number }; material?: { visible: boolean } }
    const browser = globalThis as unknown as { document: { querySelector(selector: string): { __r3f?: () => { scene: { traverse(visit: (object: Drawn) => void): void } } } | null } };
    const count = { real: 0, previews: 0 };
    browser.document.querySelector('[data-testid="viewport"] canvas')?.__r3f?.().scene.traverse(({ userData, material }) => {
      if (userData.body === undefined || !material?.visible) return;
      count[userData.body < 0 ? 'previews' : 'real'] += 1;
    });
    return count;
  });
}

/** Where a place of the model stands on the page, to click it. */
export async function spotOf(page: Page, place: Vec3): Promise<Vec2> {
  const spot = await page.evaluate((at) => {
    interface Point { set(x: number, y: number, z: number): Point; project(camera: unknown): Point; x: number; y: number }
    const browser = globalThis as unknown as { document: { querySelector(selector: string): { __r3f?: () => { camera: { position: { clone(): Point } } }; getBoundingClientRect(): { x: number; y: number; width: number; height: number } } | null } };
    const canvas = browser.document.querySelector('[data-testid="viewport"] canvas');
    const camera = canvas?.__r3f?.().camera;
    if (!canvas || !camera) return null;
    const rect = canvas.getBoundingClientRect();
    const { x, y } = camera.position.clone().set(...at).project(camera);
    return [rect.x + ((x + 1) / 2) * rect.width, rect.y + ((1 - y) / 2) * rect.height] as [number, number];
  }, place);
  if (!spot) throw new Error('no camera');
  return spot;
}

/** What {@link watchWebGl} counted since it started. */
export interface WebGlCounts {
  /** Shader programs linked, by any WebGL context of the window. */
  linked: number;
  /** Start page pictures drawn: PNGs read from a canvas outside the page (thumbnail.ts). */
  pictures: number;
  /** WebGL contexts lost (the GPU watchdog), which make every program be linked again. */
  lost: number;
}

interface WebGlWindow {
  webGlCounts?: WebGlCounts;
  addEventListener(type: string, listener: (event: { target: unknown }) => void, capture: boolean): void;
  WebGL2RenderingContext: { prototype: { linkProgram: (this: unknown, program: unknown) => void } };
  HTMLCanvasElement: {
    prototype: {
      toDataURL: (this: WebGlCanvas, type?: string, quality?: unknown) => string;
    };
  };
}

interface WebGlCanvas {
  isConnected: boolean;
  getContext(kind: 'webgl2'): { isContextLost(): boolean } | null;
}

/**
 * Counts from now on what the window's WebGL does: programs linked, start page pictures drawn and contexts lost.
 * In software WebGL (CI) linking one program took a quarter of a second of the renderer, so a revision that
 * compiled them again held up every click (13 November 2026). The picture's canvas is outside the page, so
 * its context loss is read when it is drawn.
 */
export async function watchWebGl(page: Page): Promise<() => Promise<WebGlCounts>> {
  await page.evaluate(() => {
    const browser = globalThis as unknown as WebGlWindow;
    if (browser.webGlCounts) return;
    const counts: WebGlCounts = { linked: 0, pictures: 0, lost: 0 };
    browser.webGlCounts = counts;
    const link = browser.WebGL2RenderingContext.prototype.linkProgram;
    browser.WebGL2RenderingContext.prototype.linkProgram = function (this: unknown, program: unknown) {
      counts.linked += 1;
      link.call(this, program);
    };
    const read = browser.HTMLCanvasElement.prototype.toDataURL;
    browser.HTMLCanvasElement.prototype.toDataURL = function (this: WebGlCanvas, type?: string, quality?: unknown) {
      // The step previews read WebP and the sketch pad draws in 2D; only the picture reads a PNG of a WebGL canvas.
      const gl = type === 'image/png' && !this.isConnected ? this.getContext('webgl2') : null;
      if (gl) {
        counts.pictures += 1;
        if (gl.isContextLost()) counts.lost += 1;
      }
      return read.call(this, type, quality);
    };
    browser.addEventListener('webglcontextlost', () => (counts.lost += 1), true);
  });
  return () => page.evaluate(() => ({ ...(globalThis as unknown as WebGlWindow).webGlCounts ?? { linked: 0, pictures: 0, lost: 0 } }));
}
