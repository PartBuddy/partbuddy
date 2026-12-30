/**
 * The edits of the SVG editor ("Adjust"), as pure functions on a `Drawing`. The editor works on a drawing in pieces
 * ({@link inPieces}): every shape is one part the user can click. Lengths are in the drawing's units; `scale` is mm per
 * unit. Only shapes an edit really changes lose their curves, with points {@link TOLERANCE_MM} apart from the outline.
 */

import { areaD, differenceD, EndType, FillRule, inflatePathsD, intersectD, JoinType, simplifyPathsD, unionD, type PathD, type PathsD } from 'clipper2-ts';

import { detailNeeds, drawingDetail, type DetailBuild } from './drawingDetail';
import { drawingColours, drawingPieces, drawingSize, flatten, shapesOverlap, withFills, type Drawing, type Loop, type Pt, type Shape } from './svgDrawing';

/** Well under what a printer shows, coarse enough to keep SolidCraft's sketch light. */
const TOLERANCE_MM = 0.03;

export type Ids = ReadonlySet<number>;
export type Box = Drawing['bounds'];

/** The box follows what is drawn: deleting or moving a part crops by itself. */
const cropped = (drawing: Drawing, shapes: Shape[]): Drawing => withFills({ ...drawing, shapes }, drawingColours({ ...drawing, shapes }));

/** One shape per part that hangs together, painting order kept. */
export const inPieces = (drawing: Drawing): Drawing => ({ ...drawing, shapes: drawingPieces(drawing) });

