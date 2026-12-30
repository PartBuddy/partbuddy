import { AmbientLight, BackSide, BufferGeometry, Color, DirectionalLight, FrontSide, Mesh, MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera, Scene, Vector3 } from 'three';

import type { ScanSide } from '../../../shared/scan';
import { drawPicture } from '../viewer/thumbnail';

/**
 * Pictures of a scan for the assistant: straight on, with a grid in the scan's own millimetres, so it reads places from
 * them instead of cutting the scan again and again. All lie in one sheet, or one side fills it.
 */

type Axis = 0 | 1 | 2;
/** Which way a side is looked at: the axes that lead right and up in its picture, `-1` where they count down. */
export const SIDES: Record<ScanSide, { right: [Axis, 1 | -1]; up: [Axis, 1 | -1] }> = {
  front: { right: [0, 1], up: [2, 1] },
  right: { right: [1, 1], up: [2, 1] },
  back: { right: [0, -1], up: [2, 1] },
  left: { right: [1, -1], up: [2, 1] },
  top: { right: [0, 1], up: [1, 1] },
  bottom: { right: [0, 1], up: [1, -1] },
};
const NAMES = ['X', 'Y', 'Z'] as const;
/** The corners shown beside the six sides, by where the camera stands. */
const CORNERS = { 'corner front right above': [0.6, -0.7, 0.5], 'corner back left below': [-0.6, 0.7, -0.5] } as const;
/** Pixels of one picture in the sheet, and of a side alone. */
const TILE = 384;
const LARGE = 1024;
/** Room round the part, as a share of the picture. */
const MARGIN = 0.09;
const look = { scan: 0xb9bfc8, inside: 0xc2410c, paper: 0xffffff, ink: 0x1e3a8a, gridOpacity: 0.28, ambient: 1, key: 2.4 };

/** The distance of the grid's lines: 1, 2 or 5 times a power of ten, some eight across. */
export function gridStep(across: number): number {
  const rough = across / 8;
  const power = 10 ** Math.floor(Math.log10(rough));
  return power * ([1, 2, 5].find((step) => step * power >= rough) ?? 10);
}

const style = (color: number) => new Color(color).getStyle();
const axisVector = ([axis, sign]: [Axis, 1 | -1]) => new Vector3().setComponent(axis, sign);

