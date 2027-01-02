import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { BoxGeometry } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { afterEach, describe, expect, it } from 'vitest';

import { ActionService, alternativesOf, assemblySheetSteps, clearanceOf, commandOf, copiesOf, copyName, occurrenceOf, missedPart, offsetHolesOf, paperTemplateSteps, screwBlockedOf, screwReachSteps, sheetNotes } from '../src/main/solidcraft/actions';
import type { ControlRequester } from '../src/main/solidcraft/mirror';
import { actionPlan, actionPrint, actionsFor, bedOf, downEdges, openingsDepth, openingsWeb, repeatStart, startSize, wallBehind, wallNote, wayVector, type ActionPrint } from '../src/renderer/src/viewer/actionKinds';
import { acrossView, clearOf, dimensionFor, draggedValue, gripShift, handleOf, movedOnFace, turnedOnFace } from '../src/renderer/src/viewer/dimensionOf';
import type { BodyModel, Pick } from '../src/renderer/src/state/store';
import { refusalKind } from '../src/renderer/src/viewer/refusal';
import { designActionSchema, type DesignAction } from '../src/shared/contract';
import { rootGrowth, type FeatureBlock } from '../src/shared/blocks';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function engine(refuse?: string, sketch?: object) {
  const calls: { command: string; params: Record<string, unknown> }[][] = [];
  const requester: ControlRequester = {
    request: <T>(_method: string, params: Record<string, unknown> = {}) => {
      const commands = params.commands as { command: string; params: Record<string, unknown> }[];
      calls.push(commands);
      const results: unknown[] = [];
      for (const [index, step] of commands.entries()) {
        if (step.command === refuse) return Promise.resolve({ completed: index, results, failed: { index, command: step.command, error: 'radius too large' } } as T);
        if (step.command === 'file.export') writeFileSync(String(step.params.path), 'ghost');
        if (step.command === 'sketch.inspect' && sketch && step.params.sketch === undefined) {
          results.push(sketch);
          continue;
        }
        if (step.command === 'sketch.inspect') return Promise.resolve({ completed: index, results, failed: { index, command: step.command, error: 'no sketch' } } as T);
        results.push(step.command === 'inspect.measure' ? { distance_mm: 40, angle_deg: 180 } : step.command === 'inspect.value_at' ? { at: [0, -20, 15], normal: [0, -1, 0], thickness_mm: 2.4 } : {});
      }
      return Promise.resolve({ completed: results.length, results } as T);
    },
  };
  const cache = mkdtempSync(join(tmpdir(), 'partbuddy-actions-'));
  dirs.push(cache);
  return { service: new ActionService(() => requester, cache), calls };
}

