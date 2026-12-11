import { useMemo } from 'react';
import { Box3, Plane, Vector3 } from 'three';

import { useStudio, type BodyModel, type Section } from '../state/store';
import { VIEW_DIRECTIONS } from './camera';

const AXES = { x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0), z: new Vector3(0, 0, 1) } as const;

/** Box around every body; empty for an empty design. */
export function bodiesBox(bodies: readonly BodyModel[]): Box3 {
  const box = new Box3();
  for (const body of bodies) {
    const geometry = body.model.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    if (geometry.boundingBox) box.union(geometry.boundingBox);
  }
  return box;
}

/**
 * The clipping plane of a section (UI upgrade step 9) through the bodies' box. three.js keeps what
 * lies on the plane's positive side, so without `flip` the side below the cut stays (z ≤ cut for
 * the Z axis), with `flip` the side above it.
 */
export function sectionPlane(section: Section | null, box: Box3): Plane | null {
  if (!section || box.isEmpty()) return null;
  const { axis, min, max } = sectionSpan(section, box);
  const at = min + Math.min(1, Math.max(0, section.position)) * (max - min);
  const normal = axis.clone().multiplyScalar(section.flip ? 1 : -1);
  // Plane: normal · p + constant = 0, kept where normal · p + constant ≥ 0.
  return new Plane(normal, section.flip ? -at : at);
}

/**
 * The direction a section cuts across and how far the bodies reach along it: an axis, or the
 * normal of the face it is aligned to (viewport CAD round). The box's corners give the reach.
 */
export function sectionSpan(section: Section, box: Box3): { axis: Vector3; min: number; max: number } {
  const axis = section.face ? new Vector3(...section.face.normal).normalize() : AXES[section.axis].clone();
  let min = Infinity;
  let max = -Infinity;
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) {
        const along = axis.x * x + axis.y * y + axis.z * z;
        min = Math.min(min, along);
        max = Math.max(max, along);
      }
    }
  }
  return { axis, min, max };
}

/**
 * The direction of a cap's hatch lines in its plane (W6): fixed to the plane, so the hatch stays on the model while it
 * turns (it wandered when drawn on the screen), and chosen so the start view sees it at 45° on screen, 135° when
 * `turned`. The plane through that screen diagonal and the view direction cuts the section plane along the line.
 */
export function hatchDirection(normal: Vector3, turned: boolean): Vector3 {
  const view = new Vector3(...VIEW_DIRECTIONS.iso).normalize();
  const right = new Vector3(0, 0, 1).cross(view).normalize();
  const up = view.clone().cross(right);
  const diagonal = right.add(turned ? up.negate() : up).normalize();
  const along = normal.clone().cross(diagonal.clone().cross(view));
  // A plane seen edge-on from the start view holds the diagonal itself.
  return along.lengthSq() > 1e-8 ? along.normalize() : diagonal;
}

/**
 * Where the handle of `planes[index]` stands (W6): on its plane in the middle of the bodies, moved into the corner the
 * other planes cut away, halfway to the box's edge there, so the handles of several planes no longer lie on one point.
 * A parallel plane cuts no corner: the two handles step apart sideways along their planes instead (B10 rests).
 */
export function handlePoint(planes: readonly Plane[], index: number, box: Box3): Vector3 {
  const own = planes[index];
  if (!own) return box.getCenter(new Vector3());
  const point = own.projectPoint(box.getCenter(new Vector3()), new Vector3());
  const corners = [box.min, box.max].flatMap((a) => [box.min, box.max].flatMap((b) => [box.min, box.max].map((c) => new Vector3(a.x, b.y, c.z))));
  // Sideways in the plane: the axis least along its normal; half the box's reach along it.
  const side = Object.values(AXES).reduce((best, axis) => (Math.abs(axis.dot(own.normal)) < Math.abs(best.dot(own.normal)) ? axis : best));
  const across = side.clone().addScaledVector(own.normal, -side.dot(own.normal)).normalize();
  const reach = box.getSize(new Vector3()).dot(new Vector3(Math.abs(across.x), Math.abs(across.y), Math.abs(across.z))) / 2;
  for (const [j, other] of planes.entries()) {
    if (j === index) continue;
    if (Math.abs(other.normal.dot(own.normal)) > 0.999) {
      point.addScaledVector(across, (Math.sign(index - j) * reach) / 2);
      continue;
    }
    // The other plane keeps its normal's side: its cut side reaches as far as the farthest corner behind it.
    const far = Math.min(...corners.map((corner) => other.distanceToPoint(corner)));
    point.addScaledVector(other.normal, far / 2 - other.distanceToPoint(point));
    own.projectPoint(point, point);
  }
  return point;
}

/**
 * How a handle's arrow reads from the eye (B10 direction): seen within ~32° of it (where its number starts to step aside), the arrow is a stub that makes a
 * dumbbell with its foot, so the foot shows the direction instead as a vector's end does, a dot when the arrow points
 * at the eye, a cross when away. Null when the arrow reads on its own. Both directions are unit vectors.
 */
