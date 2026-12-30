import type { PrintFinding } from '@partbuddy/geometry';
import { Vector3 } from 'three';

import { placeOf } from '../print/findingPlaces';
import type { BodyModel } from '../state/store';

/** Marks sit this far in front of the face, so they do not sink into it (as the note pins). */
const LIFT_MM = 0.4;

/**
 * Where a finding's mark hangs (W6): on the corner of its faces nearest to their middle, a little in front of the face,
 * so the mark sits on the place and not in the air of a ring's middle; the middle of its box when it names no faces
 * (overlaps, tight gaps). Null when its bodies are not on screen.
 */
export function markPoint(finding: PrintFinding, bodies: readonly Pick<BodyModel, 'name' | 'model'>[]): [number, number, number] | null {
  const located = placeOf(finding);
  if (!located) return null;
  const corners: { at: Vector3; normal: Vector3 }[] = [];
  for (const place of located.places) {
    const model = bodies.find((body) => body.name === place.body)?.model;
    if (!model || place.faces.length === 0) continue;
    const names = new Set(place.faces);
    const faces = new Set(model.table.faces.filter((face) => names.has(face.name)).map((face) => face.index));
    const position = model.geometry.getAttribute('position');
    const normal = model.geometry.getAttribute('normal');
    model.vertexFaces.forEach((face, v) => {
      if (faces.has(face)) corners.push({ at: new Vector3().fromBufferAttribute(position, v), normal: new Vector3().fromBufferAttribute(normal, v) });
    });
  }
  if (corners.length === 0) {
    if (located.places.length > 0 || !located.box) return null;
    const { min, max } = located.box;
    return [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  }
  const middle = corners.reduce((sum, corner) => sum.add(corner.at), new Vector3()).divideScalar(corners.length);
  const near = corners.reduce((best, corner) => (corner.at.distanceToSquared(middle) < best.at.distanceToSquared(middle) ? corner : best));
  return near.at.addScaledVector(near.normal, LIFT_MM).toArray();
}

/** The narrowest free strip a mark is slid into (CSS px, inside the margins). */
const MIN_STRIP_PX = 120;

export interface ScreenRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * How far (CSS pixels, right and down) the view slides so the marks at `points` stand clear of `cover` inside `view`
 * (W6b: the check's popover hid the marks it names), or null when none lies under it. The marks go into the free strip
 * left, right, below or above the cover (at least MIN_STRIP_PX wide) that needs the shortest slide; when no strip holds
 * them all, the largest.
 * `margin` keeps a mark's disc off the cover and the view's edge.
 */
export function clearShift(points: readonly { x: number; y: number }[], view: ScreenRect, cover: ScreenRect, margin = 20): { x: number; y: number } | null {
  if (!points.some((p) => p.x > cover.left - margin && p.x < cover.right + margin && p.y > cover.top - margin && p.y < cover.bottom + margin)) return null;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const box = { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
  // Named fields, not a spread: a DOMRect keeps them as getters on its prototype.
  const { left, top, right, bottom } = view;
  const strips = [
    { left, top, bottom, right: cover.left },
    { top, right, bottom, left: cover.right },
    { left, right, bottom, top: cover.bottom },
    { left, top, right, bottom: cover.top },
  ]
    .map((s) => ({ left: s.left + margin, right: s.right - margin, top: s.top + margin, bottom: s.bottom - margin }))
    // A sliver beside the popover would show the mark but hide the part around it.
    .filter((s) => s.right - s.left >= MIN_STRIP_PX && s.bottom - s.top >= MIN_STRIP_PX);
  // Along one axis: into [from, to] by the shortest way, or centred when the marks reach wider.
  const along = (lo: number, hi: number, from: number, to: number) => (hi - lo > to - from ? (from + to - lo - hi) / 2 : lo < from ? from - lo : hi > to ? to - hi : 0);
  const moves = strips.map((s) => ({
    x: along(box.left, box.right, s.left, s.right),
    y: along(box.top, box.bottom, s.top, s.bottom),
    fits: box.right - box.left <= s.right - s.left && box.bottom - box.top <= s.bottom - s.top,
    area: (s.right - s.left) * (s.bottom - s.top),
  }));
  const best = moves.filter((m) => m.fits).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0] ?? moves.sort((a, b) => b.area - a.area)[0];
  return best ? { x: best.x, y: best.y } : null;
}