/** The scan as a JPEG: the sides and two corners, or one side large. */
export async function scanPicture(geometry: BufferGeometry, side: ScanSide | undefined): Promise<Uint8Array> {
  const box = geometry.boundingBox;
  if (!box) throw new Error('The scan is still being read; try again in a moment.');
  // Own geometry, shared numbers: what the picture put on the graphics card goes again without the view's.
  const own = new BufferGeometry().setIndex(geometry.index);
  for (const name of ['position', 'normal', 'color']) if (geometry.hasAttribute(name)) own.setAttribute(name, geometry.getAttribute(name));
  own.boundingBox = box;
  own.boundingSphere = geometry.boundingSphere;
  const coloured = own.hasAttribute('color');
  const materials = [new MeshStandardMaterial({ vertexColors: coloured, color: coloured ? 0xffffff : look.scan, roughness: 0.9, metalness: 0, side: FrontSide }), new MeshBasicMaterial({ color: look.inside, side: BackSide })];
  const light = new DirectionalLight(0xffffff, look.key);
  const scene = new Scene().add(...materials.map((material) => new Mesh(own, material)), new AmbientLight(0xffffff, look.ambient), light, light.target);
  const middle = box.getCenter(new Vector3());
  const size = box.getSize(new Vector3());
  const reach = Math.max(size.length() / 2, 1e-3);

  const pixels = side ? LARGE : TILE;
  const tiles = side ? [side] : ([...(Object.keys(SIDES) as ScanSide[]), ...(Object.keys(CORNERS) as (keyof typeof CORNERS)[])] as const);
  const columns = side ? 1 : 4;
  const sheet = document.createElement('canvas');
  sheet.width = pixels * columns;
  sheet.height = pixels * Math.ceil(tiles.length / columns);
  const paper = sheet.getContext('2d');
  if (!paper) throw new Error('no canvas for the picture');
  paper.fillStyle = style(look.paper);
  paper.fillRect(0, 0, sheet.width, sheet.height);

  const draw = (render: (scene: Scene, camera: OrthographicCamera) => HTMLCanvasElement) => {
    tiles.forEach((tile, i) => {
      const [x, y] = [(i % columns) * pixels, Math.floor(i / columns) * pixels];
      const flat = tile in SIDES ? SIDES[tile as ScanSide] : null;
      const up = flat ? axisVector(flat.up) : new Vector3(0, 0, 1);
      const from = flat ? axisVector(flat.right).cross(up) : new Vector3(...CORNERS[tile as keyof typeof CORNERS]).normalize();
      const across = flat ? Math.max(size.getComponent(flat.right[0]), size.getComponent(flat.up[0]), 1e-3) : reach * 2;
      const half = (across / 2) * (1 + 2 * MARGIN);
      const camera = new OrthographicCamera(-half, half, half, -half, reach * 0.5, reach * 4);
      camera.up.copy(up);
      camera.position.copy(middle).addScaledVector(from, reach * 2);
      camera.lookAt(middle);
      // From over the shoulder, so edges across the view show too.
      light.position.copy(camera.position).addScaledVector(up, reach * 1.2).addScaledVector(from.clone().cross(up), reach * 1.2);
      light.target.position.copy(middle);
      paper.drawImage(render(scene, camera), x, y);
      paper.font = `${String(Math.round(pixels / 28))}px sans-serif`;
      if (flat) grid(paper, { x, y, pixels, half }, flat, middle);
      paper.fillStyle = style(look.ink);
      paper.textAlign = 'left';
      paper.textBaseline = 'top';
      paper.fillText(tile, x + 6, y + 6);
      paper.strokeStyle = style(look.ink);
      paper.strokeRect(x + 0.5, y + 0.5, pixels - 1, pixels - 1);
    });
  };
  try {
    drawPicture({ width: pixels, height: pixels }, draw);
  } finally {
    own.dispose();
    for (const material of materials) material.dispose();
  }
  const blob = await new Promise<Blob | null>((done) => {
    sheet.toBlob(done, 'image/jpeg', 0.88);
  });
  if (!blob) throw new Error('the picture could not be written');
  return new Uint8Array(await blob.arrayBuffer());
}

function grid(paper: CanvasRenderingContext2D, { x, y, pixels, half }: { x: number; y: number; pixels: number; half: number }, { right, up }: (typeof SIDES)[ScanSide], middle: Vector3): void {
  const step = gridStep(half * 2);
  const digits = Math.max(0, -Math.floor(Math.log10(step)));
  paper.strokeStyle = style(look.ink);
  paper.fillStyle = style(look.ink);
  paper.lineWidth = 1;
  for (const [[axis, sign], level] of [[right, true], [up, false]] as const) {
    const centre = middle.getComponent(axis);
    for (let n = Math.ceil((centre - half) / step); n * step <= centre + half; n += 1) {
      const off = (((n * step - centre) * sign) / half / 2) * pixels;
      const at = Math.round(level ? x + pixels / 2 + off : y + pixels / 2 - off) + 0.5;
      paper.beginPath();
      if (level) {
        paper.moveTo(at, y);
        paper.lineTo(at, y + pixels);
      } else {
        paper.moveTo(x, at);
        paper.lineTo(x + pixels, at);
      }
      paper.globalAlpha = look.gridOpacity;
      paper.stroke();
      paper.globalAlpha = 1;
      const label = `${NAMES[axis]} ${(n * step).toFixed(digits)}`;
      paper.textAlign = level ? 'center' : 'right';
      paper.textBaseline = level ? 'bottom' : 'middle';
      // The corners stay free for the name and the other axis.
      if (Math.abs(off) < pixels * 0.42) paper.fillText(label, level ? at : x + pixels - 4, level ? y + pixels - 3 : at);
    }
  }
}