export function arrowSeen(arrow: Vector3, toEye: Vector3): 'toward' | 'away' | null {
  const along = arrow.dot(toEye);
  if (Math.abs(along) < 0.85) return null;
  return along > 0 ? 'toward' : 'away';
}

/** A line on screen (px, y down) through `at` along `along`, both measured from a handle's foot (B10 trace). */
export interface ScreenLine {
  at: { x: number; y: number };
  along: { x: number; y: number };
}

/** How near (px) a line may pass a number's centre: its 10 px radius, the 2 px halo inside it and a 3 px gap. */
export const BADGE_CLEAR = 13;
/** How near (px) a line of feet passes the bodies' middle on screen to run along it. */
const MIDDLE_PX = 6;

/**
 * The lines from a handle's foot to the other feet (px, from the foot) that run through the bodies' `middle` (from the
 * foot too; B10 trace): so stand the feet of parallel planes, and of a plane seen edge-on beside one seen face-on, along
 * a symmetry line of the part, where its seams, ribs and hinges lie. Lines past the middle (planes turned) are left out.
 */
export function middleLines(others: readonly { x: number; y: number }[], middle: { x: number; y: number }): ScreenLine[] {
  return others.filter((v) => Math.hypot(v.x, v.y) > 1e-6 && Math.abs(middle.x * v.y - middle.y * v.x) / Math.hypot(v.x, v.y) < MIDDLE_PX).map((along) => ({ at: { x: 0, y: 0 }, along }));
}

/** The distance (px) from (`x`, `y`) to the segment (`ax`, `ay`) – (`bx`, `by`). */
export function segmentDistance(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const [dx, dy] = [bx - ax, by - ay];
  const length2 = dx * dx + dy * dy;
  const t = length2 < 1e-9 ? 0 : Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / length2));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}

/** How near (px) a drawn edge may pass a number's centre: the same room as a trace gets. */
const EDGE_CLEAR = BADGE_CLEAR;

/**
 * The part's drawn edges and the cut outlines on screen (px; B10 free space): a handle's number looks for a spot that
 * lies on none of them. Segments come in world space (xyz xyz each) and are projected once per camera, whoever asks.
 */
export class ScreenEdges {
  private flat = new Float32Array(0);
  private count = 0;
  private key = '';
  private source: Float32Array | null = null;

  /** Projects `segments` with `viewProjection` (a Matrix4's elements) for a `width` × `height` view; a no-op while all stay as before. */
  update(segments: Float32Array, viewProjection: ArrayLike<number>, width: number, height: number): void {
    const key = `${Array.prototype.join.call(viewProjection, ',')},${width},${height}`;
    if (key === this.key && segments === this.source) return;
    this.key = key;
    this.source = segments;
    const m = viewProjection;
    const n = segments.length / 6;
    if (this.flat.length < n * 4) this.flat = new Float32Array(n * 4);
    let k = 0;
    for (let i = 0; i < n; i++) {
      let ok = true;
      for (let end = 0; end < 2; end++) {
        const [x, y, z] = [segments[i * 6 + end * 3] ?? 0, segments[i * 6 + end * 3 + 1] ?? 0, segments[i * 6 + end * 3 + 2] ?? 0];
        const w = (m[3] ?? 0) * x + (m[7] ?? 0) * y + (m[11] ?? 0) * z + (m[15] ?? 0);
        // Behind the eye a point has no place on screen: the whole segment is left out.
        if (w < 1e-6) ok = false;
        this.flat[k + end * 2] = (((((m[0] ?? 0) * x + (m[4] ?? 0) * y + (m[8] ?? 0) * z + (m[12] ?? 0)) / w) + 1) * width) / 2;
        this.flat[k + end * 2 + 1] = ((1 - ((m[1] ?? 0) * x + (m[5] ?? 0) * y + (m[9] ?? 0) * z + (m[13] ?? 0)) / w) * height) / 2;
      }
      if (ok) k += 4;
    }
    this.count = k / 4;
  }

  /** The distance (px) from (`x`, `y`) to the nearest segment; Infinity when none lies within `reach`. */
  distance(x: number, y: number, reach: number): number {
    let best = reach * reach;
    const f = this.flat;
    for (let i = 0; i < this.count * 4; i += 4) {
      const [ax, ay, bx, by] = [f[i] ?? 0, f[i + 1] ?? 0, f[i + 2] ?? 0, f[i + 3] ?? 0];
      if ((ax < x - reach && bx < x - reach) || (ax > x + reach && bx > x + reach) || (ay < y - reach && by < y - reach) || (ay > y + reach && by > y + reach)) continue;
      const d2 = segmentDistance(x, y, ax, ay, bx, by) ** 2;
      if (d2 < best) best = d2;
    }
    return best >= reach * reach ? Infinity : Math.sqrt(best);
  }
}

/**
 * Where a handle's number stands off its foot on screen (px, y down; B10 numbers): `distance` from the foot's centre,
 * across `arrow` (the tip's offset from the foot) on the side of `aside` (the plane's way out of the bodies, away from
 * the other handles). With no arrow on screen (seen along the normal) it stands toward `aside`. Where that spot lies on
 * one of `lines` (a plane seen edge-on, the line to another foot) or on a drawn edge (`edges`, B10 free space: the
 * distance from a spot, measured from the foot, to the nearest edge), it turns in steps of 45° to the free spot that
 * leads farthest along `aside`, never toward the tip (B10 trace); with none free at `distance`, it tries 1.3 and 1.7 times that,
 * and with none there either, takes the spot farthest from any edge.
 */