describe('actions at the selection (M1b-2)', () => {
  it('shows the pieces a cut takes off too, and the part alone when a later step used them up', async () => {
    const trial = (gone: boolean) => {
      const exported: unknown[] = [];
      const requester: ControlRequester = {
        request: <T>(_method: string, params: Record<string, unknown> = {}) => {
          const steps = params.commands as { command: string; params: Record<string, unknown> }[];
          const out = steps[1]?.params ?? {};
          exported.push(out.bodies);
          if (gone && exported.length > 1) return Promise.resolve({ completed: 1, results: [{}], failed: { index: 1, command: 'file.export', error: 'no such body' } } as T);
          writeFileSync(String(out.path), String(exported.length));
          return Promise.resolve({ completed: 2, results: [{ created_bodies: ['Part (1)'] }, {}], failed: { index: 2, command: 'sketch.inspect', error: 'no sketch' } } as T);
        },
      };
      const cache = mkdtempSync(join(tmpdir(), 'partbuddy-actions-'));
      dirs.push(cache);
      return { exported, answer: new ActionService(() => requester, cache).previewSteps([{ command: 'solid.extrude', params: {} }], 'Part') };
    };
    const split = trial(false);
    expect(await split.answer).toEqual({ ok: true, preview: new Uint8Array(Buffer.from('2')) });
    expect(split.exported).toEqual([['Part'], ['Part', 'Part (1)']]);
    expect(await trial(true).answer).toEqual({ ok: true, preview: new Uint8Array(Buffer.from('1')) });
  });

  it('maps each action to one SolidCraft command with points and mm, on the picked body alone (audit G6)', () => {
    // The parameter each command takes for its body, measured with SolidCraft 0.40.1 on two boxes that share an edge and a face.
    expect(commandOf({ action: 'fillet', body: 'B', points: [[40, 0, 5]], size: 2 })).toEqual({ command: 'solid.fillet', params: { edges: [[40, 0, 5]], radius: '2 mm', body: 'B' } });
    // Mirrored about the picked face's plane, by its point alone, and joined with its image (SolidCraft 0.54.1: 20 → 40 mm, one body).
    expect(commandOf({ action: 'mirror', body: 'B', points: [[20, 5, 2.5]] })).toEqual({ command: 'solid.mirror', params: { bodies: ['B'], plane: { face: [20, 5, 2.5] }, combine: true } });
    // The opposite hand: a body of its own, the plane 2.5 mm out of the face, so the copy stands 5 mm beside it.
    expect(commandOf({ action: 'mirrorCopy', body: 'B', points: [[40, 10, 5]], direction: [2, 0, 0] })).toEqual({ command: 'solid.mirror', params: { bodies: ['B'], plane: { origin: [42.5, 10, 5], normal: [1, 0, 0] } } });
    // The ghost shows the copy by the name SolidCraft gives it: the first free "<name> (n)".
    expect(copyName('B', ['B'])).toBe('B (2)');
    expect(copyName('B', ['B', 'B (2)', 'B (3)'])).toBe('B (4)');
    // Copies in a row along the face's normal, joined where they touch (measured on 0.54.1: 10 mm blocks 15 mm apart stay three bodies).
    expect(commandOf({ action: 'patternLinear', body: 'B', points: [[10, 5, 2]], direction: [1, 0, 0], size: 15, count: 3 })).toEqual({ command: 'solid.pattern.rectangular', params: { bodies: ['B'], dir1: [1, 0, 0], count1: 3, spacing1: '15 mm', join: true } });
    // Round the hub's axis by the round face's point (0.54.1: four arms round their hole, one body, the hole kept).
    expect(commandOf({ action: 'patternCircular', body: 'B', points: [[5, 0, 22]], count: 4 })).toEqual({ command: 'solid.pattern.circular', params: { bodies: ['B'], axis: { face: [5, 0, 22] }, count: 4, join: true } });
    expect(designActionSchema.safeParse({ action: 'patternCircular', body: 'B', points: [[0, 0, 0]], count: 1 }).success).toBe(false);
    // The picked face onto the bed (0.54.1: a bar tilted 30° lay flat, z 0 to 5).
    expect(commandOf({ action: 'alignFace', body: 'Plate', tool: 'Cube', points: [[33, 3, 5], [10, 2, 2]], direction: [0, 0, 1] })).toEqual({ command: 'solid.align', params: { bodies: ['Cube'], from_face: [10, 2, 2], to_frame: { point: [33, 3, 5], z: [0, 0, 1] } } });
    expect(commandOf({ action: 'layFlat', body: 'B', points: [[12.99, 5, 2.5]] })).toEqual({ command: 'solid.align', params: { bodies: ['B'], from_face: [12.99, 5, 2.5], to_plane: 'XY' } });
    // One pull of the handle: a move, or a turn about the handle's middle (0.54.1: turned 90° about its middle, then moved).
    expect(commandOf({ action: 'move', body: 'B', points: [[15, 5, 5.5]], translate: [5, 0, 3] })).toEqual({ command: 'solid.move', params: { bodies: ['B'], translate: [5, 0, 3] } });
    expect(commandOf({ action: 'move', body: 'B', points: [[15, 5, 5.5]], translate: [0, 0, 0], axis: [0, 0, 1], angle: 90 }).params).toEqual({ bodies: ['B'], translate: [0, 0, 0], axis: [0, 0, 1], angle: '90 deg', origin: [15, 5, 5.5] });
    expect(commandOf({ action: 'combineCut', body: 'B', tool: 'T', keep: true, points: [[0, 0, 0], [1, 1, 1]] })).toEqual({ command: 'solid.combine', params: { target: 'B', tools: ['T'], operation: 'cut', keep_tools: true } });
    expect(commandOf({ action: 'combineIntersect', body: 'B', tool: 'T', keep: false, points: [[0, 0, 0]] }).params).toMatchObject({ operation: 'intersect', keep_tools: false });
    // The first body split along the second, which goes unless it is kept; the point is the spot picked on the second.
    const split = { action: 'combineSplit' as const, body: 'B', tool: 'T', points: [[0, 0, 0], [15, 0, 0]] as [number, number, number][] };
    expect(commandOf({ ...split, keep: true })).toEqual({ command: 'solid.split_body', params: { body: 'B', tool: { body: 'T', point: [15, 0, 0] }, tool_sheet: 'body' } });
    expect(alternativesOf({ ...split, keep: true }).map((steps) => steps.map((step) => step.command))).toEqual([['solid.split_body']]);
    expect(alternativesOf({ ...split, keep: false })[0]?.[1]).toEqual({ command: 'solid.remove', params: { bodies: ['T'] } });
    // SolidCraft's own words: 0.48.1 splits by surfaces only, 0.77.0 on a body beside the first.
    expect(refusalKind('invalid parameters for `solid.split_body`: `T` is not a surface body, so it cannot split as a whole')).toBe('needs073');
    expect(refusalKind('`T` does not cut `B` through')).toBe('noSplit');
    expect(commandOf({ action: 'chamfer', body: 'B', points: [[1, 2, 3]], size: 0.5 })).toEqual({ command: 'solid.chamfer', params: { edges: [[1, 2, 3]], distance: '0.5 mm', body: 'B' } });
    expect(commandOf({ action: 'extrude', body: 'B', points: [[20, 10, 10]], size: -3 })).toEqual({
      command: 'solid.extrude',
      params: { face: [20, 10, 10], face_body: 'B', distance: '-3 mm', operation: 'cut', targets: ['B'] },
    });
    // A face pulled is moved itself first, extruded only when SolidCraft refuses that; other actions have one way.
    expect(alternativesOf({ action: 'extrude', body: 'B', points: [[20, 10, 10]], size: -3 }).map((steps) => steps.map((step) => step.command))).toEqual([['solid.offset_face'], ['solid.extrude']]);
    expect(alternativesOf({ action: 'extrude', body: 'B', points: [[20, 10, 10]], size: -3 })[0]?.[0]?.params).toEqual({ faces: [[20, 10, 10]], distance: '-3 mm', body: 'B' });
    expect(alternativesOf({ action: 'mirror', body: 'B', points: [[0, 0, 0]] })).toHaveLength(1);
    // A pattern of openings: a sketch on the face, which takes its outline, then the cells as deep as the wall.
    const grid = alternativesOf({ action: 'openings', shape: 'voronoi', whole: true, body: 'Kiste', points: [[0, -20, 15]], size: 8, depth: 2.01, web: 1.6, rim: 3, anchor: [0, -20, 10], seed: 4 });
    expect(grid.map((steps) => steps.map((step) => step.command))).toEqual([['sketch.create', 'sketch.finish', 'solid.cell_grid']]);
    expect(grid[0]?.[0]?.params).toEqual({ plane: { face: [0, -20, 15] } });
    expect(grid[0]?.[2]?.params).toEqual({ shape: 'voronoi', size: '8 mm', web: '1.6 mm', depth: '2.01 mm', direction: 'negative', clip: 'whole', margin: '3 mm', anchor: [0, -20, 10], seed: 4, targets: ['Kiste'] });
    // SolidCraft refuses a seed on any other shape.
    expect(commandOf({ action: 'openings', shape: 'hexagon', whole: true, body: 'B', points: [[0, 0, 0]], size: 5, depth: 3, web: 1.2, rim: 4, anchor: [1, 2, 3], seed: 0 }).params).toEqual({ shape: 'hexagon', size: '5 mm', web: '1.2 mm', depth: '3 mm', direction: 'negative', clip: 'whole', margin: '4 mm', anchor: [1, 2, 3], targets: ['B'] });
    expect(commandOf({ action: 'extrude', body: 'B', points: [[20, 10, 10]], size: 2 }).params).toMatchObject({ distance: '2 mm', operation: 'join', targets: ['B'] });
    expect(commandOf({ action: 'hole', body: 'B', points: [[20, 10, 10]], size: 4, depth: 6 })).toEqual({ command: 'solid.hole', params: { position: [20, 10, 10], diameter: '4 mm', depth: '6 mm', targets: ['B'] } });
    expect(commandOf({ action: 'shell', body: 'B', points: [[20, 10, 10]], size: 1.6 })).toEqual({ command: 'solid.shell', params: { faces: [[20, 10, 10]], thickness: '1.6 mm', body: 'B' } });
  });

  it('previews with an export and the failing read, and reports a refusal as text', async () => {
    const ok = engine();
    const preview = await ok.service.preview({ action: 'fillet', body: 'B', points: [[0, 0, 0]], size: 1 });
    expect(preview.ok && new TextDecoder().decode(preview.preview ?? new Uint8Array())).toBe('ghost');
    expect(ok.calls[0]?.map((step) => step.command)).toEqual(['solid.fillet', 'file.export', 'sketch.inspect']);
    const refused = engine('solid.fillet');
    expect(await refused.service.preview({ action: 'fillet', body: 'B', points: [[0, 0, 0]], size: 50 })).toEqual({ ok: false, error: 'radius too large' });
    await expect(refused.service.apply({ action: 'fillet', body: 'B', points: [[0, 0, 0]], size: 50 })).rejects.toThrow(/radius too large/);
  });

  it('cuts a pattern to an even rim: the outline read on trial, drawn again inside, the first one left as construction', async () => {
    // The side wall x = 40, seen along its own axes: the picked point goes to the sketch as [y, z] from the sketch's origin.
    const line = (id: string, start_at: number[], end_at: number[]) => ({ id, type: 'line', start_at, end_at });
    const sketch = { id: 1, world_plane: { origin: [40, 0, 10], x_dir: [0, 1, 0], y_dir: [0, 0, 1] }, curves: [line('l1', [0, 0], [30, 0]), line('l2', [30, 0], [0, 30]), line('c3', [0, 30], [0, 0])] };
    const action: DesignAction = { action: 'openings', shape: 'hexagon', whole: false, body: 'B', points: [[40, 7, 15]], size: 8, depth: 3.01, web: 1.6, rim: 3, anchor: [40, 10, 20], seed: 0 };
    const built = ['sketch.create', 'sketch.offset', 'sketch.construction', 'sketch.finish', 'solid.cell_grid'];
    const { service, calls } = engine(undefined, sketch);
    expect((await service.preview(action)).ok).toBe(true);
    expect(calls.map((steps) => steps.map((step) => step.command))).toEqual([
      ['component.list'],
      ['sketch.create', 'sketch.inspect', 'sketch.inspect'],
      [...built, 'file.export', 'sketch.inspect'],
    ]);
    expect(calls[2]?.[1]?.params).toEqual({ curves: ['l1', 'l2', 'c3'], distance: '3 mm', side: [7, 5] });
    expect(calls[2]?.[2]?.params).toEqual({ curves: ['l1', 'l2', 'c3'], value: true });
    // SolidCraft takes a margin with whole cells only.
    expect(calls[2]?.[4]?.params).toEqual({ shape: 'hexagon', size: '8 mm', web: '1.6 mm', depth: '3.01 mm', direction: 'negative', clip: 'free', anchor: [40, 10, 20], targets: ['B'], profiles: [{ point: [expect.any(Number), expect.any(Number)] }] });
    await service.apply(action);
    expect(calls[5]?.map((step) => step.command)).toEqual(built);
    // A rim the face has no room for, and a face without an outline: said as such, never built with another rim.
    const narrow = await engine('sketch.offset', sketch).service.preview(action);
    expect(!narrow.ok && refusalKind(narrow.error)).toBe('noRim');
    const bare = engine(undefined, { ...sketch, curves: [] });
    await expect(bare.service.apply(action)).rejects.toThrow(/no even rim/);
    expect(bare.calls).toHaveLength(2);
    // A face SolidCraft makes no sketch on: its own words, not a word about the rim.
    await expect(engine('sketch.create', sketch).service.preview(action)).rejects.toThrow(/radius too large/);
  });

  it('builds a pattern in the component of its body, and says when it cut nothing', async () => {
    const calls: string[][] = [];
    const requester: ControlRequester = {
      request: <T>(_method: string, params: Record<string, unknown> = {}) => {
        const commands = params.commands as { command: string; params: Record<string, unknown> }[];
        calls.push(commands.map((step) => step.command));
        const listing = { components: [{ id: 0, parent: null, bodies: [], occurrences: [] }, { id: 4, parent: 0, bodies: ['Lid'], occurrences: [{ id: 5, name: 'Lid:1' }] }] };
        return Promise.resolve({ completed: commands.length, results: commands[0]?.command === 'component.list' ? [listing] : commands.map(() => ({})) } as T);
      },
    };
    await new ActionService(() => requester, tmpdir()).apply({ action: 'openings', shape: 'circle', whole: true, body: 'Lid', points: [[3, 25, 3]], size: 8, depth: 3.01, web: 1.6, rim: 4, anchor: [40, 25, 3], seed: 0 });
    expect(calls).toEqual([['component.list'], ['component.activate', 'sketch.create', 'sketch.finish', 'solid.cell_grid', 'component.activate']]);
    expect(missedPart([{ command: 'solid.cell_grid', params: {} }], [{ warning: 'the cut removes no material' }])).toBe('the cut removes no material');
  });

  it('names a part of the face once, also where SolidCraft sees two points of it as one', async () => {
    // A hole across the plate leaves two parts; this engine says they hang together (SolidCraft 0.79.0's words).
    const at: [number, number][] = [[0, 0], [80, 0], [80, 50], [0, 50]];
    const sketch = { id: 1, world_plane: { origin: [0, 0, 3], x_dir: [1, 0, 0], y_dir: [0, 1, 0] }, curves: [...at.map((start_at, i) => ({ id: `l${String(i)}`, type: 'line', start_at, end_at: at[(i + 1) % 4] })), { id: 'c1', type: 'circle', center_at: [40, 25], radius: 22 }] };
    const built: unknown[][] = [];
    const requester: ControlRequester = {
      request: <T>(_method: string, params: Record<string, unknown> = {}) => {
        const commands = params.commands as { command: string; params: Record<string, unknown> }[];
        const fails = (index: number, error: string) => Promise.resolve({ completed: index, results: [{}, sketch], failed: { index, command: commands[index]?.command ?? '', error } } as T);
        const grid = commands.findIndex((step) => step.command === 'solid.cell_grid');
        const points = (commands[grid]?.params.profiles ?? []) as unknown[];
        if (points.length > 1) return fails(grid, 'two profile points pick the same profile (0) in Sketch1');
        if (commands.at(-1)?.command === 'sketch.inspect') return fails(commands.length - 1, 'no sketch');
        if (grid >= 0) built.push(points);
        return Promise.resolve({ completed: commands.length, results: [] } as T);
      },
    };
    await new ActionService(() => requester, tmpdir()).apply({ action: 'openings', shape: 'hexagon', whole: false, body: 'P', points: [[3, 25, 3]], size: 8, depth: 3.01, web: 1.6, rim: 4, anchor: [40, 25, 3], seed: 0 });
    expect(built).toEqual([[{ point: [expect.any(Number), expect.any(Number)] }]]);
  });

  it('measures distance and angle between two selections', async () => {
    const { service } = engine();
    expect(await service.measure([{ type: 'face', body: 'B', point: [0, 10, 5] }, { type: 'face', body: 'B', point: [40, 10, 5] }])).toEqual({ distance: 40, angle: 180 });
  });

  it('measures the wall under a point to the other side, and tells none where SolidCraft refuses it', async () => {
    expect(await engine().service.wallAt('B', [0, -20, 15])).toEqual({ thickness: 2.4, to: [0, -17.6, 15] });
    expect(await engine('inspect.value_at').service.wallAt('B', [0, -20, 15])).toBeNull();
  });

  it('refuses actions the contract does not allow', () => {
    expect(designActionSchema.safeParse({ action: 'extrude', body: 'B', points: [[0, 0, 0]], size: 0 }).success).toBe(false);
    expect(designActionSchema.safeParse({ action: 'fillet', body: 'B', points: [], size: 1 }).success).toBe(false);
    expect(designActionSchema.safeParse({ action: 'hole', body: 'B', points: [[0, 0, 0], [1, 1, 1]], size: 3 }).success).toBe(false);
    expect(designActionSchema.safeParse({ action: 'delete', body: 'B', points: [[0, 0, 0]], size: 1 }).success).toBe(false);
  });

  it('draws the exploded parts with a parts list: loose bodies become components, a component moves once', () => {
    const listing = { components: [{ id: 0, parent: null, bodies: ['Base'], occurrences: [] }, { id: 4, parent: 0, bodies: ['Lid', 'Knob'], occurrences: [{ id: 5, name: 'Lid:1' }] }] };
    const steps = assemblySheetSteps(listing, [{ body: 'Base', offset: [0, 0, 0] }, { body: 'Lid', offset: [0, 0, 20] }, { body: 'Knob', offset: [0, 0, 40] }], true, 'cache/a.pdf');
    expect(steps.map((step) => step.command)).toEqual(['component.from_bodies', 'explode.create', 'drawing.create', 'drawing.view.base', 'drawing.table.add', 'drawing.print']);
    expect(steps[0]?.params).toEqual({ bodies: ['Base'] });
    expect(steps[1]?.params).toEqual({ name: 'PartBuddy assembly', moves: [{ occurrence: 'Base:1', translate: [0, 0, 0] }, { occurrence: 'Lid:1', translate: [0, 0, 20] }] });
    expect(steps[3]?.params).toEqual({ sheet: 'Sheet 1', view: 'iso', exploded: 'PartBuddy assembly' });
    const columns = (steps[4]?.params.set as { columns: { heading: string }[] }).columns.map((column) => column.heading);
    expect(columns).toEqual(['Pos.', 'Anzahl', 'Teil']);
    // Everything already a component: no new ones.
    expect(assemblySheetSteps(listing, [{ body: 'Lid', offset: [0, 0, 0] }], false, 'a.pdf')[0]?.command).toBe('explode.create');
    // What goes into pockets and when: a note a line, top left, before the print; past nine lines the last says how many more.
    const noted = assemblySheetSteps(listing, [{ body: 'Lid', offset: [0, 0, 0] }], true, 'a.pdf', ['Einlegeteile:', 'Nach dem Druck einsetzen: 2 × Mutter M3 in Lid']);
    expect(noted.map((step) => step.command)).toEqual(['explode.create', 'drawing.create', 'drawing.view.base', 'drawing.table.add', 'drawing.note.add', 'drawing.note.add', 'drawing.print']);
    expect(noted[5]?.params).toEqual({ anchor: { sheet: 'Sheet 1' }, at: [15, 188], content: 'Nach dem Druck einsetzen: 2 × Mutter M3 in Lid', cap_mm: 3 });
    const many = assemblySheetSteps(listing, [{ body: 'Lid', offset: [0, 0, 0] }], false, 'a.pdf', Array.from({ length: 12 }, (_, i) => `line ${String(i)}`)).filter((step) => step.command === 'drawing.note.add');
    expect(many).toHaveLength(9);
    expect(many[8]?.params.content).toBe('… and 4 more lines (see the description in the sharing package)');
    // A line longer than the room left of the parts list goes on in the next one, indented.
    expect(sheetNotes(['Layers as the slicer counts them, with a first layer of 0.2 mm and 0.2 mm layers; with variable layer height or a raft only the height Z holds.'], false)).toEqual([
      'Layers as the slicer counts them, with a first layer of 0.2 mm and 0.2 mm layers; with variable',
      '   layer height or a raft only the height Z holds.',
    ]);
  });

  it('draws a paper template onto the face at 1:1, the other bodies hidden, A3 when A4 is too small', async () => {
    const steps = paperTemplateSteps('Platte', ['Deckel'], [0, 0, 2], 'a4', false, 'cache/p.pdf');
    expect(steps.map((step) => step.command)).toEqual(['drawing.create', 'drawing.view.base', 'drawing.note.add', 'drawing.print']);
    // The frame's size to measure the print by, in the corner.
    expect(steps[2]?.params.content).toBe('Print at actual size (100 %). Check: the frame measures 277 × 190 mm.');
    expect(paperTemplateSteps('Platte', [], [0, 0, 1], 'a3', true, 'p.pdf')[2]?.params.content).toBe('In Originalgröße (100 %) drucken. Prüfen: Der Rahmen misst 400 × 277 mm.');
    // Seen from outside onto the top face: looking down, Y up on the paper.
    expect(steps[1]?.params).toEqual({ sheet: 'Sheet 1', view: { direction: [-0, -0, -1], up: [0, 1, 0] }, scale: '1:1', hide_bodies: [{ path: [], body: 'Deckel' }] });
    expect(paperTemplateSteps('Platte', [], [1, 0, 0], 'a3', true, 'p.pdf')[1]?.params).toEqual({ sheet: 'Sheet 1', view: { direction: [-1, -0, -0], up: [0, 0, 1] }, scale: '1:1' });
    // The view says it leaves the sheet: A4, then A3, then a reason; every batch is taken back.
    const papers: unknown[] = [];
    const requester = (outside: (paper: unknown) => boolean): ControlRequester => ({
      request: <T>(_method: string, params: Record<string, unknown> = {}) => {
        const commands = params.commands as { command: string; params: Record<string, unknown> }[];
        const paper = (commands[0]?.params.first_sheet_paper as { size: { standard: string } }).size.standard;
        papers.push(paper);
        expect(params.rollback).toBe(true);
        return Promise.resolve({ completed: 4, results: [{}, outside(paper) ? { outside: ['view'] } : {}, {}, {}], failed: { index: 4, command: 'sketch.inspect', error: 'no sketch' } } as T);
      },
    });
    const cache = mkdtempSync(join(tmpdir(), 'partbuddy-paper-'));
    dirs.push(cache);
    await new ActionService(() => requester((paper) => paper === 'a4'), cache).paperTemplate('Platte', [], [0, 0, 1], false, 'p.pdf');
    expect(papers).toEqual(['a4', 'a3']);
    await expect(new ActionService(() => requester(() => true), cache).paperTemplate('Platte', [], [0, 0, 1], false, 'p.pdf')).rejects.toThrow('larger than an A3 sheet');
  });

  it('cuts a fit test out of the bodies, takes it back, and keeps every piece of one that falls apart', async () => {
    const batches: { command: string; params: Record<string, unknown> }[][] = [];
    const requester = (normal: number[]): ControlRequester => ({
      request: <T>(_method: string, params: Record<string, unknown> = {}) => {
        const commands = params.commands as { command: string; params: Record<string, unknown> }[];
        expect(params.rollback).toBe(true);
        batches.push(commands);
        const results = commands.slice(0, -1).map(({ command, params: given }) =>
          command === 'model.faces' ? { faces: [{ name: 'F1', plane_normal: normal }] } : command === 'solid.box' && (given.targets as string[])[0] === 'Lid' ? { created_bodies: ['Lid (1)'] } : {},
        );
        return Promise.resolve({ results, failed: { index: results.length, command: 'sketch.inspect', error: 'no sketch' } } as T);
      },
    });
    const pieces = [
      { body: 'Lid', min: [0, 0, 0], max: [10, 20, 30] },
      { body: 'Pin', min: [-5, 0, 0], max: [5, 10, 10] },
    ] as const;
    // The pin prints on the lid's face: that one is read, before the cut.
    const faces = { Pin: { body: 'Lid', face: 'F1' } };
    expect(await new ActionService(() => requester([0, 1, 0]), 'cache').fitTest(pieces, faces, 'f.3mf')).toEqual({
      parts: { Lid: ['Lid', 'Lid (1)'], Pin: ['Pin'] },
      downs: { Lid: [0, 0, -1], 'Lid (1)': [0, 0, -1], Pin: [0, 1, 0] },
    });
    expect(batches.map((commands) => commands.map((step) => step.command))).toEqual([
      ['model.faces', 'model.faces', 'solid.box', 'solid.box', 'sketch.inspect'],
      ['solid.box', 'solid.box', 'file.export', 'sketch.inspect'],
    ]);
    expect(batches[0]?.[1]?.params).toEqual({ body: 'Lid' });
    expect(batches[1]?.[0]?.params).toEqual({ length: 10, width: 20, height: 30, corner: [0, 0, 0], operation: 'intersect', targets: ['Lid'] });
    expect(batches[1]?.[2]?.params).toMatchObject({ path: 'f.3mf', format: '3mf', bodies: ['Lid', 'Lid (1)', 'Pin'] });
    // A slanted print face: the box would stand on an edge, so nothing is written.
    batches.length = 0;
    expect(await new ActionService(() => requester([0, 0.6, -0.8]), 'cache').fitTest(pieces, faces, 'f.3mf')).toEqual({ slanted: 'Pin' });
    expect(batches).toHaveLength(1);
  });

  it('measures the wall behind a picked face, so a pattern does not cut the wall across a box', () => {
    // The front wall of a box, 2 mm thick, from y -20 to -18.
    const geometry = new BoxGeometry(60, 2, 30).translate(0, -19, 15);
    geometry.boundsTree = new MeshBVH(geometry);
    const wall = [{ name: 'Kiste', model: { geometry } }] as unknown as BodyModel[];
    expect(wallBehind(wall[0], [0, -20, 15], [0, -1, 0])).toBeCloseTo(2, 6);
    // A ray that leaves the body at once (the normal turned the wrong way) finds no wall.
    expect(wallBehind(wall[0], [0, -20, 15], [0, 1, 0])).toBeNull();
    expect(wallBehind(undefined, [0, 0, 0], [0, 0, 1])).toBeNull();
  });

  it('repeats a pocket, hole or boss by one of its faces, in a row or a ring, starting towards the free side', () => {
    const at = { action: 'repeat' as const, body: 'B', points: [[12.5, 30, 5]] as [number, number, number][], count: 3 };
    expect(commandOf({ ...at, direction: [1, 0, 0], place: { spacing: 20 } })).toEqual({ command: 'solid.pattern.rectangular', params: { faces: [[12.5, 30, 5]], body: 'B', dir1: [1, 0, 0], count1: 3, spacing1: '20 mm' } });
    expect(commandOf({ ...at, direction: [0, 0, 1], place: { origin: [50, 30, 5] } })).toEqual({ command: 'solid.pattern.circular', params: { faces: [[12.5, 30, 5]], body: 'B', axis: { origin: [50, 30, 5], dir: [0, 0, 1] }, count: 3 } });
    expect(designActionSchema.safeParse({ ...at, direction: [1, 0, 0], place: { spacing: 20, origin: [0, 0, 0] } }).success).toBe(false);
    expect(wayVector('−Y')).toEqual([0, -1, 0]);
    // A 100 × 60 × 10 plate with a 5 mm hole near its left end: the row goes right, the ring about Z through the middle.
    const corners = [0, 0, 0, 100, 60, 10];
    const hole = [7.5, 27.5, 0, 12.5, 32.5, 10];
    const all = [...corners, ...hole];
    const body = { name: 'B', model: { vertices: corners, vertexFaces: [0, 0, 1, 1], geometry: { getAttribute: () => ({ getX: (i: number) => all[i * 3], getY: (i: number) => all[i * 3 + 1], getZ: (i: number) => all[i * 3 + 2] }) }, table: { faces: [{ name: 'top', planeNormal: [0, 0, 1] }, { name: 'bore', cylinder: { origin: [10, 30, 0], axis: [0, 0, -1], radius: 2.5 } }] } } } as unknown as BodyModel;
    expect(repeatStart(body, 1, [12.5, 30, 5])).toEqual({ row: '+X', ring: '+Z', middle: [50, 30, 5], size: [5, 5, 10] });
    expect(repeatStart(body, 1, [90, 30, 5]).row).toBe('−X');
    // SolidCraft's own words: 0.48.1 knows no faces, 0.77.0 on the plate's outside.
    expect(refusalKind('invalid parameters for `solid.pattern.rectangular`: `features` must list features to copy')).toBe('needs070');
    expect(refusalKind('the picked faces do not close into a pocket or a boss (face 0 (a plane), borders face 6, a cylinder: healing this selection requires planar neighbours to close the gap)')).toBe('noFeature');
  });

  it('offers only actions that fit everything selected', () => {
    const face = (planar: boolean) => ({ name: 'F', planeNormal: planar ? [0, 0, 1] : undefined });
    const round = { name: 'F:hole', planeNormal: undefined, cylinder: { origin: [0, 0, 0], axis: [0, 0, 1], radius: 2 } };
    const bodies = [{ name: 'B', model: { table: { faces: [face(true), face(false), round] } } }, { name: 'C', model: { table: { faces: [] } } }] as unknown as BodyModel[];
    const edge = (body = 0): Pick => ({ kind: 'edge', body, edge: 0, point: [0, 0, 0] });
    const faceAt = (index: number): Pick => ({ kind: 'face', body: 0, face: index, point: [0, 0, 0], normal: [0, 0, 1] });
    expect(actionsFor(bodies, [edge(), edge()])).toEqual(['fillet', 'chamfer']);
    expect(actionsFor(bodies, [faceAt(0)])).toEqual(['extrude', 'hole', 'shell', 'honeycomb', 'voronoi', 'mirror', 'mirrorCopy', 'patternLinear', 'repeat', 'layFlat']);
    // A body a joint moves is not laid down: the joint's slider moves it.
    expect(actionsFor(bodies, [faceAt(0)], new Set(['B']))).toEqual(['extrude', 'hole', 'shell', 'honeycomb', 'voronoi', 'mirror', 'mirrorCopy', 'patternLinear', 'repeat']);
    // One pick on each of two bodies: the second combined with the first.
    expect(actionsFor(bodies, [faceAt(0), { ...faceAt(0), body: 1 }])).toEqual(['combineJoin', 'combineCut', 'combineIntersect', 'combineSplit']);
    // Two flat faces of two bodies: the second can also be put against the first, unless a joint moves it.
    const two = [...bodies.slice(0, 1), { name: 'D', model: { table: { faces: [face(true)] } } }] as unknown as BodyModel[];
    expect(actionsFor(two, [faceAt(0), { ...faceAt(0), body: 1 }])).toEqual(['combineJoin', 'combineCut', 'combineIntersect', 'combineSplit', 'alignFace']);
    expect(actionsFor(two, [faceAt(0), { ...faceAt(0), body: 1 }], new Set(['D']))).toEqual(['combineJoin', 'combineCut', 'combineIntersect', 'combineSplit']);
    expect(actionsFor(bodies, [faceAt(1)])).toEqual(['shell']);
    // A round face: its axis carries copies round it, alone; with another face it is only a shell's opening.
    expect(actionsFor(bodies, [faceAt(2)])).toEqual(['shell', 'patternCircular', 'repeat']);
    expect(actionsFor(bodies, [faceAt(2), faceAt(0)])).toEqual(['shell']);
    expect(actionsFor(bodies, [faceAt(0), faceAt(1)])).toEqual(['shell']);
    expect(actionsFor(bodies, [edge(), faceAt(0)])).toEqual([]);
    expect(actionsFor(bodies, [edge(0), edge(1)])).toEqual(['combineJoin', 'combineCut', 'combineIntersect', 'combineSplit']);
    expect(actionsFor(bodies, [edge(0), edge(1), edge(0)])).toEqual([]);
    expect(actionsFor(bodies, [{ kind: 'vertex', body: 0, vertex: 0, point: [0, 0, 0] }])).toEqual([]);
  });
});

