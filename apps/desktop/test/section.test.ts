import { Box3, Plane, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { keeps, sectionPlane } from '../src/renderer/src/viewer/section';

/** One plane or none, as the viewer had it before B10b. */
const keepsOne = (plane: Plane | null, point: [number, number, number]) => keeps(plane ? [plane] : [], point);

const box = new Box3(new Vector3(0, 0, 0), new Vector3(100, 40, 20));

describe('section through the design (UI upgrade step 9)', () => {
  it('keeps the side below the cut, or above it when flipped', () => {
    const below = sectionPlane({ axis: 'z', position: 0.5, flip: false }, box);
    expect(keepsOne(below, [50, 20, 5])).toBe(true);
    expect(keepsOne(below, [50, 20, 15])).toBe(false);
    expect(keepsOne(below, [50, 20, 10])).toBe(true);

    const above = sectionPlane({ axis: 'z', position: 0.5, flip: true }, box);
    expect(keepsOne(above, [50, 20, 5])).toBe(false);
    expect(keepsOne(above, [50, 20, 15])).toBe(true);
  });

  it('cuts across the chosen axis within the box, clamping the position', () => {
    const x = sectionPlane({ axis: 'x', position: 0.25, flip: false }, box);
    expect(keepsOne(x, [24, 0, 0])).toBe(true);
    expect(keepsOne(x, [26, 0, 0])).toBe(false);
    const beyond = sectionPlane({ axis: 'y', position: 7, flip: false }, box);
    expect(keepsOne(beyond, [0, 39, 0])).toBe(true);
  });

  it('keeps everything without a section or without bodies', () => {
    expect(sectionPlane(null, box)).toBeNull();
    expect(sectionPlane({ axis: 'z', position: 0.5, flip: false }, new Box3())).toBeNull();
    expect(keepsOne(null, [1, 2, 3])).toBe(true);
  });
});

describe('section aligned to a face (viewport CAD round)', () => {
  it('cuts away what lies in front of a slanted face, starting at the face', async () => {
    const { faceSection } = await import('../src/renderer/src/viewer/section');
    const n = Math.SQRT1_2;
    const section = faceSection([50, 20, 10], [n, 0, n], box);
    const plane = sectionPlane(section, box);
    expect(keepsOne(plane, [40, 20, 10])).toBe(true);
    expect(keepsOne(plane, [60, 20, 10])).toBe(false);
    // The cut starts a hair behind the face, so the face itself goes and the cut face shows.
    expect(keepsOne(plane, [50 - 0.05 * n, 20, 10 - 0.05 * n])).toBe(true);
    expect(keepsOne(plane, [50, 20, 10])).toBe(false);
    // Flipped, the front stays.
    expect(keepsOne(sectionPlane({ ...section, flip: true }, box), [60, 20, 10])).toBe(true);
  });

  it('moves along the face normal with the position', async () => {
    const { faceSection, sectionSpan } = await import('../src/renderer/src/viewer/section');
    const section = faceSection([0, 0, 15], [0, 0, 1], box);
    expect(section.position).toBeCloseTo(0.75);
    const { min, max } = sectionSpan(section, box);
    expect([min, max]).toEqual([0, 20]);
    expect(keepsOne(sectionPlane({ ...section, position: 0.25 }, box), [0, 0, 6])).toBe(false);
  });

  it('takes away only the corner on the cut side of every plane (B10b)', () => {
    const z = sectionPlane({ axis: 'z', position: 0.5, flip: false }, box);
    const x = sectionPlane({ axis: 'x', position: 0.5, flip: false }, box);
    const planes = [z, x].filter((plane): plane is Plane => plane !== null);
    // Above the Z cut and right of the X cut: gone; above only or right only: kept.
    expect(keeps(planes, [60, 20, 15])).toBe(false);
    expect(keeps(planes, [40, 20, 15])).toBe(true);
    expect(keeps(planes, [60, 20, 5])).toBe(true);
  });
});

describe('hatch and handles of a cut (W6)', () => {
  it('lays the hatch in the plane, seen at 45° and 135° from the start view', async () => {
    const { hatchDirection } = await import('../src/renderer/src/viewer/section');
    const { VIEW_DIRECTIONS } = await import('../src/renderer/src/viewer/camera');
    const view = new Vector3(...VIEW_DIRECTIONS.iso).normalize();
    const right = new Vector3(0, 0, 1).cross(view).normalize();
    const up = view.clone().cross(right);
    for (const normal of [new Vector3(0, 0, 1), new Vector3(1, 0, 0), new Vector3(0, -1, 0), new Vector3(1, 0, 1).normalize()]) {
      const slopes = [false, true].map((turned) => {
        const along = hatchDirection(normal, turned);
        expect(along.dot(normal)).toBeCloseTo(0);
        return along.dot(up) / along.dot(right);
      });
      expect(slopes[0]).toBeCloseTo(1);
      expect(slopes[1]).toBeCloseTo(-1);
    }
  });

  it('stands the handle of each plane in the corner the other planes cut away', async () => {
    const { handlePoint } = await import('../src/renderer/src/viewer/section');
    const z = sectionPlane({ axis: 'z', position: 0.5, flip: false }, box);
    const x = sectionPlane({ axis: 'x', position: 0.5, flip: false }, box);
    if (!z || !x) throw new Error('no planes');
    expect(handlePoint([z], 0, box).toArray()).toEqual([50, 20, 10]);
    const onZ = handlePoint([z, x], 0, box);
    const onX = handlePoint([z, x], 1, box);
    expect(z.distanceToPoint(onZ)).toBeCloseTo(0);
    expect(x.distanceToPoint(onX)).toBeCloseTo(0);
    // Halfway between the other plane and the box's edge on its cut side.
    expect(onZ.x).toBeCloseTo(75);
    expect(onX.z).toBeCloseTo(15);
  });

  it('steps the handles of parallel planes apart along their planes', async () => {
    const { handlePoint } = await import('../src/renderer/src/viewer/section');
    const low = sectionPlane({ axis: 'z', position: 0.25, flip: true }, box);
    const high = sectionPlane({ axis: 'z', position: 0.5, flip: false }, box);
    if (!low || !high) throw new Error('no planes');
    const [a, b] = [handlePoint([low, high], 0, box), handlePoint([low, high], 1, box)];
    expect(low.distanceToPoint(a)).toBeCloseTo(0);
    expect(high.distanceToPoint(b)).toBeCloseTo(0);
    // Seen along Z they no longer stand on one point: a quarter of the box apart on each side of the middle.
    expect([a.x, a.y, b.x, b.y]).toEqual([25, 20, 75, 20]);
  });
});

describe('direction of a handle seen along its normal (B10)', () => {
  it('marks the foot with a dot toward the eye, a cross away, and nothing where the arrow reads', async () => {
    const { arrowSeen } = await import('../src/renderer/src/viewer/section');
    const up = new Vector3(0, 0, 1);
    expect(arrowSeen(up, new Vector3(0, 0, 1))).toBe('toward');
    expect(arrowSeen(up, new Vector3(0, 0, -1))).toBe('away');
    expect(arrowSeen(up, new Vector3(0, 0.5, 1).normalize())).toBe('toward');
    expect(arrowSeen(up, new Vector3(0, 1, 1).normalize())).toBeNull();
  });

  it('sets the number beside the foot, across the arrow and away from the other handles', async () => {
    const { badgeOffset } = await import('../src/renderer/src/viewer/section');
    // Arrow up on screen, the way out to the left (and a little up): the number stands left of the foot, not on the arrow.
    const left = badgeOffset({ x: 0, y: -70 }, { x: -10, y: -30 }, 27);
    expect(left.x).toBeCloseTo(-27);
    expect(left.y).toBeCloseTo(0);
    expect(badgeOffset({ x: 0, y: -70 }, { x: 10, y: 0 }, 27).x).toBeCloseTo(27);
    // Seen along the normal (no arrow) it stands toward the way out.
    const along = badgeOffset({ x: 0, y: 0 }, { x: 3, y: 4 }, 30);
    expect(along.x).toBeCloseTo(18);
    expect(along.y).toBeCloseTo(24);
  });

  it('keeps the number off a plane seen edge-on and off the line to another foot (B10 trace)', async () => {
    const { badgeOffset } = await import('../src/renderer/src/viewer/section');
    const d = Math.SQRT1_2 * 30;
    // Parallel from above: no arrow, the other foot to the right; straight left lies on the line of the feet, so up-left.
    const parallel = badgeOffset({ x: 0, y: 0 }, { x: -1, y: 0 }, 30, [{ at: { x: 0, y: 0 }, along: { x: 120, y: 0 } }]);
    expect(parallel.x).toBeCloseTo(-d);
    expect(parallel.y).toBeCloseTo(-d);
    // Its own plane edge-on (a vertical line through the foot), arrow left: across it would lie on the line; never at the tip.
    const edge = badgeOffset({ x: -70, y: 0 }, { x: -1, y: 0 }, 30, [{ at: { x: 0, y: 0 }, along: { x: 0, y: 50 } }]);
    expect(edge.x).toBeCloseTo(d);
    expect(edge.y).toBeCloseTo(-d);
    // Only lines of feet through the bodies' middle count: parallel planes from above, not planes turned.
    const { middleLines } = await import('../src/renderer/src/viewer/section');
    expect(middleLines([{ x: 120, y: 0 }, { x: -40, y: -60 }], { x: 60, y: 2 })).toEqual([{ at: { x: 0, y: 0 }, along: { x: 120, y: 0 } }]);
    // A line far off changes nothing.
    expect(badgeOffset({ x: 0, y: -70 }, { x: 10, y: 0 }, 27, [{ at: { x: 0, y: 60 }, along: { x: 1, y: 0 } }]).x).toBeCloseTo(27);
  });

  it('keeps the number off drawn edges, trying a wider ring before giving up (B10 free space)', async () => {
    const { badgeOffset, ScreenEdges } = await import('../src/renderer/src/viewer/section');
    // A vertical edge 27 px right of the foot: the usual spot (right) lies on it, so the number turns.
    const edge = (x: number) => (px: number, py: number) => Math.abs(px - x) + 0 * py;
    const moved = badgeOffset({ x: 0, y: -70 }, { x: 10, y: 0 }, 27, [], edge(27));
    expect(Math.abs(moved.x - 27)).toBeGreaterThan(5);
    // Edges everywhere within the first ring only: the second ring is taken.
    const ring = (px: number, py: number) => (Math.hypot(px, py) < 40 ? 0 : Infinity);
    expect(Math.hypot(...Object.values(badgeOffset({ x: 0, y: -70 }, { x: 10, y: 0 }, 27, [], ring)) as [number, number])).toBeGreaterThan(40);
    // Nothing free anywhere: still an answer, on the usual side.
    expect(badgeOffset({ x: 0, y: -70 }, { x: 10, y: 0 }, 27, [], () => 0).x).toBeCloseTo(27);
    // Never on the arrow's own shaft.
    const shaft = badgeOffset({ x: 0, y: -70 }, { x: 10, y: 0 }, 27, [{ at: { x: 27, y: 0 }, along: { x: 0, y: 1 } }]);
    expect(shaft.x).toBeLessThan(27);
    // Projection: an orthographic view mapping x, y to the 100 px square.
    const m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const screen = new ScreenEdges();
    screen.update(new Float32Array([-0.5, 0, 0, 0.5, 0, 0]), m, 100, 100);
    expect(screen.distance(50, 56, 16)).toBeCloseTo(6);
    expect(screen.distance(50, 90, 16)).toBe(Infinity);
  });
});
