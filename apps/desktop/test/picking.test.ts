import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { parseAngle, parseLength, stepLength } from '../src/renderer/src/viewer/lengthInput';
import { nearSegments, nearVertices, pickFrustum, PICK_PIXELS, segmentCandidates, vertexCandidates, type Project } from '../src/renderer/src/viewer/picking';

// Looking down -Z: 1 mm is 10 px, x to the right, y down the screen.
const topView: Project = (x, y, z) => ({ x: x * 10, y: -y * 10, depth: 1 - z / 100 });

describe('screen-space picking of edges and vertices', () => {
  it('finds the vertex within the pick radius, nearest first', () => {
    const vertices = Float32Array.from([0, 0, 0, 10, 0, 0, 0.5, 0, 0]);
    const found = vertexCandidates(vertices, topView, { x: 3, y: 0 }, 8);
    expect(found.map((c) => c.index)).toEqual([2, 0]);
    expect(found[0]?.pixels).toBeCloseTo(2);
    expect(vertexCandidates(vertices, topView, { x: 50, y: 30 }, 8)).toEqual([]);
  });

  it('measures the distance to the segment, not to its ends, and returns the point on it', () => {
    // One segment from (0,0,0) to (10,0,0) and one far away.
    const segments = Float32Array.from([0, 0, 0, 10, 0, 0, 0, 20, 0, 10, 20, 0]);
    const [hit] = segmentCandidates(segments, topView, { x: 50, y: 4 }, 6);
    expect(hit?.index).toBe(0);
    expect(hit?.pixels).toBeCloseTo(4);
    expect(hit?.point[0]).toBeCloseTo(5);
    // Beyond the end the distance is to the end point.
    expect(segmentCandidates(segments, topView, { x: 104, y: 0 }, 6)[0]?.pixels).toBeCloseTo(4);
    expect(segmentCandidates(segments, topView, { x: 110, y: 0 }, 6)).toEqual([]);
  });

  it('skips points the projection cannot place (behind the camera)', () => {
    const behind: Project = () => null;
    expect(vertexCandidates(Float32Array.from([0, 0, 0]), behind, { x: 0, y: 0 }, 8)).toEqual([]);
    expect(segmentCandidates(Float32Array.from([0, 0, 0, 1, 0, 0]), behind, { x: 0, y: 0 }, 8)).toEqual([]);
  });
});

/** A fine thread (helix of short segments) beside a knurled ring (many short crossing segments), in mm. */
function threadAndKnurl(): { vertices: Float32Array; segments: Float32Array } {
  const segments: number[] = [];
  const vertices: number[] = [];
  // M6 thread, 1 mm pitch, 20 turns, 96 segments a turn.
  let previous: number[] | null = null;
  for (let i = 0; i <= 20 * 96; i += 1) {
    const angle = (i / 96) * Math.PI * 2;
    const point = [3 * Math.cos(angle), 3 * Math.sin(angle), i / 96];
    if (previous) segments.push(...previous, ...point);
    if (i % 96 === 0) vertices.push(...point);
    previous = point;
  }
  // Knurl: 120 diagonal ridges each way around a 20 mm ring, 10 mm high, beside the thread.
  for (let r = 0; r < 120; r += 1) {
    for (const turn of [1, -1]) {
      for (let k = 0; k < 10; k += 1) {
        const at = (s: number) => {
          const angle = ((r + turn * s * 0.5) / 120) * Math.PI * 2;
          return [25 + 10 * Math.cos(angle), 10 * Math.sin(angle), s];
        };
        segments.push(...at(k), ...at(k + 1));
        vertices.push(...at(k));
      }
    }
  }
  return { vertices: Float32Array.from(vertices), segments: Float32Array.from(segments) };
}

