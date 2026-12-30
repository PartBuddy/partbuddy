import { useFrame, useThree, type RootState } from '@react-three/fiber';
import { useEffect } from 'react';

/** What the measurement spec reads from the page (`window.__vp`). */
export interface ProbeState {
  ready: boolean;
  /** Navigation start to the first finished frame with the model, GPU included (ms). */
  firstFrameMs: number;
  renderer: string;
  vendor: string;
  moving: boolean;
  /** How often the view came back to rest (motion mode ended). */
  rests: number;
  shadowDone: boolean;
  dpr: number;
  minDpr: number;
  /** Draw calls and triangles of the last frame, every pass included. */
  calls: number;
  triangles: number;
  /** Timestamps of finished frames while recording. */
  frames: number[];
  recording: boolean;
  /** Renders n frames, each waited for on the GPU with a 1-pixel readPixels; returns ms per frame. */
  timeRenders: (n: number) => number[];
  heapMb: () => number;
  error: string;
}

export const probe: ProbeState = {
  ready: false,
  firstFrameMs: 0,
  renderer: '',
  vendor: '',
  moving: false,
  rests: 0,
  shadowDone: true,
  dpr: 1,
  minDpr: Number.POSITIVE_INFINITY,
  calls: 0,
  triangles: 0,
  frames: [],
  recording: false,
  timeRenders: () => [],
  heapMb: () => {
    const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    return memory ? memory.usedJSHeapSize / 2 ** 20 : 0;
  },
  error: '',
};

declare global {
  interface Window {
    __vp?: ProbeState;
  }
}
window.__vp = probe;

const pixel = new Uint8Array(4);

type Renderer = RootState['gl'];

/** Module functions, not hook bodies: the React compiler keeps hook values immutable. */
function sync(gl: Renderer): void {
  gl.setRenderTarget(null);
  const context = gl.getContext();
  context.readPixels(0, 0, 1, 1, context.RGBA, context.UNSIGNED_BYTE, pixel);
}

function attach(gl: Renderer, advance: RootState['advance']): void {
  const context = gl.getContext();
  const info = context.getExtension('WEBGL_debug_renderer_info');
  probe.renderer = String(context.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER));
  probe.vendor = String(context.getParameter(info ? info.UNMASKED_VENDOR_WEBGL : context.VENDOR));
  // Several passes draw per frame (composer); count them all, reset once per frame.
  gl.info.autoReset = false;
  probe.timeRenders = (n) => {
    const times: number[] = [];
    sync(gl);
    for (let i = 0; i < n; i += 1) {
      const start = performance.now();
      advance(start);
      sync(gl);
      times.push(performance.now() - start);
    }
    return times;
  };
}

function beforeFrame(gl: Renderer): void {
  gl.info.reset();
}

function afterFrame(gl: Renderer): void {
  const now = performance.now();
  probe.calls = gl.info.render.calls;
  probe.triangles = gl.info.render.triangles;
  if (probe.recording) probe.frames.push(now);
  if (!probe.ready) {
    sync(gl);
    probe.firstFrameMs = performance.now();
    probe.ready = true;
  }
}

export function Probe() {
  const gl = useThree((s) => s.gl);
  const advance = useThree((s) => s.advance);
  useEffect(() => {
    attach(gl, advance);
  }, [gl, advance]);
  useFrame(() => {
    beforeFrame(gl);
  }, -100);
  useFrame(() => {
    afterFrame(gl);
  }, 2);
  return null;
}
