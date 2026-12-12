import { describe, expect, it } from 'vitest';

import { OFFER_LIMITS, offerKey, offers, selectionKind, type OfferPlace, type OfferState } from '../src/renderer/src/commands/offers';

const base: OfferState = { bodies: [], open: new Set(), status: null, findings: 0, parameters: null, slicer: null, project: true, bodyCount: 1, selection: 'none', section: false };
const keys = (state: OfferState, place: OfferPlace, enabled?: (id: string) => boolean) => offers(state, place, enabled).map(offerKey);

describe('offers (UI 2027, A9)', () => {
  it('starts an empty project with describe, template, import and sketch, two in the empty work area', () => {
    const empty = { ...base, bodyCount: 0 };
    expect(keys(empty, 'palette')).toEqual(['assistant.describe', 'project.fromTemplate', 'project.import', 'assistant.sketch']);
    expect(keys(empty, 'empty')).toEqual(['assistant.describe', 'project.fromTemplate']);
    // Nothing for the chat: its own examples help there.
    expect(keys(empty, 'chat')).toEqual([]);
    // Not on the start page.
    expect(keys({ ...empty, project: false }, 'empty')).toEqual([]);
  });

  it('offers a case round bought parts while there is nothing to print yet (a board dropped in)', () => {
    const board = { ...base, bodyCount: 6, bought: 6 };
    expect(keys(board, 'chat')).toContain('caseAround');
    expect(keys(board, 'empty')).toContain('caseAround');
    // Once a printed part is there, the case is under way.
    expect(keys({ ...board, bodies: [{ name: 'Gehäuse', kind: 'model' as const }] }, 'chat')).not.toContain('caseAround');
    expect(keys({ ...board, bought: 0 }, 'chat')).not.toContain('caseAround');
  });

  it('never offers a command that cannot run now', () => {
    const empty = { ...base, bodyCount: 0 };
    expect(keys(empty, 'empty', (id) => id !== 'assistant.describe')).toEqual(['project.fromTemplate', 'project.import']);
  });

  it('offers by selection only at the selection, the context menu and the search', () => {
    const face = { ...base, selection: 'face' as const };
    expect(keys(face, 'palette')).toEqual(['view.sectionHere', 'selection.moveBody', 'view.selection']);
    expect(keys(face, 'selection')).toEqual(['view.sectionHere', 'selection.moveBody', 'view.selection']);
    // The dock's first two changes lead at the selection and in the menu's symbol row, not in the search (UI 2027, B6).
    const flat = { ...face, actions: ['extrude', 'hole', 'shell'] as const };
    expect(keys(flat, 'selection')).toEqual(['action.extrude', 'action.hole', 'view.sectionHere', 'selection.moveBody']);
    expect(keys(flat, 'context')).toEqual(['action.extrude', 'action.hole', 'view.sectionHere', 'selection.moveBody']);
    expect(keys(flat, 'palette')).toEqual(['view.sectionHere', 'selection.moveBody', 'view.selection']);
    expect(keys({ ...base, selection: 'edge', actions: ['fillet', 'chamfer'] }, 'selection')).toEqual(['action.fillet', 'action.chamfer', 'selection.moveBody', 'view.selection']);
    expect(keys(face, 'chat')).toEqual([]);
    expect(keys(face, 'status')).toEqual([]);
    expect(keys({ ...base, selection: 'bodies', bodyCount: 3 }, 'palette')).toEqual(['view.selection', 'view.explode', 'selection.clear']);
    expect(keys({ ...base, selection: 'body' }, 'context')).toEqual(['view.selection', 'selection.clear']);
  });

  it('offers ending an open section, and the assembly views for several bodies with nothing selected', () => {
    expect(keys({ ...base, section: true }, 'palette')).toEqual(['view.section']);
    expect(keys({ ...base, bodyCount: 2 }, 'palette')).toEqual(['view.explode', 'view.plate']);
    expect(keys({ ...base, bodyCount: 2, selection: 'face' }, 'palette')).toEqual(['view.sectionHere', 'selection.moveBody', 'view.selection']);
  });

  it('puts what the print check found first, a green part to the slicer, and one in the status bar', () => {
    const imported = { name: 'Case', kind: 'imported' as const };
    const warn = { ...base, bodies: [imported], open: new Set(['Case']), status: 'warn' as const, findings: 2, parameters: 0 };
    expect(keys(warn, 'palette')).toEqual(['repair', 'fixFindings', 'parameters']);
    expect(keys(warn, 'status')).toEqual(['repair']);
    const green = { ...base, bodies: [{ name: 'Lid', kind: 'model' as const }], status: 'ready' as const, slicer: { id: 'orca', name: 'OrcaSlicer' } };
    expect(keys(green, 'status')).toEqual(['slicer']);
    expect(keys({ ...green, slicer: null }, 'status')).toEqual(['export']);
  });

  it('keeps every place within its limit and the assistant suggestion last in the chat', () => {
    const busy: OfferState = {
      ...base,
      bodies: [
        { name: 'Case', kind: 'imported' },
        { name: 'Lid', kind: 'mesh' },
      ],
      open: new Set(['Case']),
      status: 'block',
      findings: 3,
      parameters: 0,
      selection: 'face',
      section: true,
      bodyCount: 2,
      suggestion: 'Round the edges',
    };
    for (const place of Object.keys(OFFER_LIMITS) as OfferPlace[]) expect(offers(busy, place).length).toBeLessThanOrEqual(OFFER_LIMITS[place]);
    expect(keys(busy, 'chat')).toEqual(['repair', 'convert', 'suggest']);
    expect(keys(busy, 'palette')).toHaveLength(6);
    expect(keys(busy, 'selection')).toEqual(['repair', 'convert', 'view.sectionHere', 'selection.moveBody']);
  });

  it('counts one body the print check picked as a body, not as nothing', () => {
    // "Show on part" picks the bodies a finding names as `bodies`, one name too (PrintCheckChip).
    expect(selectionKind(null, 0, 1)).toBe('body');
    expect(selectionKind(null, 0, 2)).toBe('bodies');
    expect(selectionKind(null, 0, 0)).toBe('none');
    expect(selectionKind('face', 1, 0)).toBe('face');
    expect(selectionKind('vertex', 1, 0)).toBe('edge');
    expect(selectionKind('edge', 2, 0)).toBe('bodies');
  });
});
