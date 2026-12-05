import { isSoftware, type GraphicsInfo } from './graphicsInfo';

let read: GraphicsInfo | null = null;

/**
 * Read from a context of its own: the GPU process has one adapter for every context, so this also works on
 * the start page and before the view's canvas exists. Read once; the context is given back at once.
 */
export function readGraphics(): GraphicsInfo {
  if (read) return read;
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return (read = { backend: 'none', adapter: null, software: false });
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const adapter = debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : null;
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return (read = { backend: 'webgl2', adapter, software: isSoftware(adapter) });
}