export function boxOf(shapes: readonly Shape[]): Box | null {
  const points = shapes.flatMap((shape) => shape.loops.flatMap((loop) => flatten(loop, 1e-3 * spread(loop))));
  if (points.length === 0) return null;
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

/** A rough size of a loop, for a tolerance that fits it. */
const spread = (loop: Loop) => Math.max(1e-9, ...loop.segments.map((s) => Math.hypot(s.to[0] - loop.start[0], s.to[1] - loop.start[1])));

const mapLoop = (loop: Loop, at: (p: Pt) => Pt): Loop => ({
  start: at(loop.start),
  segments: loop.segments.map((s) => ('c1' in s ? { c1: at(s.c1), c2: at(s.c2), to: at(s.to) } : { to: at(s.to) })),
});

const mapShapes = (drawing: Drawing, ids: Ids | null, at: (p: Pt) => Pt): Drawing =>
  cropped(drawing, drawing.shapes.map((shape, i) => (ids && !ids.has(i) ? shape : { ...shape, loops: shape.loops.map((loop) => mapLoop(loop, at)) })));

export const removeShapes = (drawing: Drawing, ids: Ids): Drawing => cropped(drawing, drawing.shapes.filter((_, i) => !ids.has(i)));

export const recolour = (drawing: Drawing, ids: Ids, fill: string): Drawing => ({ ...drawing, shapes: drawing.shapes.map((shape, i) => (ids.has(i) ? { ...shape, fill } : shape)) });

/** A piece's first loop is its outline, the rest are its holes. */
export const fillHoles = (drawing: Drawing, ids: Ids): Drawing => ({ ...drawing, shapes: drawing.shapes.map((shape, i) => (ids.has(i) && shape.loops.length > 1 ? { ...shape, loops: shape.loops.slice(0, 1) } : shape)) });

export const moveShapes = (drawing: Drawing, ids: Ids, dx: number, dy: number): Drawing => mapShapes(drawing, ids, ([x, y]) => [x + dx, y + dy]);

export const scaleShapes = (drawing: Drawing, ids: Ids, factor: number, [ax, ay]: Pt): Drawing => mapShapes(drawing, ids, ([x, y]) => [ax + (x - ax) * factor, ay + (y - ay) * factor]);

export function mirror(drawing: Drawing, across: 'x' | 'y'): Drawing {
  const { minX, maxX, minY, maxY } = drawing.bounds;
  return mapShapes(drawing, null, ([x, y]) => (across === 'x' ? [minX + maxX - x, y] : [x, minY + maxY - y]));
}

/** A quarter turn clockwise (y points down) about the middle. */
export function turn(drawing: Drawing): Drawing {
  const { minX, maxX, minY, maxY } = drawing.bounds;
  const [cx, cy] = [(minX + maxX) / 2, (minY + maxY) / 2];
  return mapShapes(drawing, null, ([x, y]) => [cx - (y - cy), cy + (x - cx)]);
}

// ---------------------------------------------------------------------------------------------
// Polygon operations.

interface Grid {
  /** Decimals Clipper keeps: a millionth of the drawing. */
  precision: number;
  /** {@link TOLERANCE_MM} in units. */
  tolerance: number;
}

function gridOf(drawing: Drawing, scale: number): Grid {
  const size = drawingSize(drawing);
  return { precision: Math.max(0, Math.min(8, Math.ceil(6 - Math.log10(size.width + size.height || 1)))), tolerance: TOLERANCE_MM / scale };
}

/** A shape as clean polygons: outlines one way round, holes the other. */
const paths = (shape: Shape, { precision, tolerance }: Grid): PathsD =>
  unionD(shape.loops.map((loop) => flatten(loop, tolerance / 2).map(([x, y]) => ({ x, y }))), [], FillRule.EvenOdd, precision);

const union = (a: PathsD, b: PathsD, { precision }: Grid): PathsD => unionD(a, b, FillRule.NonZero, precision);

const inflate = (polygons: PathsD, delta: number, { precision, tolerance }: Grid): PathsD =>
  inflatePathsD(polygons, delta, JoinType.Round, EndType.Polygon, 2, precision, tolerance / 2);

const loopOf = (path: PathD): Loop => {
  const points = path.map((p): Pt => [p.x, p.y]);
  const first = points[0] as Pt;
  return { start: first, segments: [...points.slice(1), first].map((to) => ({ to })) };
};

/** Polygons back as pieces of one colour. */
function shapesOf(drawing: Drawing, fill: string, polygons: PathsD, { tolerance }: Grid): Shape[] {
  const loops = simplifyPathsD(polygons, tolerance, true)
    .filter((path) => path.length > 2 && Math.abs(areaD(path)) > tolerance * tolerance)
    .map(loopOf);
  return loops.length > 0 ? drawingPieces({ ...drawing, shapes: [{ fill, loops }] }) : [];
}

/** Every outline grows by half of `mm`, so a line gets `mm` wider. */
export function thicken(drawing: Drawing, mm: number, scale: number): Drawing {
  if (!(mm > 0)) return drawing;
  const grid = gridOf(drawing, scale);
  return cropped(drawing, drawing.shapes.flatMap((shape) => shapesOf(drawing, shape.fill, inflate(paths(shape, grid), mm / 2 / scale, grid), grid)));
}

/** A shape `mm` around everything, without holes, underneath. */
export function backing(drawing: Drawing, mm: number, fill: string, scale: number): Drawing {
  if (!(mm > 0)) return drawing;
  const grid = gridOf(drawing, scale);
  // One union over all: adding shape by shape takes a second for some hundred, on every step of the slider.
  const all = union(drawing.shapes.flatMap((shape) => paths(shape, grid)), [], grid);
  const outlines = (polygons: PathsD) => polygons.filter((path) => areaD(path) > 0);
  const around = outlines(union(inflate(outlines(all), mm / scale, grid), [], grid));
  return cropped(drawing, [...shapesOf(drawing, fill, around, grid), ...drawing.shapes]);
}

/** Sharper than this stays a corner when outlines are smoothed. */
const CORNER = Math.cos((50 * Math.PI) / 180);

/** How far to both sides of a point the outline is looked at to tell a corner from a curve. */
const CORNER_REACH_MM = 0.3;

/** The point `length` along the polygon from its point `i`, forward (1) or back (-1). */
function along(polygon: readonly Pt[], i: number, step: 1 | -1, length: number): Pt {
  let at = polygon[i] as Pt;
  let left = length;
  for (let k = 1; k < polygon.length; k += 1) {
    const next = polygon[(i + step * k + polygon.length) % polygon.length] as Pt;
    const d = Math.hypot(next[0] - at[0], next[1] - at[1]);
    if (d >= left) return [at[0] + ((next[0] - at[0]) * left) / d, at[1] + ((next[1] - at[1]) * left) / d];
    left -= d;
    at = next;
  }
  return at;
}

/**
 * A polygon as a loop: a smooth curve through its points, straight ends at the corners. Corners are told on the outline
 * as it was (`fine`): the few points left of a round eye turn sharply and are no corners.
 */
function smoothed(points: readonly Pt[], fine: readonly Pt[], reach: number): Loop {
  const n = points.length;
  const at = (i: number) => points[(i + n) % n] as Pt;
  const unit = (a: Pt, b: Pt): Pt => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
  };
  const tangents = points.map((p, i): Pt | null => {
    let near = 0;
    fine.forEach((q, k) => {
      const best = fine[near] as Pt;
      if (Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(best[0] - p[0], best[1] - p[1])) near = k;
    });
    const [into, out] = [unit(along(fine, near, -1, reach), p), unit(p, along(fine, near, 1, reach))];
    return into[0] * out[0] + into[1] * out[1] > CORNER ? unit(at(i - 1), at(i + 1)) : null;
  });
  const segments = points.map((p, i) => {
    const to = at(i + 1);
    const [a, b] = [tangents[i], tangents[(i + 1) % n]];
    if (!a && !b) return { to };
    const third = Math.hypot(to[0] - p[0], to[1] - p[1]) / 3;
    const c1: Pt = a ? [p[0] + a[0] * third, p[1] + a[1] * third] : p;
    const c2: Pt = b ? [to[0] - b[0] * third, to[1] - b[1] * third] : to;
    return { c1, c2, to };
  });
  return { start: at(0), segments };
}

