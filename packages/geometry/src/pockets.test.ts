import { describe, expect, it } from 'vitest';

import { pocketsAsPrinted, type InsertPocket } from './pockets';
import { boxesBody } from './testShapes';

// A plate 10 mm thick; the pocket's opening is in the middle of its top. Two sides of the plate stand for the pocket's own faces.
const pocket = (more: Partial<InsertPocket> = {}): InsertPocket => ({ kind: 'nutTrap', body: 'Case', sizes: { size: 'M3' }, top: [20, 15, 10], axis: [0, 0, 1], faces: ['F1:-x', 'F1:+x'], ...more });
const plate = (printFace?: string) => ({ ...boxesBody('Case', [[[0, 0, 0], [40, 30, 10]]]), printFace });
/** The same with 1.2 mm more printed onto it, over the pocket: one solid, as a union comes from SolidCraft. */
const lidded = (printFace?: string) => ({ ...boxesBody('Case', [[[0, 0, 0], [40, 30, 11.2]]]), printFace });

describe('pockets for bought parts as their body prints', () => {
  it('reads a pocket nothing lies over as open, to fill after the print', () => {
    expect(pocketsAsPrinted([pocket()], [plate()])).toEqual([{ kind: 'nutTrap', body: 'Case', sizes: { size: 'M3' }, lies: 'open' }]);
    // Lying on its side it is open all the same.
    expect(pocketsAsPrinted([pocket()], [plate('F1:-x')])).toMatchObject([{ lies: 'open' }]);
  });

  it('gives a pocket the print closes over the height of its rim over the bed, as designed and on a print face', () => {
    expect(pocketsAsPrinted([pocket()], [lidded()])).toEqual([{ kind: 'nutTrap', body: 'Case', sizes: { size: 'M3' }, lies: 'covered', height: 10 }]);
    expect(pocketsAsPrinted([pocket()], [lidded('F1:-z')])).toMatchObject([{ lies: 'covered', height: 10 }]);
    // Turned over onto its lid, the pocket opens downwards; on its side, sideways: closed, but no layer follows from its rim.
    expect(pocketsAsPrinted([pocket()], [lidded('F1:+z')])).toMatchObject([{ lies: 'enclosed' }]);
    expect(pocketsAsPrinted([pocket()], [lidded('F1:-x')])).toEqual([{ kind: 'nutTrap', body: 'Case', sizes: { size: 'M3' }, lies: 'enclosed' }]);
  });

  it('counts the bed of a piece printed as one, and a cover that is another body of it', () => {
    const base = { ...boxesBody('Case', [[[0, 0, 4], [40, 30, 10]]]), group: 'Case' };
    const foot = { ...boxesBody('Foot', [[[0, 0, 0], [40, 30, 3.6]]]), group: 'Case' };
    const lid = { ...boxesBody('Lid', [[[0, 0, 10.4], [40, 30, 12]]]), group: 'Case' };
    // The lid starts 0.4 mm over the rim: the pocket is open at its rim.
    expect(pocketsAsPrinted([pocket()], [base, foot, lid])).toMatchObject([{ lies: 'open' }]);
    const onRim = { ...boxesBody('Lid', [[[0, 0, 10], [40, 30, 12]]]), group: 'Case' };
    expect(pocketsAsPrinted([pocket()], [base, foot, onRim])).toMatchObject([{ lies: 'covered', height: 10 }]);
    // By itself the base stands on its own lowest point.
    expect(pocketsAsPrinted([pocket()], [boxesBody('Case', [[[0, 0, 4], [40, 30, 11]]])])).toMatchObject([{ lies: 'covered', height: 6 }]);
  });

  it('leaves out a pocket whose place no longer lies at its faces, or whose body is gone', () => {
    expect(pocketsAsPrinted([pocket({ top: [20, 15, 14] })], [lidded()])).toEqual([]);
    expect(pocketsAsPrinted([pocket({ faces: ['F9:bore'] })], [lidded()])).toEqual([]);
    expect(pocketsAsPrinted([pocket({ body: 'Gone' })], [lidded()])).toEqual([]);
  });
});
