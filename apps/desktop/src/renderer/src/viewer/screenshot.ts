import { Texture, type Camera, type OrthographicCamera, type PerspectiveCamera, type Scene } from 'three';

import { useStudio } from '../state/store';
import { AO_FRAMES } from './depthKey';
import { fittingFactor, overlapOf, tileScale, tilesOf, viewBand, type Reach, type Size, type Tile } from './shotTiles';

/** The sizes a picture of the view comes in: the view's own pixels, or twice or four times as many on each side. */
export const SHOT_FACTORS = [1, 2, 4] as const;
export type ShotFactor = (typeof SHOT_FACTORS)[number];
export interface ShotChoice {
  factor: ShotFactor;
  transparent: boolean;
}

/** Kept in the renderer's localStorage: the size and background chosen last. */
const CHOICE_KEY = 'partbuddy.screenshot';
/** Hover and selection fade out over 120 ms when a picture starts (Viewer's colorFadeMs): wait past that. */
const SETTLE_MS = 200;
/** No picture after this long: the view stopped drawing (a hidden window). */
const TIMEOUT_MS = 120_000;
/** Frames each tile is drawn before it is read: the occlusion sums AO_FRAMES of them at rest. */
const TILE_FRAMES = AO_FRAMES + 1;

export function readShotChoice(): ShotChoice {
  try {
    const stored = JSON.parse(window.localStorage.getItem(CHOICE_KEY) ?? 'null') as Partial<ShotChoice> | null;
    return { factor: SHOT_FACTORS.find((factor) => factor === stored?.factor) ?? 1, transparent: stored?.transparent === true };
  } catch {
    return { factor: 1, transparent: false };
  }
}

export function keepShotChoice(choice: ShotChoice): void {
  window.localStorage.setItem(CHOICE_KEY, JSON.stringify(choice));
}

type ViewCamera = Camera & Pick<PerspectiveCamera | OrthographicCamera, 'setViewOffset' | 'clearViewOffset' | 'view'>;
const hasOffset = (camera: Camera): camera is ViewCamera => 'setViewOffset' in camera;

interface Job {
  /** Filled at the first frame, when the camera is known: the overlap depends on it. */
  tiles: Tile[];
  overlap: number;
  view: Size;
  full: Size;
  /** The canvas at the first frame, drawn larger than the view for the picture (tileScale). */
  tile: Size;
  index: number;
  frames: number;
  camera: ViewCamera | null;
  scene: Scene | null;
  out: CanvasRenderingContext2D;
  end: (error?: Error) => void;
}

let job: Job | null = null;
/**
 * The view's canvas, its invalidate, a way to draw a frame at once, its resolution (device pixels per CSS pixel) and the
 * GPU's longest side of a buffer, while the view is on screen.
 */
let view: { canvas: HTMLCanvasElement; invalidate: () => void; advance: () => void; dpr: () => number; maxSide: number } | null = null;

/** The view registers itself; null when it goes, which ends a picture being taken. */
export function shotView(next: typeof view): void {
  view = next;
  if (!next) job?.end(new Error('the view went away'));
}

/**
 * The studio gradient as the scene's background (no composer) is drawn over the whole canvas whatever the camera: in
 * a tile it shows only the tile's band of it, so it runs over the whole picture.
 */
function bandBackground(scene: Scene, camera: ViewCamera): void {
  if (!(scene.background instanceof Texture)) return;
  const [offset, scale] = viewBand(camera.view);
  scene.background.offset.y = offset;
  scene.background.repeat.y = scale;
}

function aim(camera: ViewCamera, scene: Scene, current: Job): void {
  const tile = current.tiles[current.index];
  if (!tile) return;
  const { overlap } = current;
  camera.setViewOffset(current.full.width, current.full.height, tile.x - overlap, tile.y - overlap, tile.width + 2 * overlap, tile.height + 2 * overlap);
  bandBackground(scene, camera);
  current.frames = 0;
}

/**
 * The view calls this right after it drew a frame (as the recording's tap), while the picture is still in its canvas:
 * reads a tile once it is drawn ripe and aims the camera at the next. Returns whether another frame is needed.
 */