/** Fewer points and smoother outlines: details under `mm` go. */
export function simplify(drawing: Drawing, mm: number, scale: number): Drawing {
  if (!(mm > 0)) return drawing;
  const tolerance = mm / scale;
  return cropped(
    drawing,
    drawing.shapes.flatMap((shape) => {
      const loops = shape.loops.flatMap((loop) => {
        const fine = flatten(loop, Math.min(tolerance, TOLERANCE_MM / scale) / 2);
        const path = simplifyPathsD([fine.map(([x, y]) => ({ x, y }))], tolerance, true)[0];
        return path && path.length > 2 && Math.abs(areaD(path)) > tolerance * tolerance * 4 ? [smoothed(path.map((p): Pt => [p.x, p.y]), fine, CORNER_REACH_MM / scale)] : [];
      });
      return loops.length > 0 ? [{ fill: shape.fill, loops }] : [];
    }),
  );
}

export interface Printable {
  drawing: Drawing;
  /** Tiny parts removed. */
  specks: number;
  /** Too-fine places gone, counted as the red hint counts them (`drawingDetail`). */
  fixed: number;
}

/** A long thin strip's width: twice its area over its outline. */
function meanWidth(path: PathD): number {
  const around = path.reduce((sum, p, i) => {
    const q = path[(i + 1) % path.length] as typeof p;
    return sum + Math.hypot(q.x - p.x, q.y - p.y);
  }, 0);
  return around > 0 ? (2 * Math.abs(areaD(path))) / around : 0;
}

/** A short thin end hanging from one thicker part: rounded off it looks as before, thickened it would be a knob. */
function isTip(piece: PathD, opened: PathsD, stroke: number, { precision, tolerance }: Grid): boolean {
  const xs = piece.map((p) => p.x);
  const ys = piece.map((p) => p.y);
  if (Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) >= 2.5 * stroke) return false;
  const touching = intersectD(inflatePathsD([piece], tolerance * 2, JoinType.Round, EndType.Polygon, 2, precision), opened, FillRule.NonZero, precision);
  // Touching in two places it is a neck between two parts, which must stay.
  return touching.filter((path) => areaD(path) > 0).length === 1;
}

/** A place counts from this many nozzle-radius squares, as in `drawingDetail`: rounded-off corners are no detail. */
const MIN_PLACE = 3;

/**
 * Makes what is too fine for the nozzle printable: specks go, thin strokes grow until two lines fit, pointed ends are
 * rounded off, gaps narrower than a line are filled. Shapes without such a place stay as they are.
 */
