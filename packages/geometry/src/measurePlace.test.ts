import { BoxGeometry, type BufferGeometry, CylinderGeometry, LatheGeometry, Matrix4, Vector2 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { describe, expect, it } from 'vitest';

import { placeHolds, placeOn, type MeasurePlace } from './measurePlace';

const withTree = <G extends BufferGeometry>(geometry: G): G => {
  geometry.boundsTree = new MeshBVH(geometry);
  return geometry;
};
/** 40 × 20 × 10 mm round the origin. */
const block = () => withTree(new BoxGeometry(40, 20, 10));
const placed = (found: ReturnType<typeof placeOn>): MeasurePlace => {
  if ('miss' in found) throw new Error(found.miss);
  return found;
};
const near = (a: number[], b: number[]) => {
  a.forEach((value, i) => {
    expect(value).toBeCloseTo(b[i] ?? NaN, 3);
  });
};

describe('the place of a size on the model', () => {
  it('takes the whole size along an axis between two points opposite each other', () => {
    const { from, to, along } = placed(placeOn(block(), { axis: 'x' }));
    expect(from[0]).toBe(-20);
    expect(to[0]).toBe(20);
    expect(from.slice(1)).toEqual(to.slice(1));
    expect(along).toEqual([1, 0, 0]);
  });

  it('moves roughly named ends along their line onto the surface', () => {
    const { from, to } = placed(placeOn(block(), { from: [-22, 3, 1], to: [18.5, 3, 1] }));
    near(from, [-20, 3, 1]);
    near(to, [20, 3, 1]);
  });

  it('takes an edge, where the line only runs along the surface', () => {
    const { from, to } = placed(placeOn(block(), { from: [-20, -10, 5], to: [20, -10, 5] }));
    near(from, [-20, -10, 5]);
    near(to, [20, -10, 5]);
  });

  it('takes a diameter', () => {
    const { from, to } = placed(placeOn(withTree(new CylinderGeometry(15, 15, 30, 128)), { from: [-14, 2, 0], to: [14, 2, 0] }));
    expect(to[0] - from[0]).toBeCloseTo(30, 1);
  });

  it('gives no place where the surface is too far, and says how far', () => {
    expect(placeOn(block(), { from: [-30, 3, 1], to: [20, 3, 1] })).toEqual({ miss: 'from', off: 10 });
    expect(placeOn(block(), { from: [-20, 3, 1], to: [0, 3, 1] })).toMatchObject({ miss: 'to' });
    expect(placeOn(block(), { from: [1, 1, 1], to: [1, 1, 1] })).toMatchObject({ miss: 'short' });
  });

  it('gives no place between two walls about as near', () => {
    // The wall is 2 mm thick and the place named in its middle.
    expect(placeOn(withTree(new BoxGeometry(2, 40, 40)), { from: [-0.1, 0, 0], to: [30, 0, 0] })).toMatchObject({ miss: 'unsure' });
  });

  it('finds a place named as the scan lay before it was put into a body', () => {
    // Turned upright and moved, as a pin put into its holder.
    const pose = new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 31, 24);
    const pin = new CylinderGeometry(4, 4, 50, 128);
    pin.applyMatrix4(pose);
    withTree(pin);
    const wish = { from: [-3.97, 20, 0] as [number, number, number], to: [3.97, 20, 0] as [number, number, number] };
    expect(placeOn(pin, wish)).toHaveProperty('miss');
    const { from, to } = placed(placeOn(pin, wish, pose));
    near(from, [-4, 31, 44]);
    near(to, [4, 31, 44]);
    // One named as it lies now is taken as it is, and one that fits neither way still gets none.
    near(placed(placeOn(pin, { from: [-4, 31, 30], to: [4, 31, 30] }, pose)).from, [-4, 31, 30]);
    expect(placeOn(pin, { from: [-20, 20, 0], to: [20, 20, 0] }, pose)).toMatchObject({ miss: 'from' });
  });

  it('gives no place where a scan laid elsewhere since has another size there than before', () => {
    // 10 mm across up to 30, 8 above, then moved up by 20: what was named at 40 is thin as it lay and thick as it lies.
    const pin = withTree(new LatheGeometry([new Vector2(0, 0), new Vector2(5, 0), new Vector2(5, 30), new Vector2(4, 30), new Vector2(4, 60), new Vector2(0, 60)], 128).rotateX(Math.PI / 2).translate(0, 0, 20));
    const up = new Matrix4().makeTranslation(0, 0, 20);
    expect(placeOn(pin, { from: [-4, 0, 40], to: [4, 0, 40] }, up)).toMatchObject({ miss: 'laid' });
    // The same size either way is no guess.
    expect(placeOn(pin, { from: [-5, 0, 22], to: [5, 0, 22] }, up)).not.toHaveProperty('miss');
    // The whole size along an axis of the view is another one once it was turned.
    const turned = new Matrix4().makeRotationY(Math.PI / 2);
    expect(placeOn(block(), { axis: 'x' }, turned)).toMatchObject({ miss: 'laid' });
    expect(placeOn(block(), { axis: 'x' }, up)).not.toHaveProperty('miss');
  });

  it('no longer holds once the body moved or grew', () => {
    const place = placed(placeOn(block(), { from: [-20, 3, 1], to: [20, 3, 1] }));
    expect(placeHolds(block(), place)).toBe(true);
    const moved = new BoxGeometry(40, 20, 10);
    moved.translate(3, 0, 0);
    expect(placeHolds(withTree(moved), place)).toBe(false);
    const all = placed(placeOn(block(), { axis: 'x' }));
    expect(placeHolds(block(), all, 'x')).toBe(true);
    expect(placeHolds(withTree(new BoxGeometry(44, 20, 10)), all, 'x')).toBe(false);
  });
});
