import { describe, expect, it } from 'vitest';
import { contextButtons, nextOf, type ContextState } from '../src/renderer/src/assistant/contextRules';

const base: ContextState = { bodies: [], open: new Set(), status: null, findings: 0, parameters: null, slicer: null };

describe('contextButtons', () => {
  it('offers nothing for an empty part or while the check measures', () => {
    expect(contextButtons(base)).toEqual([]);
    expect(contextButtons({ ...base, bodies: [{ name: 'Lid', kind: 'model' }] })).toEqual([]);
  });

  it('offers to convert a closed mesh, and nothing for its sizes', () => {
    const state = { ...base, bodies: [{ name: 'Lid', kind: 'mesh' as const }], parameters: 0, status: 'warn' as const };
    expect(contextButtons(state)).toEqual([{ kind: 'convert', body: 'Lid' }]);
    // Open, or not measured yet: converting would be refused.
    expect(contextButtons({ ...state, open: new Set(['Lid']) })).toEqual([]);
    expect(contextButtons({ ...state, status: null })).toEqual([]);
  });

  it('offers to repair an open imported part first, then its sizes', () => {
    const state = { ...base, bodies: [{ name: 'Case', kind: 'imported' as const }], open: new Set(['Case']), parameters: 0, status: 'block' as const, findings: 2 };
    expect(contextButtons(state)).toEqual([{ kind: 'repair', body: 'Case' }, { kind: 'ask', ask: 'fixFindings' }, { kind: 'ask', ask: 'parameters' }]);
  });

  it('offers no sizes for a part that has parameters, or before they are read', () => {
    const bodies = [{ name: 'Case', kind: 'imported' as const }];
    expect(contextButtons({ ...base, bodies, parameters: 3 })).toEqual([]);
    expect(contextButtons({ ...base, bodies, parameters: null })).toEqual([]);
  });

  it('offers the slicer and the export once the part is green', () => {
    const state = { ...base, bodies: [{ name: 'Lid', kind: 'model' as const }], status: 'ready' as const, slicer: { id: 'orca', name: 'OrcaSlicer' } };
    expect(contextButtons(state)).toEqual([{ kind: 'slicer', id: 'orca', name: 'OrcaSlicer' }, { kind: 'export' }]);
    expect(contextButtons({ ...state, slicer: null })).toEqual([{ kind: 'export' }]);
  });

  it('keeps to three', () => {
    const state = { ...base, bodies: [{ name: 'Case', kind: 'imported' as const }, { name: 'Lid', kind: 'mesh' as const }], open: new Set(['Case']), status: 'warn' as const, findings: 1, parameters: 0 };
    expect(contextButtons(state).map((button) => button.kind)).toEqual(['repair', 'convert', 'ask']);
  });

  it("gives the assistant's suggestion the last place", () => {
    const state = { ...base, bodies: [{ name: 'Lid', kind: 'model' as const }], status: 'ready' as const, slicer: { id: 'orca', name: 'OrcaSlicer' }, suggestion: 'Rand um 1 mm erhöhen' };
    expect(contextButtons(state).map((button) => button.kind)).toEqual(['slicer', 'export', 'suggest']);
    expect(contextButtons({ ...state, status: 'warn', findings: 1, open: new Set(), bodies: [{ name: 'Case', kind: 'imported' }], parameters: 0 }).map((button) => button.kind)).toEqual(['ask', 'ask', 'suggest']);
  });
});

describe('nextOf', () => {
  it('takes the last line "Next:" out of the answer', () => {
    expect(nextOf('Der Deckel ist fertig.\n\nNext: Lasche 2 mm breiter machen')).toEqual({ text: 'Der Deckel ist fertig.', next: 'Lasche 2 mm breiter machen' });
    expect(nextOf('Done.\n**Next:** Add a fillet to the rim  \n')).toEqual({ text: 'Done.', next: 'Add a fillet to the rim' });
  });

  it('leaves an answer without it, or with "Next:" inside, as it is', () => {
    expect(nextOf('Done.')).toEqual({ text: 'Done.', next: null });
    expect(nextOf('Next: this is the first line\nand more follows')).toEqual({ text: 'Next: this is the first line\nand more follows', next: null });
  });
});
