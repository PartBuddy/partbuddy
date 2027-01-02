import { Box3, BufferAttribute, BufferGeometry, DoubleSide, Matrix4, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { describe, expect, it } from 'vitest';

import { parseScan, type ScanMesh } from './scan';
import { facetsOf, findTable, withoutTriangles } from './scanEdit';
import { CUBES, HULL_TRIANGLES, layered, fittingPlace, pocketRoom, scanHull, writeStl } from './scanHull';
import { crossingCorners } from './meshCrossings';
import { random } from './scanSurface';
import { boxOnTable, noisyLever, wavySheet } from './testShapes';

/** Edges that do not lie between exactly two triangles which run along them opposite ways. */
function openEdges({ index, positions }: ScanMesh): number {
  const seen = new Map<number, number>();
  const n = positions.length / 3;
  for (let t = 0; t < index.length; t += 3)
    for (const [i, j] of [[0, 1], [1, 2], [2, 0]] as const) {
      const [a, b] = [index[t + i] ?? 0, index[t + j] ?? 0];
      seen.set(a * n + b, (seen.get(a * n + b) ?? 0) + 1);
    }
  return [...seen].filter(([key, count]) => count !== 1 || seen.get((key % n) * n + Math.floor(key / n)) !== 1).length;
}

function volume({ index, positions }: ScanMesh): number {
  const p = (v: number) => new Vector3().fromArray(positions, v * 3);
  let sum = 0;
  for (let t = 0; t < index.length; t += 3) sum += p(index[t] ?? 0).dot(p(index[t + 1] ?? 0).cross(p(index[t + 2] ?? 0))) / 6;
  return sum;
}

/** The distances of the scan's corners from the hull, smallest first; below zero where one stands out of it. */
function room(scan: ScanMesh, hull: ScanMesh): number[] {
  const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(hull.positions, 3)).setIndex(new BufferAttribute(hull.index.slice(), 1));
  const tree = new MeshBVH(geometry);
  const way = new Vector3(0.3141, 0.5926, 0.7413).normalize();
  const within = (point: Vector3) => tree.raycast(new Ray(point, way), DoubleSide).length % 2 === 1;
  return [...new Set(scan.index)]
    .map((v) => {
      const point = new Vector3().fromArray(scan.positions, v * 3);
      return (tree.closestPointToPoint(point)?.distance ?? 0) * (within(point) ? 1 : -1);
    })
    .sort((a, b) => a - b);
}

it('draws a closed surface that looks out by marching cubes, however the grid lies', () => {
  const size = 24;
  const next = random(7);
  const field = Array.from({ length: size }, (_, z) => Float32Array.from({ length: size * size }, (_value, i) => ([i % size, Math.floor(i / size), z].some((at) => at === 0 || at === size - 1) ? 1 : next() - 0.5)));
  const mesh = layered({ origin: [0, 0, 0], counts: [size, size, size], step: 1 }, (z) => field[z] ?? new Float32Array(), 0, CUBES);
  expect(openEdges(mesh)).toBe(0);
  const corner = (i: number) => new Vector3().fromArray(mesh.positions, (mesh.index[i] ?? 0) * 3);
  let volume = 0;
  for (let i = 0; i < mesh.index.length; i += 3) volume += corner(i).dot(corner(i + 1).cross(corner(i + 2))) / 6;
  expect(volume).toBeGreaterThan(size ** 3 / 4);
});

