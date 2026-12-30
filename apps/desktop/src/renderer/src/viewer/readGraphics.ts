import { isSoftware, type GraphicsInfo } from './graphicsInfo';

let read: GraphicsInfo | null = null;
let canvas: HTMLCanvasElement | null = null;

/**
 * What three asks for when the start page picture makes its renderer (thumbnail.ts: antialias, alpha, a kept drawing
 * buffer, all else three's defaults). The graphics are read from a context with these, which the picture then draws in:
 * one context less, and the picture can wait for the GPU in it (gpuIdle) instead of making one while the GPU is busy,
 * which held up the renderer for 2 s under software GL (PR #748).
 */
const PICTURE_CONTEXT: WebGLContextAttributes = {
  alpha: true,
  depth: true,
  stencil: false,
  antialias: true,
  premultipliedAlpha: true,
  preserveDrawingBuffer: true,
  powerPreference: 'default',
  failIfMajorPerformanceCaveat: false,
};

/** The canvas the graphics are read from and the start page picture draws on; a canvas keeps its one context. */
export function pictureCanvas(): HTMLCanvasElement {
  return (canvas ??= document.createElement('canvas'));
}

/** That canvas's context, made with the picture's attributes on the first call; null without WebGL 2. */
export function pictureContext(): WebGL2RenderingContext | null {
  return pictureCanvas().getContext('webgl2', PICTURE_CONTEXT);
}

/**
 * Read from a context of its own: the GPU process has one adapter for every context, so this also works on
 * the start page and before the view's canvas exists. Read once; the context stays for the start page picture.
 */
export function readGraphics(): GraphicsInfo {
  if (read) return read;
  const gl = pictureContext();
  if (!gl) {
    console.warn('PartBuddy: no WebGL 2 context could be made for reading the graphics');
    return (read = { backend: 'none', adapter: null, software: false });
  }
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const adapter = debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : null;
  return (read = { backend: 'webgl2', adapter, software: isSoftware(adapter) });
}
