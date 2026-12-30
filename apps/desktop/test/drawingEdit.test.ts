/* eslint-disable no-restricted-syntax -- the drawing's own colours are the data under test */
import { describe, expect, it } from 'vitest';

import { drawingDetail } from '../src/shared/drawingDetail';
import { backing, fillHoles, inPieces, makePrintable, mirror, removeShapes, scaleShapes, simplify, thicken, turn, welded } from '../src/shared/drawingEdit';
import { drawingSize, drawingSvg, parseDrawing } from '../src/shared/svgDrawing';

const drawing = (body: string) => {
  const read = parseDrawing(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">${body}</svg>`);
  if (!read.ok) throw new Error(read.detail);
  return inPieces(read.drawing);
};
const ring = '<path fill="#000000" fill-rule="evenodd" d="M0 0h20v20h-20z M5 5h10v10h-10z"/>';
const dot = '<rect x="30" y="0" width="10" height="10" fill="#ff0000"/>';

describe('editing a drawing', () => {
  it('crops to what is left and keeps the other parts exact', () => {
    const both = drawing(ring + dot);
    const left = removeShapes(both, new Set([1]));
    expect(drawingSize(left)).toEqual({ width: 20, height: 20 });
    expect(left.shapes[0]).toBe(both.shapes[0]);
    expect(fillHoles(both, new Set([0])).shapes[0]?.loops).toHaveLength(1);
  });

  it('mirrors, turns and resizes', () => {
    const both = drawing(ring + dot);
    expect(mirror(both, 'x').shapes[1]?.loops[0]?.start[0]).toBe(10);
    expect(drawingSize(turn(both))).toEqual({ width: 20, height: 40 });
    expect(drawingSize(scaleShapes(removeShapes(both, new Set([1])), new Set([0]), 0.5, [0, 0])).width).toBe(10);
  });

  it('simplifies a jagged outline to fewer points', () => {
    const points = Array.from({ length: 200 }, (_, k) => {
      const [a, r] = [(k / 200) * 2 * Math.PI, 15 + (k % 2) * 0.05];
      return `${String(20 + r * Math.cos(a))} ${String(20 + r * Math.sin(a))}`;
    });
    const fewer = simplify(drawing(`<path d="M${points.join('L')}Z"/>`), 0.3, 1);
    expect(fewer.shapes[0]?.loops[0]?.segments.length).toBeLessThan(40);
    expect(drawingSize(fewer).width).toBeCloseTo(30, 0);
  });

  it('keeps a round part round and a square one square', () => {
    const both = simplify(drawing('<circle cx="10" cy="10" r="2"/><rect x="20" y="0" width="10" height="10"/>'), 0.6, 1);
    expect(both.shapes[0]?.loops[0]?.segments.every((segment) => 'c1' in segment)).toBe(true);
    expect(both.shapes[1]?.loops[0]?.segments.some((segment) => 'c1' in segment)).toBe(false);
  });

  it('thickens lines and lays a backing underneath', () => {
    const bar = drawing('<rect width="20" height="0.4"/>');
    expect(drawingSize(thicken(bar, 0.6, 1)).height).toBeCloseTo(1, 1);
    const backed = backing(drawing(ring), 2, '#ff0000', 1);
    expect(backed.shapes.map((shape) => shape.fill)).toEqual(['#ff0000', '#000000']);
    expect(backed.shapes[0]?.loops).toHaveLength(1);
    expect(drawingSize(backed).width).toBeCloseTo(24, 1);
  });

  it('makes thin strokes, tight gaps and specks printable and leaves the rest alone', () => {
    const before = drawing(`${ring}<rect x="0" y="25" width="20" height="0.3"/><rect x="25" y="0" width="5" height="20"/><rect x="30.15" y="0" width="5" height="20"/><rect x="38" y="38" width="0.3" height="0.3"/>`);
    expect(drawingDetail(before, drawingSize(before).width, 0.4)).not.toBeNull();
    const made = makePrintable(before, 1, 0.4);
    expect(made).toMatchObject({ specks: 1, fixed: 2 });
    expect(drawingDetail(made.drawing, drawingSize(made.drawing).width, 0.4)).toBeNull();
    expect(made.drawing.shapes[0]).toBe(before.shapes[0]);
  });

  it('rounds off pointed ends instead of putting knobs on them', () => {
    const star = drawing('<polygon points="15,1 18,11 29,12 20,18 24,29 15,22 6,29 10,18 1,12 12,11"/>');
    const made = makePrintable(star, 1, 0.4);
    expect(made.fixed).toBe(drawingDetail(star, drawingSize(star).width, 0.4)?.places);
    expect(drawingDetail(made.drawing, drawingSize(made.drawing).width, 0.4)).toBeNull();
    // Nothing sticks out further than before.
    expect(drawingSize(made.drawing).width).toBeLessThanOrEqual(28);
    expect(drawingSize(made.drawing).height).toBeLessThanOrEqual(28);
  });

  it('joins parts of one colour that an edit laid over each other', () => {
    const two = drawing('<rect width="10" height="10"/><rect x="20" width="10" height="10"/>');
    expect(welded(two, two, 1).shapes).toHaveLength(2);
    expect(welded(thicken(two, 12, 1), two, 1).shapes).toHaveLength(1);
  });

  it('keeps a light backing when the result is read again', () => {
    const backed = backing(drawing('<rect width="30" height="20"/>'), 0.5, '#ffffff', 1);
    const read = parseDrawing(drawingSvg({ ...backed, keepFrame: true }, drawingSize(backed).width));
    if (!read.ok) throw new Error(read.detail);
    // Form and chat write it again from what they read: the mark must go along.
    const again = parseDrawing(drawingSvg(read.drawing, drawingSize(read.drawing).width));
    expect(again.ok && again.drawing.shapes).toHaveLength(2);
  });
});
