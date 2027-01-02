import { describe, expect, it } from 'vitest';

import { fieldPoints } from '../src/main/solidcraft/evenRim';

const plane = { origin: [0, 0, 3], x_dir: [1, 0, 0], y_dir: [0, 1, 0] };
const corners = (...at: [number, number][]) => at.map((start_at, i) => ({ id: `l${String(i)}`, type: 'line', start_at, end_at: at[(i + 1) % at.length] }));
const circle = (x: number, y: number, radius: number) => ({ id: `c${String(x)}`, type: 'circle', center_at: [x, y], radius });
const face = (...curves: object[]) => ({ id: 1, name: 'Sketch1', world_plane: plane, curves });
const plate = corners([0, 0], [80, 0], [80, 50], [0, 50]);

describe('the part of a face an even rim leaves for cells (FM-3)', () => {
  it('is one part beside a hole near the edge, never the strip between hole and edge', () => {
    // The hole's rim (9 mm round 70, 25) runs into the edge's (x = 76): one point, 4 mm and more from both.
    const points = fieldPoints(face(...plate, circle(70, 25, 5)), 4);
    expect(points).toHaveLength(1);
    const [x = 0, y = 0] = points[0] ?? [];
    expect(Math.min(x, 80 - x, y, 50 - y, Math.hypot(x - 70, y - 25) - 5)).toBeGreaterThan(4);
  });

  it('names each part where holes divide the face, and none where it is too narrow or not readable', () => {
    const divided = fieldPoints(face(...plate, circle(40, 25, 22)), 4);
    expect(divided.map(([x]) => x < 40).sort()).toEqual([false, true]);
    expect(fieldPoints(face(...plate), 25)).toEqual([]);
    expect(fieldPoints(face(...plate, { id: 'x1', type: 'helix' }), 4)).toEqual([]);
  });

  it('names both parts where the neck between two holes is just twice the rim', () => {
    const points = fieldPoints(face(...plate, circle(40, 12.5, 5), { ...circle(40, 37.5, 5), id: 'c2' }), 7.5);
    expect(points.map(([x]) => x < 40).sort()).toEqual([false, true]);
  });

  it('looks over a plate of 300 holes without holding the app up', () => {
    const holes = Array.from({ length: 300 }, (_, i) => ({ ...circle(5 + (i % 20) * 10, 5 + Math.floor(i / 20) * 10, 3), id: `h${String(i)}` }));
    const start = performance.now();
    expect(fieldPoints(face(...corners([0, 0], [200, 0], [200, 150], [0, 150]), ...holes), 3)).toEqual([]);
    expect(fieldPoints(face(...corners([0, 0], [300, 0], [300, 150], [0, 150]), ...holes), 3)).toHaveLength(1);
    // Took 5 s a look; now about a tenth of one. Wide, for a machine under load.
    expect(performance.now() - start).toBeLessThan(3000);
  });

  it('keeps out of a notch, also when the picked face is taller than wide', () => {
    const points = fieldPoints(face(...corners([0, 0], [70, 0], [70, 25], [25, 25], [25, 90], [0, 90])), 4);
    expect(points).toHaveLength(1);
    expect(fieldPoints(face(circle(0, 0, 30)), 4)).toHaveLength(1);
  });
});