describe('the actions of the selection follow the print rules (audit D25, S-15, S-16, D16, D26)', () => {
  type Face = { name: string; point: number[]; planeNormal?: number[] };
  const lean = (degrees: number) => [Math.cos((degrees * Math.PI) / 180), 0, -Math.sin((degrees * Math.PI) / 180)];
  // A block 20 mm high on the bed with a ledge at 10 mm reaching out over x 20–40, and two slanted faces at its side.
  const faces: Face[] = [
    { name: 'F1:-z', point: [10, 10, 0], planeNormal: [0, 0, -1] },
    { name: 'F1:+z', point: [10, 10, 20], planeNormal: [0, 0, 1] },
    { name: 'F1:+x', point: [20, 10, 5], planeNormal: [1, 0, 0] },
    { name: 'F2:-z', point: [30, 10, 10], planeNormal: [0, 0, -1] },
    { name: 'F3:46', point: [-2, 10, 12], planeNormal: lean(46) },
    { name: 'F3:44', point: [-2, 10, 12], planeNormal: lean(44) },
    { name: 'F4:round', point: [0, 0, 0] },
    { name: 'F2:+x', point: [40, 10, 15], planeNormal: [1, 0, 0] },
  ];
  // Edges as pairs of faces: bed and side (outer), top and side, ledge underside and side below it (inner), the slants,
  // the ledge's underside and its end (outer, a ceiling 10 mm over the bed).
  const edgeFaces = Uint32Array.from([0, 2, 1, 2, 2, 3, 2, 4, 2, 5, 3, 7]);
  const vertices = Float32Array.from([0, 0, 0, 20, 0, 0, 0, 20, 20, 20, 20, 20, 40, 0, 10, 40, 20, 20]);
  const bodies = [{ name: 'B', model: { table: { faces }, edgeFaces, vertices } }] as unknown as BodyModel[];
  const edge = (index: number, point: [number, number, number]): Pick => ({ kind: 'edge', body: 0, edge: index, point });
  const bedEdge = edge(0, [20, 10, 0]);
  const topEdge = edge(1, [20, 10, 20]);
  const innerEdge = edge(2, [20, 10, 10]);
  const ledgeEdge = edge(5, [40, 10, 10]);
  const face = (index: number): Pick => ({ kind: 'face', body: 0, face: index, point: [0, 0, 0], normal: [0, 0, 1] });
  const pla = (nozzle = 0.4, layer = 0.2): ActionPrint => ({ printer: { nozzle, layer }, overhang: 45, holeShrink: 0.15, material: 'PLA' });
  const bed = bedOf(bodies, 0, {});

  it('finds outer edges of faces that face down, and which of them lie on the bed, as the body lies on its print face', () => {
    expect(bed).toEqual({ down: [0, 0, -1], level: 0 });
    expect(downEdges(bodies, [bedEdge], bed, 45)).toEqual({ count: 1, onBed: 1 });
    expect(downEdges(bodies, [topEdge, innerEdge], bed, 45)).toEqual({ count: 0, onBed: 0 });
    // The ledge's underside is a ceiling: it faces down, but it is not on the bed.
    expect(downEdges(bodies, [ledgeEdge, bedEdge], bed, 45)).toEqual({ count: 2, onBed: 1 });
    // Leaning 46° from the vertical is past PLA's 45°, 44° is not; an edge of a round face is not read.
    expect(downEdges(bodies, [edge(3, [0, 10, 12])], bed, 45)).toEqual({ count: 1, onBed: 0 });
    expect(downEdges(bodies, [edge(4, [0, 10, 12])], bed, 45).count).toBe(0);
    expect(downEdges(bodies, [edge(3, [0, 10, 12])], bed, 50).count).toBe(0);
    // Turned over onto its top: the top's edges lie on the bed, the bottom's face up.
    const turned = bedOf(bodies, 0, { B: 'F1:+z' });
    expect(turned).toEqual({ down: [0, 0, 1], level: 20 });
    expect(downEdges(bodies, [topEdge], turned, 45)).toEqual({ count: 1, onBed: 1 });
    expect(downEdges(bodies, [bedEdge], turned, 45).count).toBe(0);
    // No print face, or one that is gone or round: as designed.
    expect(bedOf(bodies, 0, { B: 'F9:gone' })).toEqual(bed);
    expect(bedOf(bodies, 0, { B: 'F4:round' })).toEqual(bed);
  });

  it('lays a body printed in one piece with others on the print face of the piece, as the print check does (review of BC-08)', () => {
    const lid = { name: 'C', model: { table: { faces: [{ name: 'C1:+y', point: [5, 30, 5], planeNormal: [0, 1, 0] }] }, edgeFaces: new Uint32Array(), vertices: Float32Array.from([0, 30, 0, 10, 25, 10]) } };
    const piece = [...bodies, lid] as unknown as BodyModel[];
    // B has no print face of its own: it lies on C's, and the bed is the piece's farthest point that way (y 30).
    expect(bedOf(piece, 0, { C: 'C1:+y' }, [['B', 'C']])).toEqual({ down: [0, 1, 0], level: 30 });
    // Not in a group: B stands as designed.
    expect(bedOf(piece, 0, { C: 'C1:+y' }, [])).toEqual(bed);
  });

  it('offers the radius as a chamfer of whole layers for a fillet on edges facing down, and says nothing elsewhere', () => {
    expect(actionPlan('fillet', 1, bodies, [bedEdge, topEdge], bed, pla())).toEqual({
      size: 1,
      notes: [{ note: 'downFillet', count: 1, onBed: 1, chamfer: 1, free: true, overhang: 45, material: 'PLA' }],
    });
    // Rounded to whole layers, at least two: 0.3 → 0.4 and 0.5 → 0.6 at 0.2 mm, 0.5 → 0.48 at 0.12 mm.
    expect(actionPlan('fillet', 0.3, bodies, [ledgeEdge], bed, pla()).notes[0]).toMatchObject({ onBed: 0, chamfer: 0.4 });
    expect(actionPlan('fillet', 0.5, bodies, [ledgeEdge], bed, pla()).notes[0]).toMatchObject({ chamfer: 0.6 });
    expect(actionPlan('fillet', 0.5, bodies, [ledgeEdge], bed, pla(0.4, 0.12)).notes[0]).toMatchObject({ chamfer: 0.48 });
    // PETG takes 40°, TPU 35°: the 45° chamfer is no promise of printing without support there.
    expect(actionPlan('fillet', 1, bodies, [bedEdge], bed, { ...pla(), overhang: 40, material: 'PETG' }).notes[0]).toMatchObject({ free: false, overhang: 40, material: 'PETG' });
    expect(actionPlan('fillet', 1, bodies, [topEdge, innerEdge], bed, pla())).toEqual({ size: 1, notes: [] });
    expect(actionPlan('chamfer', 0.4, bodies, [bedEdge], bed, pla())).toEqual({ size: 0.4, notes: [] });
  });

  it('drills a hole with the material allowance and says when it lies too wide across the layers', () => {
    // A wall: the hole lies; 7.85 + 0.15 = 8.00 mm prints round (LYING_HOLE), 8.01 does not.
    expect(actionPlan('hole', 7.85, bodies, [face(2)], bed, pla())).toEqual({ size: 8, notes: [{ note: 'holeAllowance', drilled: 8, allowance: 0.15, material: 'PLA' }] });
    expect(actionPlan('hole', 7.86, bodies, [face(2)], bed, pla()).notes).toContainEqual({ note: 'lyingHole', drilled: 8.01, most: 8 });
    // Upright in the top face a wide hole stands. Drilled into a face leaning 46° from the vertical, its axis is 44° from
    // upright and its wall leans 44°: it stands; into one leaning 44°, its wall leans 46° and it lies.
    expect(actionPlan('hole', 20, bodies, [face(1)], bed, pla()).notes.map((note) => note.note)).toEqual(['holeAllowance']);
    expect(actionPlan('hole', 20, bodies, [face(4)], bed, pla()).notes.map((note) => note.note)).toEqual(['holeAllowance']);
    expect(actionPlan('hole', 20, bodies, [face(5)], bed, pla()).notes.map((note) => note.note)).toEqual(['holeAllowance', 'lyingHole']);
    // A material that does not shrink: drilled as typed, nothing to say.
    expect(actionPlan('hole', 3, bodies, [face(1)], bed, { ...pla(), holeShrink: 0 })).toEqual({ size: 3, notes: [] });
  });

  it('starts a pattern of openings with webs that print, and cuts it through or to a depth inside the wall', () => {
    const { printer } = pla();
    expect([4, 8, 7.3].map((size) => openingsWeb(size, printer))).toEqual([1.2, 1.6, 1.46]);
    // A 0.8 mm nozzle: two lines are 1.8 mm.
    expect(openingsWeb(4, pla(0.8, 0.4).printer)).toBe(1.8);
    expect(wallNote(0.3, printer)).toEqual({ note: 'wallNoPrint', least: 0.42, better: 0.9, refuse: true });
    expect(wallNote(0.5, printer)).toEqual({ note: 'wallThin', least: 0.9, better: 0.9 });
    expect(wallNote(1.6, printer)).toBeNull();
    // Through the wall a hundredth more; as deep as the wall is through too.
    expect(openingsDepth(null, 3, printer)).toEqual({ depth: 3.01 });
    expect(openingsDepth(3, 3, printer)).toEqual({ depth: 3.01 });
    expect(openingsDepth(1.5, 3, printer)).toEqual({ depth: 1.5 });
    expect(openingsDepth(2.5, 3, printer)).toEqual({ depth: 2.5, skin: { left: 0.5, least: 0.9 } });
    // Lying on the bed the rest is a floor: four layers of 0.3 mm.
    expect(openingsDepth(2, 3, pla(0.4, 0.3).printer)).toEqual({ depth: 2 });
    expect(openingsDepth(2, 3, pla(0.4, 0.3).printer, true)).toEqual({ depth: 2, skin: { left: 1, least: 1.2 } });
    expect([0, 0.1, 3.2, Number.NaN].map((typed) => openingsDepth(typed, 3, printer))).toEqual([null, null, null, null]);
    expect(openingsDepth(null, 0, printer)).toBeNull();
  });

  it('holds a shell wall against the narrowest line, two lines and the line grid of the nozzle in use', () => {
    // 0.4 mm nozzle: lines of 0.45, the narrowest line a slicer lays 0.42.
    expect(actionPlan('shell', 0.41, bodies, [face(1)], bed, pla())).toEqual({ size: 0.41, notes: [{ note: 'wallNoPrint', least: 0.42, better: 0.9, refuse: true }] });
    // Floor and lid stay as thick: under four 0.2 mm layers (0.8 mm, the check's minimumFloor) they get a word too.
    expect(actionPlan('shell', 0.42, bodies, [face(1)], bed, pla()).notes).toEqual([{ note: 'wallThin', least: 0.9, better: 0.9 }, { note: 'floorThin', least: 0.8, layers: 4, better: 0.9 }]);
    expect(actionPlan('shell', 0.798, bodies, [face(1)], bed, pla()).notes.map((note) => note.note)).toEqual(['wallThin', 'floorThin']);
    expect(actionPlan('shell', 0.7995, bodies, [face(1)], bed, pla()).notes.map((note) => note.note)).toEqual(['wallThin']);
    // Within the check's 0.001 mm of a limit: as the check, not refused or called thin.
    expect(actionPlan('shell', 0.4195, bodies, [face(1)], bed, pla()).notes.map((note) => note.note)).toEqual(['wallThin', 'floorThin']);
    expect(actionPlan('shell', 0.8995, bodies, [face(1)], bed, pla()).notes.map((note) => note.note)).toEqual(['wallLines']);
    // 0.3 mm layers: the floor is four of them, 1.2 mm; a body with no flat face left (both picked) has none.
    expect(actionPlan('shell', 0.9, bodies, [face(1)], bed, pla(0.4, 0.3)).notes).toEqual([{ note: 'floorThin', least: 1.2, layers: 4, better: 1.35 }]);
    const tube = [{ name: 'T', model: { table: { faces: [faces[0], faces[1], faces[2]] } } }] as unknown as BodyModel[];
    expect(actionPlan('shell', 0.9, tube, [face(0), face(1)], bed, pla(0.4, 0.3)).notes).toEqual([]);
    // A face 46° from upright is a floor to the check (within 45° of the bed), one at 44° is a wall; and lying on its side, the x faces are.
    const slanted = (index: number) => [{ name: 'S', model: { table: { faces: [faces[0], faces[1], faces[2], faces[index]] } } }] as unknown as BodyModel[];
    expect(actionPlan('shell', 0.9, slanted(4), [face(0), face(1)], bed, pla(0.4, 0.3)).notes.map((note) => note.note)).toEqual(['floorThin']);
    expect(actionPlan('shell', 0.9, slanted(5), [face(0), face(1)], bed, pla(0.4, 0.3)).notes).toEqual([]);
    expect(actionPlan('shell', 0.9, tube, [face(0), face(1)], { ...bed, down: [1, 0, 0] }, pla(0.4, 0.3)).notes.map((note) => note.note)).toEqual(['floorThin']);
    // Layers as the check counts them, to a tenth: 0.8 mm are 5.3 layers of 0.15 and 6.7 of 0.12.
    expect(actionPlan('shell', 0.5, bodies, [face(1)], bed, pla(0.4, 0.15)).notes.at(-1)).toMatchObject({ note: 'floorThin', least: 0.8, layers: 5.3 });
    expect(actionPlan('shell', 0.5, bodies, [face(1)], bed, pla(0.4, 0.12)).notes.at(-1)).toMatchObject({ note: 'floorThin', least: 0.8, layers: 6.7 });
    expect(actionPlan('shell', 0.89, bodies, [face(1)], bed, pla()).notes).toEqual([{ note: 'wallThin', least: 0.9, better: 0.9 }]);
    expect(actionPlan('shell', 0.9, bodies, [face(1)], bed, pla()).notes).toEqual([]);
    expect(actionPlan('shell', 1.6, bodies, [face(1)], bed, pla()).notes).toEqual([{ note: 'wallLines', line: 0.45, better: 1.8 }]);
    expect(actionPlan('shell', 1.8, bodies, [face(1)], bed, pla()).notes).toEqual([]);
    // 0.6 mm nozzle: 1.35 is two lines of 0.675; 0.62 is its narrowest line.
    expect(actionPlan('shell', 1.35, bodies, [face(1)], bed, pla(0.6, 0.3)).notes).toEqual([]);
    expect(actionPlan('shell', 0.61, bodies, [face(1)], bed, pla(0.6, 0.3)).notes[0]).toMatchObject({ note: 'wallNoPrint', least: 0.62 });
  });

  it('starts each field from the printer in use', () => {
    const at = (nozzle: number, layer: number, bed = false) => (['fillet', 'chamfer', 'extrude', 'hole', 'shell'] as const).map((kind) => startSize(kind, { nozzle, layer }, bed));
    expect(at(0.4, 0.2)).toEqual([1, 0.6, 5, 3, 1.35]);
    expect(at(0.4, 0.2, true)[1]).toBe(0.4);
    // Lines of 0.28 mm at 0.25 mm: half the check's two-line wall of 0.56 (designFit lineWidth, BC-14).
    expect(at(0.25, 0.12)).toEqual([1, 0.6, 5, 3, 0.84]);
    expect(at(0.25, 0.12, true)[1]).toBe(0.24);
    expect(at(1.2, 0.6)).toEqual([1.2, 0.6, 5, 3, 4.05]);
    // Before the part's profile is known: the blocks' default printer, no allowance.
    expect(actionPrint(null)).toEqual({ printer: { nozzle: 0.4, layer: 0.2 }, overhang: 45, holeShrink: 0, material: '' });
  });
});

