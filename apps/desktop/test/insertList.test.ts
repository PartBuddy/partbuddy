import { describe, expect, it } from 'vitest';

import { firstLayerOf, insertLines, insertSection, insertSteps, pauseBefore, type PrintedPocket } from '../src/main/print/insertList';

const P1S = { nozzle: 0.4, layer: 0.2 };
const nut = (height: number | undefined, lies: PrintedPocket['lies'] = 'covered', body = 'Case'): PrintedPocket => ({ kind: 'nutTrap', body, sizes: { size: 'M3', flats: 5.7, depth: 2.6 }, lies, height });

describe('the layer to pause before for a pocket the print closes over', () => {
  it('takes half the nozzle as the first layer, whatever the layer height', () => {
    expect([0.2, 0.4, 0.6, 0.8].map((nozzle) => firstLayerOf({ nozzle }))).toEqual([0.1, 0.2, 0.3, 0.4]);
  });

  it('pauses before the layer after the one that ends on the rim', () => {
    // Layers end at 0.2, 0.4, …: the 37th at 7.4 mm is the last open one.
    expect(pauseBefore(7.4, 0.2, 0.2)).toEqual({ before: 38, z: 7.6, short: 0 });
    expect(pauseBefore(0.6, 0.2, 0.2)).toEqual({ before: 4, z: 0.8, short: 0 });
    // A first layer of its own height: 0.2, then 0.28 each; the 11th ends at 3 mm.
    expect(pauseBefore(3, 0.28, 0.2)).toEqual({ before: 12, z: 3.28, short: 0 });
    expect(pauseBefore(0.1 + 20 * 0.06, 0.06, 0.1)).toEqual({ before: 22, z: 1.36, short: 0 });
  });

  it('is not moved a layer by the rounding of a height on the grid', () => {
    expect(pauseBefore(0.2 + 0.4, 0.2, 0.2).before).toBe(4);
    expect(pauseBefore(7.3999999999, 0.2, 0.2).before).toBe(38);
    expect(pauseBefore(7.4000000001, 0.2, 0.2)).toEqual({ before: 38, z: 7.6, short: 0 });
    expect(pauseBefore(0.1 + 0.2 + 0.1, 0.1, 0.1).before).toBe(5);
  });

  it('counts a layer as open while its middle lies under the rim, and says how much shallower the pocket prints', () => {
    // 0.06 mm over the 37th layer: the 38th is cut at 7.5 mm, over the rim, so it closes the pocket 0.06 mm early.
    expect(pauseBefore(7.46, 0.2, 0.2)).toEqual({ before: 38, z: 7.6, short: 0.06 });
    expect(pauseBefore(7.5, 0.2, 0.2)).toEqual({ before: 38, z: 7.6, short: 0.1 });
    // Past the middle the 38th layer is still open, and the pocket prints deeper, which harms nothing.
    expect(pauseBefore(7.52, 0.2, 0.2)).toEqual({ before: 39, z: 7.8, short: 0 });
    // In the first layers: cut at half the first layer, then half a layer under each top.
    expect(pauseBefore(0.15, 0.2, 0.2)).toEqual({ before: 2, z: 0.4, short: 0 });
    expect(pauseBefore(0.05, 0.2, 0.2)).toEqual({ before: 1, z: 0.2, short: 0.05 });
  });
});

describe('the list of parts to put in', () => {
  it('makes one line of like parts that go in at the same time, pauses first and lowest first', () => {
    const steps = insertSteps([nut(undefined, 'open'), nut(7.4), nut(3), nut(7.4), { kind: 'magnet', body: 'Lid', sizes: { diameter: 8, height: 3 }, lies: 'enclosed' }], P1S);
    expect(steps.map((step) => [step.lies, step.count, step.pause?.before])).toEqual([
      ['covered', 1, 16],
      ['covered', 2, 38],
      ['enclosed', 1, undefined],
      ['open', 1, undefined],
    ]);
    // A pocket closed over whose height is not known gets no layer.
    expect(insertSteps([nut(undefined)], P1S)).toMatchObject([{ lies: 'enclosed' }]);
  });

  it('words the steps in both languages, with how the layers were counted', () => {
    const pockets: PrintedPocket[] = [nut(7.4), nut(7.4), nut(7.46, 'covered', 'Lid'), { kind: 'insertSeat', body: 'Case', sizes: { size: 'M3', diameter: 4, depth: 6.7 }, lies: 'open' }, { kind: 'magnet', body: 'Lid', sizes: { diameter: 8, height: 3 }, lies: 'enclosed' }];
    expect(insertLines(insertSteps(pockets, P1S), P1S, 'de')).toEqual({
      heading: 'Einlegeteile',
      lines: [
        'Pause vor Lage 38 (Z = 7,6 mm): 2 × Mutter M3 in Case einlegen; die Tasche ist bis 7,4 mm offen',
        'Pause vor Lage 38 (Z = 7,6 mm): 1 × Mutter M3 in Lid einlegen; die Tasche ist bis 7,46 mm offen und wird 0,06 mm flacher gedruckt als gezeichnet, das Teil darf also nicht überstehen',
        '1 × Magnet 8 × 3 mm in Lid: Der Druck verschließt die Tasche, und sie öffnet nicht nach oben; die Pausenlage im Slicer bestimmen',
        'Nach dem Druck einsetzen: 1 × Einschmelzmutter M3 in Case',
        'Lagen gezählt wie im Slicer, mit 0,2 mm Erstlage und 0,2 mm Lagenhöhe; bei variabler Lagenhöhe oder Raft gilt nur die Höhe Z.',
      ],
    });
    const english = insertLines(insertSteps(pockets, P1S), P1S, 'en');
    expect(english?.lines[0]).toBe('Pause before layer 38 (Z = 7.6 mm): put in 2 × nut M3 in Case; the pocket is open up to 7.4 mm');
    expect(english?.lines.at(-1)).toBe('Layers as the slicer counts them, with a first layer of 0.2 mm and 0.2 mm layers; with variable layer height or a raft only the height Z holds.');
  });

  it('gives open pockets no layer, and a design without pockets no list', () => {
    expect(insertLines(insertSteps([nut(undefined, 'open'), nut(undefined, 'open')], P1S), P1S, 'en')).toEqual({ heading: 'Parts to put in', lines: ['After printing: put in 2 × nut M3 in Case'] });
    expect(insertLines([], P1S, 'en')).toBeNull();
    expect(insertSection(undefined, P1S, 'de')).toEqual([]);
    expect(insertSection([nut(undefined, 'open', 'Case\n<b>')], P1S, 'de')).toEqual(['', '## Einlegeteile', '', '- Nach dem Druck einsetzen: 1 × Mutter M3 in Case b']);
  });
});
