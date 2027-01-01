import { describe, expect, it } from 'vitest';

import { actionsFor } from '../src/renderer/src/viewer/actionKinds';
import { toolGroups, toolMatches } from '../src/renderer/src/viewer/toolGroups';
import type { BodyModel, Pick } from '../src/renderer/src/state/store';
import { BLOCK_KINDS } from '../src/shared/blocks';

describe('the tools of a picked face', () => {
  it('lists every change and every block a face takes, each once', () => {
    const body = (face: object) => [{ name: 'B', model: { table: { faces: [face] } } }] as unknown as BodyModel[];
    const pick = [{ kind: 'face', body: 0, face: 0, point: [0, 0, 0], normal: [0, 0, 1] }] as unknown as Pick[];
    const allowed = [...new Set([...actionsFor(body({ planeNormal: [0, 0, 1] }), pick), ...actionsFor(body({ cylinder: {} }), pick), ...BLOCK_KINDS, 'part', 'printFace'])];
    const listed = toolGroups(new Set(allowed)).flatMap(({ tools }) => tools);
    expect([...listed].sort()).toEqual([...allowed].sort());
  });

  it('leaves out a group with nothing in it', () => {
    expect(toolGroups(new Set(['shell', 'text']))).toEqual([{ group: 'decorate', tools: ['text'] }, { group: 'shape', tools: ['shell'] }]);
  });

  it('finds a tool by words of its name or explanation, in any order', () => {
    expect(toolMatches('loch schraube', 'Schraubenloch', 'Loch für eine Schraube')).toBe(true);
    expect(toolMatches('WAB', 'Waben', '')).toBe(true);
    expect(toolMatches('hier 3 mm Wand lassen', 'Schale', 'Höhlt den Körper aus')).toBe(false);
  });
});