export function badgeOffset(
  arrow: { x: number; y: number },
  aside: { x: number; y: number },
  distance: number,
  lines: readonly ScreenLine[] = [],
  edges?: (x: number, y: number) => number,
): { x: number; y: number } {
  const long = Math.hypot(arrow.x, arrow.y);
  const side = Math.hypot(aside.x, aside.y);
  const way = side < 1e-6 ? { x: 1, y: 0 } : { x: aside.x / side, y: aside.y / side };
  const flip = -arrow.y * aside.x + arrow.x * aside.y < 0 ? -1 : 1;
  const first = long < 1 ? way : { x: (-arrow.y * flip) / long, y: (arrow.x * flip) / long };
  const clear = (d: { x: number; y: number }, far: number) => (edges ? edges(d.x * far, d.y * far) : Infinity);
  const free = (d: { x: number; y: number }, far: number) =>
    lines.every(({ at, along }) => {
      const length = Math.hypot(along.x, along.y);
      return length < 1e-6 || Math.abs((d.x * far - at.x) * along.y - (d.y * far - at.y) * along.x) / length >= BADGE_CLEAR;
    }) && clear(d, far) >= EDGE_CLEAR;
  const turned = (k: number) => {
    const [cos, sin] = [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)];
    return { x: first.x * cos - first.y * sin, y: first.x * sin + first.y * cos };
  };
  // Up breaks a tie, as a callout's label stands.
  const score = (d: { x: number; y: number }) => d.x * way.x + d.y * way.y - d.y * 1e-3;
  // Never toward the tip, where the number would read as what the arrow points at, nor on the shaft.
  const allowed = (d: { x: number; y: number }, far: number) => long < 1 || ((d.x * arrow.x + d.y * arrow.y) / long <= 0.5 && segmentDistance(d.x * far, d.y * far, 0, 0, arrow.x, arrow.y) >= BADGE_CLEAR - 3);
  for (const ring of [1, 1.3, 1.7]) {
    const far = distance * ring;
    if (ring === 1 && free(first, far)) return { x: first.x * far, y: first.y * far };
    let [top, best] = [-Infinity, null as { x: number; y: number } | null];
    for (let k = ring === 1 ? 1 : 0; k < 8; k++) {
      const d = turned(k);
      if (!allowed(d, far) || !free(d, far)) continue;
      if (score(d) > top) [top, best] = [score(d), d];
    }
    if (best) return { x: best.x * far, y: best.y * far };
  }
  // Nothing free: the roomiest spot, the usual one if the edges do not tell them apart.
  let [room, best] = [clear(first, distance), first];
  for (let k = 1; k < 8; k++) {
    const d = turned(k);
    if (allowed(d, distance) && clear(d, distance) > room + 1) [room, best] = [clear(d, distance), d];
  }
  return { x: best.x * distance, y: best.y * distance };
}

/** Ends the hover on plane `index` (B10 fidelity) when the pointer leaves its handle or row, or they go. */
export function leaveSection(index: number): void {
  useStudio.setState((s) => (s.sectionHover === index ? { sectionHover: null } : {}));
}

/** How far behind a picked face its section starts (mm). */
export const FACE_INSET = 0.02;

/** A section through a picked flat face, cutting away what lies in front of it: starts exactly at the face. */
export function faceSection(origin: [number, number, number], normal: [number, number, number], box: Box3): Section {
  const section: Section = { axis: 'z', position: 0, flip: false, face: { origin, normal } };
  const { axis, min, max } = sectionSpan(section, box);
  // A hair behind the face: a cut exactly on it fights with the face for the same pixels.
  const at = axis.dot(new Vector3(...origin)) - FACE_INSET;
  return { ...section, position: max > min ? (at - min) / (max - min) : 0.5 };
}

/**
 * Whether a point stays visible: without a section always; with several planes (B10b) the cut takes away only what
 * lies on the cut side of every plane (three's clipIntersection), so a point kept by any one of them stays.
 */
export function keeps(planes: readonly Plane[], point: Vector3 | readonly [number, number, number]): boolean {
  if (planes.length === 0) return true;
  const p = point instanceof Vector3 ? point : new Vector3(point[0], point[1], point[2]);
  return planes.some((plane) => plane.distanceToPoint(p) >= -1e-6);
}

/** The section planes of the current design (none, or up to three), shared by the bodies, the picker and the pen. */
export function useSectionPlanes(bodies: readonly BodyModel[]): Plane[] {
  const section = useStudio((s) => s.section);
  const extra = useStudio((s) => s.extraSections);
  return useMemo(() => {
    const box = bodiesBox(bodies);
    return [section, ...(section ? extra : [])].flatMap((entry) => sectionPlane(entry, box) ?? []);
  }, [section, extra, bodies]);
}