export function makePrintable(drawing: Drawing, scale: number, nozzle: number, build: DetailBuild = 'raised'): Printable {
  const grid = gridOf(drawing, scale);
  const needs = detailNeeds(nozzle, build);
  // 10 % over what each needs, as the width the warning proposes.
  const [stroke, gap] = [(needs.stroke * 1.1) / scale, (needs.gap * 1.1) / scale];
  const least = (MIN_PLACE * (nozzle / 2) ** 2) / (scale * scale);
  const real = (polygons: PathsD) => polygons.filter((path) => Math.abs(areaD(path)) > least);

  const big = drawing.shapes.filter((shape) => {
    const box = boxOf([shape]);
    return box !== null && Math.max(box.maxX - box.minX, box.maxY - box.minY) >= stroke;
  });
  // A drawing of nothing but specks stays: an empty one helps nobody.
  const kept = big.length > 0 ? big : drawing.shapes;
  const specks = drawing.shapes.length - kept.length;

  const places = (next: Drawing) => drawingDetail(next, drawingSize(next).width * scale, nozzle, build)?.places ?? 0;
  const crumbled = specks > 0 ? cropped(drawing, kept) : drawing;
  const before = places(crumbled);
  if (before === 0) return { drawing: crumbled, specks, fixed: 0 };

  const changed = new Map<Shape, PathsD>();
  const wide = kept.map((shape) => {
    let polygons = paths(shape, grid);
    for (let round = 0; round < 4; round += 1) {
      const opened = inflate(inflate(polygons, -stroke / 2, grid), stroke / 2, grid);
      // Widened by the outline tolerance: else slivers along straight edges join the ends into long pieces.
      const thin = real(differenceD(polygons, inflate(opened, grid.tolerance, grid), FillRule.NonZero, grid.precision)).filter((path) => areaD(path) > 0);
      if (thin.length === 0) break;
      for (const piece of thin) {
        polygons = isTip(piece, opened, stroke, grid)
          ? differenceD(polygons, [piece], FillRule.NonZero, grid.precision)
          : // Grown by what it lacks in one go: many small steps leave a string of knobs along a tapering part.
            union(polygons, inflate([piece], Math.max(stroke - meanWidth(piece), 0) / 2 + stroke / 16, grid), grid);
        changed.set(shape, polygons);
      }
    }
    return { shape, polygons };
  });

  const ink = union(wide.flatMap((entry) => entry.polygons), [], grid);
  const gaps = real(differenceD(inflate(inflate(ink, gap / 2, grid), -gap / 2, grid), ink, FillRule.NonZero, grid.precision));
  if (gaps.length > 0) {
    for (const { shape, polygons } of wide) {
      const add = intersectD(inflate(polygons, gap, grid), gaps, FillRule.NonZero, grid.precision);
      if (add.length > 0) changed.set(shape, union(polygons, add, grid));
    }
  }

  const shapes = kept.flatMap((shape) => {
    const polygons = changed.get(shape);
    return polygons ? shapesOf(drawing, shape.fill, polygons, grid) : [shape];
  });
  const next = specks > 0 || changed.size > 0 ? cropped(drawing, shapes) : drawing;
  return { drawing: next, specks, fixed: Math.max(0, before - places(next)) };
}

/**
 * Parts of one colour that an edit laid over each other become one outline: overlapping loops in one sketch would cut
 * holes into each other. Shapes still as `original` had them stay untouched.
 */
export function welded(drawing: Drawing, original: Drawing, scale: number): Drawing {
  const grid = gridOf(drawing, scale);
  const before = new Set(original.shapes);
  const boxes = drawing.shapes.map((shape) => boxOf([shape]));
  const group = drawing.shapes.map((_, i) => i);
  const root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i] as number)));
  drawing.shapes.forEach((a, i) => {
    for (let j = i + 1; j < drawing.shapes.length; j += 1) {
      const b = drawing.shapes[j] as Shape;
      const [p, q] = [boxes[i], boxes[j]];
      if (a.fill !== b.fill || (before.has(a) && before.has(b)) || !p || !q || p.minX > q.maxX || q.minX > p.maxX || p.minY > q.maxY || q.minY > p.maxY) continue;
      if (shapesOverlap(drawing, [a], [b])) group[root(i)] = root(j);
    }
  });
  const shapes = drawing.shapes.flatMap((shape, i) => {
    // A group is drawn where its last member was painted.
    if (root(i) !== i) return [];
    const members = drawing.shapes.filter((_, j) => root(j) === i);
    if (members.length === 1) return [shape];
    return shapesOf(drawing, shape.fill, union(members.flatMap((member) => paths(member, grid)), [], grid), grid);
  });
  return { ...drawing, shapes };
}
