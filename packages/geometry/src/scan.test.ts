import { describe, expect, it } from 'vitest';

import { parseScan, parseScan3mf, ScanError } from './scan';
import { writePly } from './scanEdit';

const text = (value: string) => new TextEncoder().encode(value);

/** Two triangles of a square, as an STL writes them: six corners of their own. */
function squareStl(): Uint8Array {
  const corners = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, -0, 1, 0];
  const bytes = new Uint8Array(84 + 2 * 50);
  const view = new DataView(bytes.buffer);
  view.setUint32(80, 2, true);
  corners.forEach((value, i) => { view.setFloat32(84 + Math.floor(i / 9) * 50 + 12 + (i % 9) * 4, value, true); });
  return bytes;
}

describe('parseScan', () => {
  it('welds the corners of an STL', () => {
    const mesh = parseScan(squareStl(), 'stl');
    expect(mesh.positions.length / 3).toBe(4);
    expect([...mesh.index]).toEqual([0, 1, 2, 0, 2, 3]);
    expect(mesh.colors).toBeNull();
  });

  it('reads a view into a larger buffer', () => {
    const stl = squareStl();
    const larger = new Uint8Array(stl.length + 20);
    larger.set(stl, 8);
    expect(parseScan(larger.subarray(8, 8 + stl.length), 'stl').index.length).toBe(6);
  });

  it('keeps the colours of a PLY and leaves broken triangles out', () => {
    const mesh = parseScan(
      text(
        'ply\nformat ascii 1.0\nelement vertex 5\nproperty float x\nproperty float y\nproperty float z\nproperty uchar red\nproperty uchar green\nproperty uchar blue\nelement face 3\nproperty list uchar int vertex_indices\nend_header\n' +
          '0 0 0 255 0 0\n1 0 0 255 0 0\n0 1 0 0 0 255\nnan 0 0 0 0 0\n0 0 0 0 255 0\n3 0 1 2\n3 0 1 3\n3 0 4 1\n',
      ),
      'ply',
    );
    expect(mesh.index.length).toBe(3);
    expect([...(mesh.colors ?? [])].slice(0, 3)).toEqual([1, 0, 0]);
  });

  it('puts the parts of an OBJ together', () => {
    const mesh = parseScan(text('o a\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\no b\nv 1 1 0\nf 2 4 3\n'), 'obj');
    expect(mesh.positions.length / 3).toBe(4);
    expect(mesh.index.length).toBe(6);
  });

  it('says when a file has no surface', () => {
    const points = text('ply\nformat ascii 1.0\nelement vertex 1\nproperty float x\nproperty float y\nproperty float z\nend_header\n0 0 0\n');
    expect(() => parseScan(points, 'ply')).toThrow(expect.objectContaining({ reason: 'points' }) as Error);
    expect(() => parseScan(text('v 0 0 0\n'), 'obj')).toThrow(ScanError);
  });

  it('says when a file is cut off or something else than its name says', () => {
    const stl = squareStl();
    const ply = writePly(parseScan(stl, 'stl'));
    const many = stl.slice();
    new DataView(many.buffer).setUint32(80, 0xffffffff, true);
    const facesMissing = text('ply\nformat ascii 1.0\nelement vertex 3\nproperty float x\nproperty float y\nproperty float z\nelement face 1\nproperty list uchar int vertex_indices\nend_header\n0 0 0\n1 0 0\n0 1 0\n');
    for (const [bytes, format] of [[text(''), 'ply'], [text(''), 'stl'], [stl.slice(0, 120), 'stl'], [many, 'stl'], [ply, 'stl'], [ply.slice(0, -5), 'ply'], [facesMissing, 'ply']] as const)
      expect(() => parseScan(bytes, format)).toThrow(expect.objectContaining({ reason: 'broken' }) as Error);
    expect(() => parseScan3mf(ply)).toThrow(expect.objectContaining({ reason: 'broken' }) as Error);
    expect(parseScan(text('solid a\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid a\n'), 'stl').index.length).toBe(3);
  });
});
