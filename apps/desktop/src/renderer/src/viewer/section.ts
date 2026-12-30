import { useMemo } from 'react';
import { Box3, Plane, Vector3 } from 'three';

import { useStudio, type BodyModel, type Section } from '../state/store';
import { VIEW_DIRECTIONS } from './camera';

const AXES = { x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0), z: new Vector3(0, 0, 1) } as const;

/** Box around every body and scan; empty for an empty design. */
export function bodiesBox(bodies: readonly BodyModel[]): Box3 {
  const box = new Box3();
  for (const body of bodies) {
    const geometry = body.model.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    if (geometry.boundingBox) box.union(geometry.boundingBox);
  }
  for (const scan of useStudio.getState().scans) if (scan.geometry?.boundingBox) box.union(scan.geometry.boundingBox);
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
const BADGE_CLEAR = 13;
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

/**
 * Where a handle's number stands off its foot on screen (px, y down; B10 numbers): `distance` from the foot's centre,
 * across `arrow` (the tip's offset from the foot) on the side of `aside` (the plane's way out of the bodies, away from
 * the other handles). With no arrow on screen (seen along the normal) it stands toward `aside`. Where that spot lies on
 * one of `lines` (a plane seen edge-on, the line to another foot), it turns in steps of 45° to the free spot that
 * leads farthest along `aside`, never toward the tip (B10 trace).
 */
export function badgeOffset(arrow: { x: number; y: number }, aside: { x: number; y: number }, distance: number, lines: readonly ScreenLine[] = []): { x: number; y: number } {
  const long = Math.hypot(arrow.x, arrow.y);
  const side = Math.hypot(aside.x, aside.y);
  const way = side < 1e-6 ? { x: 1, y: 0 } : { x: aside.x / side, y: aside.y / side };
  const flip = -arrow.y * aside.x + arrow.x * aside.y < 0 ? -1 : 1;
  const first = long < 1 ? way : { x: (-arrow.y * flip) / long, y: (arrow.x * flip) / long };
  const free = (d: { x: number; y: number }) =>
    lines.every(({ at, along }) => {
      const length = Math.hypot(along.x, along.y);
      return length < 1e-6 || Math.abs((d.x * distance - at.x) * along.y - (d.y * distance - at.y) * along.x) / length >= BADGE_CLEAR;
    });
  let best = first;
  if (!free(first)) {
    let score = -Infinity;
    for (let k = 1; k < 8; k++) {
      const [cos, sin] = [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)];
      const d = { x: first.x * cos - first.y * sin, y: first.x * sin + first.y * cos };
      if ((long >= 1 && (d.x * arrow.x + d.y * arrow.y) / long > 0.5) || !free(d)) continue;
      // Up breaks a tie, as a callout's label stands.
      const s = d.x * way.x + d.y * way.y - d.y * 1e-3;
      if (s > score) [score, best] = [s, d];
    }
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
  const scans = useStudio((s) => s.scans);
  return useMemo(() => {
    const box = bodiesBox(bodies);
    return [section, ...(section ? extra : [])].flatMap((entry) => sectionPlane(entry, box) ?? []);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the box takes the scans in
  }, [section, extra, bodies, scans]);
}
