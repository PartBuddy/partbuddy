import { BoxGeometry } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useStudio, type BodyModel, type Pick } from '../state/store';
import { measureWall } from './wallAt';
import type { WallResult } from '../../../shared/contract';

// The front wall of a box, 2 mm thick, from y -20 to -18.
const geometry = new BoxGeometry(60, 2, 30).translate(0, -19, 15);
geometry.boundsTree = new MeshBVH(geometry);
const bodies = [{ name: 'Box', model: { geometry } }] as unknown as BodyModel[];
const pick = { kind: 'face', body: 0, face: 0, point: [0, -20, 15], normal: [0, -1, 0] } as unknown as Pick;

let answer: (wall: WallResult) => void;
const shown = () => useStudio.getState().measurements;
const answered = async (wall: WallResult) => {
  answer(wall);
  await new Promise((done) => setTimeout(done, 0));
};

describe('the wall under a click', () => {
  beforeEach(() => {
    useStudio.setState({ measurements: [] });
    vi.stubGlobal('window', { partbuddy: { design: { wallAt: () => new Promise<WallResult>((resolve) => (answer = resolve)) } } });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the value of the mesh at once and the exact one in its place', async () => {
    measureWall(bodies, pick);
    expect(shown()).toHaveLength(1);
    expect(shown()[0]?.wall?.exact).toBe(false);
    expect(shown()[0]?.wall?.value).toBeCloseTo(2, 6);
    expect(shown()[0]?.points[1]?.point[1]).toBeCloseTo(-18, 6);
    await answered({ thickness: 2.01, to: [0, -17.99, 15] });
    expect(shown()).toHaveLength(1);
    expect(shown()[0]?.wall).toEqual({ value: 2.01, exact: true });
  });

  it('keeps the value of the mesh where SolidCraft has none, and brings nothing back that was removed', async () => {
    measureWall(bodies, pick);
    await answered(null);
    expect(shown()[0]?.wall?.exact).toBe(false);
    measureWall(bodies, pick);
    useStudio.setState({ measurements: [] });
    await answered({ thickness: 2, to: [0, -18, 15] });
    expect(shown()).toEqual([]);
  });

  it('measures nothing beside the part', () => {
    expect(measureWall(bodies, null)).toBe(false);
    expect(shown()).toEqual([]);
  });

  it('moves the mark along one face while measuring, and only then', () => {
    const on = (x: number): Pick => ({ ...pick, point: [x, -20, 15] });
    const { setHover, setMeasuring } = useStudio.getState();
    setHover(on(1));
    setHover(on(2));
    expect(useStudio.getState().hover).toEqual(on(1));
    setMeasuring(true);
    setHover(on(3));
    expect(useStudio.getState().hover).toEqual(on(3));
    setMeasuring(false);
  });
});