describe('the clearance between bodies as SolidCraft measures it (F2)', () => {
  it('keeps overlaps and near pairs, and leaves out what does not fit the contract', () => {
    const measured = clearanceOf({
      overlaps: [
        { a: 'A', b: 'B', volume_mm3: 100, area_mm2: 240, bbox: { min: [9, 0, 0], max: [10, 10, 10] }, center: [9.5, 5, 5] },
        { a: 'A', b: 'B', volume_mm3: 'much', bbox: { min: [0, 0, 0], max: [1, 1, 1] } },
      ],
      near: [
        { a: 'A', b: 'C', distance_mm: 0.1, from: [0, 10, 10], to: [0, 10.1, 10] },
        { a: 'A', b: null, distance_mm: 0.1, from: [0, 0, 0], to: [0, 0, 0] },
      ],
      unchecked: [
        { a: 'Mesh', b: null, reason: 'mesh body: not checked' },
        { a: 'Mesh', b: 'Lid', reason: 'not checked: the time budget of 240 s ran out' },
      ],
    });
    // A mesh body is not measured: it is named, so the check can say that its clearance is unknown.
    expect(measured).toEqual({
      // Only the mesh body is named as one; the pair that was not finished makes the measure incomplete (review 4 of PR 357).
      unchecked: ['Mesh'],
      incomplete: true,
      overlaps: [{ a: 'A', b: 'B', volume: 100, box: { min: [9, 0, 0], max: [10, 10, 10] } }],
      near: [{ a: 'A', b: 'C', distance: 0.1, from: [0, 10, 10], to: [0, 10.1, 10] }],
    });
    expect(clearanceOf(null)).toEqual({ overlaps: [], near: [] });
  });

  it('counts an overlap declared intended as one, and says so where it cannot measure it (SolidCraft 0.77)', async () => {
    const box = { min: [9, 0, 0], max: [10, 10, 10] };
    const clearance = { overlaps: [], near: [], intended: [{ a: 'A', b: 'B', reason: 'press fit', volume_mm3: 100, session: true }] };
    const interference = { count: 1, interferences: [{ a: 'A', b: 'B', bbox: box, volume_mm3: 100 }] };
    const measure = (again: unknown, others: Record<string, unknown> = {}) => {
      const answers: Record<string, unknown> = { 'inspect.clearance': clearance, 'inspect.interference': again, ...others };
      const requester: ControlRequester = {
        request: <T>(_method: string, params: Record<string, unknown> = {}) => {
          const commands = params.commands as { command: string }[];
          const results = commands.map((step) => answers[step.command] ?? {});
          return Promise.resolve({ completed: results.length, results } as T);
        },
      };
      return new ActionService(() => requester, tmpdir()).clearance(['A', 'B'], 0.2);
    };
    expect(await measure(interference)).toEqual({ overlaps: [{ a: 'A', b: 'B', volume: 100, box }], near: [] });
    expect(await measure({ count: 0 })).toEqual({ overlaps: [], near: [], incomplete: true });
    expect(clearanceOf({ intended: [{ a: 'A', b: 'B', reason: 'sits on it', distance_mm: 0 }] })).toEqual({ overlaps: [], near: [], incomplete: true });
    // Apart as they stand, a declared pair is in no answer, and the joint runs skip it: only a design with joints needs to say so.
    const apart = { 'inspect.clearance': { overlaps: [], near: [] }, 'assembly.intended_contact.list': { contacts: [{ a: { body: 'A' }, b: { body: 'B' }, reason: 'x' }] } };
    expect(await measure({}, apart)).toEqual({ overlaps: [], near: [] });
    expect(await measure({}, { ...apart, 'joint.list': { joints: [{ name: 'Hinge' }] } })).toEqual({ overlaps: [], near: [], incomplete: true });
  });

  it('checks a driver\'s way to the screw holes of the parts, and names only those their own body blocks', () => {
    // inspect.holes of SolidCraft 0.62.0 on the probe box: three 3.4 mm holes drilled down into the floor.
    const holes = { holes: [{ body: 'Kasten', center: [6.5, 20, 3], axis: [0, 0, -1], diameter: 3.4 }, { body: 'Kasten', center: [58, 20, 3], axis: [0, 0, -1], diameter: 3.4 }, { body: 'Kasten', center: [0, 0, 0], axis: [0, 0, -1], diameter: 20 }, { body: 'Schraube', center: [1, 1, 1], axis: [0, 0, 1], diameter: 3 }] };
    const steps = screwReachSteps(holes, ['Kasten']);
    // Wider than an M12's hole is no screw hole, and a body that is not a part (a bought screw) is not checked.
    expect(steps.map((hole) => hole.at)).toEqual([[6.5, 20, 3], [58, 20, 3]]);
    expect(steps[0]?.step).toEqual({ command: 'inspect.socket_reach', params: { edge: [8.2, 20, 3], diameter: 5.78, length: 30 } });
    // Blocked 9 mm up by the box itself (the overhang); another body in the way (a lid over an insert) does not count.
    const answers = [{ clear: false, blocked: [{ body: 'Deckel', from_mm: 12, volume_mm3: 40 }] }, { clear: false, blocked: [{ body: 'Kasten', from_mm: 9, volume_mm3: 78.7 }] }];
    expect(screwBlockedOf(steps, answers)).toEqual([{ body: 'Kasten', diameter: 3.4, at: [58, 20, 3], from: 9 }]);
    expect(screwReachSteps(null, ['Kasten'])).toEqual([]);
  });

  it('measures a recessed hole at its own rim, out of the material, and knows a nut\'s pocket', async () => {
    // Measured with SolidCraft 0.77.0 on a trolley: a chamfered peg hole with the next part flush on it, a nut's pocket (its
    // 9.2 mm hole through 1.8 mm), one such hole blocked at both ends, and one SolidCraft cannot measure.
    const holes = { holes: [
      { body: 'Tower', center: [10, 0, 0], axis: [0, 0, 1], diameter: 5.6, depth: 8.5, through: false, countersink: { diameter: 6.6 } },
      { body: 'Base', center: [30, 0, 0], axis: [0, 0, -1], diameter: 9.2, depth: 1.8, through: true },
      { body: 'Base', center: [50, 0, 0], axis: [0, 0, -1], diameter: 9.2, depth: 1.8, through: true },
      { body: 'Base', center: [70, 0, 0], axis: [0, 0, -1], diameter: 3.4, depth: 6, through: false },
    ] };
    const own = (body: string, direction: number[], from = 0) => ({ clear: false, direction, blocked: [{ body, from_mm: from }] });
    const asked: Record<string, unknown>[] = [];
    const answer = (params: Record<string, unknown>) => {
      asked.push(params);
      const [x, , z] = params.edge as number[];
      if (x === 71.7) return null;
      if (x === 13.3) return params.flip === true ? own('Base', [0, 0, -1]) : own('Tower', [0, 0, 1]);
      if (z === 0) return own('Base', [0, 0, 1]);
      return x === 34.6 ? { clear: true, direction: [0, 0, -1], blocked: [] } : own('Base', [0, 0, -1], 4);
    };
    const requester: ControlRequester = {
      request: <T>(_method: string, params: Record<string, unknown> = {}) => {
        const results: unknown[] = [];
        for (const step of params.commands as { command: string; params: Record<string, unknown> }[]) {
          const result = step.command === 'inspect.holes' ? holes : step.command === 'inspect.socket_reach' ? answer(step.params) : {};
          if (!result) return Promise.resolve({ completed: results.length, results, failed: { index: results.length, error: 'no edge' } } as T);
          results.push(result);
        }
        return Promise.resolve({ completed: results.length, results } as T);
      },
    };
    const found = await new ActionService(() => requester, tmpdir()).clearance(['Tower', 'Base'], 0.2);
    expect(found.screwBlocked).toEqual([{ body: 'Base', diameter: 9.2, at: [50, 0, 0], from: 0 }]);
    expect(asked.filter((params) => params.flip === true).map((params) => params.edge)).toEqual([[13.3, 0, 0]]);
    expect(asked.slice(-2).map((params) => params.edge)).toEqual([[34.6, 0, -1.8], [54.6, 0, -1.8]]);
  });

  it('takes no channel open along its side for a screw hole', async () => {
    // Measured with SolidCraft 0.77.0 on the cable clip: its 12 mm channel, open 9 mm wide at the top, over the plate. The
    // second hole has the same plate in its way but a full circle, in two edges, at one end.
    const channel = (x: number) => ({ body: 'CableClip', center: [x, 10, 12], axis: [0, -1, 0], diameter: 12, depth: 20, through: true });
    const arc = (x: number, y: number, length: number, up = -1) => ({ start: [x - 6, y, 12], mid: [x, y, 12 + 6 * up], end: [x + 6, y, 12], length });
    const answers: Record<string, unknown> = {
      'inspect.holes': { holes: [channel(0), channel(40)] },
      'inspect.socket_reach': { clear: false, blocked: [{ body: 'CableClip', from_mm: 0 }] },
      'model.edges': { edges: [arc(0, 10, 27.5), arc(0, -10, 27.5), arc(40, 10, 27.5), arc(40, -10, 18.85), arc(40, -10, 18.85, 1)] },
    };
    const requester: ControlRequester = {
      request: <T>(_method: string, params: Record<string, unknown> = {}) => {
        const results = (params.commands as { command: string }[]).map((step) => answers[step.command] ?? {});
        return Promise.resolve({ completed: results.length, results } as T);
      },
    };
    const measure = async () => (await new ActionService(() => requester, tmpdir()).clearance(['CableClip', 'Other'], 0.2)).screwBlocked?.map((hole) => hole.at);
    expect(await measure()).toEqual([[40, 10, 12]]);
    // Without its edges a hole stays reported.
    answers['model.edges'] = {};
    expect(await measure()).toEqual([[0, 10, 12], [40, 10, 12]]);
  });

  it('takes no bore on a hinge\'s line for a screw hole: its pin is in it', () => {
    // The website's hinged box: the lid's knuckles bored along x on the hinge line y 41.8, z 3; one screw hole in its top.
    const holes = { holes: [{ body: 'Lid', center: [6, 41.8, 3], axis: [1, 0, 0], diameter: 3.8 }, { body: 'Lid', center: [30, 41.8, 3], axis: [-1, 0, 0], diameter: 3.8 }, { body: 'Lid', center: [30, 60, 4], axis: [0, 0, 1], diameter: 3.4 }] };
    const joints = { joints: [{ name: 'Lid hinge', type: 'revolute', frame_a: { origin: [30, 41.8, 3], z: [1, 0, 0] } }, { name: 'Slide', type: 'prismatic', frame_a: { origin: [30, 60, 4], z: [0, 0, 1] } }] };
    expect(screwReachSteps(holes, ['Lid'], joints).map((hole) => hole.at)).toEqual([[30, 60, 4]]);
    // Without joints every bore is checked, as before.
    expect(screwReachSteps(holes, ['Lid']).length).toBe(3);
  });

  it('pairs the holes of two touching bodies that nearly line up (inspect.hole_stacks, 0.49.0)', () => {
    // Measured with SolidCraft 0.49.0: two 5 mm plates, one pair of 3.4 mm holes on one line, one pair 1.5 mm apart.
    const hole = (body: string, at: number[]) => ({ at, axis: [0, 0, -1], body, d_mm: 3.4, depth_mm: 5, slot: null });
    const stacks = { lone: [hole('Base', [30, 15, 5]), hole('Cover', [31.5, 15, 10])], stacks: [{ axis: [0, 0, -1], layers: [] }] };
    expect(offsetHolesOf(stacks)).toEqual([{ a: 'Base', b: 'Cover', offset: 1.5, diameter: 3.4, at: [30.75, 15, 7.5] }]);
    // Further apart than a hole is wide they are two holes, not one missed; holes that do not meet along the axis, or of one body, pair with none.
    expect(offsetHolesOf({ lone: [hole('Base', [30, 15, 5]), hole('Cover', [34, 15, 10])] })).toEqual([]);
    expect(offsetHolesOf({ lone: [hole('Base', [30, 15, 5]), hole('Cover', [31.5, 15, 20])] })).toEqual([]);
    expect(offsetHolesOf({ lone: [hole('Base', [30, 15, 5]), hole('Base', [31.5, 15, 10])] })).toEqual([]);
    expect(offsetHolesOf({ lone: [{ ...hole('Base', [30, 15, 5]), d_mm: 'wide' }, hole('Cover', [31.5, 15, 10])] })).toEqual([]);
    expect(offsetHolesOf(null)).toEqual([]);
  });
});

