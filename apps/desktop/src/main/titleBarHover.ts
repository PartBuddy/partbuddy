import { screen, type BrowserWindow } from 'electron';

/** Windows' message for the pointer moving over the window's non-client area: the title bar's drag region counts as one. */
const WM_NCMOUSEMOVE = 0x00a0;
/** A pause in those messages this long means the pointer came back in from the page. */
const REENTRY_MS = 100;

/** The screen point packed into a mouse message's lParam: two signed 16-bit words, x low, y high (GET_X_LPARAM). */
export function pointFromLParam(lParam: Buffer): { x: number; y: number } {
  return { x: lParam.readInt16LE(0), y: lParam.readInt16LE(2) };
}

/**
 * Over the title bar's drag region (`app-region: drag`) Chromium hands the pointer to Windows and the page gets no
 * mouse move: a control the pointer left that way (the logo, Manuel 12.12.2026) keeps its hover and its tooltip.
 * On the first move over the drag region the page gets one at the pointer, so the hover ends where it should.
 */
export function releaseHoverOverDragRegion(window: BrowserWindow): void {
  if (process.platform !== 'win32') return;
  let last = 0;
  window.hookWindowMessage(WM_NCMOUSEMOVE, (_wParam, lParam) => {
    const now = Date.now();
    const first = now - last > REENTRY_MS;
    last = now;
    if (!first || window.isDestroyed()) return;
    const point = screen.screenToDipPoint(pointFromLParam(lParam));
    const content = window.getContentBounds();
    window.webContents.sendInputEvent({ type: 'mouseMove', x: Math.round(point.x - content.x), y: Math.round(point.y - content.y) });
  });
}