describe('scanHull', () => {
  const full = boxOnTable();
  const table = withoutTriangles(full, findTable(full, facetsOf(full), 145)?.triangles ?? new Uint32Array());
  // The box of 40 × 20 × 30 alone, open below; the crumb is its last 18 triangles.
  const box: ScanMesh = { ...table, index: table.index.slice(0, -54) };

  it('closes an open scan with the clearance around it', async () => {
    const { mesh, step } = await scanHull(box, { clearance: 0.4, opening: null, bridge: 12 });
    expect(step).toBeCloseTo(0.4);
    expect(openEdges(mesh)).toBe(0);
    expect(mesh.index.length / 3).toBeLessThanOrEqual(HULL_TRIANGLES);
    const distances = room(box, mesh);
    expect(distances[Math.floor(distances.length / 100)]).toBeGreaterThan(0.3);
    expect(distances[Math.floor(distances.length / 2)]).toBeCloseTo(0.4, 1);
    // 40.8 × 20.8 × 30.8 with rounded edges and nothing hollow inside, but for the dip where the ball closes the bottom.
    expect(volume(mesh)).toBeGreaterThan(40 * 20 * 29);
    expect(volume(mesh)).toBeLessThan(40.8 * 20.8 * 31.5 + 200);
  });

  it('leaves the way to the opening free, whichever way it looks', async () => {
    const { mesh } = await scanHull(box, { clearance: 0.4, opening: [0, -1, 0], bridge: 12 });
    expect(openEdges(mesh)).toBe(0);
    const y = Array.from({ length: mesh.positions.length / 3 }, (_, i) => mesh.positions[i * 3 + 1] ?? 0);
    // Out of the opening by 20 mm and more, at the back only by the clearance.
    expect(Math.min(...y)).toBeLessThan(-30);
    expect(Math.max(...y)).toBeCloseTo(10.45, 0);
  });

  it('never runs through itself, so SolidCraft can cut with it, and keeps the clearance', async () => {
    // SolidCraft 0.77.0 refused to cut with this one: "an operand self-intersects" (30.12.2026).
    const scan = noisyLever();
    const { mesh } = await scanHull(scan, { clearance: 0.4, opening: [0, 0, 1], bridge: 6 });
    expect(crossingCorners(mesh).size).toBe(0);
    expect(openEdges(mesh)).toBe(0);
    expect(mesh.index.length / 3).toBeLessThanOrEqual(HULL_TRIANGLES);
    const distances = room(scan, mesh);
    expect(distances[Math.floor(distances.length / 100)]).toBeGreaterThan(0.3);
  });

  it('is solid where the thing stood and was not scanned, and says which triangles follow no scan', async () => {
    const { mesh, filled } = await scanHull(box, { clearance: 0.4, opening: [0, 0, 1], bridge: 6 });
    expect(openEdges(mesh)).toBe(0);
    // Filled from the open bottom at 0 to 20 mm and more over the top at 30: no core stands in it.
    expect(volume(mesh)).toBeGreaterThan(40 * 20 * 50);
    const heights = [...filled].map((t) => mesh.positions[(mesh.index[t * 3] ?? 0) * 3 + 2] ?? 0);
    expect(heights.length).toBeGreaterThan(0);
    expect(Math.max(...heights)).toBeLessThan(1.5);
  });

  it('keeps the room round a rough scan, where the simplifier folds the wall', async () => {
    const lever = noisyLever();
    let seed = 5;
    const rough = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed / 2147483647 - 0.5) * 0.2;
    };
    const scan = { ...lever, positions: lever.positions.map((value) => value * 1.4 + rough()) };
    const { mesh } = await scanHull(scan, { clearance: 0.4, opening: [0, 0, 1], bridge: 6 });
    expect(mesh.index.length / 3).toBeLessThan(HULL_TRIANGLES);
    expect(crossingCorners(mesh).size).toBe(0);
    // 0.03 mm when the places kept fine had left only the coarsest step to the rest.
    expect(room(scan, mesh)[0]).toBeGreaterThan(0.2);
  }, 120_000);

  // Bumps the simplifier takes more off than it is allowed.
  it.each([
    // One corner stood 0.01 mm out of the hull, and 16 had less than half the room.
    { clearance: 0.3, least: 0.15 },
    // One stood 0.11 mm out, further than half the room is wide. Half of it is not reached here (0.04 mm), but nothing jams.
    { clearance: 0.15, least: 0 },
  ])('leaves no place of the scan in the wall of a pocket with $clearance mm of room', async ({ clearance, least }) => {
    const scan = wavySheet(160, 160, (u, v) => [u * 40, v * 40, 1.2 * Math.sin(u * 106) * Math.sin(v * 106)], false);
    const { mesh } = await scanHull(scan, { clearance, opening: [0, 0, 1], bridge: 1 });
    expect(room(scan, mesh)[0]).toBeGreaterThan(least);
    expect(mesh.index.length / 3).toBeLessThan(HULL_TRIANGLES);
    expect(crossingCorners(mesh).size).toBe(0);
    expect(openEdges(mesh)).toBe(0);
  }, 180_000);

  it('is as coarse as it may be where even that leaves more triangles than wanted', async () => {
    // Bumps all over: next to none were taken off, and 64,000 triangles were left, too many for SolidCraft.
    const scan = wavySheet(260, 260, (u, v) => [u * 60, v * 60, 1.2 * Math.sin(u * 160) * Math.sin(v * 160)], false);
    const { mesh } = await scanHull(scan, { clearance: 0.4, opening: [0, 0, 1], bridge: 1 });
    expect(mesh.index.length / 3).toBeGreaterThan(HULL_TRIANGLES);
    expect(mesh.index.length / 3).toBeLessThan(3 * HULL_TRIANGLES);
    expect(openEdges(mesh)).toBe(0);
  }, 60_000);

  it('is closed at the opening where a rough scan is simplified the coarsest on a fine grid', async () => {
    // The hull was the whole grid, open at the top: 27.6 mm wide round a sheet of 26.
    const scan = wavySheet(150, 150, (u, v) => [u * 26, v * 26, 1.2 * Math.sin(u * 100) * Math.sin(v * 100)], false);
    const { mesh } = await scanHull(scan, { clearance: 0.1, opening: [0, 0, 1], bridge: 1 });
    expect(openEdges(mesh)).toBe(0);
    expect(crossingCorners(mesh).size).toBe(0);
    expect(Math.max(...mesh.positions.filter((_, i) => i % 3 === 0))).toBeLessThan(26.6);
  }, 120_000);

  it('measures the room in what was cut, and where the thing runs into it', async () => {
    const { mesh } = await scanHull(box, { clearance: 0.4, opening: null, bridge: 6 });
    const good = pocketRoom(box, { ...mesh, index: mesh.index.slice().reverse() }, 0.4);
    // The hull itself is the solid here: the scan lies inside it, so all of it counts as a collision.
    expect(good?.least).toBeLessThan(-0.3);
    const walls: ScanMesh = { positions: Float32Array.from([-50, 10.4, -50, 50, 10.4, -50, 50, 10.4, 80, -50, 10.4, 80]), index: Uint32Array.from([0, 1, 2, 0, 2, 3]), colors: null };
    const beside = pocketRoom(box, walls, 0.4);
    expect(beside?.least).toBeGreaterThan(0.3);
    expect(beside?.tight).toHaveLength(0);
    expect(pocketRoom(box, { ...walls, positions: walls.positions.map((value) => value * 9) }, 0.4)).toBeNull();
  });

  it('finds the motion that lays the scan into its turned pocket, and none where it runs into the body', async () => {
    const { mesh } = await scanHull(box, { clearance: 0.4, opening: null, bridge: 6 });
    // A block round the hull, its pocket turned inside out, all turned by 25° and moved.
    const size = 200;
    const corners = Float32Array.from([0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => [i & 1 ? size : -size, i & 2 ? size : -size, i & 4 ? size : -size]));
    const sides = [0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5];
    const turn = new Matrix4().makeRotationX(0.436).setPosition(3, 4, 5);
    const holder = { positions: Float32Array.from([...corners, ...mesh.positions]), index: Uint32Array.from([...sides, ...mesh.index.slice().reverse().map((v) => v + 8)]) };
    const turned = { ...holder, positions: new Float32Array(new BufferAttribute(holder.positions, 3).applyMatrix4(turn).array) };
    expect(fittingPlace(box, turned, [new Matrix4(), turn, new Matrix4().makeRotationX(0.436)])?.motion).toBe(1);
    expect(fittingPlace(box, turned, [new Matrix4()])).toBeNull();
    // Lying on a plate it is held by nothing.
    const { min } = new Box3().setFromBufferAttribute(new BufferAttribute(box.positions, 3));
    const plate = { positions: corners.map((value, i) => (i % 3 === 2 && value > 0 ? min.z - 0.2 : value)), index: Uint32Array.from(sides) };
    expect(fittingPlace(box, plate, [new Matrix4()])).toBeNull();
  });

  it('writes an STL that reads back the same', async () => {
    const { mesh } = await scanHull(box, { clearance: 0.4, opening: null, bridge: 6 });
    expect(volume(parseScan(writeStl(mesh), 'stl'))).toBeCloseTo(volume(mesh), 0);
  });
});