describe('a drawing that goes beside the part (30.12.2026)', () => {
  const svg = [{ command: 'sketch.create', params: {} }, { command: 'sketch.insert_svg', params: {} }, { command: 'solid.extrude', params: {} }];
  // SolidCraft 0.77.0's own words for a 181 mm ring on a 40 × 30 mm face, engraved and raised.
  const cut = 'the cut removes no material; check where its profile lies, the direction and the distance';
  const loose = "the joined piece doesn't touch `box`, so `box` is now in 2 separate pieces (New Body makes it a body of its own)";

  it('is refused with SolidCraft’s reason, which other steps keep as a warning', () => {
    expect(missedPart(svg, [{}, {}, { warning: cut }])).toBe(cut);
    expect(missedPart(svg, [{}, null, { warning: loose }])).toBe(loose);
    expect(missedPart(svg, [{}, {}, { warning: 'something else' }])).toBeNull();
    expect(missedPart(svg, undefined)).toBeNull();
    // A logo in colours: a fill on another one finds its pocket cut already.
    expect(missedPart([...svg, { command: 'solid.combine', params: {} }], [{}, {}, {}, { warning: 'the cut removes no material; check that the tool bodies overlap `Body1`' }])).toBeNull();
    expect(missedPart([{ command: 'solid.extrude', params: {} }], [{ warning: cut }])).toBeNull();
    // Copies of a hole past the edge of its plate.
    const outside = '2 of 6 copies fall outside Body1 and change nothing';
    expect(missedPart([{ command: 'solid.pattern.rectangular', params: {} }], [{ warning: outside }])).toBe(outside);
    expect(missedPart([{ command: 'solid.pattern.rectangular', params: {} }], [{ warning: 'also copied 4 more faces of the same pocket or boss, which the picked faces need to close' }])).toBeNull();
    expect(refusalKind(outside)).toBe('copyOutside');
    expect(refusalKind(cut)).toBe('offFace');
    expect(refusalKind(loose)).toBe('offFace');
  });
});

