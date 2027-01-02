import { BufferAttribute, BufferGeometry, SphereGeometry, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { describe, expect, it } from 'vitest';

import { distanceIn } from './scanNear';
import { random } from './scanSurface';

describe('the distance to the nearest triangle', () => {
  it('is the one the search tree finds itself, for triangles of every shape', () => {
    const next = random(7);
    // Slivers, points and triangles of up to 2 mm strewn over 20 mm.
    const positions = Float32Array.from({ length: 900 * 9 }, () => 0);
    for (let t = 0; t < 900; t += 1) {
      const middle = [next() * 20, next() * 20, next() * 20];
      const size = t % 10 === 0 ? 0 : 2 * next();
      for (let k = 0; k < 9; k += 1) positions[t * 9 + k] = (middle[k % 3] ?? 0) + size * next();
      if (t % 10 === 1) positions.copyWithin(t * 9 + 6, t * 9, t * 9 + 3);
      if (t % 10 === 2) positions.copyWithin(t * 9 + 3, t * 9, t * 9 + 3);
      if (t % 10 === 3) positions.copyWithin(t * 9 + 6, t * 9 + 3, t * 9 + 6);
    }
    const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(positions, 3)).setIndex(Array.from({ length: 2700 }, (_, i) => i));
    const tree = new MeshBVH(geometry);
    const distance = distanceIn(tree);
    for (let i = 0; i < 3000; i += 1) {
      const p = new Vector3(next() * 24 - 2, next() * 24 - 2, next() * 24 - 2);
      const wanted = tree.closestPointToPoint(p);
      const away = wanted?.distance ?? NaN;
      const found = { at: new Float64Array(3), triangle: -1 };
      expect(distance(p.x, p.y, p.z, Infinity, found)).toBe(away);
      expect([...found.at, found.triangle]).toEqual([...(wanted?.point.toArray() ?? []), wanted?.faceIndex]);
      expect(distance(p.x, p.y, p.z, away + 0.01)).toBe(away);
      expect(distance(p.x, p.y, p.z, away * 0.99)).toBe(Infinity);
    }
  });

  it('names the same triangle as the search tree where several share the nearest corner or edge', () => {
    const next = random(5);
    const ball = new SphereGeometry(10, 24, 16);
    const corners = ball.getAttribute('position').clone();
    const tree = new MeshBVH(ball);
    const distance = distanceIn(tree);
    for (let i = 0; i < 3000; i += 1) {
      // Every other place straight out from a corner, where all its triangles are equally near.
      const p = i % 2 ? new Vector3().fromBufferAttribute(corners, i % corners.count).multiplyScalar(1 + next()) : new Vector3(next() * 40 - 20, next() * 40 - 20, next() * 40 - 20);
      const wanted = tree.closestPointToPoint(p);
      const found = { at: new Float64Array(3), triangle: -1 };
      expect(distance(p.x, p.y, p.z, Infinity, found)).toBe(wanted?.distance);
      expect([...found.at, found.triangle]).toEqual([...(wanted?.point.toArray() ?? []), wanted?.faceIndex]);
    }
  });
});