export function shotFrame(canvas: HTMLCanvasElement, camera: Camera, scene: Scene, reach: Reach | null): boolean {
  const current = job;
  if (!current || !hasOffset(camera)) return false;
  if (current.tiles.length === 0) {
    const { view, full } = current;
    const tile = { width: canvas.width, height: canvas.height };
    current.tile = tile;
    // A canvas as large as the picture draws it whole: no tile edge, no overlap.
    const whole = tile.width >= full.width && tile.height >= full.height;
    current.overlap = whole ? 0 : overlapOf(camera as PerspectiveCamera | OrthographicCamera, full.height, reach, view);
    current.tiles = tilesOf(full, tile, current.overlap);
  }
  // The first frame, or a new camera (projection switched): aim, and count from the next frame.
  if (current.camera !== camera) {
    current.camera?.clearViewOffset();
    current.camera = camera;
    current.scene = scene;
    aim(camera, scene, current);
    return true;
  }
  current.frames += 1;
  if (current.frames < TILE_FRAMES) return true;
  const tile = current.tiles[current.index];
  // Only the inner part, scaled to the tile: the view may have lowered its resolution meanwhile (AdaptiveDpr).
  const scale = canvas.width / current.tile.width;
  const inset = current.overlap * scale;
  if (tile) current.out.drawImage(canvas, inset, inset, tile.width * scale, tile.height * scale, tile.x, tile.y, tile.width, tile.height);
  current.index += 1;
  if (current.index < current.tiles.length) {
    aim(camera, scene, current);
    return true;
  }
  current.end();
  return true;
}

/** The next task, without the 4 ms a chain of timeouts waits. */
const nextTask = () =>
  new Promise<void>((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });

const delay = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/**
 * Takes a picture of the view as it is (camera, display mode, section, colours, occlusion) without what lies over it:
 * the tools, the view cube and the labels are HTML beside the canvas; hover, selection and the axis triad are left out
 * while it is taken; transparent also leaves out the grid and the background. Returns the PNG's bytes.
 */
export async function takeShot(choice: ShotChoice): Promise<Uint8Array> {
  const target = view;
  if (!target) throw new Error('the view is not on screen');
  if (job) throw new Error('a picture is already being taken');
  const { canvas, invalidate, advance, dpr, maxSide } = target;
  const factor = fittingFactor(canvas.width, canvas.height, choice.factor);
  // The view's size now: the canvas grows for the picture's tiles.
  const own = { width: canvas.width, height: canvas.height };
  const scale = tileScale(own, factor, maxSide);
  const out = document.createElement('canvas');
  out.width = canvas.width * factor;
  out.height = canvas.height * factor;
  const context = out.getContext('2d');
  if (!context) throw new Error('no 2D canvas for the picture');
  useStudio.getState().setCapture({ factor, transparent: choice.transparent, dpr: dpr() * scale, scale });
  const started = performance.now();
  let drawn = '';
  let timer = 0;
  try {
    await delay(SETTLE_MS);
    // And one display frame: the fade runs on animation frames, and the larger canvas's buffers held the thread so long
    // that none came in the wait; the drawing below leaves none either (hover tint in the first tiles, UHD 770). A hidden
    // window has no frames.
    await Promise.race([new Promise((resolve) => requestAnimationFrame(resolve)), delay(1000)]);
    const done = new Promise<void>((resolve, reject) => {
      job = {
        tiles: [],
        overlap: 0,
        view: own,
        full: { width: out.width, height: out.height },
        tile: { width: 0, height: 0 },
        index: 0,
        frames: 0,
        camera: null,
        scene: null,
        out: context,
        end: (error) => {
          const { camera, scene, tiles, overlap, tile } = job ?? {};
          drawn = `${tiles?.length ?? 0} tiles of ${tile?.width ?? 0} × ${tile?.height ?? 0}, overlap ${overlap ?? 0} px`;
          camera?.clearViewOffset();
          if (camera && scene) bandBackground(scene, camera);
          job = null;
          if (error) reject(error);
          else resolve();
        },
      };
      timer = window.setTimeout(() => job?.end(new Error('the view stopped drawing')), TIMEOUT_MS);
    });
    // As fast as the GPU draws, not at the display's rate: a 4× picture with overlapping tiles takes over a thousand frames.
    const drive = async () => {
      while (job) {
        advance();
        await nextTask();
      }
    };
    await Promise.all([done, drive()]);
  } finally {
    window.clearTimeout(timer);
    useStudio.getState().setCapture(null);
    invalidate();
  }
  const blob = await new Promise<Blob | null>((resolve) => {
    out.toBlob(resolve, 'image/png');
  });
  if (!blob) throw new Error('the picture could not be packed as PNG');
  // The GPU's work shows up only here: reading the tiles back waits for it.
  console.info(`PartBuddy: picture ${factor}× in ${drawn}, ${Math.round(performance.now() - started)} ms`);
  return new Uint8Array(await blob.arrayBuffer());
}