describe('the distance of two parallel faces in the dimension field', () => {
  it('measures along the normal and leaves out tilted faces, other bodies and the same face', () => {
    const face = (name: string, point: number[], planeNormal?: number[]) => ({ name, point, planeNormal });
    const faces = [face('F1:+z', [0, 0, 10], [0, 0, 1]), face('F2:-z', [5, 5, 4], [0, 0, -1]), face('F3:tilt', [0, 0, 0], [0, 0.6, 0.8]), face('F4:round', [0, 0, 0])];
    const bodies = [{ name: 'B', model: { table: { faces } } }, { name: 'C', model: { table: { faces } } }] as unknown as BodyModel[];
    const at = (index: number, body = 0): Pick => ({ kind: 'face', body, face: index, point: [0, 0, 0], normal: [0, 0, 1] });
    expect(dimensionFor(bodies, [at(0), at(1)])).toEqual({ shown: 'spacing', value: 6, target: { measure: 'distance', body: 'B', faces: ['F1:+z', 'F2:-z'] }, scale: 1 });
    expect(dimensionFor(bodies, [at(0), at(2)])).toBeNull();
    expect(dimensionFor(bodies, [at(0), at(3)])).toBeNull();
    expect(dimensionFor(bodies, [at(0), at(1, 1)])).toBeNull();
    expect(dimensionFor(bodies, [at(0), at(0)])).toBeNull();
  });
});

