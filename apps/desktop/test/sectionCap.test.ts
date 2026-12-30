import { BoxGeometry, BufferAttribute, Plane, Vector3, type BufferGeometry } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { describe, expect, it } from 'vitest';

import { sectionCap, sectionLoops, sectionSegments } from '../src/renderer/src/viewer/sectionCap';

/** Area of a triangle soup. */
function areaOf(geometry: BufferGeometry | null): number {
  if (!geometry) return 0;
  const p = geometry.getAttribute('position') as BufferAttribute;
  let sum = 0;
  for (let i = 0; i < p.count; i += 3) {
    const a = new Vector3().fromBufferAttribute(p, i);
    const b = new Vector3().fromBufferAttribute(p, i + 1);
    const c = new Vector3().fromBufferAttribute(p, i + 2);
    sum += b.sub(a).cross(c.sub(a)).length() / 2;
  }
  return sum;
}

/** Segments of a square ring at z = 0, `size` wide around the origin, as a flat array. */
function square(size: number): number[] {
  const h = size / 2;
  const c = [[-h, -h], [h, -h], [h, h], [-h, h]] as const;
  return c.flatMap((p, i) => {
    const q = c[(i + 1) % 4] ?? c[0];
    return [p[0], p[1], 0, q[0], q[1], 0];
  });
}

const cut = new Plane(new Vector3(0, 0, -1), 0);

describe('section cap and outline (UI 2027, B10)', () => {
  it('cuts a box into one closed square and fills it', () => {
    const box = new BoxGeometry(10, 20, 30);
    const segments = sectionSegments(new MeshBVH(box), cut);
    const loops = sectionLoops(segments);
    expect(loops).toHaveLength(1);
    expect(areaOf(sectionCap(loops, cut))).toBeCloseTo(200, 3);
    // The cap lies in the plane.
    const p = sectionCap(loops, cut)?.getAttribute('position') as BufferAttribute;
    for (let i = 0; i < p.count; i += 1) expect(Math.abs(p.getZ(i))).toBeLessThan(1e-6);
  });

  it('leaves the hole of a hollow part open and fills an island inside it', () => {
    // Outer 20, hole 10, island 4: filled = 400 - 100 + 16.
    const loops = sectionLoops(new Float32Array([...square(20), ...square(10), ...square(4)]));
    expect(loops).toHaveLength(3);
    expect(areaOf(sectionCap(loops, cut))).toBeCloseTo(316, 3);
  });

  it('draws the outline of an open shell but gives it no cap', () => {
    const open = square(10).slice(0, 18);
    expect(sectionLoops(new Float32Array(open))).toEqual([]);
    expect(sectionCap([], cut)).toBeNull();
  });

  it('finds nothing where the plane misses the part', () => {
    const box = new BoxGeometry(10, 10, 10);
    expect(sectionSegments(new MeshBVH(box), new Plane(new Vector3(0, 0, -1), 50))).toHaveLength(0);
  });
});
