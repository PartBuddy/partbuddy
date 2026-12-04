import { describe, expect, it } from 'vitest';
import { contextButtons, type ContextState } from '../src/renderer/src/assistant/contextRules';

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
});