describe('the drag arrow of the dimension field', () => {
  it('points along the edge, out of a cylinder and away from the first face', () => {
    // Segments out of order: the arrow still goes to the far end.
    const edgeModel = { edgeRanges: Uint32Array.from([0, 3]), edgeSegments: Float32Array.from([0, 0, 0, 5, 0, 0, 12, 0, 0, 20, 0, 0, 5, 0, 0, 12, 0, 0]), table: { faces: [] } };
    const length = { shown: 'length' as const, value: 20, target: { measure: 'length' as const, body: 'B', edge: 'E', point: [10, 0, 0] as [number, number, number] }, scale: 1 };
    const edgePick: Pick = { kind: 'edge', body: 0, edge: 0, point: [10, 0, 0] };
    expect(handleOf([{ name: 'B', model: edgeModel }] as unknown as BodyModel[], [edgePick], length)).toEqual({ origin: [20, 0, 0], direction: [1, 0, 0], perMm: 1 });

    const hole = { name: 'F2:hole', point: [0, 0, 0], cylinder: { origin: [0, 0, 0], axis: [0, 0, 1], radius: 3 } };
    // The hole's rim (edge 0, two segments) borders it; edge 1 belongs to other faces.
    const rim = { edgeFaces: Uint32Array.from([0, 1, 1, 2]), edgeRanges: Uint32Array.from([0, 2, 2, 1]), edgeSegments: Float32Array.from([3, 0, 0, 0, 3, 0, 0, 3, 0, -3, 0, 0, 9, 9, 9, 8, 8, 8]) };
    const holeBodies = [{ name: 'B', model: { ...rim, table: { faces: [hole] } } }] as unknown as BodyModel[];
    const diameter = { shown: 'diameter' as const, value: 6, target: { measure: 'radius' as const, body: 'B', face: 'F2:hole' }, scale: 0.5 };
    const facePick: Pick = { kind: 'face', body: 0, face: 0, point: [0, 3, 7], normal: [0, -1, 0] };
    expect(handleOf(holeBodies, [facePick], diameter)).toEqual({
      origin: [0, 3, 7],
      direction: [0, 1, 0],
      perMm: 2,
      outline: [
        [3, 0, 0],
        [0, 3, 0],
        [0, 3, 0],
        [-3, 0, 0],
      ],
      axis: [0, 0, 1],
    });

    const faces = [
      { name: 'F1:+z', point: [0, 0, 10], planeNormal: [0, 0, 1] },
      { name: 'F1:-z', point: [0, 0, 0], planeNormal: [0, 0, -1] },
    ];
    const wallBodies = [{ name: 'B', model: { table: { faces } } }] as unknown as BodyModel[];
    const at = (face: number, z: number): Pick => ({ kind: 'face', body: 0, face, point: [1, 1, z], normal: [0, 0, 1] });
    const spacing = dimensionFor(wallBodies, [at(1, 0), at(0, 10)]);
    expect(spacing && handleOf(wallBodies, [at(1, 0), at(0, 10)], spacing)).toEqual({ origin: [1, 1, 10], direction: [0, 0, 1], perMm: 1 });
  });

  it('sits beside a small face on screen, past its outline along the arrow, and on a large one', () => {
    // A hole 20 px across around (100, 100); the arrow's foot on its rim points right, out into the wall.
    const ring = Array.from({ length: 8 }, (_, i) => ({ x: 100 + 10 * Math.cos((i * Math.PI) / 4), y: 100 + 10 * Math.sin((i * Math.PI) / 4) }));
    const shift = gripShift({ x: 110, y: 100 }, { x: 5, y: 0 }, ring, 24);
    expect(shift.x).toBeCloseTo(24);
    expect(shift.y).toBeCloseTo(0);
    // From the far side the arrow points left, and the whole hole lies ahead of its foot.
    expect(gripShift({ x: 110, y: 100 }, { x: -5, y: 0 }, ring, 24).x).toBeCloseTo(-44);
    // Wider than three arrows, or an arrow that points at the camera: it stays on its foot.
    const wide = ring.map((p) => ({ x: 100 + (p.x - 100) * 4, y: 100 + (p.y - 100) * 4 }));
    expect(gripShift({ x: 140, y: 100 }, { x: 5, y: 0 }, wide, 24)).toEqual({ x: 0, y: 0 });
    expect(gripShift({ x: 110, y: 100 }, { x: 0, y: 0 }, ring, 24)).toEqual({ x: 0, y: 0 });
  });

  it('keeps the grips of a form clear of each other and of a small drawing', () => {
    // On its foot with room around it, else on along its own way until every other one is 42 px off.
    expect(clearOf({ x: 100, y: 100 }, { x: 1, y: 0 }, [{ x: 0, y: 0 }])).toEqual({ x: 100, y: 100 });
    expect(clearOf({ x: 10, y: 0 }, { x: 3, y: 0 }, [{ x: 0, y: 0 }]).x).toBeCloseTo(42);
    const spot = clearOf({ x: 10, y: 5 }, { x: 1, y: 1 }, [{ x: 0, y: 0 }, { x: 45, y: 40 }]);
    for (const other of [{ x: 0, y: 0 }, { x: 45, y: 40 }]) expect(Math.hypot(spot.x - other.x, spot.y - other.y)).toBeGreaterThan(41.9);
  });

  it('takes a free pull over a face apart into across and up', () => {
    // A face seen at a slant: 1 mm across lands 2 px right and 1 down, 1 mm up lands 3 px up.
    const [across, up] = [{ x: 2, y: 1 }, { x: 0, y: -3 }];
    expect(movedOnFace([1, 2], across, up, { x: 10, y: 5 - 12 }, false)).toEqual([6, 6]);
    expect(movedOnFace([0, 0], across, up, { x: 1, y: 0.5 }, true)).toEqual([0.5, 0]);
    // Pulled up only, the way across keeps what was typed.
    expect(movedOnFace([2.5, 0], across, up, { x: 0, y: -12 }, false)).toEqual([2.5, 4]);
    // Edge-on both lie on one line: no way to tell them apart.
    expect(movedOnFace([0, 0], across, { x: 4, y: 2 }, { x: 10, y: 0 }, false)).toBeNull();
  });

  it('turns by the way the pointer goes round the middle, also on a face seen at a slant', () => {
    // 1 mm across lands 2 px right, 1 mm up lands 1 px up: 45° on the face is a flat slope on screen.
    const [across, up] = [{ x: 2, y: 0 }, { x: 0, y: -1 }];
    expect(turnedOnFace(0, across, up, { x: 20, y: 0 }, { x: 20, y: -10 }, false)).toBe(45);
    expect(turnedOnFace(170, across, up, { x: 20, y: 0 }, { x: 0, y: -10 }, false)).toBe(-100);
    expect(turnedOnFace(0, across, up, { x: 20, y: 0 }, { x: 20, y: -3 }, true)).toBe(16.7);
    expect(turnedOnFace(0, across, { x: 4, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }, false)).toBeNull();
  });

  it('keeps a moved grip in the view: the other way past the outline, else against the edge', () => {
    const ring = Array.from({ length: 8 }, (_, i) => ({ x: 30 + 10 * Math.cos((i * Math.PI) / 4), y: 100 + 10 * Math.sin((i * Math.PI) / 4) }));
    const view = { width: 400, height: 300 };
    // Room to the right: as without a view.
    expect(gripShift({ x: 40, y: 100 }, { x: 5, y: 0 }, ring, 24, { view })).toEqual(gripShift({ x: 40, y: 100 }, { x: 5, y: 0 }, ring, 24));
    // Pointing left from the left rim, 44 px would leave the view: it goes right past the hole instead.
    const back = gripShift({ x: 20, y: 100 }, { x: -5, y: 0 }, ring, 24, { view });
    expect(back.x).toBeCloseTo(44);
    expect(back.y).toBeCloseTo(0);
    // In a view too narrow for either side it stops at the edge, its rim inside.
    const tight = gripShift({ x: 20, y: 100 }, { x: -5, y: 0 }, ring, 24, { view: { width: 50, height: 300 } });
    expect(20 + tight.x).toBeCloseTo(12);
    // Under the bar at the selection above the hole: below past the hole instead.
    const hole = Array.from({ length: 8 }, (_, i) => ({ x: 200 + 10 * Math.cos((i * Math.PI) / 4), y: 100 + 10 * Math.sin((i * Math.PI) / 4) }));
    const bar = { left: 150, top: 50, width: 120, height: 36 };
    const below = gripShift({ x: 200, y: 90 }, { x: 0, y: -5 }, hole, 24, { view, avoid: [bar] });
    expect(below.x).toBeCloseTo(0);
    expect(90 + below.y).toBeCloseTo(134);
    // On a large face it stays on its foot, unless the bar covers it: then straight down off the bar, 12 px apart.
    const large = Array.from({ length: 8 }, (_, i) => ({ x: 200 + 80 * Math.cos((i * Math.PI) / 4), y: 150 + 80 * Math.sin((i * Math.PI) / 4) }));
    expect(gripShift({ x: 200, y: 150 }, { x: 0, y: -5 }, large, 24, { view, avoid: [bar] })).toEqual({ x: 0, y: 0 });
    expect(gripShift({ x: 200, y: 90 }, { x: 0, y: -5 }, large, 24, { view, avoid: [bar] }).y).toBeCloseTo(86 + 12 + 12 - 90);
    // A hole is passed however large it is on screen: the grip sits on the wall beside it.
    expect(gripShift({ x: 280, y: 150 }, { x: 5, y: 0 }, large, 24, { view, hole: true }).x).toBeCloseTo(24);
  });

  it('turns a cylinder\'s arrow across it on screen, unless the cylinder is seen along its axis', () => {
    const axis: [number, number, number] = [1, 0, 0];
    const up: [number, number, number] = [0, 0, 1];
    const near = (v: number[], w: number[]) => v.forEach((value, i) => expect(value).toBeCloseTo(w[i] ?? Number.NaN));
    // Seen from the side, the own radial is across already and stays.
    near(acrossView([0, 0, 1], axis, [0, -1, 0], up), [0, 0, 1]);
    // A fillet facing the eye: the radial square to axis and eye, on the side the own one leans to.
    const eye: [number, number, number] = [0, -Math.SQRT1_2, Math.SQRT1_2];
    const leaning = acrossView([0, -0.6, 0.8], axis, eye, up);
    expect(leaning[0]).toBeCloseTo(0);
    expect(leaning[1]).toBeCloseTo(Math.SQRT1_2);
    expect(leaning[2]).toBeCloseTo(Math.SQRT1_2);
    // Straight at the eye it leans to neither side: upwards on screen.
    expect(acrossView(eye, axis, eye, up)[2]).toBeCloseTo(Math.SQRT1_2);
    // The far wall of an oblique hole, its radial away from the eye: across too, on its side.
    near(acrossView([0, 0.6, -0.8], axis, eye, up), [0, -Math.SQRT1_2, -Math.SQRT1_2]);
    // Seen along the axis, or within 30° of it, every radial is on screen: the own one stays.
    near(acrossView([0, 1, 0], axis, [1, 0, 0], up), [0, 1, 0]);
    near(acrossView([0, 1, 0], axis, [0.9, 0, Math.sqrt(1 - 0.81)], up), [0, 1, 0]);
  });

  it('turns screen movement along the arrow into whole millimetres, or tenths', () => {
    const handle = { origin: [0, 0, 0] as [number, number, number], direction: [1, 0, 0] as [number, number, number], perMm: 1 };
    // 1 mm along the arrow is 4 px to the right on screen.
    expect(draggedValue(20, handle, { x: 4, y: 0 }, { x: 22, y: 30 }, false)).toBe(26);
    expect(draggedValue(20, handle, { x: 4, y: 0 }, { x: 22, y: 0 }, true)).toBe(25.5);
    expect(draggedValue(20, { ...handle, perMm: 2 }, { x: 4, y: 0 }, { x: -8, y: 0 }, false)).toBe(16);
    expect(draggedValue(2, handle, { x: 4, y: 0 }, { x: -40, y: 0 }, false)).toBeNull();
    expect(draggedValue(20, handle, { x: 0.1, y: 0.1 }, { x: 5, y: 5 }, false)).toBeNull();
  });
});