describe('picking through the BVH', () => {
  it('finds the same vertices and segments as projecting all of them, at random pointers and views', () => {
    const { vertices, segments } = threadAndKnurl();
    const width = 1200;
    const height = 800;
    // A fixed seed: the same positions on every run.
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    let compared = 0;
    let found = 0;
    for (let view = 0; view < 6; view += 1) {
      const camera = new PerspectiveCamera(32, width / height, 0.5, 400);
      camera.up.set(0, 0, 1);
      const distance = 25 + random() * 60;
      const angle = random() * Math.PI * 2;
      camera.position.set(12 + distance * Math.cos(angle), distance * Math.sin(angle), 5 + random() * 40);
      camera.lookAt(new Vector3(12 + random() * 6, 0, 5));
      camera.updateMatrixWorld();
      const scratch = new Vector3();
      const project: Project = (x, y, z) => {
        scratch.set(x, y, z).project(camera);
        if (scratch.z < -1 || scratch.z > 1) return null;
        return { x: ((scratch.x + 1) / 2) * width, y: ((1 - scratch.y) / 2) * height, depth: scratch.z };
      };
      for (let i = 0; i < 200; i += 1) {
        const pointer = { x: random() * width, y: random() * height };
        const region = pickFrustum(camera, width, height, pointer, PICK_PIXELS.vertex, 0.01);
        const vertexAll = vertexCandidates(vertices, project, pointer, PICK_PIXELS.vertex);
        const segmentAll = segmentCandidates(segments, project, pointer, PICK_PIXELS.edge);
        expect(nearVertices(vertices, region, project, pointer, PICK_PIXELS.vertex)).toEqual(vertexAll);
        expect(nearSegments(segments, region, project, pointer, PICK_PIXELS.edge)).toEqual(segmentAll);
        compared += 1;
        if (vertexAll.length + segmentAll.length > 0) found += 1;
      }
    }
    // The pointers hit something often enough for the comparison to mean anything.
    expect(compared).toBe(1200);
    expect(found).toBeGreaterThan(150);
  });

  it('finds nothing in an empty body', () => {
    const camera = new PerspectiveCamera();
    const region = pickFrustum(camera, 100, 100, { x: 50, y: 50 }, 8, 0);
    expect(nearVertices(new Float32Array(0), region, topView, { x: 0, y: 0 }, 8)).toEqual([]);
    expect(nearSegments(new Float32Array(0), region, topView, { x: 0, y: 0 }, 6)).toEqual([]);
  });
});

describe('length typed into the dimension field', () => {
  it('reads an angle with its sign and refuses more than half a turn', () => {
    expect(['-12,5', '−90 °', '45°', '0', '180', '270', '-270', '360'].map(parseAngle)).toEqual([-12.5, -90, 45, 0, 180, -90, 90, 0]);
    expect(['361', '-361', '-', '', '10 mm', '1-'].map(parseAngle)).toEqual(Array(6).fill(Number.NaN));
  });

  it('reads a point or a comma and refuses anything else', () => {
    expect(parseLength('32')).toBe(32);
    expect(parseLength('12,5')).toBe(12.5);
    expect(parseLength(' 7.25 mm ')).toBe(7.25);
    expect(parseLength('.5')).toBe(0.5);
    expect(parseLength('1e3')).toBeNaN();
    expect(parseLength('-4')).toBeNaN();
    expect(parseLength('')).toBeNaN();
  });

  it('steps with the arrow keys: 1, 10 with Shift, 0.1 with Alt, never to zero', () => {
    const none = { shiftKey: false, altKey: false };
    expect(stepLength('20', 'ArrowUp', none, '.')).toBe('21');
    expect(stepLength('20', 'ArrowDown', { shiftKey: true, altKey: false }, '.')).toBe('10');
    expect(stepLength('12,5', 'ArrowUp', { shiftKey: false, altKey: true }, ',')).toBe('12,6');
    expect(stepLength('0.3', 'ArrowDown', { shiftKey: false, altKey: true }, '.')).toBe('0.2');
    expect(stepLength('1', 'ArrowDown', none, '.')).toBeNull();
    expect(stepLength('abc', 'ArrowUp', none, '.')).toBeNull();
    expect(stepLength('20', 'Enter', none, '.')).toBeNull();
  });
});