describe('function blocks on a body that moves with a joint (ADR 0027)', () => {
  const slot = [
    { command: 'sketch.create', params: { plane: { origin: [62, 15, 4], x_dir: [1, 0, 0], y_dir: [0, 1, 0] }, project_edges: false } },
    { command: 'sketch.slot.center_to_center', params: { p0: [-5, 0], p1: [5, 0], width: 4 } },
    { command: 'solid.extrude', params: { distance: '-1000 mm', operation: 'cut' } },
  ];
  // component.list as SolidCraft 0.40.0-rc.3 answers once a hinge joined the two plates.
  const listing = { components: [{ id: 0, parent: null, bodies: [] }, { id: 3, parent: 0, bodies: ['Base'] }, { id: 5, parent: 0, bodies: ['Flap'] }] };
  const service = (answer: unknown) => {
    const asked: string[] = [];
    const requester: ControlRequester = {
      request: <T>(_method: string, params: Record<string, unknown> = {}) => {
        const commands = params.commands as { command: string }[];
        asked.push(...commands.map((step) => step.command));
        return Promise.resolve({ completed: commands.length, results: commands.map(() => answer) } as T);
      },
    };
    return { actions: new ActionService(() => requester, tmpdir()), asked };
  };

  it('sketches with the body\'s component active, and goes back to the design level', async () => {
    const { actions } = service(listing);
    expect((await actions.inComponentOf('Flap', slot)).map((step) => (step.command === 'component.activate' ? `activate ${String(step.params.component)}` : step.command))).toEqual([
      'activate 5',
      'sketch.create',
      'sketch.slot.center_to_center',
      'solid.extrude',
      'activate 0',
    ]);
  });

  it('builds on the very copy that was picked of a part placed more than once', async () => {
    // component.list of a loaded STEP assembly with one part placed twice, as SolidCraft 0.62.0 and 0.77.0 answer.
    const child = (component: number, id: number, name: string) => ({ component, id, name });
    const { actions } = service({
      components: [
        { id: 0, parent: null, bodies: [], children: [child(1, 2, 'Regal:1')] },
        { id: 1, parent: 0, bodies: ['Brett'], children: [child(3, 4, 'Fuss:1'), child(3, 5, 'Fuss:2')] },
        { id: 3, parent: 1, bodies: ['Fuss (rund)'], children: [] },
      ],
    });
    const first = async (body: string) => (await actions.inComponentOf(body, slot))[0];
    expect(await first('Fuss (rund)')).toEqual({ command: 'component.activate', params: { component: 3 } });
    expect(await first('Fuss (rund) (Regal:1/Fuss:2)')).toEqual({ command: 'component.activate', params: { component: 3, occurrence: 5, path: [2, 5] } });
    // No such placement: the steps stay as they are.
    expect((await first('Fuss (rund) (Regal:1/Fuss:3)'))?.command).toBe('sketch.create');
  });

  it('tells the copies of a part from its other bodies, and names the place of one', () => {
    const child = (component: number, id: number, name: string) => ({ component, id, name });
    const listing = {
      components: [
        { id: 0, parent: null, bodies: ['Lid'], children: [child(3, 4, 'Foot:1'), child(3, 5, 'Foot:2')] },
        { id: 3, parent: 0, bodies: ['Foot', 'Foot (1)'], children: [], occurrences: [child(3, 4, 'Foot:1'), child(3, 5, 'Foot:2')] },
      ],
    };
    const names = ['Lid', 'Foot', 'Foot (1)', 'Foot (Foot:2)', 'Foot (1) (Foot:2)'];
    expect(copiesOf(listing, 'Foot', names)).toEqual(['Foot (Foot:2)']);
    expect(copiesOf(listing, 'Foot (1) (Foot:2)', names)).toEqual(['Foot (1)']);
    expect(copiesOf(listing, 'Lid', names)).toEqual([]);
    expect([occurrenceOf(listing, 'Foot'), occurrenceOf(listing, 'Foot (Foot:2)'), occurrenceOf(listing, 'Lid')]).toEqual(['Foot:1', 'Foot:2', null]);
  });

  it('leaves the steps as they are for a body in the design itself, and does not ask for steps that pick by a point', async () => {
    const plain = service({ components: [{ id: 0, parent: null, bodies: ['Flap'] }] });
    expect(await plain.actions.inComponentOf('Flap', slot)).toEqual(slot);
    const picked = service(listing);
    const hole = [{ command: 'solid.hole', params: { position: [62, 15, 4], diameter: '3 mm' } }];
    expect(await picked.actions.inComponentOf('Flap', hole)).toEqual(hole);
    expect(picked.asked).toEqual([]);
  });
});

describe('a function block from the form: a cut through goes through the wall at its point, or says that it could not tell (audit W2)', () => {
  // The box 60 × 40 × 30 with walls of 2 mm; the trial of a cut at [0, 20, 15] leaves one piece in each side wall.
  const pieces = [58, 0].map((x, k) => ({ name: `PartBuddy through${k ? ' (1)' : ''}`, bbox: { min: [x, 18.3, 13.3], max: [x + 2, 21.7, 16.7] }, center_of_mass: [x + 1, 20, 15] }));
  function form(answer: 'pieces' | 'refused' | 'throws') {
    const sent: { commands: string[]; rollback: boolean }[] = [];
    const requester: ControlRequester = {
      request: <T>(_method: string, params: Record<string, unknown> = {}) => {
        const commands = params.commands as { command: string }[];
        sent.push({ commands: commands.map((step) => step.command), rollback: params.rollback === true });
        if (params.rollback === true && commands.some((step) => step.command === 'solid.box')) {
          if (answer === 'throws') return Promise.reject(new Error('engine gone'));
          const at = answer === 'refused' ? commands.findIndex((step) => step.command === 'solid.hole') : commands.length - 1;
          const results = commands.slice(0, at).map((step) => (step.command === 'inspect.measure' ? { bodies: pieces } : {}));
          return Promise.resolve({ results, failed: { index: at, command: commands[at]?.command, error: 'no' } } as T);
        }
        return Promise.resolve({ results: commands.map(() => ({ components: [] })) } as T);
      },
    };
    const logged: string[] = [];
    return { service: new ActionService(() => requester, tmpdir()), sent, logged, log: (line: string) => logged.push(line) };
  }
  const hole: FeatureBlock = { block: 'screwHole', body: 'Dose', point: [0, 20, 15], size: 'M3', head: 'none', fit: 'normal' };

  it('measures the reach on trial and builds that deep', async () => {
    const { service, logged, log } = form('pieces');
    expect(await service.blockSteps(hole, undefined, log)).toEqual({ steps: [{ command: 'solid.hole', params: { position: [0, 20, 15], diameter: '3.55 mm', depth: '3 mm', type: 'countersink', cs_diameter: '4.55 mm', cs_angle: '90 deg', targets: ['Dose'] } }], unmeasured: false, wall: 2 });
    expect(logged).toEqual([]);
  });

  it('builds for the printer it is given, as the assistant does: bridge layers of its layer (review of BC-12)', async () => {
    const { service, log } = form('pieces');
    const { steps } = await service.blockSteps({ ...hole, head: 'cap' }, undefined, log, { nozzle: 0.6, layer: 0.3 });
    expect(steps[0]?.params).toMatchObject({ type: 'counterbore', bridge: '0.3 mm' });
    expect((await service.blockSteps({ ...hole, head: 'cap' }, undefined, log)).steps[0]?.params).toMatchObject({ bridge: '0.2 mm' });
    // The form's material too (index.ts toolPrinter): PP's hole allowance of 0.3 mm draws the M3 hole 3.7 mm (audit S-10).
    expect((await service.blockSteps(hole, undefined, log, { nozzle: 0.4, layer: 0.2, material: { holeShrink: 0.3, clearance: { clamp: 0.1, push: 0.2, slide: 0.3, turn: 0.35 } } })).steps[0]?.params).toMatchObject({ diameter: '3.7 mm' });
  });

  it('when SolidCraft refuses the trial or the engine fails, builds through all, logs a warning and says unmeasured for the form', async () => {
    for (const answer of ['refused', 'throws'] as const) {
      const { service, logged, log } = form(answer);
      const { steps, unmeasured } = await service.blockSteps(hole, undefined, log);
      expect(unmeasured, answer).toBe(true);
      expect(steps[0]?.params, answer).not.toHaveProperty('depth');
      expect(logged, answer).toEqual([answer === 'refused' ? 'Warning: screwHole on Dose: SolidCraft refused the trial of its reach; it goes through all of the body' : 'Warning: screwHole on Dose: the trial of its reach failed (engine gone); it goes through all of the body']);
    }
    // A point no piece holds.
    const off = form('pieces');
    expect((await off.service.blockSteps({ ...hole, point: [-1, 20, 15] }, undefined, off.log)).unmeasured).toBe(true);
    expect(off.logged[0]).toContain('no wall of the body at a point');
  });

  it("tries a snap fit's root on its own and keeps it only where each edge adds what its radius does (second review of BC-17, S1/S2)", async () => {
    const snap: Extract<FeatureBlock, { block: 'snapFit' }> = { block: 'snapFit', body: 'Dose', point: [0, 20, 15], normal: [0, 0, 1], size: 'M3', length: 12, thickness: 1.5, width: 5, catchDepth: 0.8, catchLength: 1.5, hook: 'y+' };
    const edge = rootGrowth(5, 0.9);
    // A trial as SolidCraft answers it: each fillet adds `adds(n)` or is refused, and the closing step fails on purpose.
    const tried = (adds: (n: number) => number | Error, measured = true) => {
      const sent: string[][] = [];
      const requester: ControlRequester = {
        request: <T>(_method: string, params: Record<string, unknown> = {}) => {
          const commands = params.commands as { command: string }[];
          sent.push(commands.map((step) => step.command));
          let volume = 500;
          let n = 0;
          const results: unknown[] = [];
          for (const [index, step] of commands.entries()) {
            if (step.command === 'sketch.inspect') return Promise.resolve({ results, failed: { index, command: step.command, error: 'no sketch' } } as T);
            if (step.command === 'solid.fillet') {
              const add = adds((n += 1));
              if (add instanceof Error) return Promise.resolve({ results, failed: { index, command: step.command, error: add.message } } as T);
              volume += add;
            }
            results.push(step.command === 'inspect.measure' ? (measured ? { bodies: [{ name: 'Dose', volume_mm3: volume }] } : {}) : {});
          }
          return Promise.resolve({ results } as T);
        },
      };
      return { service: new ActionService(() => requester, tmpdir()), sent };
    };
    const steps = [{ command: 'plastic.snap_fit', params: {} }];
    const good = tried(() => edge);
    expect(await good.service.rootOf(snap, steps)).toBe(0.9);
    expect(good.sent[0]).toEqual(['plastic.snap_fit', 'inspect.measure', 'solid.fillet', 'inspect.measure', 'solid.fillet', 'inspect.measure', 'sketch.inspect']);
    expect(await tried((n) => (n === 2 ? new Error('no') : edge)).service.rootOf(snap, steps)).toBeNull();
    expect(await tried((n) => (n === 1 ? 0.43 : -0.1)).service.rootOf(snap, steps)).toBeNull();
    // Not measured proves nothing: kept, as the assistant's block keeps it.
    expect(await tried(() => edge, false).service.rootOf(snap, steps)).toBe(0.9);
  });

  it('tries nothing for a block with a depth, or one asked to go through all of its body', async () => {
    const { service, sent, log } = form('pieces');
    expect((await service.blockSteps({ ...hole, through: 'body' }, undefined, log)).unmeasured).toBe(false);
    expect((await service.blockSteps({ block: 'insertSeat', body: 'Dose', point: [0, 20, 15], size: 'M3', diameter: 4, depth: 6.7 }, undefined, log)).unmeasured).toBe(false);
    expect(sent.some((batch) => batch.rollback)).toBe(false);
  });
});
