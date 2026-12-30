import { describe, expect, it } from 'vitest';

import type { UpstreamTools } from '../src/main/agents/gateProxy';
import type { Run } from '../src/main/agents/takeBack';
import { occurrenceOf } from '../src/main/solidcraft/actions';
import { activated, snapNeeds, unusedSaid, closureTrial, latchTrial, MECHANISM_GUIDANCE, MECHANISM_TOOL, snapTrial, pegStock, screwStock, hingeOf, lineProblem, reach, skinProblem, latchOf, lidOf, lipOf, pegOf, railTravel, screwOf, slideOf, snapOf, withMechanismTool, refusal, hingeLine, builtHinges, railFace, freeName, layOn } from '../src/main/agents/mechanismTool';
import { decide } from '../src/main/agents/policy';
import { METADATA_PREFIX } from '../src/main/notes/noteRecord';
import { describeToolCall } from '../src/shared/stepPhrases';
import type { ToolMaterial } from '../src/shared/toolFit';

/** The catalogue's PP and PETG as the tools take them (materialCatalog.ts). */
const PP: ToolMaterial = { holeShrink: 0.3, clearance: { clamp: 0.1, push: 0.2, slide: 0.3, turn: 0.35 } };
const PETG: ToolMaterial = { holeShrink: 0.15, clearance: { clamp: 0.1, push: 0.2, slide: 0.3, turn: 0.35 } };
import { minimumFloor } from '@partbuddy/geometry';
import { barrelLeast, barrelWalls, beadHigh, lipBead, LIP, rilleFor, RILLE_DEPTH, hingeDiameter, hingeLies, hingeProblem, hingeSteps, pinBridge, webFoot, lidProblem, lidSkirt, lidSteps, lidThread, lipProblem, lipSteps, lipThick, TOGETHER_KEY, type LatchSpec, type PegSpec, type SnapSpec, screwFit, screwLengths, screwSink, screwWindow, sinkMost, underHead, pegFloor, pegProblem, screwProblem, screwSteps, slideOver, slideProblem, slideRoof, SCREWS_MORE, HOOKS_MORE, PEGS_MORE, slideSteps, snapHold, snapProblem, snapSteps, snapWindow, latchReach, latchStrain, latchSteps, LATCH, latchArm, limitWords, snapHook, snapLimit, snapStrain, pegLength, pegSteps, PEG, SNAP, type HingeSpec, type LidSpec, type LipSpec, type ScrewSpec, type SlideSpec } from '../src/shared/mechanisms';

const spec: HingeSpec = { fixed: 'Base', moving: 'Flap', from: [42, 0, 3], to: [42, 30, 3], diameter: 6, gap: 0.4, knuckles: 3, name: 'Hinge' };

/**
 * SolidCraft's answers to a hinge's trials, as 0.40.1 gives them, for a line at x `x` between two plates `distance` mm off
 * on either side (the fixed one towards -x): the rod on the line is near both. Of the two rods behind each body's rooms
 * (the one just behind the room ends in " behind"), both lie wholly in their body, unless `skin` says the outer one stands
 * that far off the wall's back, `open` that neither meets the body, or `part` which share of each (behind, deep) does, on a
 * line `length` long. Undefined for any other step.
 */
function trial(step: { command: string; params: Record<string, unknown> }, { x = 42, distance = 2, skin, open = [], part, length = 30 }: { x?: number; distance?: number; skin?: { fixed?: number; moving?: number }; open?: ('fixed' | 'moving')[]; part?: { fixed?: [number, number]; moving?: [number, number] }; length?: number } = {}): unknown {
  if (step.command !== 'inspect.clearance') return undefined;
  const [fixed, moving] = (step.params.against as string[] | undefined) ?? ['Base', 'Flap'];
  const bodies = step.params.bodies as string[];
  if (bodies[0] === 'PartBuddy probe') return { overlaps: [], near: [{ a: fixed, b: 'PartBuddy probe', distance_mm: distance - 0.05, from: [x - distance, 15, 3], to: [x - 0.05, 15, 3] }, { a: moving, b: 'PartBuddy probe', distance_mm: distance - 0.05, from: [x + distance, 15, 3], to: [x + 0.05, 15, 3] }] };
  if (!('clearance' in step.params)) return undefined;
  const whole = (Math.PI * 0.1 ** 2 * length) / 4;
  const answers = bodies.map((rod) => {
    const key = rod.includes('fixed') ? 'fixed' : 'moving';
    const body = key === 'fixed' ? fixed : moving;
    const behind = rod.endsWith('behind');
    const share = open.includes(key) ? 0 : part?.[key] ? part[key][behind ? 0 : 1] : !behind && skin?.[key] !== undefined ? 0 : 1;
    return { rod, body, share, near: !behind && skin?.[key] !== undefined ? skin[key] : undefined };
  });
  return {
    overlaps: answers.filter((entry) => entry.share > 0).map((entry) => ({ a: entry.rod, b: entry.body, volume_mm3: entry.share * whole })),
    near: answers.flatMap((entry) => (entry.near === undefined ? [] : [{ a: entry.rod, b: entry.body, distance_mm: entry.near }])),
  };
}

describe('the print-in-place hinge (ADR 0027, G3)', () => {
  it('builds knuckles in turn, each clearing its room in the other body first, then bore and pin', () => {
    const all = hingeSteps(spec);
    const steps = all.filter((step) => step.command === 'solid.cylinder');
    // Lying, the bore gets a roof: flanks at 45° from the bore (radius 1.9 mm) and a flat 1.05 radii up, cut through the flap along the whole line.
    const roof = all.filter((step) => step.command !== 'solid.cylinder');
    expect(roof.map((step) => step.command)).toEqual(['sketch.create', 'sketch.line', 'solid.extrude', 'sketch.create', 'sketch.line', 'solid.extrude']);
    expect(roof[0]?.params.plane).toEqual({ origin: [42, -0.4, 3], x_dir: [-1, 0, 0], y_dir: [0, 0, 1] });
    expect(roof[1]?.params.points).toEqual([[-1.344, 1.344], [1.344, 1.344], [0.692, 1.995], [-0.692, 1.995]]);
    expect(roof[2]?.params).toMatchObject({ distance: '30.8 mm', operation: 'cut', targets: ['Flap'], name: 'Hinge △' });
    // Lying, the pin is flat underneath inside the flap's knuckle, where it has only the gap below it: cut off where it leans 45°
    // (1.061 mm under the axis of a 3 mm pin), from one of the base's knuckles to the other, 10.533 mm.
    expect(roof[3]?.params.plane).toEqual({ origin: [42, 9.733, 3], x_dir: [-1, 0, 0], y_dir: [0, 0, 1] });
    expect(roof[4]?.params.points).toEqual([[-1.5, -1.061], [1.5, -1.061], [1.5, -1.7], [-1.5, -1.7]]);
    expect(roof[5]?.params).toMatchObject({ distance: '10.533 mm', operation: 'cut', targets: ['Base'], name: 'Hinge 2 ▬' });
    expect(pinBridge(spec)).toBe(10.533);
    // Upright, a round bore prints as it is, and so does the pin.
    expect(hingeSteps({ ...spec, from: [0, 0, 0], to: [0, 0, 30] }).every((step) => step.command === 'solid.cylinder')).toBe(true);
    expect(steps.map((step) => [step.params.operation, (step.params.targets as string[])[0], step.params.diameter, step.params.height])).toEqual([
      // Room for the knuckles: a gap wider all round and a gap longer at both ends, past the ends of the hinge line too.
      ['cut', 'Flap', '6.8 mm', '10.533 mm'],
      ['cut', 'Base', '6.8 mm', '10.533 mm'],
      ['cut', 'Flap', '6.8 mm', '10.533 mm'],
      ['join', 'Base', '6 mm', '9.733 mm'],
      ['join', 'Flap', '6 mm', '9.733 mm'],
      ['join', 'Base', '6 mm', '9.733 mm'],
      ['cut', 'Flap', '3.8 mm', '30.8 mm'],
      ['join', 'Base', '3 mm', '30 mm'],
    ]);
    expect(steps.every((step) => JSON.stringify(step.params.axis) === '[0,1,0]')).toBe(true);
    // The middle knuckle starts a gap after the first one ends.
    expect(steps[4]?.params.base).toEqual([42, 10.133, 3]);
    // A body wider than the hinge must not lie against the outer knuckles: their room and the bore start a gap before the line.
    expect(steps[0]?.params.base).toEqual([42, -0.4, 3]);
    expect(steps[6]?.params.base).toEqual([42, -0.4, 3]);
  });

  it('says what is wrong before anything is built', () => {
    const five = { ...spec, knuckles: 5 };
    expect(hingeProblem(five)).toBeNull();
    expect(hingeProblem({ ...spec, moving: 'Base' })).toBe('fixed and moving must be two bodies');
    expect(hingeProblem({ ...spec, knuckles: 4 })).toBe('knuckles must be 3, 5, 7 or 9');
    expect(hingeProblem({ ...five, to: [42, 6, 3] })).toContain('use fewer knuckles or a longer hinge line');
    // Audit H-07, T41: level or straight up, one test for roof, flat and webs alike; a slant is refused, however slight.
    expect(hingeLies(five)).toBe('lying');
    expect(hingeLies({ from: [0, 0, 0], to: [0, 0, 30] })).toBe('standing');
    expect(hingeLies({ from: [0, 0, 3], to: [0, 30, 3.0000005] })).toBe('lying');
    expect(hingeLies({ from: [0, 0, 3], to: [0, 30, 3.00001] })).toBeNull();
    expect(hingeLies({ from: [0, 0, 0], to: [0.00001, 0, 30] })).toBeNull();
    expect(hingeProblem({ ...five, to: [42, 30, 3.01] })).toContain('the hinge line must be level (from and to at one height: the hinge prints lying) or straight up');
    expect(hingeProblem({ ...five, to: [52, 0, 33] })).toContain('A line at a slant gets no roof over its bore and no webs');
    expect(hingeSteps({ ...five, to: [42, 30, 3.00001] }).some((step) => step.command === 'sketch.create')).toBe(false);
    // Audit MV-03, W10: parts printed in place keep a nozzle and at least 0.3 mm apart (designFit.ts), and more than a layer.
    expect(hingeProblem({ ...five, gap: 0.39 })).toBe('gap must be 0.4–1 mm with a 0.4 mm nozzle: closer, parts printed in place fuse');
    expect(hingeProblem({ ...five, gap: 0.2 })).toContain('gap must be 0.4–1 mm');
    expect(hingeProblem({ ...five, diameter: 9, gap: 0.6 }, { nozzle: 0.6, layer: 0.2 })).toBeNull();
    expect(hingeProblem({ ...five, diameter: 9, gap: 0.59 }, { nozzle: 0.6, layer: 0.2 })).toBe('gap must be 0.6–1 mm with a 0.6 mm nozzle: closer, parts printed in place fuse');
    expect(hingeProblem({ ...five, diameter: 12, gap: 0.79 }, { nozzle: 0.8, layer: 0.2 })).toContain('gap must be 0.8–1 mm');
    expect(hingeProblem({ ...five, gap: 0.3 }, { nozzle: 0.25, layer: 0.12 })).toBeNull();
    expect(hingeProblem({ ...five, gap: 0.29 }, { nozzle: 0.25, layer: 0.12 })).toContain('gap must be 0.3–1 mm');
    expect(hingeProblem({ ...five, gap: 1.01 })).toContain('gap must be 0.4–1 mm');
    const standing: HingeSpec = { ...five, from: [42, 0, 0], to: [42, 0, 30] };
    expect(hingeProblem({ ...standing, gap: 0.4 }, { nozzle: 0.4, layer: 0.4 })).toBe('gap must be more than a layer (0.4 mm): the slicer closes a gap of one layer');
    expect(hingeProblem({ ...standing, gap: 0.4 }, { nozzle: 0.4, layer: 0.39 })).toBeNull();
    // Audit MV-04, T12, W6: two lines of the nozzle in use round the bore, lying also four layers; exactly at it passes (N-mechanik-16).
    expect(barrelLeast({ nozzle: 0.4, layer: 0.2 }, true)).toBe(0.9);
    expect(barrelLeast({ nozzle: 0.6, layer: 0.2 }, true)).toBe(1.35);
    expect(barrelLeast({ nozzle: 0.4, layer: 0.28 }, true)).toBe(1.12);
    expect(barrelLeast({ nozzle: 0.4, layer: 0.28 }, false)).toBe(0.9);
    expect(barrelWalls(6, 0.6, false)).toEqual({ wall: 0.9, roof: null });
    expect(hingeProblem({ ...standing, gap: 0.6 })).toBeNull();
    expect(hingeProblem({ ...standing, gap: 0.601 })).toBe('the barrel wall around the pin would be 0.899 mm, under the 0.9 mm that print solid (two lines of the 0.4 mm nozzle); use a diameter of at least 6.5 mm');
    expect(hingeProblem({ ...standing, diameter: 6.5, gap: 0.601 })).toBeNull();
    // The roof is thinnest at the edges of its flat: 0.924 mm on the standard barrel, not the 1.005 over its middle.
    expect(barrelWalls(6, 0.4, true)).toEqual({ wall: 1.1, roof: 0.924 });
    expect(hingeProblem({ ...five, gap: 0.6 }, { nozzle: 0.6, layer: 0.2 })).toBe('the barrel wall around the pin would be 0.9 mm, under the 1.35 mm that print solid (two lines of the 0.6 mm nozzle); use a diameter of at least 9 mm');
    expect(hingeProblem({ ...five, diameter: 8.5, gap: 0.6 }, { nozzle: 0.6, layer: 0.2 })).toBe("the barrel would be 1.271 mm thin over the bore's roof, under the 1.35 mm that print solid (two lines of the 0.6 mm nozzle); use a diameter of at least 9 mm");
    expect(hingeProblem({ ...five, diameter: 6.5, gap: 0.4 }, { nozzle: 0.4, layer: 0.28 })).toBe("the barrel would be 1.039 mm thin over the bore's roof, under the 1.12 mm that print solid (four layers of 0.28 mm); use a diameter of at least 7 mm");
    // Audit W5, R20: the advice is the smallest barrel that passes every check, never a gap under the nozzle (W4).
    expect(hingeProblem({ ...five, diameter: 4, gap: 0.4 })).toBe('the barrel wall around the pin would be 0.6 mm, under the 0.9 mm that print solid (two lines of the 0.4 mm nozzle); use a diameter of at least 6 mm');
    expect(hingeProblem({ ...five, diameter: 5.5, gap: 0.4 })).toContain('use a diameter of at least 6 mm');
    for (const [nozzle, gap] of [[0.2, 0.3], [0.25, 0.3], [0.4, 0.4], [0.5, 0.5], [0.6, 0.6], [0.8, 0.8], [0.8, 1]] as const) {
      for (const lies of [true, false]) {
        const printer = { nozzle, layer: 0.2 };
        const least = hingeDiameter(gap, lies, printer);
        const at = lies ? five : standing;
        expect(least).not.toBeNull();
        expect(hingeProblem({ ...at, diameter: least ?? 0, gap }, printer)).toBeNull();
        if ((least ?? 0) > 4) expect(hingeProblem({ ...at, diameter: (least ?? 0) - 0.5, gap }, printer)).toContain(`use a diameter of at least ${String(least)} mm`);
      }
    }
    expect([hingeDiameter(0.4, true), hingeDiameter(0.6, true, { nozzle: 0.6, layer: 0.2 }), hingeDiameter(0.8, true, { nozzle: 0.8, layer: 0.2 }), hingeDiameter(0.4, false)]).toEqual([6, 9, 12, 5.5]);
    // Audit W11, N-passung-texte-3: lying, the pin bridges each knuckle of the moving body, at most 10 mm; past nine knuckles, two hinges.
    expect(hingeProblem(spec)).toBe('with 3 knuckles the pin would bridge 10.533 mm inside each knuckle of Flap, more than prints clean (10 mm); use 5 knuckles');
    expect(hingeProblem({ ...spec, to: [42, 86, 3], knuckles: 9 })).toBeNull();
    expect(hingeProblem({ ...spec, to: [42, 86.1, 3], knuckles: 9 })).toBe('with 9 knuckles the pin would bridge 10.011 mm inside each knuckle of Flap, more than prints clean (10 mm); the line is longer than one hinge prints clean: build two or more hinges on the same line, each at most 86 mm long, which turn about one joint');
    expect(hingeProblem({ ...standing, to: [42, 0, 200], knuckles: 9 })).toBeNull();
  });

  it('fills in the gap from the nozzle, the barrel from both, and the knuckles from the length', () => {
    const args = { kind: 'hinge', fixed: 'Base', moving: 'Flap', from: [0, 0, 3], to: [0, 60, 3] };
    // 60 mm of line: seven knuckles, so none is longer than 10 mm.
    expect(hingeOf(args, 0.4)).toMatchObject({ diameter: 6, gap: 0.4, knuckles: 7, name: 'Hinge' });
    // 30 mm of line: three knuckles would have the pin bridge 10.5 mm inside the middle one (9.7 mm and a gap on each side), so five.
    expect(hingeOf({ ...args, to: [0, 30, 3] }, 0.4)).toMatchObject({ knuckles: 5 });
    expect(hingeOf({ ...args, to: [0, 28, 3] }, 0.4)).toMatchObject({ knuckles: 3 });
    // Upright, the pin stands and bridges nothing: three knuckles of 9.7 mm, nine on a long line.
    expect(hingeOf({ ...args, to: [0, 0, 33] }, 0.4)).toMatchObject({ knuckles: 3 });
    expect(hingeOf({ ...args, to: [0, 0, 200] }, 0.4)).toMatchObject({ knuckles: 9 });
    expect(hingeOf({ ...args, to: [0, 200, 3] }, 0.4)).toContain('build two or more hinges on the same line, each at most 86 mm long');
    expect(hingeOf(args, 0.2)).toMatchObject({ gap: 0.3, diameter: 6 });
    // Audit N-passung-texte-2, W4, T12: with nothing but the line given, the hinge builds on every nozzle.
    expect([0.2, 0.25, 0.4, 0.5, 0.6, 0.8].map((nozzle) => { const made = hingeOf(args, nozzle); return typeof made === 'string' ? made : [made.gap, made.diameter]; })).toEqual([[0.3, 6], [0.3, 6], [0.4, 6], [0.5, 7.5], [0.6, 9], [0.8, 12]]);
    expect(hingeOf({ ...args, to: [0, 0, 33] }, 0.8)).toMatchObject({ gap: 0.8, diameter: 10.5 });
    expect(hingeOf(args, 0.4, 0.28)).toMatchObject({ diameter: 7 });
    // A gap given to the micrometre and more is laid out in whole micrometres, up.
    expect(hingeOf({ ...args, gap: 0.4444 }, 0.4)).toMatchObject({ gap: 0.445 });
    expect(hingeOf({ ...args, to: [0, 0, 3] }, 0.4)).toBe('from and to must be two points');
    expect(hingeOf({ ...args, fixed: '' }, 0.4)).toBe('fixed, moving, from and to are needed');
  });

  // Audit N-mechanik-15, T40: rounded each on its own, a gap of 0.2 came out 0.199 mm; a slanted direction rounded to
  // 0.001 put the last knuckles of a 200 mm hinge 0.1 mm off.
  it('lays knuckles and gaps out exactly, also along a line askew to the axes', () => {
    const along = (steps: ReturnType<typeof hingeSteps>, axis: number[], from: number[]) =>
      steps.filter((step) => step.command === 'solid.cylinder' && step.params.operation === 'join' && String(step.params.name).match(/ \d$/)).map((step) => {
        const start = (step.params.base as number[]).reduce((sum, value, i) => sum + (value - (from[i] ?? 0)) * (axis[i] ?? 0), 0);
        return [start, start + Number.parseFloat(String(step.params.height))];
      });
    const gaps = (spans: number[][]) => spans.slice(1).map(([start], i) => (start ?? 0) - (spans[i]?.[1] ?? 0));
    const straight = along(hingeSteps({ ...spec, from: [0.123, 0, 3], to: [0.123, 31.7, 3], knuckles: 7, gap: 0.3 }), [0, 1, 0], [0.123, 0, 3]);
    expect(gaps(straight).every((gap) => gap >= 0.3 - 1e-9 && gap <= 0.3 + 1e-9)).toBe(true);
    const length = 86;
    const unit = [1, 0.3337, 0].map((value) => value / Math.hypot(1, 0.3337));
    const askew = { ...spec, from: [10, 20, 3] as [number, number, number], to: [10 + (unit[0] ?? 0) * length, 20 + (unit[1] ?? 0) * length, 3] as [number, number, number], knuckles: 9, gap: 0.3 };
    const spans = along(hingeSteps(askew), unit, askew.from);
    expect(gaps(spans).every((gap) => gap > 0.3 - 2e-6)).toBe(true);
    // The last knuckle ends on the line, at most 9 µm before `to`.
    expect(length - (spans.at(-1)?.[1] ?? 0)).toBeGreaterThanOrEqual(-1e-6);
    expect(length - (spans.at(-1)?.[1] ?? 0)).toBeLessThan(0.01);
    const last = hingeSteps(askew).filter((step) => step.command === 'solid.cylinder' && step.params.operation === 'join').at(-2)?.params.base as number[];
    const back = last.map((value, i) => value - (askew.from[i] ?? 0));
    const off = Math.hypot(...back.map((value, i) => value - (unit[i] ?? 0) * back.reduce((sum, v, k) => sum + v * (unit[k] ?? 0), 0)));
    expect(off).toBeLessThan(2e-6);
  });

  // Audit W12: `Math.trunc(stopped / 0.1) * 0.1` made 0.2 of 0.3 and 12.200000000000001 of 12.2.
  it('cuts a sweep\'s stop to whole steps towards zero, without float noise', () => {
    expect([0.3, 5.1, 33.3, 12.2, 12.25, -5.15, -0.05].map((stopped) => reach({ stopped_at: stopped }, 99, 0.1))).toEqual([0.3, 5.1, 33.3, 12.2, 12.2, -5.1, 0]);
    expect(Object.is(reach({ stopped_at: -0.05 }, 99, 0.1), 0)).toBe(true);
    expect([67.375, -145.789, 180].map((stopped) => reach({ stopped_at: stopped }, 0, 1))).toEqual([67, -145, 180]);
    expect(reach({}, 42, 0.1)).toBe(42);
  });

  // Audit W8, W9: the reach of the line was a sentence of the description, and a line inside a wall read as out of reach.
  it('measures where the line lies before it builds: each knuckle overlaps its body by half a millimetre', () => {
    const where = 'Put the hinge line within 2.5 mm of both bodies.';
    const near = (distance: number) => ({ inside: false, distance, toward: [-1, 0, 0] as [number, number, number] });
    expect(lineProblem({ fixed: near(2.5), moving: near(2) }, spec, where)).toBeNull();
    expect(lineProblem({ fixed: near(2.501), moving: near(2) }, spec, where)).toBe('the hinge line lies 2.501 mm from Base, so the barrel overlaps it by 0.499 mm, under 0.5 mm: its knuckles would hang on a sliver. Put the hinge line within 2.5 mm of both bodies.');
    expect(lineProblem({ fixed: near(2), moving: near(2.9) }, spec, where)).toContain('lies 2.9 mm from Flap, so the barrel overlaps it by 0.1 mm');
    expect(lineProblem({ fixed: near(3), moving: near(2) }, spec, where)).toBe("the hinge line lies 3 mm from Base, outside the barrel's radius of 3 mm, so its knuckles would not touch it. Put the hinge line within 2.5 mm of both bodies.");
    expect(lineProblem({ fixed: near(2), moving: null }, spec, where)).toBe('Flap is further from the hinge line than the barrel is wide (6 mm), so its knuckles would not touch it. Put the hinge line within 2.5 mm of both bodies.');
    expect(lineProblem({ fixed: { inside: true, distance: 0, toward: null }, moving: near(2) }, spec, where)).toBeNull();
    expect(lineProblem({ fixed: { inside: true, distance: 0, toward: null }, moving: { inside: true, distance: 0, toward: null } }, spec, where)).toContain('the hinge line runs inside both Base and Flap');
  });

  it('says what skin a room would leave, measured, and how to change it', () => {
    const box = { fixed: 'Box', moving: 'Lid', diameter: 6 };
    const at = (fixed: number, moving: number) => ({ fixed: { inside: false, distance: fixed, toward: null }, moving: { inside: false, distance: moving, toward: null } });
    expect(skinProblem({ fixed: null, moving: null }, box, at(2, 2), 0.4)).toBeNull();
    expect(skinProblem({ fixed: null, moving: { mm: 0.8, least: 0.9, floor: false, along: 30 } }, box, at(2.4, 2.4), 0.4)).toBe(
      "the rooms of the knuckles would leave a skin of 0.8 mm of Lid's wall behind them, under two lines of the 0.4 mm nozzle (0.9 mm). Move the line 0.1 mm away from that skin, towards Box, or make that wall 0.1 mm thicker. Nothing was built.",
    );
    expect(skinProblem({ fixed: { mm: 0.5, least: 0.8, floor: true, along: 30 }, moving: null }, box, at(2, 2), 0.4)).toContain("a skin of 0.5 mm of Box's wall behind them, under the 0.8 mm a floor needs to print closed. Move the line 0.3 mm away from that skin, towards Lid");
    // Review of PR BC-10, 6: a way to move the line is offered only while both bodies still hold their knuckles by 0.5 mm.
    expect(skinProblem({ fixed: null, moving: { mm: 0.3, least: 0.9, floor: false, along: 30 } }, box, at(2, 2.4), 0.4)).toBe(
      "the rooms of the knuckles would leave a skin of 0.3 mm of Lid's wall behind them, under two lines of the 0.4 mm nozzle (0.9 mm). Move the line 0.3 mm towards that skin, so the rooms open through it, or make that wall 0.6 mm thicker. Nothing was built.",
    );
    expect(skinProblem({ fixed: null, moving: { mm: 0.6, least: 0.9, floor: false, along: 30 } }, box, at(2.3, 2), 0.4)).toBe(
      "the rooms of the knuckles would leave a skin of 0.6 mm of Lid's wall behind them, under two lines of the 0.4 mm nozzle (0.9 mm). Move the line 0.3 mm away from that skin, towards Box, or make that wall 0.3 mm thicker. Nothing was built.",
    );
    // A skin measured only by how much of the line it runs along.
    expect(skinProblem({ fixed: { mm: null, least: 0.9, floor: false, along: 12.5 }, moving: null }, box, at(2, 2), 0.4)).toBe(
      "the rooms of the knuckles would leave a skin under two lines of the 0.4 mm nozzle (0.9 mm) of Box's wall behind them, along about 12.5 mm of the line. Make that wall thicker there, so it keeps 0.9 mm behind the rooms, or thinner than the rooms reach. Nothing was built.",
    );
  });

  it('finds the occurrence of a body once it is a component', () => {
    const listing = {
      components: [
        { id: 0, parent: null, bodies: ['Flap'], occurrences: [] },
        { id: 3, parent: 0, bodies: ['Base'], occurrences: [{ id: 4, name: 'Base:1' }] },
      ],
    };
    expect(occurrenceOf(listing, 'Base')).toBe('Base:1');
    expect(occurrenceOf(listing, 'Flap')).toBeNull();
  });

  it('builds, makes components, joins, sweeps and sets the limits clear of the contact', async () => {
    const batches: { command: string; params: Record<string, unknown> }[][] = [];
    let components = false;
    const answer = (step: { command: string; params: Record<string, unknown> }): unknown => {
      switch (step.command) {
        case 'document.inspect':
          return { bodies: [{ name: 'Base' }, { name: 'Flap' }] };
        case 'inspect.interference':
          return { count: 0, interferences: [] };
        case 'component.from_bodies':
          components = true;
          return {};
        case 'component.list':
          return { components: components ? [{ id: 3, parent: 0, bodies: ['Base'], occurrences: [{ name: 'Base:1' }] }, { id: 5, parent: 0, bodies: ['Flap'], occurrences: [{ name: 'Flap:1' }] }] : [{ id: 0, parent: null, bodies: ['Base', 'Flap'] }] };
        case 'joint.sweep':
          return step.params.to === 180 ? { stopped_at: 67.375, stopped_by: { a: 'Flap:1', b: 'Base:1', at: [40, 0, 0] } } : { stopped_at: -145.789, stopped_by: { a: 'Flap:1', b: 'Base:1', at: [38, 0, 4] } };
        default:
          return trial(step) ?? {};
      }
    };
    const upstream: UpstreamTools = {
      instructions: () => undefined,
      listTools: () => Promise.resolve([]),
      callTool: (name, args) => {
        if (name === 'inspect_design') return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ bodies: [{ name: 'Base' }, { name: 'Flap' }] }) }] });
        const commands = args.commands as { command: string; params: Record<string, unknown> }[];
        batches.push(commands);
        return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results: commands.map(answer) }) }] });
      },
    };
    const tools = withMechanismTool(upstream, () => 0.4);
    expect((await tools.listTools()).map((tool) => tool.name)).toEqual(['partbuddy_mechanism']);
    const built = await tools.callTool('partbuddy_mechanism', { kind: 'hinge', fixed: 'Base', moving: 'Flap', from: [42, 0, 3], to: [42, 30, 3], name: 'Lid hinge' });
    expect(built.isError).toBeUndefined();
    expect(built.content[0]).toMatchObject({
      text: expect.stringContaining('Built the hinge "Lid hinge" between Base (stays) and Flap (turns): 5 knuckles, barrel 6 mm, pin 3 mm, gap 0.4 mm everywhere. It turns from -145° to 67° before the bodies meet') as string,
    });
    // Audit H-26: to open it further the model is not sent to joint.limits.
    expect(String(built.content[0]?.text)).toContain('If it should open further, make room where the bodies meet, take the hinge back with undo and call again.');
    expect(String(built.content[0]?.text)).not.toMatch(/joint\.(limits|sweep|as_built)/);
    expect(batches.map((batch) => batch.map((step) => step.command).join(' '))).toEqual([
      'component.list joint.list',
      // Review of BC-15, S3: bodies that overlap already are refused before anything is built.
      'inspect.interference',
      // Where the line lies, measured on trial with a rod that is taken back.
      'solid.cylinder inspect.clearance inspect.measure sketch.inspect',
      // Audit W7, R11: the walls behind the knuckles' rooms, measured on trial with a rod behind each.
      // The rods behind the rooms: straight and turned 30° either way, for each body.
      `${'solid.cylinder '.repeat(12)}inspect.clearance sketch.inspect`,
      // The design as it is, to come back to should a later step fail.
      'document.inspect joint.list',
      [...Array.from({ length: 11 }, () => 'solid.cylinder'), 'sketch.create', 'sketch.line', 'solid.extrude', 'solid.cylinder', ...Array.from({ length: 2 }, () => ['sketch.create', 'sketch.line', 'solid.extrude']).flat()].join(' '),
      'inspect.interference',
      'component.list',
      'component.from_bodies component.list',
      'joint.as_built component.metadata.set component.metadata.set',
      'joint.sweep joint.sweep',
      'joint.limits',
    ]);
    // The rods behind the rooms: one just behind the room of 3.4 mm about the line, one just inside where two lines (0.9 mm) end, each the way to its body.
    const rodAt = (step: { params: Record<string, unknown> } | undefined) => ((step?.params.base as number[] | undefined) ?? []).map((value) => Math.round(value * 1000) / 1000);
    expect([0, 1, 6, 7].map((i) => rodAt(batches[3]?.[i]))).toEqual([[38.55, 0, 3], [37.75, 0, 3], [45.45, 0, 3], [46.25, 0, 3]]);
    // And the same turned 30° round the line, up and down: 3.45 mm out, 1.725 mm above the line.
    expect(rodAt(batches[3]?.[2])).toEqual([39.012, 0, 4.725]);
    expect(rodAt(batches[3]?.[4])).toEqual([39.012, 0, 1.275]);
    expect(batches[3]?.[12]?.params).toMatchObject({ min_volume: 0 });
    expect(String(built.content[0]?.text)).toContain(" The knuckles' rooms go 1.4 mm into Base and 1.4 mm into Flap, measured from the face nearest the line, and PartBuddy measured the walls behind them on the way to that face: no room leaves a skin there under 0.9 mm of Base or 0.9 mm of Flap.");
    expect(batches[9]?.[0]?.params).toMatchObject({ type: 'revolute', a: 'Base:1', b: 'Flap:1', at: { occurrence: 'Base:1', point: [42, 15, 3], z: [0, 30, 0] }, name: 'Lid hinge' });
    // Audit 2026-11-12, G1: the hinge prints in place, so both components carry one mark (a label of their own) that the
    // print check and the plate view stand them on one bed by.
    const [base, flap] = [batches[9]?.[1]?.params, batches[9]?.[2]?.params] as { component: number; values: Record<string, unknown> }[];
    expect([base?.component, flap?.component]).toEqual([3, 5]);
    expect(Object.keys(base?.values ?? {})).toEqual(Object.keys(flap?.values ?? {}));
    expect(Object.entries(base?.values ?? {})).toEqual([[expect.stringMatching(/^io.github.manuelstaggl.partbuddy.together.[0-9a-f]{8}$/), { joint: 'Lid hinge' }]]);
    expect(TOGETHER_KEY.startsWith(METADATA_PREFIX)).toBe(true);
    expect(batches[11]?.[0]?.params).toEqual({ joint: 'Lid hinge', min: -145, max: 67 });

    // Webs: with the line 16 mm above the bed and 2.5 mm from either wall, every knuckle gets a profile from where the barrel leans
    // 45° on the far side (2.121 mm from the axis) at 45° down to its own wall, 0.5 mm into it; on the bed (the line a radius above it) none is needed.
    const sides = { fixed: { toward: [-1, 0, 0] as [number, number, number], distance: 2.5 }, moving: { toward: [1, 0, 0] as [number, number, number], distance: 2.5 } };
    const hung = hingeSteps({ ...spec, from: [42, 0, 16], to: [42, 30, 16], support: { bed: 0, ...sides } });
    const webs = hung.filter((step) => String(step.params.name).endsWith('◣'));
    expect(webs.map((step) => step.command)).toEqual(Array.from({ length: 3 }, () => ['sketch.create', 'solid.extrude']).flat());
    const profiles = hung.filter((step) => step.command === 'sketch.line' && (step.params.points as number[][]).length === 5);
    expect(profiles).toHaveLength(3);
    expect(profiles[0]?.params.points).toEqual([[-2.121, 0], [-2.121, -2.121], [2.5, -6.743], [3, -6.743], [3, 0]]);
    expect(webFoot(6, 2.5)).toBe(6.743);
    // Audit 2026-11-12, N-mechanik-4: a web that ended a gap before the other body left the far half of each barrel hanging
    // (90 mm² of overhang at 6 mm, 619 mm² at 40 mm). It now passes under the whole barrel, and the other body is cut back
    // for it by the same profile a gap further out, up to a gap before the knuckle's own wall and as long as the knuckle's room.
    const rooms = hung.filter((step) => String(step.params.name).endsWith('◤'));
    expect(rooms.filter((step) => step.command === 'solid.extrude').map((step) => [step.params.operation, (step.params.targets as string[])[0], step.params.distance])).toEqual([['cut', 'Flap', '10.533 mm'], ['cut', 'Base', '10.533 mm'], ['cut', 'Flap', '10.533 mm']]);
    expect(hung[hung.findIndex((step) => step.params.name === 'Hinge 1 ◤') + 1]?.params.points).toEqual([[-2.404, 0], [-2.404, -2.404], [2.1, -6.908], [2.1, 0]]);
    expect(hung.findIndex((step) => step.params.name === 'Hinge 1 ◤')).toBeLessThan(hung.findIndex((step) => step.params.name === 'Hinge 1 ◣'));
    // N-mechanik-5: a body whose wall does not reach down to the web's foot is left out of `support`, and gets neither web nor room for one.
    const half = hingeSteps({ ...spec, from: [42, 0, 16], to: [42, 30, 16], support: { bed: 0, fixed: sides.fixed } });
    expect(half.filter((step) => step.command === 'solid.extrude' && /[◣◤]$/.test(String(step.params.name))).map((step) => step.params.name)).toEqual(['Hinge 1 ◤', 'Hinge 1 ◣', 'Hinge 3 ◤', 'Hinge 3 ◣']);
    expect(webs.filter((step) => step.command === 'solid.extrude').map((step) => (step.params.targets as string[])[0])).toEqual(['Base', 'Flap', 'Base']);
    // The fixed body lies towards -x: its profile is drawn from the far end of the knuckle, so it is extruded back along the line.
    expect(webs[0]?.params.plane).toMatchObject({ x_dir: [-1, 0, 0], y_dir: [0, 0, 1] });
    // The webs come before the bore, which goes through those of the flap.
    expect(hung.findIndex((step) => step.params.name === 'Hinge ○')).toBeGreaterThan(hung.findIndex((step) => step.params.name === 'Hinge 2 ◣'));
    // Near the bed the web ends on it instead of going below.
    expect(hingeSteps({ ...spec, from: [42, 0, 6], to: [42, 30, 6], support: { bed: 0, ...sides } }).find((step) => step.command === 'sketch.line' && (step.params.points as number[][]).length === 5)?.params.points).toEqual([[-2.121, 0], [-2.121, -2.121], [1.757, -6], [3, -6], [3, 0]]);
    expect(hingeSteps({ ...spec, support: { bed: 0, ...sides } }).some((step) => String(step.params.name).endsWith('◣'))).toBe(false);
    // A body that does not exist is named with the ones that do; nothing is built.
    const before = batches.length;
    const missing = await tools.callTool('partbuddy_mechanism', { kind: 'hinge', fixed: 'Base', moving: 'Lid', from: [42, 0, 3], to: [42, 30, 3] });
    expect(missing).toMatchObject({ isError: true, content: [{ text: 'Not built: no body "Lid"; the bodies are "Base", "Flap"' }] });
    expect(batches).toHaveLength(before);
  });

  it('takes everything back when a knuckle does not touch its body, and says where the line goes', async () => {
    const calls: string[] = [];
    let depth = 3;
    const upstream: UpstreamTools = {
      instructions: () => undefined,
      listTools: () => Promise.resolve([]),
      callTool: (name, args) => {
        calls.push(name);
        // Before: three steps to undo. Of the cylinders the seven knuckles (48 mm of hinge line) do not touch their body, as SolidCraft 0.40.0-rc.3 warns.
        if (name === 'inspect_design') return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ bodies: [{ name: 'Box' }, { name: 'Lid' }], undo: 3 }) }] });
        const commands = args.commands as { command: string; params: { operation?: string; diameter?: string } }[];
        calls.push(...commands.filter((step) => step.command === 'edit.undo' || step.command === 'component.activate').map((step) => step.command));
        if (commands.some((step) => step.params.operation === 'join')) depth = 11;
        depth -= commands.filter((step) => step.command === 'edit.undo').length;
        const results = commands.map((step) =>
          step.command === 'document.inspect'
            ? { bodies: ['Box', 'Lid'], timeline: Array.from({ length: depth }, (_, i) => ({ id: i + 1 })), undo: depth }
            : step.command === 'inspect.clearance'
              ? trial(step, { x: 0 })
            : step.params.operation === 'join' && step.params.diameter === '6 mm'
              ? { warning: "the joined piece doesn't touch `Box`, so `Box` is now in 2 separate pieces (New Body makes it a body of its own)" }
              : { count: 0, warning: null },
        );
        return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results }) }] });
      },
    };
    const built = await withMechanismTool(upstream, () => 0.4).callTool('partbuddy_mechanism', { kind: 'hinge', fixed: 'Box', moving: 'Lid', from: [0, 0, 3], to: [0, 48, 3] });
    expect(built.isError).toBe(true);
    expect(built.content[0]).toMatchObject({
      text: 'Not built: 7 piece(s) did not touch their body and stand apart from it. Put the hinge line within 2.5 mm of both bodies (the barrel is 6 mm, so it must overlap each by at least 0.5 mm). ' +
        "PartBuddy cuts each knuckle's room in the other body itself. Everything was taken back.",
    });
    // Every step SolidCraft counted since (11 − 3) is undone in one batch, the design level is made active again, and no joint was made.
    expect(calls.filter((call) => call !== 'batch')).toEqual(['inspect_design', ...Array.from({ length: 8 }, () => 'edit.undo'), 'component.activate']);
    expect(depth).toBe(3);
  });

  // H-09: SolidCraft 0.49.0 names no changed body for a cut that misses; only a web's room (◤) may miss.
  it('takes everything back when a cut misses the part, but lets a web room miss', async () => {
    const build = async (missing: (name: string) => boolean) => {
      let depth = 3;
      const upstream: UpstreamTools = {
        instructions: () => undefined,
        listTools: () => Promise.resolve([]),
        callTool: (name, args) => {
          if (name === 'inspect_design') return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ bodies: [{ name: 'Box' }, { name: 'Lid' }], undo: 3 }) }] });
          const commands = args.commands as { command: string; params: { operation?: string; name?: string } }[];
          if (commands.some((step) => step.params.operation === 'join')) depth = 11;
          depth -= commands.filter((step) => step.command === 'edit.undo').length;
          const results = commands.map((step) =>
            step.command === 'document.inspect'
              ? { bodies: ['Box', 'Lid'], timeline: Array.from({ length: depth }, (_, i) => ({ id: i + 1 })), undo: depth }
              : step.command === 'inspect.clearance'
                ? trial(step, { x: 0 })
                : step.params.operation === 'cut' && missing(String(step.params.name))
                  ? { changed_bodies: [], warning: null }
                  : { count: 0, warning: null },
          );
          return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results }) }] });
        },
      };
      return withMechanismTool(upstream, () => 0.4).callTool('partbuddy_mechanism', { kind: 'hinge', fixed: 'Box', moving: 'Lid', from: [0, 0, 3], to: [0, 48, 3] });
    };
    const missed = await build((name) => name.endsWith('○'));
    expect(missed.isError).toBe(true);
    expect(JSON.stringify(missed.content[0])).toContain('cut nothing away: the mechanism missed the part there.');
    expect(JSON.stringify(missed.content[0])).toContain('Everything was taken back.');
    expect(JSON.stringify((await build((name) => name.endsWith('◤'))).content[0])).not.toContain('cut nothing away');
  });

  // Audit 2026-11-12, H-02: the joint was refused after the knuckles were built, the answer said "Not built" with
  // SolidCraft's JSON, and the knuckles stayed (2 → 11 features; the next call built them again).
  it('takes the knuckles back when the joint cannot be made, and passes on SolidCraft\'s reason in one sentence', async () => {
    const refused = { applied: [], completed: 0, failed: { command: 'joint.as_built', error: 'invalid parameters for `joint.create`: a joint needs two different occurrences', index: 0 }, results: [] };
    const tools = (readable: boolean) => {
      const sent: string[] = [];
      let depth = 2;
      const upstream: UpstreamTools = {
        instructions: () => undefined,
        listTools: () => Promise.resolve([]),
        callTool: (name, args) => {
          if (name === 'inspect_design') return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ bodies: [{ name: 'Base' }, { name: 'Flap' }] }) }] });
          const commands = args.commands as { command: string; params: { operation?: string } }[];
          sent.push(commands.map((step) => step.command).join(' '));
          // As SolidCraft 0.40.1 answers a batch whose step fails: marked as an error, the reason inside its JSON.
          if (commands[0]?.command === 'joint.as_built') return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify(refused, null, 2) }], isError: true });
          // The probe's batch fails on purpose and SolidCraft rolls it back.
          if (!commands.some((step) => step.command === 'sketch.inspect')) depth += commands.filter((step) => step.params.operation !== undefined).length - commands.filter((step) => step.command === 'edit.undo').length;
          const results = commands.map((step) => (step.command === 'document.inspect' ? (readable ? { timeline: Array.from({ length: depth }, (_, i) => ({ id: i + 1 })), undo: depth } : {}) : step.command === 'component.list' ? { components: [{ id: 3, parent: 0, bodies: ['Base', 'Flap'], occurrences: [{ id: 4, name: 'Both:1' }] }] } : (trial(step) ?? {})));
          return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results }) }] });
        },
      };
      return { sent, depth: () => depth, call: () => withMechanismTool(upstream, () => 0.4).callTool('partbuddy_mechanism', { kind: 'hinge', fixed: 'Base', moving: 'Flap', from: [42, 0, 3], to: [42, 28, 3], knuckles: 3 }) };
    };
    const taken = tools(true);
    expect(await taken.call()).toEqual({ isError: true, content: [{ type: 'text', text: 'Not built: SolidCraft refused joint.as_built: invalid parameters for `joint.create`: a joint needs two different occurrences. Everything was taken back.' }] });
    expect(taken.sent.slice(-2)).toEqual([`${Array.from({ length: 10 }, () => 'edit.undo').join(' ')} document.inspect joint.list`, 'component.activate']);
    expect(taken.depth()).toBe(2);
    // A second call starts from the same design: it does not build on top of the first.
    await taken.call();
    expect(taken.depth()).toBe(2);
    // Where SolidCraft does not say what the design consists of nothing is taken back, and the answer says so instead of "as it was".
    const stuck = tools(false);
    expect((await stuck.call()).content[0]).toMatchObject({ text: expect.stringMatching(/^Not built: SolidCraft refused joint\.as_built: .* What was built could NOT be taken back and is all still there: undo it before you call again\.$/) as string });
    expect(stuck.sent.join(' ')).not.toContain('edit.undo');
  });

  // Audit 2026-11-12, N-mechanik-3: a second hinge with the default name answered with the first joint's limits and
  // had none itself; the same call again built a third joint between the same two parts.
  it('names a second hinge apart from the first, and refuses a second one between the same two bodies before it builds', async () => {
    const batches: { command: string; params: Record<string, unknown> }[][] = [];
    let stuck = false;
    const upstream: UpstreamTools = {
      instructions: () => undefined,
      listTools: () => Promise.resolve([]),
      callTool: (name, args) => {
        if (name === 'inspect_design') return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ bodies: [{ name: 'Base' }, { name: 'Flap' }, { name: 'Flap2' }], undo: 12 }) }] });
        const commands = args.commands as { command: string; params: Record<string, unknown> }[];
        batches.push(commands);
        if (stuck && commands.some((step) => step.command === 'joint.sweep')) return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results: [], failed: { command: 'joint.sweep', error: 'motion exceeds contact sweep collision budget' } }) }] });
        const results = commands.map((step) => {
          // As SolidCraft 0.40.1 lists them: a joint's sides by the ids of their occurrences.
          if (step.command === 'joint.list') return { joints: [{ name: 'Hinge', type: 'revolute', a: 15, b: 17, frame_a: { origin: [42, 15, 3], z: [0, 1, 0] }, values: [{ value: 0, limits: [-145, 67] }] }] };
          if (step.command === 'component.list') return { components: [{ id: 14, parent: 0, bodies: ['Base'], occurrences: [{ id: 15, name: 'Base:1' }] }, { id: 16, parent: 0, bodies: ['Flap'], occurrences: [{ id: 17, name: 'Flap:1' }] }, { id: 31, parent: 0, bodies: ['Flap2'], occurrences: [{ id: 32, name: 'Flap2:1' }] }] };
          // As SolidCraft 0.40.1 answers: the first hinge's pin from y 0 to 30, and that of a second one, which has no joint, from 40 to 70.
          if (step.command === 'document.inspect') return { timeline: [{ id: 9, name: 'Hinge ●', type: 'CylinderFeature' }, { id: 30, name: 'Hinge (2) ●', type: 'CylinderFeature' }], undo: 12 };
          if (step.command === 'timeline.inspect') return { definition: { axis: [0, 1, 0], base: [42, step.params.feature === 9 ? 0 : 40, 3], height: '30 mm', operation: 'join', participants: ['Base'], radius: '(3 mm) / 2' }, suppressed: false };
          return step.command === 'joint.sweep' ? { stopped_at: Number(step.params.to) > 0 ? 67.4 : -145.8 } : (trial(step) ?? {});
        });
        return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results }) }] });
      },
    };
    const tools = withMechanismTool(upstream, () => 0.4);
    const again = await tools.callTool('partbuddy_mechanism', { kind: 'hinge', fixed: 'Flap', moving: 'Base', from: [42, 40, 3.5], to: [42, 70, 3.5], name: 'Another' });
    // Half a millimetre off the first hinge's line it is a second axis, which would bind the first.
    expect(again).toEqual({ isError: true, content: [{ type: 'text', text: 'Not built: the joint "Hinge" already joins Flap and Base as a hinge on another line, and a second axis between the same two bodies would bind it. Put this hinge on the line of the first, or change the first: take it back with undo, or delete its features and its joint, then call again.' }] });
    expect(batches.map((batch) => batch.map((step) => step.command).join(' '))).toEqual(['component.list joint.list']);
    // Review 2 of PR #358: on the first hinge's own stretch (the joint lies in its middle, y 15) it is the first hinge called again,
    // with seven knuckles for five: they would be cut into the old ones (H-02). Refused before anything is built.
    const over = await tools.callTool('partbuddy_mechanism', { kind: 'hinge', fixed: 'Base', moving: 'Flap', from: [42, 0, 3], to: [42, 30, 3], knuckles: 7 });
    expect(over).toEqual({ isError: true, content: [{ type: 'text', text: 'Not built: the hinge "Hinge" already joins Base and Flap on this stretch of the line, and new knuckles would be cut into its own. Change that one instead: take it back with undo, or delete its features and its joint, then call again. A second hinge goes on the same line beside the first.' }] });
    expect(batches).toHaveLength(2);
    // Review 3 of PR #358: half over the first (y 16 to 46 holds no joint's point), and over the second, which has no joint:
    // both are known by their pins, and nothing is built. Beside both (y 90 to 120, below) it is built.
    const refusal = async (from: number, to: number) => String((await tools.callTool('partbuddy_mechanism', { kind: 'hinge', fixed: 'Base', moving: 'Flap', from: [42, from, 3], to: [42, to, 3] })).content[0]?.text);
    expect(await refusal(16, 46)).toContain('Not built: the hinge "Hinge" already joins Base and Flap on this stretch of the line');
    expect(await refusal(60, 90)).toContain('Not built: the hinge "Hinge (2)" already joins Base and Flap on this stretch of the line');
    expect(batches.slice(2).map((batch) => batch.map((step) => step.command).join(' '))).toEqual(['component.list joint.list', 'document.inspect', 'timeline.inspect timeline.inspect', 'component.list joint.list', 'document.inspect', 'timeline.inspect timeline.inspect']);
    // Review of PR #358: on the line of the first it is the usual second hinge of a long flap. It gets its knuckles and no joint of
    // its own: the first joint is run through its limits again, since more knuckles can only narrow them.
    const before = batches.length;
    const coaxial = await tools.callTool('partbuddy_mechanism', { kind: 'hinge', fixed: 'Base', moving: 'Flap', from: [42, 90, 3], to: [42, 120, 3] });
    expect(coaxial.isError).toBeUndefined();
    expect(String(coaxial.content[0]?.text)).toContain('Built the hinge "Hinge (2)" between Base (stays) and Flap (turns): 5 knuckles, barrel 6 mm, pin 3 mm, gap 0.4 mm everywhere. It turns from -145° to 67°');
    expect(String(coaxial.content[0]?.text)).toContain(' It lies on the line of the hinge "Hinge" and turns about that hinge\'s joint, which carries both now.');
    const shared = batches.slice(before).flat();
    expect(shared.some((step) => step.command === 'joint.as_built')).toBe(false);
    expect(shared.filter((step) => step.command === 'joint.sweep').map((step) => [step.params.joint, step.params.to])).toEqual([['Hinge', -145], ['Hinge', 67]]);
    expect(shared.find((step) => step.command === 'joint.limits')?.params).toEqual({ joint: 'Hinge', min: -145, max: 67 });
    // Audit H-26: when that sweep cannot be run the call fails and is taken back, and the answer asks for no joint command by hand.
    stuck = true;
    const unrun = String((await tools.callTool('partbuddy_mechanism', { kind: 'hinge', fixed: 'Base', moving: 'Flap', from: [42, 130, 3], to: [42, 160, 3] })).content[0]?.text);
    expect(unrun.startsWith('Not built: SolidCraft could not run the hinge through its range (motion exceeds contact sweep collision budget), so its limits could not be found.')).toBe(true);
    expect(unrun).not.toMatch(/joint\.(limits|sweep|as_built)/);
    stuck = false;
    // Another pair of bodies: built, under a name of its own, which the joint, its sweeps and its limits all carry.
    const second = await tools.callTool('partbuddy_mechanism', { kind: 'hinge', fixed: 'Base', moving: 'Flap2', from: [-2, 0, 3], to: [-2, 30, 3] });
    expect(second.isError).toBeUndefined();
    expect(second.content[0]).toMatchObject({ text: expect.stringContaining('Built the hinge "Hinge (2)" between Base (stays) and Flap2 (turns)') as string });
    const sent = batches.flat();
    expect(sent.filter((step) => step.command === 'joint.as_built').map((step) => step.params)).toMatchObject([{ a: 'Base:1', b: 'Flap2:1', name: 'Hinge (2)' }]);
    expect(sent.filter((step) => step.command === 'joint.sweep' || step.command === 'joint.limits').map((step) => step.params.joint).slice(-3)).toEqual(['Hinge (2)', 'Hinge (2)', 'Hinge (2)']);
    // A guide between the two bodies of the hinge is another kind of joint: it is not refused for the hinge.
    const guide = await tools.callTool('partbuddy_mechanism', { kind: 'slide', fixed: 'Base', moving: 'Flap', from: [0, 15, 4], to: [40, 15, 4] });
    expect(guide.content[0]).toMatchObject({ text: expect.not.stringContaining('already joins') as string });
  });

  // Audit 2026-11-12, N-mechanik-4 and -5: "stand on webs …, so they print without support" stood over 90 to 619 mm² of
  // overhang the print check still found, and over a web that hung 4.6 mm under a lid plate with no wall below it.
  it('gives a web only to a body whose wall reaches the web\'s foot, and says what prints without support only where it holds', async () => {
    // Two blocks 16 mm high, 5 mm apart, the line on their rims: the rod on the line is 2.45 mm from either wall.
    const answer = async (walls: string[] | null, args: Record<string, unknown> = {}, overhang = 45) => {
      const sent: { command: string; params: Record<string, unknown> }[] = [];
      const upstream: UpstreamTools = {
        instructions: () => undefined,
        listTools: () => Promise.resolve([]),
        callTool: (name, call) => {
          if (name === 'inspect_design') return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ bodies: [{ name: 'Base' }, { name: 'Flap' }], undo: 2 }) }] });
          const commands = call.commands as { command: string; params: Record<string, unknown> }[];
          sent.push(...commands);
          const rods = commands.filter((step) => step.command === 'solid.cylinder' && String(step.params.body_name).startsWith('PartBuddy probe '));
          const results = commands.map((step) => {
            if (step.command === 'inspect.measure') return { bodies: [{ bbox: { min: [0, 0, 0] } }, { bbox: { min: [45, 0, 0] } }] };
            if (step.command === 'component.list') return { components: [{ id: 3, parent: 0, bodies: ['Base'], occurrences: [{ id: 4, name: 'Base:1' }] }, { id: 5, parent: 0, bodies: ['Flap'], occurrences: [{ id: 6, name: 'Flap:1' }] }] };
            // SolidCraft 0.48.1 on a web's room that misses the other body.
            if (step.command === 'solid.extrude' && String(step.params.name).endsWith('◤')) return { warning: 'the cut removes no material; check where its profile lies, the direction and the distance' };
            if (step.command !== 'inspect.clearance') return {};
            // The second trial: each rod lies in its body where that body has a wall under the web's foot (a rod 0.2 mm thick and 30 mm long is 0.942 mm³).
            // Without walls (null) SolidCraft gives no answer to it. The rods behind the knuckles' rooms lie in their blocks.
            if (rods.length > 0 && 'clearance' in step.params) return trial(step);
            if (rods.length > 0 && walls === null) return {};
            if (rods.length > 0 && walls) return { overlaps: rods.flatMap((rod) => (walls.some((body) => String(rod.params.body_name).endsWith(body === 'Base' ? 'fixed' : 'moving')) ? [{ a: rod.params.body_name, b: String(rod.params.body_name).endsWith('fixed') ? 'Base' : 'Flap', volume_mm3: 0.94 }] : [])), near: [] };
            return { overlaps: [], near: [{ a: 'PartBuddy probe', b: 'Base', distance_mm: 2.45, from: [42.5, 15, 16], to: [40, 15, 16] }, { a: 'PartBuddy probe', b: 'Flap', distance_mm: 2.45, from: [42.5, 15, 16], to: [45, 15, 16] }] };
          });
          return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results }) }] });
        },
      };
      const built = await withMechanismTool(upstream, () => 0.4, undefined, () => overhang).callTool('partbuddy_mechanism', { kind: 'hinge', fixed: 'Base', moving: 'Flap', from: [42.5, 0, 16], to: [42.5, 30, 16], ...args });
      return { text: String(built.content[0]?.text), sent, webs: sent.filter((step) => step.command === 'solid.extrude' && String(step.params.name).endsWith('◣')).map((step) => (step.params.targets as string[])[0]) };
    };
    const both = await answer(['Base', 'Flap']);
    expect(both.webs).toEqual(['Base', 'Flap', 'Base', 'Flap', 'Base']);
    expect(both.text).toContain(' All 5 knuckles start above the bed and stand on webs at 45° that run from under the barrel down to their own wall, and the pin is flat underneath where it bridges from knuckle to knuckle, so the hinge prints as it stands, without support. ');
    expect(both.text).not.toContain('SolidCraft warns');
    // Each rod lies 0.25 mm inside its wall and 0.2 mm under the web's foot, 6.743 mm below the line: at z = 9.057.
    const rods = both.sent.filter((step) => String(step.params.body_name).startsWith('PartBuddy probe ') && !/°( behind)?$/.test(String(step.params.body_name)) && (step.params.base as number[])[2] !== 16);
    expect(rods.map((step) => (step.params.base as number[]).map((value) => Math.round(value * 1000) / 1000))).toEqual([[39.75, 0, 9.057], [45.25, 0, 9.057]]);
    // The flap's wall ends above that: no web is drawn into the air under it, and the answer names what is left.
    const one = await answer(['Base']);
    expect(one.webs).toEqual(['Base', 'Base', 'Base']);
    expect(one.text).not.toContain('without support');
    expect(one.text).toContain(' The knuckles start above the bed, and the 2 of Flap got no web: a web meets its wall 6.743 mm below the line at the most, and PartBuddy found no wall beside the line that reaches down there. They need support, or a wall that reaches down that far before the hinge is built. The 3 knuckles of Base stand on webs at 45° that run from under the barrel down to their own wall. ');
    const none = await answer([]);
    expect(none.webs).toEqual([]);
    expect(none.text).toContain('the 3 of Base and the 2 of Flap got no web');
    // Audit W11: three knuckles asked for on 30 mm would have the pin bridge 10.5 mm inside the middle one: refused before anything is built.
    const wide = await answer(['Base', 'Flap'], { knuckles: 3 });
    expect(wide.text).toBe('Not built: with 3 knuckles the pin would bridge 10.533 mm inside each knuckle of Flap, more than prints clean (10 mm); use 5 knuckles');
    expect(wide.sent).toHaveLength(0);
    // Nine knuckles is the most: from there the way on is a second hinge on the same line.
    const long = await answer(['Base', 'Flap'], { to: [42.5, 100, 16] });
    expect(long.text).toBe('Not built: with 9 knuckles the pin would bridge 11.556 mm inside each knuckle of Flap, more than prints clean (10 mm); the line is longer than one hinge prints clean: build two or more hinges on the same line, each at most 86 mm long, which turn about one joint');
    // Audit H-08: the walls under the line could not be tried; no web, and the answer says why, not that there is no wall.
    const untried = await answer(null);
    expect(untried.webs).toEqual([]);
    expect(untried.text).toContain(' The knuckles start above the bed, and PartBuddy could not try the walls under the line this time, so no knuckle got a web: they need support, or build the hinge again.');
    expect(untried.text).not.toContain('found no wall');
    // Lying, the answer says which way the roof and the webs are laid.
    expect(both.text).toContain(' The roof over the bore and the flat under the pin are laid for printing as designed, -z down: a print face that lays the parts otherwise turns them away from the bed.');
    // A material that prints 40° (PETG): the webs are there, but they lean 45°, and the answer does not promise them to it.
    const petg = await answer(['Base', 'Flap'], {}, 40);
    expect(petg.webs).toHaveLength(5);
    expect(petg.text).not.toContain('without support.');
    expect(petg.text).toContain('where it bridges from knuckle to knuckle. Webs, barrels and the bore lean 45°, more than the 40° the material in use prints without support: they need support there, or a material that prints 45°.');
  });

  // Audit W7, W8, W9, R11, H-08: the skin behind the rooms was checked only with the model's `wall`, a knuckle hanging on a
  // sliver was built, a line inside a wall read as out of reach, and a failed trial built everything unchecked and unsaid.
  it('refuses before building what it could not measure, a knuckle on a sliver, and a thin skin, with or without wall', async () => {
    const call = async (answers: (step: { command: string; params: Record<string, unknown> }) => unknown, args: Record<string, unknown> = {}) => {
      const sent: { command: string; params: Record<string, unknown> }[] = [];
      const upstream: UpstreamTools = {
        instructions: () => undefined,
        listTools: () => Promise.resolve([]),
        callTool: (name, call) => {
          if (name === 'inspect_design') return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ bodies: [{ name: 'Base' }, { name: 'Flap' }], undo: 2 }) }] });
          const commands = call.commands as { command: string; params: Record<string, unknown> }[];
          sent.push(...commands);
          const results = commands.map((step) => (step.command === 'component.list' ? { components: [{ id: 3, parent: 0, bodies: ['Base'], occurrences: [{ id: 4, name: 'Base:1' }] }, { id: 5, parent: 0, bodies: ['Flap'], occurrences: [{ id: 6, name: 'Flap:1' }] }] } : (answers(step) ?? {})));
          return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results }) }] });
        },
      };
      const built = await withMechanismTool(upstream, () => 0.4).callTool('partbuddy_mechanism', { kind: 'hinge', fixed: 'Base', moving: 'Flap', from: [42, 0, 3], to: [42, 30, 3], ...args });
      return { text: String(built.content[0]?.text), error: built.isError === true, built: sent.some((step) => step.params.operation === 'join') };
    };
    // The trial gave no answer.
    const blind = await call(() => undefined);
    expect(blind).toEqual({ error: true, built: false, text: "Not built: PartBuddy could not measure where the hinge line lies against Base and Flap: SolidCraft's trial gave no answer, twice. So it could not check that the knuckles hold and leave no thin skin, and nothing was built. Check that both are solid bodies beside the line (inspect.measure) before you call again" });
    // The rods behind the rooms gave no answer.
    const behind = await call((step) => ('clearance' in step.params && (step.params.bodies as string[])[0] !== 'PartBuddy probe' ? {} : trial(step)));
    expect(behind).toMatchObject({ error: true, built: false, text: expect.stringContaining("Not built: PartBuddy could not measure the walls behind the knuckles' rooms") as string });
    // 2.9 mm from a 6 mm barrel's line: 0.1 mm of hold (audit W8 measured a knuckle tied on by 1.6 mm of height).
    const sliver = await call((step) => trial(step, { distance: 2.9 }));
    expect(sliver).toEqual({ error: true, built: false, text: 'Not built: the hinge line lies 2.9 mm from Base, so the barrel overlaps it by 0.1 mm, under 0.5 mm: its knuckles would hang on a sliver. Put the hinge line within 2.5 mm of both bodies (the barrel is 6 mm, so it must overlap each by at least 0.5 mm). PartBuddy cuts each knuckle\'s room in the other body itself.' });
    expect((await call((step) => trial(step, { distance: 2.5 }))).error).toBe(false);
    // A 1.8 mm wall 2.4 mm from the line, no `wall` given (audit W7: 0.8 mm left, the print check found it at 0.802): the rod
    // just inside where two lines end touches the wall's back from outside.
    const skin = await call((step) => trial(step, { distance: 2.4, skin: { moving: 0 } }));
    expect(skin).toEqual({ error: true, built: false, text: "Not built: the rooms of the knuckles would leave a skin of 0.8 mm of Flap's wall behind them, under two lines of the 0.4 mm nozzle (0.9 mm). Move the line 0.1 mm away from that skin, towards Base, or make that wall 0.1 mm thicker. Nothing was built." });
    expect((await call((step) => trial(step, { distance: 2.4, skin: { moving: 0 } }), { wall: 5 })).text).toContain('a skin of 0.8 mm');
    // The wall ends right behind the room, or the room opens through it: no skin to speak of.
    expect((await call((step) => trial(step, { open: ['fixed', 'moving'] }))).error).toBe(false);
    // The website's hinged box (0.3.17): the rooms graze the inside of a thin wall. Straight on the rods find no wall, turned
    // 30° the rod behind the room is in it and the outer one stands 0.2 mm past its inner face: a skin of 0.6 mm.
    const grazed = await call((step) => {
      if (step.command !== 'inspect.clearance' || !('clearance' in step.params) || (step.params.bodies as string[])[0] === 'PartBuddy probe') return trial(step);
      const bodies = step.params.bodies as string[];
      const whole = (Math.PI * 0.1 ** 2 * 30) / 4;
      return { overlaps: bodies.filter((rod) => rod === 'PartBuddy probe fixed +30° behind' || rod.startsWith('PartBuddy probe moving')).map((rod) => ({ a: rod, b: rod.includes('fixed') ? 'Base' : 'Flap', volume_mm3: whole })), near: [{ a: 'PartBuddy probe fixed +30°', b: 'Base', distance_mm: 0.2 }] };
    });
    expect(grazed).toMatchObject({ error: true, built: false, text: expect.stringContaining("Not built: the rooms of the knuckles would leave a skin of 0.6 mm of Base's wall behind them") as string });
    // Audit W9: the line 0.5 mm inside the base's wall. The rod on the line overlaps it; the rod behind its rooms goes the
    // other way from the flap, and finds the base's back 0.3 mm short of it: a skin of 0.6 mm (the print check found 0.603).
    const sent: { command: string; params: Record<string, unknown> }[] = [];
    const inside = await call((step) => {
      sent.push(step);
      if (step.command === 'inspect.clearance' && (step.params.bodies as string[])[0] === 'PartBuddy probe') return { overlaps: [{ a: 'PartBuddy probe', b: 'Base', volume_mm3: 0.2 }], near: [{ a: 'PartBuddy probe', b: 'Flap', distance_mm: 2.45, from: [42.05, 15, 3], to: [44.5, 15, 3] }] };
      return trial(step, { skin: { fixed: 0.2 } });
    });
    expect(inside.text).toContain("Not built: the rooms of the knuckles would leave a skin of 0.6 mm of Base's wall behind them");
    const rods = sent.filter((step) => step.command === 'inspect.clearance').at(-1);
    expect(rods?.params.bodies).toEqual(['fixed', 'moving'].flatMap((key) => ['', ' +30°', ' -30°'].flatMap((turn) => [`PartBuddy probe ${key}${turn} behind`, `PartBuddy probe ${key}${turn}`])));
    // The base's rods go away from the flap, behind the wall the line runs in.
    expect(sent.filter((step) => String(step.params.body_name).startsWith('PartBuddy probe fixed') && !String(step.params.body_name).includes('°')).map((step) => Math.round((step.params.base as number[])[0] ?? 0) )).toEqual([39, 38]);
    expect((await call((step) => (step.command === 'inspect.clearance' && (step.params.bodies as string[])[0] === 'PartBuddy probe' ? { overlaps: [{ a: 'PartBuddy probe', b: 'Base' }], near: [{ a: 'PartBuddy probe', b: 'Flap', distance_mm: 2.45, from: [42.05, 15, 3], to: [44.5, 15, 3] }] } : trial(step)))).text).toContain("The knuckles' rooms go 3.4 mm and more into Base (the line runs inside it) and 0.9 mm into Flap");
  });

  // Review of PR BC-10, 1 and 2: a second hinge end to end with the first read the first one's pin for the wall, and a rod
  // touching a body anywhere passed for a wall along the whole line.
  it('measures past another hinge at the ends of the line, and counts the rods behind the rooms by their share', async () => {
    const run = async (answers: (step: { command: string; params: Record<string, unknown> }, probes: number) => unknown) => {
      const sent: { command: string; params: Record<string, unknown> }[][] = [];
      let probes = 0;
      const upstream: UpstreamTools = {
        instructions: () => undefined,
        listTools: () => Promise.resolve([]),
        callTool: (name, call) => {
          if (name === 'inspect_design') return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ bodies: [{ name: 'Base' }, { name: 'Flap' }], undo: 2 }) }] });
          const commands = call.commands as { command: string; params: Record<string, unknown> }[];
          sent.push(commands);
          if (commands.some((step) => step.params.body_name === 'PartBuddy probe')) probes += 1;
          const results = commands.map((step) => (step.command === 'component.list' ? { components: [{ id: 3, parent: 0, bodies: ['Base'], occurrences: [{ id: 4, name: 'Base:1' }] }, { id: 5, parent: 0, bodies: ['Flap'], occurrences: [{ id: 6, name: 'Flap:1' }] }] } : (answers(step, probes) ?? {})));
          return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results }) }] });
        },
      };
      const built = await withMechanismTool(upstream, () => 0.4).callTool('partbuddy_mechanism', { kind: 'hinge', fixed: 'Base', moving: 'Flap', from: [42, 30, 3], to: [42, 60, 3] });
      return { text: String(built.content[0]?.text), error: built.isError === true, sent };
    };
    // The first hinge's pin ends where this line starts: its end face is 0.05 mm from the rod, along the line.
    const pin = { a: 'Base', b: 'PartBuddy probe', distance_mm: 0, from: [42, 30, 3], to: [42, 30.0001, 3] };
    const wall = { a: 'Flap', b: 'PartBuddy probe', distance_mm: 1.95, from: [44, 45, 3], to: [42.05, 45, 3] };
    const shortened = await run((step, probes) => (step.command === 'inspect.clearance' && (step.params.bodies as string[])[0] === 'PartBuddy probe' ? { overlaps: [], near: probes === 1 ? [pin, wall] : [{ ...pin, distance_mm: 1.95, from: [40, 45, 3], to: [41.95, 45, 3] }, wall] } : trial(step)));
    expect(shortened.error).toBe(false);
    const rods = shortened.sent.flat().filter((step) => step.params.body_name === 'PartBuddy probe');
    // Tried again 3.4 mm (the knuckle's room) shorter at that end, where the wall beside the line is what is nearest.
    expect(rods.map((step) => [(step.params.base as number[])[1], step.params.height])).toEqual([[30, 30], [33.4, 26.6]]);
    expect(shortened.text).toContain("The knuckles' rooms go 1.4 mm into Base and 1.4 mm into Flap");
    // End to end SolidCraft 0.40.1 answers the touching pair with one point for both (measured 2026-11-13): at the rod's start it is the other hinge too.
    const touching = await run((step, probes) => (step.command === 'inspect.clearance' && (step.params.bodies as string[])[0] === 'PartBuddy probe' ? { overlaps: [], near: probes === 1 ? [{ ...pin, to: pin.from }, wall] : [{ ...pin, distance_mm: 1.95, from: [40, 45, 3], to: [41.95, 45, 3] }, wall] } : trial(step)));
    expect(touching.error).toBe(false);
    expect(touching.sent.flat().filter((step) => step.params.body_name === 'PartBuddy probe').map((step) => (step.params.base as number[])[1])).toEqual([30, 33.4]);
    const ended = await run((step) => (step.command === 'inspect.clearance' && (step.params.bodies as string[])[0] === 'PartBuddy probe' ? { overlaps: [], near: [pin, wall] } : trial(step)));
    expect(ended).toMatchObject({ error: true, text: expect.stringContaining('Not built: PartBuddy could not measure where the hinge line lies against Base and Flap: the rod on the line meets Base at its start, along the line and not beside it, also 3.4 mm shorter there (the end of another hinge on this line, or a face across it)') as string });
    expect(ended.sent.flat().some((step) => step.params.operation === 'join')).toBe(false);
    // Behind the flap's rooms the wall reaches two lines deep along a third of the line, and is plastic right behind them all along: a skin, how thin not known.
    const ribbed = await run((step) => trial(step, { part: { moving: [1, 1 / 3] } }));
    expect(ribbed.text).toBe("Not built: the rooms of the knuckles would leave a skin under two lines of the 0.4 mm nozzle (0.9 mm) of Flap's wall behind them, along about 20 mm of the line. Make that wall at least 2.3 mm thick there, so it keeps 0.9 mm behind the rooms, which go 1.4 mm into it, or under 1.4 mm, so they open through it. Nothing was built.");
    // A wall that ends 10 mm before the line does: where it is, it keeps two lines; the answer says how much of the line that is.
    const short = await run((step) => trial(step, { part: { moving: [2 / 3, 2 / 3] } }));
    expect(short.error).toBe(false);
    expect(short.text).toContain(' Flap keeps it along 20 of the 30 mm of the line; elsewhere nothing of its wall stands behind the rooms that way.');
    // Within a rod's width of the line is no skin to speak of.
    expect((await run((step) => trial(step, { part: { moving: [1, 0.995] } }))).error).toBe(false);
  });

  // Review of PR BC-10, 3 and 4: the layer height in use counts, and the rule is named as it applies.
  it('takes the layer into the barrel and names the floor\'s own least where four layers are less', () => {
    const args = { kind: 'hinge', fixed: 'Base', moving: 'Flap', from: [0, 0, 3], to: [0, 30, 3] };
    expect(barrelLeast({ nozzle: 0.4, layer: 0.3 }, true)).toBe(1.2);
    expect(hingeOf(args, 0.4, 0.3)).toMatchObject({ gap: 0.4, diameter: 7.5 });
    expect(hingeProblem({ ...spec, knuckles: 5, diameter: 7 }, { nozzle: 0.4, layer: 0.3 })).toContain('under the 1.2 mm that print solid (four layers of 0.3 mm); use a diameter of at least 7.5 mm');
    expect(hingeProblem({ ...spec, knuckles: 5, diameter: 4.5, gap: 0.3 }, { nozzle: 0.25, layer: 0.12 })).toContain('under the 0.8 mm that print solid (a floor of at least 0.8 mm)');
  });

  // Audit H-07, N-mechanik-7, MV-05: a standing hinge was built with its knuckle ends flat over the gap and nothing said.
  it('says what a standing hinge leaves hanging, and that a thin pin standing is weak', async () => {
    const upstream: UpstreamTools = {
      instructions: () => undefined,
      listTools: () => Promise.resolve([]),
      callTool: (name, call) => {
        if (name === 'inspect_design') return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ bodies: [{ name: 'Base' }, { name: 'Flap' }], undo: 2 }) }] });
        const commands = call.commands as { command: string; params: Record<string, unknown> }[];
        return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results: commands.map((step) => (step.command === 'component.list' ? { components: [{ id: 3, parent: 0, bodies: ['Base'], occurrences: [{ id: 4, name: 'Base:1' }] }, { id: 5, parent: 0, bodies: ['Flap'], occurrences: [{ id: 6, name: 'Flap:1' }] }] } : (trial(step) ?? {}))) }) }] });
      },
    };
    const standing = await withMechanismTool(upstream, () => 0.4).callTool('partbuddy_mechanism', { kind: 'hinge', fixed: 'Base', moving: 'Flap', from: [42, 3, 0], to: [42, 3, 30], diameter: 6 });
    expect(String(standing.content[0]?.text)).toContain(' Standing, the lower end of each knuckle is flat and hangs over the gap to the knuckle below it, which the print check reports as overhang: the slicer bridges it from the walls, and where it sags into the gap the knuckles stick together. Print a test piece first, or lay the hinge with its line level, where no end hangs. A pin under 5 mm printed standing breaks along its layers sooner than one lying.');
    const thick = await withMechanismTool(upstream, () => 0.4).callTool('partbuddy_mechanism', { kind: 'hinge', fixed: 'Base', moving: 'Flap', from: [42, 3, 0], to: [42, 3, 30], diameter: 10 });
    expect(String(thick.content[0]?.text)).toContain('barrel 10 mm, pin 5 mm');
    expect(String(thick.content[0]?.text)).not.toContain('A pin under');
    const slant = await withMechanismTool(upstream, () => 0.4).callTool('partbuddy_mechanism', { kind: 'hinge', fixed: 'Base', moving: 'Flap', from: [42, 0, 3], to: [42, 30, 13] });
    expect(slant).toMatchObject({ isError: true, content: [{ text: expect.stringContaining('Not built: the hinge line must be level') as string }] });
  });

  it('builds onto a body that is a component with that component active, so the knuckles move with it', () => {
    // The flap is a component already (a second mechanism, or the assistant made components first); the base is not.
    const listing = { active: 0, components: [{ id: 0, parent: null, bodies: ['Base'] }, { id: 5, parent: 0, bodies: ['Flap'], occurrences: [{ name: 'Flap:1' }] }] };
    const steps = activated(hingeSteps(spec), listing);
    const target = (step: { command: string; params: Record<string, unknown> }) => (step.command === 'component.activate' ? `activate ${String(step.params.component)}` : ((step.params.targets as string[] | undefined)?.[0] ?? step.command));
    // The roof's sketch is drawn with the flap active, as the bore before it and the cut after it.
    expect(steps.map(target)).toEqual(['activate 5', 'Flap', 'activate 0', 'Base', 'activate 5', 'Flap', 'activate 0', 'Base', 'activate 5', 'Flap', 'activate 0', 'Base', 'activate 5', 'Flap', 'sketch.create', 'sketch.line', 'Flap', 'activate 0', 'Base', 'sketch.create', 'sketch.line', 'Base']);
    // Nothing is a component: the steps as they are.
    expect(activated(hingeSteps(spec), { components: [{ id: 0, parent: null, bodies: ['Base', 'Flap'] }] })).toEqual(hingeSteps(spec));
    // A guide's sketch belongs to the component of the extrusion that uses it, and the design level is active again at the end.
    const guide = activated(slideSteps({ fixed: 'Base', moving: 'Flap', from: [0, 15, 4], to: [60, 15, 4], up: [0, 0, 1], width: 6, height: 3, gap: 0.4, name: 'Guide' }), listing);
    expect(guide.map((step) => step.command)).toEqual(['component.activate', 'sketch.create', 'sketch.line', 'solid.extrude', 'component.activate', 'sketch.create', 'sketch.line', 'solid.extrude']);
  });

  it('asks for the joints at 0 before it builds', async () => {
    const upstream: UpstreamTools = {
      instructions: () => undefined,
      listTools: () => Promise.resolve([]),
      callTool: (name, args) => {
        if (name === 'inspect_design') return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ bodies: [{ name: 'Base' }, { name: 'Flap' }], undo: 3 }) }] });
        const commands = args.commands as { command: string }[];
        const results = commands.map((step) => (step.command === 'joint.list' ? { joints: [{ name: 'Lid hinge', values: [{ unit: 'deg', value: 90 }] }] } : {}));
        return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results }) }] });
      },
    };
    const built = await withMechanismTool(upstream, () => 0.4).callTool('partbuddy_mechanism', { kind: 'hinge', fixed: 'Base', moving: 'Flap', from: [42, 0, 3], to: [42, 30, 3] });
    expect(built).toMatchObject({ isError: true, content: [{ text: 'Not built: the joint(s) "Lid hinge" stand away from 0; drive them back with joint.drive first, so the bodies are where they were designed' }] });
  });

  // Audit H-26: the answer asked the model to set joint.limits itself after joint.sweep, which MECHANISM_GUIDANCE forbids.
  it('takes the hinge back when SolidCraft cannot run the sweep, and asks for no joint command by hand', async () => {
    let components = false;
    const upstream: UpstreamTools = {
      instructions: () => undefined,
      listTools: () => Promise.resolve([]),
      callTool: (name, args) => {
        if (name === 'inspect_design') return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ bodies: [{ name: 'Base' }, { name: 'Flap' }], undo: 0 }) }] });
        const commands = args.commands as { command: string }[];
        // As SolidCraft 0.40.0-rc.3 answers when parts lie against each other along the way.
        if (commands.some((step) => step.command === 'joint.sweep')) {
          return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results: [], failed: { command: 'joint.sweep', error: 'motion exceeds contact sweep collision budget; simplify the contact set or use smaller increments' } }) }] });
        }
        const results = commands.map((step) => {
          if (step.command === 'component.from_bodies') components = true;
          if (step.command === 'component.list') return { components: components ? [{ id: 3, parent: 0, bodies: ['Base'], occurrences: [{ name: 'Base:1' }] }, { id: 5, parent: 0, bodies: ['Flap'], occurrences: [{ name: 'Flap:1' }] }] : [] };
          return step.command === 'document.inspect' ? { bodies: [{ name: 'Base' }, { name: 'Flap' }], undo: 8 } : (trial(step as { command: string; params: Record<string, unknown> }) ?? {});
        });
        return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results }) }] });
      },
    };
    const built = await withMechanismTool(upstream, () => 0.4).callTool('partbuddy_mechanism', { kind: 'hinge', fixed: 'Base', moving: 'Flap', from: [42, 0, 3], to: [42, 30, 3] });
    expect(built.isError).toBe(true);
    const text = String(built.content[0]?.text);
    expect(text).toContain('Not built: SolidCraft could not run the hinge through its range (motion exceeds contact sweep collision budget; simplify the contact set or use smaller increments), so its limits could not be found. The two bodies probably lie against each other somewhere: make room between them (inspect.clearance shows where), then call again.');
    expect(text).not.toMatch(/joint\.(limits|sweep|as_built)/);
  });

  it('is one line in the work log, by its kind', () => {
    expect(describeToolCall('partbuddy_mechanism', { kind: 'hinge', name: 'Lid hinge' })).toEqual([{ key: 'hinge', values: { name: 'Lid hinge' } }]);
    expect(describeToolCall('partbuddy_mechanism', { kind: 'slide' })).toEqual([{ key: 'guide', values: { name: 'Guide' } }]);
  });

  it('is a tool the policy lets through', () => {
    expect(decide('partbuddy_mechanism', { kind: 'hinge' })).toEqual({ allow: true });
  });
});

/** The tool's description, as the model reads it. */
const withMechanismDescription = async (): Promise<string> => {
  const tools = await withMechanismTool({ instructions: () => undefined, listTools: () => Promise.resolve([]), callTool: () => Promise.resolve({ content: [] }) }, () => 0.4).listTools();
  return String(tools[0]?.description);
};

describe('the dovetail guide (ADR 0027, G3)', () => {
  const guide: SlideSpec = { fixed: 'Base', moving: 'Carriage', from: [0, 15, 4], to: [60, 15, 4], up: [0, 0, 1], width: 6, height: 3, gap: 0.4, name: 'Guide' };

  it('cuts the groove a gap wider all round, then builds the rail, both sketched square to the line and extruded along it', () => {
    const steps = slideSteps(guide);
    expect(steps.map((step) => step.command)).toEqual(['sketch.create', 'sketch.line', 'solid.extrude', 'sketch.create', 'sketch.line', 'solid.extrude']);
    // Sketch x across the rail, y up: the extrusion runs from "from" towards "to".
    expect(steps[0]?.params.plane).toEqual({ origin: [0, 15, 4], x_dir: [0, 1, 0], y_dir: [0, 0, 1] });
    expect(steps[2]?.params).toMatchObject({ distance: '60 mm', operation: 'cut', targets: ['Carriage'] });
    expect(steps[5]?.params).toMatchObject({ distance: '60 mm', operation: 'join', targets: ['Base'] });
    // The rail: 6 mm at its foot, 3 mm high, 45° flanks.
    expect(steps[4]?.params.points).toEqual([[-3, 0], [3, 0], [6, 3], [-6, 3]]);
    // The groove: the flanks 0.4 mm away measured square to them, its roof 0.4 mm above the rail.
    expect(steps[1]?.params.points).toEqual([[-3.566, -0.4], [3.566, -0.4], [3.566, 0], [6.966, 3.4], [-6.966, 3.4], [-3.566, 0]]);
  });

  // Audit 2026-11-12, T5: that roof is a level ceiling 13.9 mm wide (102 mm at the largest rail), a gap over the rail's
  // head, and the tool called the guide "printed in one piece without support".
  it('puts a roof at 45° with a 5 mm ridge over the groove where the moving body is high enough, and says how the parts print', async () => {
    expect(slideRoof(guide)).toEqual({ ceiling: 13.931, ridge: 5, top: 7.866 });
    expect(slideRoof({ width: 60, height: 20, gap: 0.4 })).toMatchObject({ ceiling: 101.931, top: 68.866 });
    // From both edges of the old ceiling (±6.966 at 3.4) up at 45° to the ridge: 4.466 mm in, 4.466 mm up.
    const roofed = slideSteps({ ...guide, roof: true });
    expect(roofed[1]?.params.points).toEqual([[-3.566, -0.4], [3.566, -0.4], [3.566, 0], [6.966, 3.4], [2.5, 7.866], [-2.5, 7.866], [-6.966, 3.4], [-3.566, 0]]);
    // The rail is the same.
    expect(roofed.slice(3)).toEqual(slideSteps(guide).slice(3));
    // The tool measures the moving body first: its top lies `top` over the base's face at z = 4.
    const answer = async (top: number, args: Record<string, unknown> = {}, { solid = top, wide = 0, hole = 0, broken = false, refused = false, overhang = 45, split = false } = {}) => {
      const sent: { command: string; params: Record<string, unknown> }[] = [];
      const probes: number[][] = [];
      const upstream: UpstreamTools = {
        instructions: () => undefined,
        listTools: () => Promise.resolve([]),
        callTool: (name, call) => {
          if (name === 'inspect_design') return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ bodies: [{ name: 'Base' }, { name: 'Carriage' }], undo: 2 }) }] });
          const commands = call.commands as { command: string; params: Record<string, unknown> }[];
          sent.push(...commands);
          // The trial rods lie in the carriage where it is solid: up to `solid` over the base's face, along its 20 mm of the line (0.628 mm³ each).
          const probed = commands.filter((step) => step.command === 'solid.cylinder' && String(step.params.body_name).startsWith('PartBuddy probe '));
          // The rods under the rail's foot lie in the base's top face all along the line, those over it find nothing (railFace).
          const face = probed.filter((rod) => /^PartBuddy probe (under|over) /.test(String(rod.params.body_name)));
          if (face.length > 0) return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results: commands.map((step) => (step.command === 'inspect.clearance' ? { overlaps: face.filter((rod) => String(rod.params.body_name).includes(' under ')).map((rod) => ({ a: rod.params.body_name, b: 'Base', volume_mm3: (Math.PI * 0.04 * Number(rod.params.height)) / 4 })) } : {})) }) }] });
          const rods = probed;
          // Not checked in here: what throws in the trial is taken as a trial that failed.
          probes.push(...rods.map((rod) => [...(rod.params.base as number[]).map((value) => Math.round(value * 1000) / 1000), rod.params.height as number]));
          if (rods.length > 0 && broken) return Promise.resolve({ content: [{ type: 'text', text: 'no answer' }], isError: true });
          // Above `solid` the carriage goes on as a rib `wide` over the line, up to its top; `hole` mm of each rod lie in a gap.
          const inBody = (base: number[]) => (base[2] ?? 0) + 0.1 <= 4 + solid || (Math.abs((base[1] ?? 0) - 15) <= wide / 2 && (base[2] ?? 0) + 0.1 <= 4 + top);
          const results = commands.map((step) => (step.command === 'inspect.clearance' ? { overlaps: rods.flatMap((rod) => (inBody(rod.params.base as number[]) ? [{ a: rod.params.body_name, b: 'Carriage', volume_mm3: 0.628 * (1 - hole / 20) }] : [])) } : step.command === 'solid.extrude' && step.params.operation === 'cut' && split ? { created_bodies: ['Carriage (1)'], warning: null } : step.command === 'document.inspect' ? { timeline: [{ id: 1 }, { id: 2 }], undo: 2 } : step.command === 'inspect.measure' ? { bodies: [{ name: 'Carriage', bbox: { min: [20, 0, 4.4], max: [40, 30, 4 + top] } }] } : step.command === 'component.list' ? { components: [{ id: 3, parent: 0, bodies: ['Base'], occurrences: [{ id: 4, name: 'Base:1' }] }, { id: 5, parent: 0, bodies: ['Carriage'], occurrences: [{ id: 6, name: 'Carriage:1' }] }] } : {}));
          // SolidCraft refuses the third rod: the batch ends there, with the two results before it and no comparison.
          if (rods.length > 0 && refused) return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results: results.slice(0, 2), failed: { command: 'solid.cylinder', error: 'refused', index: 2 } }) }], isError: true });
          return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results }) }] });
        },
      };
      const built = await withMechanismTool(upstream, () => 0.4, undefined, () => overhang).callTool('partbuddy_mechanism', { kind: 'slide', fixed: 'Base', moving: 'Carriage', from: [0, 15, 4], to: [60, 15, 4], ...args });
      return { text: String(built.content[0]?.text), groove: sent.find((step) => step.command === 'sketch.line')?.params.points as number[][], sent: sent.map((step) => step.command), probes };
    };
    // 7.866 mm of roof and two lines over its ridge: 8.8 mm.
    const high = await answer(8.8);
    expect(high.groove).toHaveLength(8);
    // The rods lie along the carriage's 20 mm of the line: over the ridge's middle and edges (±2.5 mm) with their tops two lines
    // over it, and over the middle of each flank (±4.733 mm, where the roof is 5.633 mm high), not in the groove beside the ridge.
    expect(high.probes).toEqual([[20, 15, 12.666, 20], [20, 17.5, 12.666, 20], [20, 12.5, 12.666, 20], [20, 19.733, 10.806, 20], [20, 10.267, 10.806, 20]]);
    expect(high.text).toContain("The two print apart, each with up pointing up, and Carriage is then pushed onto the rail from an end. Neither needs support: the rail's flanks and the roof over the groove lean 45°, and the roof's ridge is a bridge of 5 mm.");
    // The body is measured before the first step is built.
    expect(high.sent.indexOf('inspect.measure')).toBeLessThan(high.sent.indexOf('sketch.create'));
    // The two print apart (audit G1, counter-check): no mark that would stand them on one bed.
    expect(high.sent).toContain('joint.as_built');
    expect(high.sent).not.toContain('component.metadata.set');
    // Lower than that the ceiling stays flat, and the answer says what that means instead of "without support".
    const low = await answer(8.5);
    expect(low.groove).toHaveLength(6);
    expect(low.text).not.toContain('Neither needs support');
    expect(low.text).toContain("The groove's ceiling is flat and 13.9 mm wide, more than prints as a bridge (10 mm): a roof at 45° over it needs Carriage to be solid up to 8.8 mm over the face the rail is on, all along the groove, and it is not. Print Carriage turned over instead, lying on its top with the groove open upwards (set that face as its print face), or make it that high there and build this again.");
    // Review of PR #358: a plate 6 mm thick with a knob on it is 16.4 mm high by its box, and the roof (ridge at 7.9 mm) cut it in
    // two along the rail under "Neither needs support". The rods find the plate, not the box.
    const knob = await answer(16.4, {}, { solid: 6 });
    expect(knob.groove).toHaveLength(6);
    expect(knob.text).not.toContain('Neither needs support');
    // Review 2 of PR #358: a rib 6.4 mm wide on that plate holds the three rods over the ridge, and nothing lies over the flanks:
    // with the flank rods in the groove beside the ridge the roof was built and cut the plate along both sides of the rib.
    const rib = await answer(9, {}, { solid: 6, wide: 6.4 });
    expect(rib.groove).toHaveLength(6);
    expect(rib.text).toContain('and it is not. Print Carriage turned over');
    // A cross groove 1.5 mm wide in the carriage (under the old tenth of its length): the roof would break out into it.
    const gap = await answer(12, {}, { hole: 1.5 });
    expect(gap.groove).toHaveLength(6);
    // Review 3 of PR #358: so do the ends of a round or chamfered body, which is full over the groove: the answer does not call it "not solid".
    expect(gap.text).toContain('all along the groove, and it is along most of it only (material is missing at that height along up to 1.5 mm of it: at ends that are round, chamfered or turned, or in a gap across the groove). Print Carriage turned over');
    // Review 3 of PR #358: a rod SolidCraft refuses ends the batch before the comparison, which read as rods outside the body ("it is not").
    expect((await answer(12, {}, { refused: true })).text).toContain("whether it is could not be tried (SolidCraft's trial failed)");
    // A trial that fails says nothing about the body, and a line askew to the axes is tried by the body's box: the answer says which.
    const failed = await answer(12, {}, { broken: true });
    expect(failed.groove).toHaveLength(6);
    expect(failed.text).toContain("all along the groove, and whether it is could not be tried (SolidCraft's trial failed). Print Carriage turned over");
    expect(failed.text).toContain('or make sure it is that high there and build this again.');
    const askew = await answer(12, { from: [0, 0, 4], to: [60, 30, 4] }, { hole: 4 });
    expect(askew.groove).toHaveLength(6);
    expect(askew.text).toContain("and the trial did not find it so (the line runs askew to the axes, where the trial goes by the body's box and can reach past the body). Print");
    // Whatever cuts a body apart, SolidCraft says so only in created_bodies: that fails the call and takes it back.
    const cut = await answer(12, {}, { split: true });
    expect(cut.text).toBe('Not built: the step "Guide ·" cut "Carriage" apart ("Carriage (1)" came of it): the body is too thin or too small where the mechanism goes. Everything was taken back.');
    // A small rail under a low body: its flat ceiling of 6.9 mm is a bridge that prints, and the answer says that, not "turn it over".
    const small = await answer(2.9, { width: 2, height: 1.5 });
    expect(small.groove).toHaveLength(6);
    expect(small.text).toContain("The groove's ceiling is flat and 6.9 mm wide, which prints as a bridge (up to 10 mm), and the rail's flanks lean 45°: neither needs support.");
    // A material that prints 40° (PETG): flanks and roof lean 45°, so nothing is promised for it.
    const petg = await answer(12, {}, { overhang: 40 });
    expect(petg.groove).toHaveLength(8);
    expect(petg.text).not.toContain('Neither needs support');
    expect(petg.text).toContain("The rail's flanks and the roof over the groove lean 45°, more than the 40° the material in use prints without support: they need support there, or a material that prints 45°.");
    // The dovetail to plug together is the same groove: the same roof, the same words.
    const plug = await answer(12, { kind: 'plug', shape: 'dovetail' });
    expect(plug.groove).toHaveLength(8);
    expect(plug.text).toContain('nothing stops it. The two print apart, each with up pointing up');
    expect(await withMechanismDescription()).not.toContain('printed in one piece without support');
  });

  it('says what is wrong before anything is built, and fills in the defaults', () => {
    expect(slideProblem(guide)).toBeNull();
    expect(slideProblem({ ...guide, up: [1, 0, 0] })).toContain('up must be square to the line');
    expect(slideProblem({ ...guide, to: [3, 15, 4] })).toBe('from and to must be at least 5 mm apart');
    expect(slideOf({ kind: 'slide', fixed: 'Base', moving: 'Carriage', from: [0, 15, 4], to: [60, 15, 4] }, 0.6)).toMatchObject({ up: [0, 0, 1], width: 6, height: 3, gap: 0.6, name: 'Guide' });
  });

  it('lets the moving body travel as far as it stays on the rail', () => {
    // inspect.measure as SolidCraft 0.40.0-rc.3 answers: the carriage lies over x 20 to 40 of a rail from 0 to 60.
    const measure = { bodies: [{ name: 'Carriage', bbox: { min: [20, 0, 4.4], max: [40, 30, 10.4] } }] };
    expect(railTravel(measure, [0, 15, 4], [60, 15, 4])).toEqual([-20, 20]);
    // Seen from the other end of a shorter rail the same body, turned round.
    expect(railTravel(measure, [60, 15, 4], [10, 15, 4])).toEqual([-20, 10]);
    // A body longer than the rail has nowhere to go.
    expect(railTravel({ bodies: [{ bbox: { min: [-5, 0, 4.4], max: [70, 30, 10.4] } }] }, [0, 15, 4], [60, 15, 4])).toEqual([0, 0]);
    expect(railTravel({}, [0, 15, 4], [60, 15, 4])).toBeNull();
  });
});

describe('the snap closure of a lid (G3)', () => {
  // A lid sitting on its box: the room inside both is 56 × 36 mm, the rim at 20 mm, the lip goes down.
  const lid: LipSpec = { fixed: 'Box', moving: 'Lid', min: [2, 2], max: [58, 38], rim: 20, up: -1, radius: 0, wall: 2, side: 'y-', name: 'Closure' };

  it('builds a lip ring on a foot inside the lid, a bead on it, its rille in the box and a notch, nothing outside', () => {
    const steps = lipSteps(lid);
    expect(steps.map((step) => [step.command, step.params.name ?? ''])).toEqual([
      ['sketch.create', 'Closure ·'],
      ['sketch.rectangle.two_point', ''],
      ['sketch.rectangle.two_point', ''],
      ['solid.extrude', 'Closure ·'],
      ['sketch.create', 'Closure'],
      ['sketch.rectangle.two_point', ''],
      ['sketch.rectangle.two_point', ''],
      ['solid.extrude', 'Closure'],
      ['solid.chamfer', 'Closure ◢'],
      ['solid.chamfer', 'Closure ◥'],
      ['solid.cylinder', 'Closure ◠'],
      ['solid.box', 'Closure ●'],
      ['solid.chamfer', 'Closure ◆'],
      ['solid.cylinder', 'Closure ○'],
    ]);
    // The notch is cut before the bead is built: its cylinder (16 mm wide, from the wall's plane outwards, 2.5 mm into the lid
    // above the rim) also covers the bead's height below the rim, and would take the 0.25 mm of bead past that plane with it.
    expect(steps[10]?.params).toMatchObject({ diameter: '16 mm', base: ['(2 mm + 58 mm) / 2', '2 mm - 2 mm', '20 mm - 5.5 mm'], axis: 'Y', operation: 'cut', targets: ['Lid'] });
    const [notch, bead] = [steps.findIndex((step) => step.params.name === 'Closure ◠'), steps.findIndex((step) => step.params.name === 'Closure ●')];
    expect(notch).toBeLessThan(bead);
    // The foot lies above the rim in the lid, 0.2 mm into its wall; the lip hangs 4 mm below the rim, 0.25 mm clear, 1.4 mm thick
    // (three lines of a 0.4 mm nozzle and 0.05 mm).
    expect(steps[0]?.params.offset).toBe('20 mm');
    expect(steps[1]?.params).toEqual({ p0: ['2 mm - 0.2 mm', '2 mm - 0.2 mm'], p1: ['58 mm + 0.2 mm', '38 mm + 0.2 mm'] });
    expect(steps[4]?.params.offset).toBe('20 mm - 4 mm');
    expect(steps[5]?.params).toEqual({ p0: ['2 mm + 0.25 mm', '2 mm + 0.25 mm'], p1: ['58 mm - 0.25 mm', '38 mm - 0.25 mm'] });
    expect(steps[6]?.params).toEqual({ p0: ['2 mm + 1.65 mm', '2 mm + 1.65 mm'], p1: ['58 mm - 1.65 mm', '38 mm - 1.65 mm'] });
    // A lead-in of 0.8 mm on the outside of the lip's tip, on all four edges of a sharp ring (review of PR #370: a narrow lid's
    // tip swung through the box's rim on the way shut).
    expect(steps[9]?.params).toEqual({ edges: [[30, 2.25, 16], [30, 37.75, 16], [2.25, 20, 16], [57.75, 20, 16]], distance: '0.8 mm', body: 'Lid', name: 'Closure ◥' });
    // Only the rille is cut from the box; everything else belongs to the lid.
    expect(steps.filter((step) => JSON.stringify(step.params.targets ?? step.params.body ?? '').includes('Box')).map((step) => step.params.name)).toEqual(['Closure ○']);
    // The bead stands 0.25 mm past the wall's face (0.5 mm proud of the lip), 14 mm long in the wall's middle; its rille sits where it lands.
    expect(steps[11]?.params).toMatchObject({ length: '14 mm', width: '0.5 mm', height: '1 mm', corner: ['(2 mm + 58 mm) / 2 - 7 mm', '2 mm - 0.25 mm', '20 mm - 3 mm'] });
    expect(steps[13]?.params).toMatchObject({ diameter: '1.4 mm', axis: 'X', base: ['(2 mm + 58 mm) / 2 - 7.5 mm', '2 mm + 0.25 mm', '20 mm - 2.5 mm'] });
    // A flat plate as the lid gets the lip alone on its face: no foot that would come out of its top, no notch in a wall it does not have.
    expect(lipSteps({ ...lid, flat: true }).map((step) => step.params.name ?? '').filter(Boolean)).toEqual(['Closure', 'Closure', 'Closure ◥', 'Closure ●', 'Closure ◆', 'Closure ○']);
    expect(lipOf({ fixed: 'Box', moving: 'Lid', from: [2, 2, 20], to: [58, 38, 20], side: 'y-', flat: true })).toMatchObject({ flat: true });
    // Rounded rooms get rounded rings, each radius less its inset, never under 0.5 mm: also a small radius, where a sharp ring
    // ran its slope into the room's round corner and SolidCraft refused the chamfer (review of PR #370, radius 1); the lip's
    // outside keeps at least 1 mm, round which the 0.8 mm lead-in rolls.
    expect(lipSteps({ ...lid, radius: 4 })[5]?.params).toMatchObject({ radius: '3.75 mm' });
    expect([1, 2, 5, 6].map((i) => lipSteps({ ...lid, radius: 1 })[i]?.params.radius)).toEqual(['1.2 mm', '0.5 mm', '1 mm', '0.5 mm']);
    expect(lipSteps({ ...lid, radius: 1 })[1]?.command).toBe('sketch.rectangle.rounded');
    expect(lipSteps({ ...lid, radius: { at: 1, expr: 'r' } })[2]?.params.radius).toBe('max((r) - 1.65 mm, 0.5 mm)');
  });

  it('puts the rille where the bead lands when the lid is built open and closes on a hinge, and follows a template\'s parameters', () => {
    const open = lipSteps({ ...lid, up: 1, side: 'y+', rim: { at: 16, expr: 'height' }, hinge: { along: 'x', across: 0.5, z: { at: 16, expr: 'height' } } });
    expect(open.find((step) => step.params.name === 'Closure ○')?.params.base).toEqual(['(2 mm + 58 mm) / 2 - 7.5 mm', '2 * 0.5 mm - (38 mm - 0.25 mm)', '2 * (height) - ((height) + 2.5 mm)']);
    expect(open[0]?.params.offset).toBe('(height) - 3 mm');
  });

  it('leaves the lip off the wall at the hinge, where the knuckles turn (audit T3, N-nach-1)', () => {
    // The lid lies open beside the box, its hinge line 0.5 mm out from y = 0; the room starts at y 2.4 + 1.
    const unhinged: LipSpec = { ...lid, min: [2.4, 3.4], max: [57.6, 38.6], up: 1, side: 'y+', rim: 16, radius: 2.6, wall: 2.4 };
    const open: LipSpec = { ...unhinged, hinge: { along: 'x', across: 0.5, z: 16 } };
    const steps = lipSteps(open);
    const names = steps.map((step) => step.params.name ?? '');
    // Taken off after both slopes were set on the whole ring, so their edges stay the ones they were picked as.
    const cut = names.indexOf('Closure ▭');
    expect(cut).toBe(names.indexOf('Closure ◥') + 1);
    // The lid's room (its own outline) where it lies within the band from the hinge's wall to past the corners' arcs (y 3.4
    // to 3.4 + 2.6 + 0.5), from the foot's underside to over the lip: no wall is cut, and the side lips end square.
    expect(steps.slice(cut, cut + 4).map((step) => step.params)).toEqual([
      { plane: 'XY', offset: '16 mm - 3 mm', project_edges: false, name: 'Closure ▭' },
      { p0: ['2.4 mm', '3.4 mm'], p1: ['57.6 mm', '38.6 mm'], radius: '2.6 mm' },
      { p0: ['2.4 mm - 1 mm', '3.4 mm - 1 mm'], p1: ['57.6 mm + 1 mm', '3.4 mm + 3.1 mm'] },
      { distance: '3 mm + 4.1 mm', operation: 'cut', targets: ['Lid'], profiles: [{ point: [30, 4.25] }], exact_regions: true, name: 'Closure ▭' },
    ]);
    // Without a hinge every wall keeps its lip.
    expect(lipSteps(unhinged).some((step) => step.params.name === 'Closure ▭')).toBe(false);
    expect(lipProblem({ ...open, side: 'y-' })).toBe('with a hinge the catch goes on the wall opposite it: side y+');
    expect(lipProblem({ ...open, side: 'x+' })).toBe('with a hinge the catch goes on the wall opposite it: side y+');
    expect(lipProblem(open)).toBeNull();
  });

  it('slopes the foot on all four edges of a sharp ring, and stops it short of a shallow floor (audit T15, N-mechanik-14, N-nach-2)', () => {
    const chamfer = (spec: LipSpec) => lipSteps(spec).find((step) => step.params.name === 'Closure ◢')?.params.edges;
    // Sharp: one point per wall, in the middle of each inner edge of the foot's underside (above the rim, the lid hangs down).
    expect(chamfer(lid)).toEqual([[30, 3.65, 23], [30, 36.35, 23], [3.65, 20, 23], [56.35, 20, 23]]);
    // Rounded: the four are one chain from any point of it.
    expect(chamfer({ ...lid, radius: 4 })).toEqual([[30, 3.65, 23]]);
    // A template's floor: the foot stops 0.6 mm short of it, however low the lid is made.
    const low = lipSteps({ ...lid, up: 1, side: 'y+', rim: { at: 16, expr: 'height' }, floor: { at: 2.4, expr: 'wall' } });
    expect(low[0]?.params.offset).toBe('(height) - (min(3 mm, (height) - (wall) - 0.6 mm))');
    expect(low[3]?.params.distance).toBe('min(3 mm, (height) - (wall) - 0.6 mm)');
  });

  it('sizes the lip in whole lines of the nozzle, at least two, with 0.05 mm over them (audit T13, MV-19)', () => {
    expect([0.25, 0.4, 0.6, 0.8].map((nozzle) => lipThick(nozzle))).toEqual([1.455, 1.4, 1.4, 1.85]);
    expect(lipSteps({ ...lid, nozzle: 0.8 })[6]?.params).toEqual({ p0: ['2 mm + 2.1 mm', '2 mm + 2.1 mm'], p1: ['58 mm - 2.1 mm', '38 mm - 2.1 mm'] });
    expect(lipOf({ fixed: 'Box', moving: 'Lid', from: [2, 2, 20], to: [58, 38, 20], up: [0, 0, -1], side: 'y-' }, 0.6)).toMatchObject({ nozzle: 0.6 });
  });

  it('makes the bead four layers high where that is more than 1 mm, its rille as much wider and no deeper (audit N-nach-8)', () => {
    // Half the nozzle as the layer: 1 mm on 0.25 and 0.4 as before, 1.2 mm on 0.6 (the check said 1 < 1.2 mm), 1.6 mm on 0.8.
    expect([0.25, 0.4, 0.6, 0.8].map((nozzle) => beadHigh(nozzle / 2))).toEqual([1, 1, 1.2, 1.6]);
    // Audit T42, W36: the room is the slide fit (PLA 0.25, PETG 0.3, more on a wider nozzle); the catch stays 0.25 mm.
    for (const nozzle of [0.25, 0.4, 0.6, 0.8]) for (const room of [0.25, 0.3, 0.375, 0.5]) {
      const { clear, bead: out, high } = lipBead({ layer: nozzle / 2, clear: room });
      expect(out - clear).toBeCloseTo(LIP.bead - LIP.clear, 6);
      expect(high).toBeGreaterThanOrEqual(minimumFloor(nozzle / 2));
      // The 45° flanks leave a crest.
      expect(high / 2 - (out - 0.05)).toBeGreaterThan(0);
      const { diameter, back } = rilleFor(high, out);
      // 0.2 mm past the crest: as deep into the box's wall whatever the room, so the wall behind it stays as thick.
      expect(diameter / 2 - back - clear).toBeCloseTo(RILLE_DEPTH, 2);
      // In the box's wall, from its plane to the crest, the rille clears the bead's profile (flat to 0.05 mm, then 45°) by 0.2 mm.
      for (let d = clear; d <= out + 1e-9; d += 0.05) {
        const bead = high / 2 - Math.max(0, d - 0.05);
        expect(Math.sqrt((diameter / 2) ** 2 - (back + d) ** 2) - bead).toBeGreaterThanOrEqual(0.2 - 0.005);
      }
    }
    // PLA's room changes nothing: the bead and rille of before.
    expect(lipBead({ layer: 0.2 })).toEqual({ clear: 0.25, bead: 0.5, high: 1 });
    expect(lipBead({ layer: 0.2, clear: 0.1 })).toEqual({ clear: 0.25, bead: 0.5, high: 1 });
    // PETG (slide 0.3): the lip 0.3 clear, the bead 0.55 out and 1.1 high, so it still catches 0.25 mm.
    const petg = lipOf({ fixed: 'Box', moving: 'Lid', from: [2, 2, 20], to: [58, 38, 20], up: [0, 0, -1], side: 'y-' }, 0.4, 0.2, 0.3);
    expect(petg).toMatchObject({ clear: 0.3 });
    expect(lipSteps(petg as LipSpec).find((step) => step.params.name === 'Closure ●')?.params).toMatchObject({ width: '0.55 mm', height: '1.1 mm' });
    expect(rilleFor(1)).toEqual({ diameter: LIP.rille, back: 0 });
    // Built on 0.6 mm with 0.3 mm layers: the bead 1.2 mm high round 2.5 mm under the rim, its rille 1.614 mm wide, the axis 0.107 mm further in.
    const steps = lipSteps({ ...lid, nozzle: 0.6, layer: 0.3 });
    expect(steps.find((step) => step.params.name === 'Closure ●')?.params).toMatchObject({ height: '1.2 mm', corner: ['(2 mm + 58 mm) / 2 - 7 mm', '2 mm - 0.25 mm', '20 mm - 3.1 mm'] });
    expect(steps.find((step) => step.params.name === 'Closure ◆')?.params.edges).toEqual([[30, 1.75, 18.1], [30, 1.75, 16.9]]);
    expect(steps.find((step) => step.params.name === 'Closure ○')?.params).toMatchObject({ diameter: '1.614 mm', base: ['(2 mm + 58 mm) / 2 - 7.5 mm', '2 mm + 0.357 mm', '20 mm - 2.5 mm'] });
    expect(lipOf({ fixed: 'Box', moving: 'Lid', from: [2, 2, 20], to: [58, 38, 20], up: [0, 0, -1], side: 'y-' }, 0.6, 0.3)).toMatchObject({ nozzle: 0.6, layer: 0.3 });
  });

  it('tries the box where the lid closes before it builds anything (audit W17, T14, H-10)', async () => {
    // The lid open beside the box, as the template has it: rods turned half a turn about the hinge line land in the box.
    const unhinged: LipSpec = { ...lid, min: [2, 43], max: [58, 79], up: 1, side: 'y+', rim: 20, radius: 2, wall: 2 };
    const open: LipSpec = { ...unhinged, hinge: { along: 'x', across: 40.5, z: 20 } };
    const rods: { name: string; base: number[]; height: number }[] = [];
    // The share of each rod that lies in the box, by its name.
    const trial = (inside: (name: string) => number, spec: LipSpec = open) => {
      const upstream: UpstreamTools = {
        instructions: () => undefined,
        listTools: () => Promise.resolve([]),
        callTool: (_name, args) => {
          const commands = args.commands as { command: string; params: { body_name: string; base: number[]; height: number; bodies?: string[] } }[];
          const made = commands.filter((step) => step.command === 'solid.cylinder').map((step) => ({ name: step.params.body_name, base: step.params.base, height: step.params.height }));
          rods.splice(0, rods.length, ...made);
          // Each comparison answers for the rods it names, as SolidCraft does (at most 25 overlaps each).
          const overlaps = (names: string[]) => made.filter((rod) => names.includes(rod.name)).map((rod) => ({ a: rod.name, b: rod.name.includes('under') ? 'Lid' : 'Box', volume_mm3: ((Math.PI * 0.04) / 4) * rod.height * inside(rod.name) }));
          const results = commands.filter((step) => step.command !== 'sketch.inspect').map((step) => (step.command === 'inspect.clearance' ? { overlaps: overlaps(step.params.bodies ?? []) } : {}));
          return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results }) }] });
        },
      };
      return closureTrial(upstream, spec, 0.4, undefined);
    };
    const fits = (name: string) => (/room|tip|under/.test(name) ? 0 : 1);
    expect(await trial(fits)).toEqual({ problem: null, back: [] });
    // No rod at the hinge's wall (y-), which keeps no lip; the one behind the rille lies 1.25 mm into the box's wall
    // (0.45 mm of rille and two lines, less the rod's half), at the rille's height, along the bead.
    // A rod just past the lip's tip on each wall, and one in the lid under the foot (in the lid, so this box never holds it).
    expect(rods.map((rod) => rod.name.replace('PartBuddy probe ', ''))).toEqual(['room x-', 'tip x-', 'wall x-', 'room x+', 'tip x+', 'wall x+', 'room y+', 'tip y+', 'wall y+', 'behind y+', 'under y+']);
    // From 0.1 mm behind the lid's wall plane (y 79, turned to y 2), as far as the bead may stand back and still catch 0.15 mm.
    expect(rods.find((rod) => rod.name.endsWith('wall y+'))?.base[1]).toBeCloseTo(2 * 40.5 - 79.2);
    expect((await trial((name) => (name.endsWith('tip y+') ? 0.5 : fits(name)))).problem).toContain("closed, the lip's tip would stand in Box at the lid's y+ wall");
    expect((await trial((name) => (name.endsWith('under y+') ? 1 : fits(name)))).problem).toContain('Lid is not hollow 3.3 mm below its rim inside its y+ wall');
    const behind = rods.find((rod) => rod.name.endsWith('behind y+'));
    expect(behind?.base.map((value) => Math.round(value * 1000) / 1000)).toEqual([22.5, 2 * 40.5 - (79 + 1.25), 2 * 20 - 22.5]);
    expect(behind?.height).toBeCloseTo(15);
    expect((await trial((name) => (name.endsWith('room y+') ? 0.3 : fits(name)))).problem).toContain("closed, the lip would run into Box's wall at the lid's y+ wall");
    expect((await trial((name) => (name.endsWith('wall y+') ? 0 : fits(name)))).problem).toContain("Box's wall with the catch (y+) does not stand where the lid's wall does");
    expect((await trial((name) => (name.endsWith('behind y+') ? 0.6 : fits(name)))).problem).toContain('is under 1.35 mm thick behind the middle of the lid');
    // A side wall the box stands back from is said, not refused.
    expect(await trial((name) => (name.endsWith('wall x-') ? 0 : fits(name)))).toEqual({ problem: null, back: ['x-'] });
    // Without the hinge line, a lid lying open side up is looked for where it lies, and the answer says what is missing.
    expect((await trial(() => 0, unhinged)).problem).toContain('give the hinge line it closes about (hinge_from, hinge_to)');
  });

  it('says what is wrong before anything is built', () => {
    expect(lipProblem(lid)).toBeNull();
    expect(lipProblem({ ...lid, moving: 'Box' })).toBe('fixed and moving must be two bodies');
    expect(lipProblem({ ...lid, side: 'x-', max: [58, 20] })).toContain('Put the catch on a longer wall');
    expect(lipProblem({ ...lid, wall: 1 })).toContain('wall must be 1.6–10 mm');
    expect(lipProblem({ ...lid, radius: 17.5 })).toBe('radius must be at most 17 mm: every wall of the room needs a straight stretch of at least 2 mm between its corners');
    expect(lipProblem({ ...lid, radius: 17 })).toBeNull();
    const args = { kind: 'closure', fixed: 'Box', moving: 'Lid', from: [58, 2, 20], to: [2, 38, 20], up: [0, 0, -1], side: 'y-' };
    expect(lipOf(args)).toMatchObject({ min: [2, 2], max: [58, 38], rim: 20, up: -1, wall: 2, radius: 0, name: 'Closure' });
    expect(lipOf({ ...args, to: [2, 38, 25] })).toBe("from and to must both lie at the height of the lid's rim");
    expect(lipOf({ ...args, up: [1, 0, 0] })).toContain('up must be +Z');
    expect(lipOf({ ...args, side: 'front' })).toContain('side must be x-, x+, y- or y+');
    // With a hinge the catch goes opposite it.
    expect(lipOf({ ...args, side: 'y+', hinge_from: [0, 0, 20], hinge_to: [60, 0, 20] })).toMatchObject({ hinge: { along: 'x', across: 0, z: 20 } });
    expect(lipOf({ ...args, hinge_from: [0, 0, 20], hinge_to: [60, 0, 20] })).toBe('with a hinge the catch goes on the wall opposite it: side y+');
    expect(lipOf({ ...args, hinge_from: [0, 0, 20], hinge_to: [60, 10, 20] })).toBe('the hinge line must run level, along X or along Y');
  });

  it('is one line of the work log, and the tool builds it without a joint', async () => {
    expect(describeToolCall('partbuddy_mechanism', { kind: 'closure', name: 'Lid closure' })).toEqual([{ key: 'closure', values: { name: 'Lid closure' } }]);
    const batches: string[] = [];
    const upstream: UpstreamTools = {
      instructions: () => undefined,
      listTools: () => Promise.resolve([]),
      callTool: (name, args) => {
        if (name === 'inspect_design') return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ bodies: [{ name: 'Box' }, { name: 'Lid' }] }) }] });
        const commands = args.commands as { command: string }[];
        batches.push(commands.map((step) => step.command).join(' '));
        return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results: commands.map((step) => (step.command === 'inspect.interference' ? { count: 0 } : step.command === 'component.list' ? { components: [] } : {})) }) }] });
      },
    };
    const built = await withMechanismTool(upstream, () => 0.4).callTool('partbuddy_mechanism', { kind: 'closure', fixed: 'Box', moving: 'Lid', from: [2, 2, 20], to: [58, 38, 20], up: [0, 0, -1], side: 'y-' });
    expect(built.isError).toBeUndefined();
    expect(built.content[0]).toMatchObject({ text: expect.stringContaining("Built the closure \"Closure\" between Box (the box) and Lid (the lid): a lip 1.4 mm thick and 4 mm high inside the lid, 0.25 mm clear of the box's wall (the material's slide fit), a bead 1 mm high that snaps 0.25 mm into a rille") as string });
    // The trial of the box gave no answer here: the answer says what to keep instead.
    expect(built.content[0]).toMatchObject({ text: expect.stringContaining("PartBuddy could not try Box's wall: keep it straight where the lip goes in, and at least 1.35 mm thick behind the rille.") as string });
    // The timeline read for a hinge in the lid (#446) comes first; with none, nothing more is asked but the parameters the lid's box may follow.
    expect(batches).toHaveLength(8);
    expect(batches[0]).toBe('document.inspect');
    // Audit R39: the notch goes through the lid's rim, so the guidance does not say that no wall is cut through.
    expect(MECHANISM_GUIDANCE).not.toContain('no wall cut through');
    expect(MECHANISM_GUIDANCE).toContain("only a notch for a fingernail in the lid's rim");
    expect(batches.join(' ')).not.toContain('joint.as_built');
    // A gap the closure does not read is said (audit W15); a material that prints less than 45° is told the slopes need support (T11).
    const told = String((await withMechanismTool(upstream, () => 0.4, undefined, () => 40).callTool('partbuddy_mechanism', { kind: 'closure', fixed: 'Box', moving: 'Lid', from: [2, 2, 20], to: [58, 38, 20], up: [0, 0, -1], side: 'y-', gap: 0.3 })).content[0]?.text);
    expect(told).toContain("The slope under the lip's foot and the bead's flanks lean 45°, more than the 40° the material in use prints without support: they need support there, or a material that prints 45°.");
    expect(told).toMatch(/ closure takes no gap: it was not used\.$/);
    expect(String(built.content[0]?.text)).not.toContain('lean 45°');
  });
});

describe('the screw joint (standards)', () => {
  // A plate 6 mm thick on a block: the screws go in from above at z 26 and pass into the block at z 20.
  const joint: ScrewSpec = { fixed: 'Block', moving: 'Plate', from: [10, 10, 26], to: [10, 10, 20], more: [[50, 30, 26]], size: 'M3', head: 'cap', thread: 'insert', screws: true, name: 'Screw' };

  it('drills the clearance hole with its counterbore only through the plate, seats the insert on the same line, and puts the screws in last', () => {
    const steps = screwSteps(joint);
    expect(steps.map((step) => [step.command, step.params.name ?? ''])).toEqual([
      ['solid.hole', 'Screw 1'],
      ['solid.hole', 'Screw 1 ○'],
      ['solid.hole', 'Screw 2'],
      ['solid.hole', 'Screw 2 ○'],
      ['parts.insert', ''],
      ['parts.insert', ''],
    ]);
    // Audit W21: the clearance hole from our own table (ISO 273, normal), not SolidCraft's unseen one.
    expect(steps[0]?.params).toEqual({ position: [10, 10, 26], diameter: '3.55 mm', type: 'counterbore', cb_diameter: '6.7 mm', cb_depth: '3.4 mm', direction: [0, 0, -1], depth: '6 mm', targets: ['Plate'], name: 'Screw 1' });
    // The seat is a millimetre deeper than the 5.7 mm insert.
    expect(steps[1]?.params).toEqual({ position: [10, 10, 20], direction: [0, 0, -1], diameter: '4 mm', depth: '6.7 mm', targets: ['Block'], name: 'Screw 1 ○' });
    // In PP (hole allowance 0.3 mm) the clearance hole is drawn wider still (audit S-10); the insert's seat stays the maker's (review S1).
    const pp = screwSteps({ ...joint, material: PP });
    expect([pp[0]?.params.diameter, pp[1]?.params.diameter]).toEqual(['3.7 mm', '4 mm']);
    expect(screwOf({ kind: 'screw', fixed: joint.fixed, moving: joint.moving, from: joint.from, to: joint.to }, 0.4, PP)).toMatchObject({ material: PP });
    expect(steps[3]?.params.position).toEqual([50, 30, 20]);
    // M3×8: 2.6 mm of plate under the head and 5.4 mm of the 5.7 mm insert. It sits on the counterbore's floor, head up.
    expect(screwFit(joint)).toEqual({ length: 8, sink: 0 });
    expect(steps[4]?.params).toEqual({ family: 'socket_head_cap_screw', size: 'M3', length: 8, point: [10, 10, 22.6], direction: [0, 0, 1] });
    // A countersunk screw is measured from its top, which lies flush; a thread from M5 is modelled.
    const sunk = screwSteps({ ...joint, head: 'countersunk', size: 'M4', more: [] });
    expect(sunk[0]?.params).toMatchObject({ type: 'countersink', cs_diameter: '9.56 mm', cs_angle: '90 deg' });
    expect(sunk[2]?.params).toMatchObject({ family: 'countersunk_socket_screw', length: 12, point: [10, 10, 26] });
    expect(screwSteps({ ...joint, size: 'M6', thread: 'tapped', head: 'none', more: [] })[1]?.params).toMatchObject({ thread: 'M6', modeled: true, depth: '16 mm' });
    expect(screwSteps({ ...joint, screws: false })).toHaveLength(4);
  });

  it('takes the lengths of each size from its standard, and sinks the head where none ends in the insert (audit T17, MV-08, W20)', () => {
    // MV-08: ISO 4762 per size, with 55 and 65; countersunk ones by DIN 7991, from 8 mm and M3 only to 30.
    expect(screwLengths({ size: 'M2', head: 'cap' })).toEqual([3, 4, 5, 6, 8, 10, 12, 16, 20]);
    expect(screwLengths({ size: 'M6', head: 'none' })).toContain(55);
    expect(screwLengths({ size: 'M10', head: 'cap' })).toEqual([16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 80, 90, 100]);
    expect(screwLengths({ size: 'M3', head: 'countersunk' })).toEqual([8, 10, 12, 16, 20, 25, 30]);
    expect(screwLengths({ size: 'M10', head: 'countersunk' })[0]).toBe(12);
    // T17: M3 cap with an insert through 16 mm reaches 16.4 to 18.3 mm, and no length lies there: the head sinks 0.4 mm
    // deeper and an M3×16 holds 3.8 mm of the insert, as two thirds of it ask. W20: so at 12 mm.
    const thick = { ...joint, to: [10, 10, 10] as [number, number, number], more: [] };
    expect(screwWindow(thick)).toEqual({ least: 16.4, most: 18.3, through: 12.6 });
    expect(screwFit(thick)).toEqual({ length: 16, sink: 0.4 });
    expect(screwFit({ ...joint, to: [10, 10, 14] })).toEqual({ length: 12, sink: 0.4 });
    const sunk = screwSteps(thick);
    expect(sunk[0]?.params).toMatchObject({ type: 'counterbore', cb_depth: '3.8 mm' });
    expect(sunk[2]?.params).toMatchObject({ length: 16, point: [10, 10, 22.2] });
    // A countersink that must sink starts on the floor of a cylinder as wide as its mouth: M4 through 16 mm reaches 21.4 to
    // 24.1 mm, so an M4×20 with the head 1.4 mm deeper.
    const deep = screwSteps({ ...thick, head: 'countersunk', size: 'M4' });
    expect(deep.map((step) => [step.command, step.params.name ?? ''])).toEqual([['solid.cylinder', 'Screw 1 ◎'], ['solid.hole', 'Screw 1'], ['solid.hole', 'Screw 1 ○'], ['parts.insert', '']]);
    expect(deep[0]?.params).toMatchObject({ diameter: '9.56 mm', height: '1.4 mm', base: [10, 10, 26], axis: [0, 0, -1], operation: 'cut', targets: ['Plate'] });
    expect(deep[1]?.params).toMatchObject({ position: [10, 10, 24.6], type: 'countersink', cs_diameter: '9.56 mm', depth: '14.6 mm' });
    expect(deep[3]?.params).toMatchObject({ length: 20, point: [10, 10, 24.6] });
    // Its room is measured as wide as its mouth from 0.5 mm down, and 1.4 mm deeper.
    expect(screwStock({ ...thick, head: 'countersunk', size: 'M4' }).moving[0]).toMatchObject({ diameter: 9.56, depth: 3.43 });
    expect(screwStock({ ...joint, head: 'countersunk', size: 'M4', more: [] }).moving[0]).toMatchObject({ diameter: 8.56, depth: 2.03 });
    // MV-28: a printed thread holds from two diameters on: M6 through 14 mm takes 26 to 29 mm, where no length is, and a head
    // lying on the face cannot sink; the rule before (two thirds of 2.5 d) took an M6×25.
    expect(screwWindow({ ...joint, size: 'M6', thread: 'tapped', head: 'none', to: [10, 10, 12] })).toMatchObject({ least: 26, most: 29 });
    expect(screwFit({ ...joint, size: 'M6', thread: 'tapped', head: 'none', to: [10, 10, 12] })).toBeNull();
    expect(screwFit({ ...joint, size: 'M6', thread: 'tapped', head: 'none', to: [10, 10, 16] })).toEqual({ length: 25, sink: 0 });
    // Review of BC-07, S3: a head sinks one diameter at most. M3 through 22.6 mm sinks 3 mm for an M3×20; through 22.65 it
    // would sink 3.05, and no screw goes in. M2 through 60 mm would have sunk 40.27 mm.
    expect(sinkMost('M3')).toBe(3);
    expect(screwFit({ ...joint, to: [10, 10, 3.4] })).toEqual({ length: 20, sink: 3 });
    expect(screwFit({ ...joint, to: [10, 10, 3.35] })).toBeNull();
    expect(screwSink({ ...joint, to: [10, 10, 3.35] })).toEqual({ length: 20, sink: 3.05 });
    expect(screwFit({ ...joint, size: 'M2', to: [10, 10, -34] })).toBeNull();
    // Where sinking is short of the plastic under the head: M6 tapped through 7 mm would sink 0.6 mm and leave none.
    expect(screwSink({ ...joint, size: 'M6', thread: 'tapped', to: [10, 10, 19] })).toEqual({ length: 12, sink: 0.6 });
    expect(screwFit({ ...joint, size: 'M6', thread: 'tapped', to: [10, 10, 19] })).toBeNull();
  });

  it('sinks a countersink as deep as its cone is cut, and keeps two lines of the nozzle under the head (audit T7, MV-07, W19, N-bloecke-7, N-mechanik-18, T61)', () => {
    // The cone from the head and its allowance down to the clearance hole: M3 1.96 mm (0.6 · d said 1.8), M5 3.15 (3.0).
    const flat = { ...joint, head: 'countersunk' as const, more: [] };
    const plate = (thick: number) => [10, 10, 26 - thick] as [number, number, number];
    expect(screwProblem({ ...flat, to: plate(3.16) })).toBeNull();
    expect(screwProblem({ ...flat, to: plate(3.15) })).toBe('the moving body is 3.15 mm thick there, which leaves 1.19 mm under the countersink; make it at least 3.16 mm thick, or use head none');
    expect(screwProblem({ ...flat, to: plate(3) })).toContain('leaves 1.04 mm under the countersink');
    // N-bloecke-7: M5 at 4.2 mm said it left 1.2 mm and asked for 4.2; exactly at the bound it is built, and the message agrees.
    expect(screwProblem({ ...flat, size: 'M5', to: plate(4.35) })).toBeNull();
    expect(screwProblem({ ...flat, size: 'M5', to: plate(4.34) })).toBe('the moving body is 4.34 mm thick there, which leaves 1.19 mm under the countersink; make it at least 4.35 mm thick, or use head none');
    expect(screwProblem({ ...flat, size: 'M5', to: plate(4.2) })).toBe('the moving body is 4.2 mm thick there, which leaves 1.05 mm under the countersink; make it at least 4.35 mm thick, or use head none');
    // N-mechanik-18: 1.2 mm, and two lines from a 0.6 mm nozzle on (1.35 mm), 1.8 on 0.8.
    expect([0.2, 0.25, 0.4, 0.6, 0.8].map((nozzle) => underHead(nozzle))).toEqual([1.2, 1.2, 1.2, 1.35, 1.8]);
    expect(underHead()).toBe(1.2);
    expect(screwProblem({ ...joint, to: plate(4.6) })).toBeNull();
    expect(screwProblem({ ...joint, to: plate(4.6), nozzle: 0.6 })).toContain('leaves 1.2 mm under the counterbore; make it at least 4.75 mm thick');
    expect(screwProblem({ ...joint, to: plate(4.75), nozzle: 0.6 })).toBeNull();
    expect(screwOf({ kind: 'screw', fixed: 'Block', moving: 'Plate', from: [10, 10, 26], to: [10, 10, 21.4] }, 0.6)).toContain('make it at least 4.75 mm thick');
    // A head lying on the face has nothing under it to keep.
    expect(screwProblem({ ...joint, head: 'none', to: plate(1) })).toBeNull();
  });

  it('says what is wrong before anything is built', () => {
    expect(screwProblem(joint)).toBeNull();
    expect(screwProblem({ ...joint, size: 'M8' })).toContain('there is no heat-set insert for M8');
    expect(screwProblem({ ...joint, thread: 'tapped' })).toContain('a printed M3 thread strips');
    expect(screwProblem({ ...joint, to: [10, 10, 23] })).toContain('make it at least 4.6 mm thick, or use head none');
    expect(screwProblem({ ...joint, head: 'countersunk', size: 'M2' })).toBe('countersunk screws start at M3');
    const args = { kind: 'screw', fixed: 'Block', moving: 'Plate', from: [10, 10, 26], to: [10, 10, 20] };
    expect(screwOf(args)).toMatchObject({ size: 'M3', head: 'cap', thread: 'insert', more: [], screws: true, name: 'Screw' });
    expect(screwOf({ ...args, size: 'M7' })).toContain('size must be one of M2');
    expect(screwOf({ ...args, more: [[1, 2]] })).toBe('more must be a list of points, each three numbers');
    expect(describeToolCall('partbuddy_mechanism', { kind: 'screw', name: 'Lid screws' })).toEqual([{ key: 'screwJoint', values: { name: 'Lid screws' } }]);
  });

  it('is built by the tool with one call, which says what to buy', async () => {
    const upstream: UpstreamTools = {
      instructions: () => undefined,
      listTools: () => Promise.resolve([]),
      callTool: (name, args) => {
        if (name === 'inspect_design') return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ bodies: [{ name: 'Block' }, { name: 'Plate' }] }) }] });
        const commands = args.commands as { command: string }[];
        return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results: commands.map((step) => (step.command === 'inspect.interference' ? { count: 0 } : step.command === 'component.list' ? { components: [] } : {})) }) }] });
      },
    };
    const built = await withMechanismTool(upstream, () => 0.4).callTool('partbuddy_mechanism', { kind: 'screw', fixed: 'Block', moving: 'Plate', from: [10, 10, 26], to: [10, 10, 20], more: [[50, 30, 26]], name: 'Plate screws' });
    expect(built.isError).toBeUndefined();
    const text = String(built.content[0]?.text);
    expect(text).toContain(`Built 2 screw joints "Plate screws" that hold Plate on Block: in Plate a clearance hole of 3.4 mm for M3 (ISO 273, normal: 0.4 mm over the screw; drawn 3.55 mm, the material's hole allowance wider, so that it comes out at that size) with a counterbore for the head, in Block the seat of a heat-set insert (4 mm wide, its maker's size, and 6.7 mm deep).`);
    expect(text).toContain('To buy: 2 × M3×8 socket head cap screws (ISO 4762) and 2 M3 heat-set inserts 5.7 mm long; the screws are in the design as standard parts.');
    expect(text).not.toContain("ISO's 60° flanks");
    const tools = withMechanismTool(upstream, () => 0.4);
    // T17: a deeper counterbore, said; W20: where none fits, the nearest lengths and what they lack.
    const sunk = String((await tools.callTool('partbuddy_mechanism', { kind: 'screw', fixed: 'Block', moving: 'Plate', from: [10, 10, 26], to: [10, 10, 10] })).content[0]?.text);
    expect(sunk).toContain('with a counterbore for the head, sunk 0.4 mm deeper than the head needs so that a standard length ends in the insert,');
    expect(sunk).toContain('To buy: 1 × M3×16 socket head cap screws');
    const none = String((await tools.callTool('partbuddy_mechanism', { kind: 'screw', fixed: 'Block', moving: 'Plate', from: [10, 10, 26], to: [10, 10, 12], size: 'M6', thread: 'tapped', head: 'none' })).content[0]?.text);
    expect(none).toContain('a modelled M6 thread. No standard M6 screw length (10 to 60 mm) ends inside the thread at this thickness: M6×25 holds only 11 mm of the thread, where 12 are needed; M6×30 reaches 1 mm past the thread, so no screws were put in: change the thickness or the size.');
    // N-mechanik-20: the modelled thread's flanks lean 60°, which the print check does not see.
    expect(none).toContain("The thread has ISO's 60° flanks: printed with its axis upright, their undersides lean 60°, more than prints clean, so run an M6 tap through it after printing, or use an insert where the part allows.");
    // S3: M2 through 60 mm would have sunk its head 40.27 mm; it is said instead.
    const deep = String((await tools.callTool('partbuddy_mechanism', { kind: 'screw', fixed: 'Block', moving: 'Plate', from: [10, 10, 26], to: [10, 10, -34], size: 'M2' })).content[0]?.text);
    expect(deep).toContain('No standard M2 screw length (3 to 20 mm) ends inside the insert at this thickness: M2×20 holds only 0 mm of the insert, where 2.67 are needed, and its head would have to sink 40.27 mm deeper, more than the 2 mm (one diameter) a head may, so no screws were put in: change the thickness or the size.');
  });

  describe('is built only where the plastic is: 2 mm round each insert, and the room for each head inside the moving body (audit R54)', () => {
    /**
     * Base 40 × 40 × 10 with Cover 40 × 40 × 5 on it, as boxes. A probe cylinder along Z finds plastic over its height
     * within a box, all of it where its disc lies in the box from above, a tenth less where the disc reaches over an edge.
     * `pilot`: a hole of that diameter, 5 mm deep, drilled into Base at (20, 20) already.
     */
    function boxes({ pilot = 0 } = {}) {
      const sent: string[] = [];
      const box: Record<string, [number, number, number, number, number, number]> = { Base: [0, 0, 0, 40, 40, 10], Cover: [0, 0, 10, 40, 40, 15] };
      const upstream: UpstreamTools = {
        instructions: () => undefined,
        listTools: () => Promise.resolve([]),
        callTool: (name, args) => {
          if (name === 'inspect_design') return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ bodies: [{ name: 'Base' }, { name: 'Cover' }] }) }] });
          const commands = args.commands as { command: string; params: Record<string, unknown> }[];
          sent.push(commands.map((step) => step.command).join(' '));
          let probe = { x: 0, y: 0, r: 0, low: 0, high: 0 };
          const results = commands.map((step) => {
            if (step.command === 'solid.cylinder') {
              const [base, height, way] = [step.params.base as number[], parseFloat(String(step.params.height)), (step.params.axis as number[])[2] ?? 0];
              const z = base[2] ?? 0;
              probe = { x: base[0] ?? 0, y: base[1] ?? 0, r: parseFloat(String(step.params.diameter)) / 2, low: Math.min(z, z + way * height), high: Math.max(z, z + way * height) };
            }
            // The two bodies themselves (before and after the build) do not overlap; a probe is measured against its body.
            if (step.command === 'inspect.interference' && (step.params.bodies as string[])[1] === 'Cover') return { count: 0, interferences: [] };
            if (step.command === 'inspect.interference') {
              const [x0, y0, z0, x1, y1, z1] = box[(step.params.bodies as string[])[0] ?? ''] ?? [0, 0, 0, 0, 0, 0];
              const inside = probe.x - probe.r >= x0 && probe.x + probe.r <= x1 && probe.y - probe.r >= y0 && probe.y + probe.r <= y1;
              const drilled = (step.params.bodies as string[])[0] === 'Base' && Math.hypot(probe.x - 20, probe.y - 20) < 1e-6 ? Math.PI * Math.min(pilot / 2, probe.r) ** 2 * Math.max(0, Math.min(10, probe.high) - Math.max(5, probe.low)) : 0;
              const volume = Math.PI * probe.r ** 2 * Math.max(0, Math.min(z1, probe.high) - Math.max(z0, probe.low)) * (inside ? 1 : 0.9) - drilled;
              return { interferences: [{ volume_mm3: volume }] };
            }
            return step.command === 'inspect.interference' ? { count: 0 } : step.command === 'component.list' ? { components: [] } : step.command === 'document.inspect' ? { undo: 1, timeline: [], sketches: [] } : {};
          });
          const trial = args.rollback === true;
          return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify(trial ? { results: results.slice(0, -1), failed: { command: 'sketch.inspect' } } : { results }) }], ...(trial ? { isError: true } : {}) });
        },
      };
      return { tools: withMechanismTool(upstream, () => 0.4), sent };
    }
    const joint = { kind: 'screw', fixed: 'Base', moving: 'Cover', from: [20, 20, 15], to: [20, 20, 10], screws: false };

    it('measures it before building and says so', async () => {
      const { tools, sent } = boxes();
      const built = await tools.callTool('partbuddy_mechanism', joint);
      expect(String(built.content[0]?.text)).toContain("Each insert's seat needs 2 mm of plastic round it and 0.6 mm under it, and the counterbore for each head lies inside Cover. PartBuddy measured that plastic, from 0.5 mm under the faces on: it is there.");
      expect(sent.some((batch) => batch.includes('solid.hole'))).toBe(true);
    });

    it('refuses a screw 2.5 mm from the edge, whose counterbore breaks out of the cover and whose seat has 0.5 mm of wall, and builds nothing', async () => {
      const { tools, sent } = boxes();
      const edge = await tools.callTool('partbuddy_mechanism', { ...joint, from: [2.5, 20, 15], to: [2.5, 20, 10] });
      expect(edge.isError).toBe(true);
      expect(String(edge.content[0]?.text)).toContain('at [2.5, 20, 15] Cover has 3 mm of plastic where 3.4 mm are needed (the mean over a ring from 3.55 to 6.7 mm wide; the far side, an edge, a face that falls away to one side or another cut takes the rest); the counterbore for the head is 6.7 mm wide and must lie wholly inside Cover: move the screw at least 3.35 mm away from its edges and other cuts, or use head none.');
      expect(sent.some((batch) => batch.includes('solid.hole'))).toBe(false);
      // A head lying on the face: the seat is measured, and its wall is short.
      const flat = await tools.callTool('partbuddy_mechanism', { ...joint, head: 'none', from: [2.5, 20, 15], to: [2.5, 20, 10] });
      expect(String(flat.content[0]?.text)).toMatch(/at \[2\.5, 20, 10\] Base has [\d.]+ mm of plastic where [\d.]+ mm are needed \(the mean over a ring from 4\.02 to 8 mm wide.*the seat of an M3 insert needs 2 mm of plastic round it and 0\.6 mm under it/);
      expect(sent.some((batch) => batch.includes('solid.hole'))).toBe(false);
    });

    it('counts a hole drilled where the seat goes as missing plastic: nothing is drilled yet when it measures (review of PR 365)', async () => {
      const { tools, sent } = boxes({ pilot: 3 });
      const piloted = await tools.callTool('partbuddy_mechanism', joint);
      expect(String(piloted.content[0]?.text)).toMatch(/at \[20, 20, 10\] Base has [\d.]+ mm of plastic where 7\.3 mm are needed \(the mean over a width of 4\.02 mm, under the hole/);
      expect(sent.some((batch) => batch.includes('solid.hole'))).toBe(false);
      expect(screwStock(screwOf(joint) as ScrewSpec).fixed[0]).toMatchObject({ hole: 0, diameter: 8, core: 4.02, depth: 6.8 });
      // A modelled thread is measured too, 2.5 diameters and a millimetre deep with a seat's wall (audit W18).
      expect(screwStock({ ...(screwOf(joint) as ScrewSpec), size: 'M6', thread: 'tapped' }).fixed[0]).toMatchObject({ hole: 0, diameter: 12.6, core: 6.02, depth: 16.1 });
    });

    /**
     * Base 40 × 40 × 10 and on it a Cover 15 mm high in its middle whose top falls away by `k` · q², q from (20, 20) on a
     * ball or across a rod along Y: the plastic in a probe and its centre summed over a polar grid, as SolidCraft gives
     * them exactly (`inspect.interference`, volume and centre).
     */
    function domed(k: number, rod: boolean) {
      const sent: string[] = [];
      const top = (x: number, y: number) => 25 - k * ((x - 20) ** 2 + (rod ? 0 : (y - 20) ** 2));
      const upstream: UpstreamTools = {
        instructions: () => undefined,
        listTools: () => Promise.resolve([]),
        callTool: (name, args) => {
          if (name === 'inspect_design') return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ bodies: [{ name: 'Base' }, { name: 'Cover' }] }) }] });
          const commands = args.commands as { command: string; params: Record<string, unknown> }[];
          sent.push(commands.map((step) => step.command).join(' '));
          let probe = { x: 0, y: 0, r: 0, low: 0, high: 0 };
          const results = commands.map((step) => {
            if (step.command === 'solid.cylinder') {
              const [base, height] = [step.params.base as number[], parseFloat(String(step.params.height))];
              probe = { x: base[0] ?? 0, y: base[1] ?? 0, r: parseFloat(String(step.params.diameter)) / 2, low: (base[2] ?? 0) - height, high: base[2] ?? 0 };
            }
            // The two bodies themselves (before and after the build) do not overlap; a probe is measured against its body.
            if (step.command === 'inspect.interference' && (step.params.bodies as string[])[1] === 'Cover') return { count: 0, interferences: [] };
            if (step.command === 'inspect.interference') {
              const cover = (step.params.bodies as string[])[0] === 'Cover';
              let [volume, mx, my, mz] = [0, 0, 0, 0];
              const [n, m] = [40, 72];
              for (let i = 0; i < n; i += 1) {
                for (let j = 0; j < m; j += 1) {
                  const [q, a] = [((i + 0.5) * probe.r) / n, ((j + 0.5) * 2 * Math.PI) / m];
                  const [x, y] = [probe.x + q * Math.cos(a), probe.y + q * Math.sin(a)];
                  const [floor, roof] = cover ? [10, top(x, y)] : [0, 10];
                  const [from, to] = [Math.max(floor, probe.low), Math.min(roof, probe.high)];
                  if (x < 0 || x > 40 || y < 0 || y > 40 || to <= from) continue;
                  const dv = (to - from) * q * (probe.r / n) * ((2 * Math.PI) / m);
                  [volume, mx, my, mz] = [volume + dv, mx + dv * x, my + dv * y, mz + (dv * (from + to)) / 2];
                }
              }
              return { interferences: [{ volume_mm3: volume, center: volume > 0 ? [mx / volume, my / volume, mz / volume] : [0, 0, 0] }] };
            }
            return step.command === 'component.list' ? { components: [] } : step.command === 'document.inspect' ? { undo: 1, timeline: [], sketches: [] } : {};
          });
          const trial = args.rollback === true;
          return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify(trial ? { results: results.slice(0, -1), failed: { command: 'sketch.inspect' } } : { results }) }], ...(trial ? { isError: true } : {}) });
        },
      };
      return { tools: withMechanismTool(upstream, () => 0.4), sent };
    }

    it('lets the room for a head into a curved lid as a seat into a curved face, and says how much the curve took; an edge it refuses (review of PR 365)', async () => {
      // A ball of radius 8 and a rod of radius 5 at the top: the counterbore's rim lies up to 0.7 and 1.1 mm under the top.
      for (const [k, rod] of [[1 / 16, false], [1 / 10, true]] as const) {
        const { tools, sent } = domed(k, rod);
        const built = await tools.callTool('partbuddy_mechanism', { ...joint, from: [20, 20, 25] });
        expect(built.isError, String(k)).toBeUndefined();
        expect(String(built.content[0]?.text), String(k)).toMatch(/it is there\. Round the hole the face falls away all round, as a curved face does: PartBuddy allowed up to [\d.]+ mm³ of wall/);
        expect(sent.some((batch) => batch.includes('solid.hole')), String(k)).toBe(true);
      }
      // A rod of radius 60 along Y and the screw 2.5 mm from the lid's edge: the room breaks out to one side.
      const { tools, sent } = domed(1 / 120, true);
      const edge = await tools.callTool('partbuddy_mechanism', { ...joint, from: [2.5, 20, 25 - (17.5 * 17.5) / 120] });
      // No standard length ends in the insert along this line, so the counterbore sinks 1.88 mm deeper, and is measured so.
      expect(String(edge.content[0]?.text)).toMatch(/^Not built: at \[2\.5, 20, [\d.]+\] Cover has [\d.]+ mm of plastic where 5\.28 mm are needed \(the mean over a ring from 3\.55 to 6\.7 mm wide/);
      // Review of BC-07, S3: the refusal names how deep the room for the head has become.
      expect(String(edge.content[0]?.text)).toContain('the counterbore for the head is 6.7 mm wide and 5.28 mm deep, sunk 1.88 mm deeper so that a standard length fits, and must lie wholly inside Cover');
      expect(sent.some((batch) => batch.includes('solid.hole'))).toBe(false);
    });
  });
});

describe('the screw lid (standards)', () => {
  // A jar 60 mm wide whose rim is at 50 mm, centred at (10, 20).
  const lid: LidSpec = { fixed: 'Jar', moving: 'Lid', centre: [10, 20, 50], diameter: 60, starts: 1, gap: 0.3, name: 'Thread' };

  it('sizes the thread by the neck: pitch and depth from the diameter, 1.75 turns, three quarters of a turn per start at least', () => {
    expect(lidThread({ diameter: 20, starts: 1 })).toMatchObject({ pitch: 3, depth: 1.1, lead: 3, turns: 1.75, length: 5.25 });
    // Flat crest and root with flanks at 45°: the crest is half a pitch less the depth, the foot half a pitch more.
    expect(lidThread({ diameter: 60, starts: 1 })).toEqual({ pitch: 4, depth: 1.2, lead: 4, turns: 1.75, length: 7, crest: 0.8, foot: 3.2 });
    expect(lidThread({ diameter: 100, starts: 2 })).toMatchObject({ pitch: 5, depth: 1.5, lead: 10, turns: 0.875 });
    expect(lidThread({ diameter: 40, starts: 3 })).toMatchObject({ lead: 12, turns: 0.75, length: 9 });
    // Plain neck, thread, half a pitch for the lid's thread and its mouth: what the lid covers of the neck.
    expect(lidSkirt({ diameter: 60, starts: 1 })).toBe(14.2);
  });

  it('coils the thread onto the neck, makes the lid with the same thread half a pitch lower and the gap further out, and lays the lid on its top', () => {
    const steps = lidSteps(lid);
    expect(steps.map((step) => [step.command, step.params.name ?? ''])).toEqual([
      ['sketch.create', 'Thread 1'],
      ['sketch.line', ''],
      ['solid.coil', 'Thread 1'],
      ['solid.cylinder', 'Lid'],
      ['solid.cone', 'Thread ◢'],
      ['solid.cylinder', 'Thread ○'],
      ['sketch.create', 'Thread · 1'],
      ['sketch.line', ''],
      ['solid.coil', 'Thread · 1'],
      ['solid.cylinder', 'Thread ◆'],
      ['solid.pattern.circular', ''],
      ['body.print_face', ''],
    ]);
    // The neck's thread: from 30 mm of radius to 31.2 mm, its middle 9.6 mm below the rim at the start, 7 mm of coil.
    expect(steps[0]?.params.plane).toEqual({ origin: [10, 20, 40.4], x_dir: [1, 0, 0], y_dir: [0, 0, 1] });
    expect(steps[1]?.params.points).toEqual([[29.8, -1.8], [31.2, -0.4], [31.2, 0.4], [29.8, 1.8]]);
    expect(steps[2]?.params).toMatchObject({ pitch: '4 mm', height: '7 mm', base: [10, 20, 40.4], operation: 'join', targets: ['Jar'] });
    // The lid: its bore 0.3 mm clear of the neck's crests, its thread 2 mm lower and reaching to 0.3 mm from the neck.
    expect(steps[3]?.params).toMatchObject({ diameter: '67.8 mm', base: [10, 20, 35.8], operation: 'new', body_name: 'Lid' });
    expect(steps[5]?.params).toMatchObject({ diameter: '63 mm', height: '14.2 mm', operation: 'cut', targets: ['Lid'] });
    expect(steps[6]?.params.plane).toMatchObject({ origin: [10, 20, 38.4] });
    expect(steps[7]?.params.points).toEqual([[31.7, -1.8], [30.3, -0.4], [30.3, 0.4], [31.7, 1.8]]);
    expect(steps[10]?.params).toMatchObject({ features: ['Thread ◆'], count: 30 });
    expect(steps[11]?.params).toEqual({ body: 'Lid', point: [10, 20, 52.4] });
    // Two starts: each thread twice, the second half a turn on.
    const two = lidSteps({ ...lid, starts: 2 });
    expect(two.filter((step) => step.command === 'solid.coil').map((step) => step.params.name)).toEqual(['Thread 1', 'Thread 2', 'Thread · 1', 'Thread · 2']);
    expect(two[3]?.params.plane).toMatchObject({ x_dir: [-1, 0, 0] });
    // A narrow neck: the section stops short of the next turn, and reaches in as far radially, so the flanks keep 45° (audit
    // T6: 1.3 mm across over 1.25 mm along leant 46.1°).
    const narrow = lidSteps({ ...lid, diameter: 20 });
    expect(narrow[1]?.params.points).toEqual([[9.85, -1.45], [11.1, -0.2], [11.1, 0.2], [9.85, 1.45]]);
    expect(narrow[7]?.params.points).toEqual([[11.55, -1.45], [10.3, -0.2], [10.3, 0.2], [11.55, 1.45]]);
    for (const step of [narrow[1], narrow[7], steps[1], steps[7], lidSteps({ ...lid, diameter: 100 })[1]]) {
      const [[x0, y0], [x1, y1]] = step?.params.points as [[number, number], [number, number]];
      expect(Math.abs(x1 - x0)).toBeCloseTo(Math.abs(y1 - y0), 9);
    }
  });

  it('says what is wrong before anything is built, and takes its defaults from the nozzle', () => {
    expect(lidProblem(lid)).toBeNull();
    expect(lidProblem({ ...lid, moving: 'Jar' })).toContain('moving is the name of the lid to make');
    expect(lidProblem({ ...lid, diameter: 10 })).toContain('diameter must be 16–200 mm');
    expect(lidProblem({ ...lid, starts: 4 })).toBe('starts must be 1, 2 or 3');
    const args = { kind: 'lid', fixed: 'Jar', moving: 'Lid', from: [10, 20, 50], diameter: 60 };
    expect(lidOf(args, 0.4)).toMatchObject({ centre: [10, 20, 50], starts: 1, gap: 0.3, name: 'Thread' });
    expect(lidOf(args, 0.6)).toMatchObject({ gap: 0.45 });
    expect(lidOf({ ...args, gap: 0.3 }, 0.8)).toBe('gap must be 0.4–0.6 mm');
    expect(lidOf({ ...args, diameter: undefined }, 0.4)).toContain('are needed');
    expect(describeToolCall('partbuddy_mechanism', { kind: 'lid', moving: 'Jar lid' })).toEqual([{ key: 'screwLid', values: { name: 'Jar lid' } }]);
  });

  /**
   * A jar as SolidCraft answers the neck's trial probes: an upright tube round (cx, cy) from z 0 to `high`, `outer` and
   * `inner` its radii, its rim's outer edge chamfered by `chamfer` and its inner edge rounded by `round` (taken as 45°
   * too), and a `collar` ring round it. A probe's plastic is summed over its disc: rods on a fine grid, the probes on the
   * axis ring by ring, with the same rings for both, as SolidCraft's exact volumes would agree.
   */
  function jar({ outer = 30, inner = 27.6, high = 50, cx = 10, cy = 20, chamfer = 0, round = 0, collar }: { outer?: number; inner?: number; high?: number; cx?: number; cy?: number; chamfer?: number; round?: number; collar?: { from: number; to: number; low: number; high: number } } = {}): { tools: ReturnType<typeof withMechanismTool>; sent: string[] } {
    const sent: string[] = [];
    // The plastic over (x, y) between z0 and z1.
    const column = (d: number, z0: number, z1: number) => {
      const top = high - Math.max(0, d - (outer - chamfer)) - Math.max(0, inner + round - d);
      const tube = d >= inner && d <= outer ? Math.max(0, Math.min(z1, top) - Math.max(z0, 0)) : 0;
      const ring = collar && d >= collar.from && d <= collar.to ? Math.max(0, Math.min(z1, collar.high) - Math.max(z0, collar.low)) : 0;
      return tube + ring;
    };
    const probe = (params: Record<string, unknown>) => {
      const [x, y, z] = params.base as number[];
      const [r, z0] = [Number(params.diameter) / 2, z ?? 0];
      const z1 = z0 + Number(params.height);
      if (Math.hypot((x ?? 0) - cx, (y ?? 0) - cy) < 1e-9) {
        let volume = 0;
        for (let q = 0.0005; q < r; q += 0.001) volume += 2 * Math.PI * q * 0.001 * column(q, z0, z1);
        return volume;
      }
      let volume = 0;
      const n = 20;
      for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) {
        const [u, v] = [((i + 0.5) / n) * 2 - 1, ((j + 0.5) / n) * 2 - 1];
        if (u * u + v * v > 1) continue;
        volume += ((2 * r) / n) ** 2 * column(Math.hypot((x ?? 0) + u * r - cx, (y ?? 0) + v * r - cy), z0, z1);
      }
      return volume * ((Math.PI / 4) / (Array.from({ length: n * n }, (_, k) => [((Math.floor(k / n) + 0.5) / n) * 2 - 1, (((k % n) + 0.5) / n) * 2 - 1]).filter(([u, v]) => (u ?? 0) ** 2 + (v ?? 0) ** 2 <= 1).length / (n * n)));
    };
    const upstream: UpstreamTools = {
      instructions: () => undefined,
      listTools: () => Promise.resolve([]),
      callTool: (name, args) => {
        if (name === 'inspect_design') return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ bodies: [{ name: 'Jar' }] }) }] });
        const commands = args.commands as { command: string; params: Record<string, unknown> }[];
        sent.push(commands.map((step) => step.command).join(' '));
        const probes = commands.filter((step) => step.command === 'solid.cylinder' && step.params.operation === 'new').map((step) => step.params);
        const results = commands.map((step) => {
          if (step.command !== 'inspect.clearance') return step.command === 'inspect.interference' ? { count: 0 } : step.command === 'component.list' ? { components: [] } : step.command === 'document.inspect' ? { undo: 1, timeline: [], sketches: [] } : {};
          const named = (step.params.bodies as string[] | undefined) ?? [];
          // SolidCraft 0.40.1 answers at most 25 overlaps per comparison and drops the rest unsaid (review of BC-07).
          return { overlaps: probes.filter((params) => named.includes(String(params.body_name))).map((params) => ({ a: params.body_name, b: 'Jar', volume_mm3: probe(params) })).slice(0, 25) };
        });
        const trial = args.rollback === true;
        return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify(trial ? { results: results.slice(0, -1), failed: { command: 'sketch.inspect' } } : { results }) }], ...(trial ? { isError: true } : {}) });
      },
    };
    return { tools: withMechanismTool(upstream, () => 0.4), sent };
  }
  const neck = { kind: 'lid', fixed: 'Jar', moving: 'Lid', from: [10, 20, 50], diameter: 60 };
  const said = async (made: ReturnType<typeof jar>, args: Record<string, unknown> = neck) => String((await made.tools.callTool('partbuddy_mechanism', args)).content[0]?.text);

  it('measures the neck before it builds: diameter, centre, length, wall, rim and the lid\'s room (audit W22, N-mechanik-9)', async () => {
    const good = jar();
    expect(await said(good)).toContain('PartBuddy measured the neck: a plain cylinder of 60 mm there, centred on from, with a wall of at least 2 mm.');
    expect(good.sent.some((batch) => batch.includes('solid.coil'))).toBe(true);
    // N-mechanik-9: a jar 8 mm high, where the lid covers 14.2 mm, took the thread below its floor.
    const short = jar({ high: 8 });
    expect(await said(short, { ...neck, from: [10, 20, 8] })).toBe("Not built: the neck of Jar is not a cylinder of 60 mm round [10, 20] from 14.2 to 1 mm below the rim at z 8: just inside that diameter 8 of 8 points round it have no plastic all the way (the least 7 of 13.2 mm). The neck is narrower, off centre, shorter than the lid's skirt or not upright, or its rim lies lower than from; give from as the centre of the rim at its height and diameter as the neck's outer diameter, or make the neck plain and 14.2 mm long");
    expect(short.sent.some((batch) => batch.includes('solid.coil'))).toBe(false);
    // N-mechanik-9: a neck of 44 given as 40 stood in the lid; one of 38 left the thread in the air; 0.1 mm off centre too.
    expect(await said(jar({ outer: 22, inner: 19.6 }), { ...neck, diameter: 40 })).toContain('just outside that diameter 8 of 8 points round it meet plastic of Jar');
    expect(await said(jar({ outer: 19, inner: 16.6 }), { ...neck, diameter: 40 })).toContain('just inside that diameter 8 of 8 points round it have no plastic');
    expect(await said(jar({ cx: 10.1 }))).toMatch(/^Not built: the neck of Jar is not a cylinder of 60 mm .* just inside that diameter [1-7] of 8 points/);
    expect(await said(jar({ cx: 10.05 }))).toContain('PartBuddy measured the neck');
    // The wall: 2 mm builds, 1.9 mm does not.
    expect(await said(jar({ inner: 28 }))).toContain('PartBuddy measured the neck');
    expect(await said(jar({ inner: 28.1 }))).toContain('Not built: the neck of Jar is under 2 mm thick round [10, 20] from 14.2 to 1 mm below the rim at z 50 at 8 of 8 points round it');
    // Review of BC-07: a chamfer or a round on the rim's edges is no other neck, up to the plain band at its top; deeper it is.
    expect(await said(jar({ chamfer: 0.5, round: 0.5 }))).toContain('PartBuddy measured the neck');
    expect(await said(jar({ chamfer: 0.95, round: 0.95, inner: 28 }))).toContain('PartBuddy measured the neck');
    expect(await said(jar({ chamfer: 2 }))).toContain('just inside that diameter 8 of 8 points round it have no plastic');
    // A rim lower than from by 0.2 mm: the middle of the wall is short at the top.
    expect(await said(jar(), { ...neck, from: [10, 20, 50.2] })).toBe('Not built: the rim of Jar lies lower than z 50.2 at 8 of 8 points round it (the least 0.8 of the top 1 mm are plastic); give from as the centre of the rim at its height');
    // A rim higher than from, and a collar or a handle where the lid comes (review of BC-07, K4): the lid's room is not free.
    expect(await said(jar(), { ...neck, from: [10, 20, 49] })).toMatch(/^Not built: Jar has [\d.]+ mm³ of plastic beside its neck where the lid comes, within 67\.8 mm from 14\.2 mm below the rim to 2\.4 mm above it: a collar, a handle or a shoulder stands there, or the rim lies higher than from/);
    expect(await said(jar({ collar: { from: 31, to: 33, low: 40, high: 42 } }))).toMatch(/^Not built: Jar has [\d.]+ mm³ of plastic beside its neck where the lid comes/);
    expect(await said(jar({ collar: { from: 31, to: 33, low: 20, high: 35.7 } }))).toContain('PartBuddy measured the neck');
  });

  it('says so when the neck could not be measured (review of BC-07, K3)', async () => {
    const upstream: UpstreamTools = {
      instructions: () => undefined,
      listTools: () => Promise.resolve([]),
      callTool: (name, args) => {
        if (name === 'inspect_design') return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ bodies: [{ name: 'Jar' }] }) }] });
        const commands = args.commands as { command: string }[];
        return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results: commands.map((step) => (step.command === 'inspect.interference' ? { count: 0 } : step.command === 'component.list' ? { components: [] } : {})) }) }] });
      },
    };
    const text = String((await withMechanismTool(upstream, () => 0.4).callTool('partbuddy_mechanism', neck)).content[0]?.text);
    expect(text).toContain('PartBuddy could not measure the neck this time: keep it a plain cylinder of 60 mm there, with a wall of at least 2 mm.');
  });

  it('is built by the tool with one call that makes the lid, and refuses a name that is taken', async () => {
    const upstream = (bodies: string[]): UpstreamTools => ({
      instructions: () => undefined,
      listTools: () => Promise.resolve([]),
      callTool: (name, args) => {
        if (name === 'inspect_design') return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ bodies: bodies.map((body) => ({ name: body })) }) }] });
        const commands = args.commands as { command: string }[];
        return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results: commands.map((step) => (step.command === 'inspect.interference' ? { count: 0 } : step.command === 'component.list' ? { components: [] } : {})) }) }] });
      },
    });
    const args = { kind: 'lid', fixed: 'Jar', moving: 'Lid', from: [10, 20, 50], diameter: 60 };
    const built = await withMechanismTool(upstream(['Jar']), () => 0.4).callTool('partbuddy_mechanism', args);
    expect(built.isError).toBeUndefined();
    const text = String(built.content[0]?.text);
    expect(text).toContain('Built the screw lid "Lid" for Jar: a thread with 45° flanks on the neck, pitch 4 mm, 1.2 mm deep, 1 start, and the same inside the lid, 0.3 mm clear radially (0.21 mm square to the 45° flanks); it closes in 1.75 turns and stops with its inner top on the rim.');
    expect(text).toContain('The lid is 67.8 mm wide and covers the top 14.2 mm of the neck');
    const taken = await withMechanismTool(upstream(['Jar', 'Lid']), () => 0.4).callTool('partbuddy_mechanism', args);
    expect(taken).toMatchObject({ isError: true, content: [{ text: 'Not built: a body "Lid" exists already; give the lid another name, or delete that body first' }] });
  });
});

type Box = [[number, number, number], [number, number, number]];

/**
 * SolidCraft for the trials of snap hooks and latches: each body a set of boxes (corner, opposite corner). A probe rod
 * counts by the share of its axis inside the body, taken at the middles of a thousand equal pieces, so a rod that ends
 * on a face counts nothing past it; its volume comes back as SolidCraft gives it. Every other step answers as built, and
 * `sent` keeps each batch's commands. `together` makes the two bodies components joined by a hinge PartBuddy marked.
 */
function boxWorld(bodies: Record<string, Box[]>, { sent = [], together = false, silent = false }: { sent?: string[][]; together?: boolean; silent?: boolean } = {}): UpstreamTools {
  const reply = (value: unknown) => Promise.resolve({ content: [{ type: 'text' as const, text: JSON.stringify(value) }] });
  const names = Object.keys(bodies);
  const inside = (body: string, point: number[]) => (bodies[body] ?? []).some(([min, max]) => point.every((value, i) => value > Math.min(min[i] ?? 0, max[i] ?? 0) && value < Math.max(min[i] ?? 0, max[i] ?? 0)));
  return {
    instructions: () => undefined,
    listTools: () => Promise.resolve([]),
    callTool: (name, args) => {
      if (name === 'inspect_design') return reply({ bodies: names.map((body) => ({ name: body })) });
      const commands = args.commands as { command: string; params: Record<string, unknown> }[];
      sent.push(commands.map((step) => step.command));
      const rods = new Map(commands.filter((step) => step.command === 'solid.cylinder' && String(step.params.body_name).startsWith('PartBuddy probe')).map((step) => [String(step.params.body_name), step.params as { diameter: number; height: number; base: number[]; axis: number[] }]));
      if (silent && rods.size > 0) return reply({});
      const share = (rod: string, body: string) => {
        const params = rods.get(rod);
        if (!params) return 0;
        // Over the rod's whole cross-section, as SolidCraft's overlap volume is (review of BC-11: the axis alone was 0.1 mm too kind at a wall's end).
        const [ax = 0, ay = 0, az = 0] = params.axis;
        const other = Math.abs(ax) < 0.9 ? [1, 0, 0] : [0, 1, 0];
        const cross = (a: number[], b: number[]) => [(a[1] ?? 0) * (b[2] ?? 0) - (a[2] ?? 0) * (b[1] ?? 0), (a[2] ?? 0) * (b[0] ?? 0) - (a[0] ?? 0) * (b[2] ?? 0), (a[0] ?? 0) * (b[1] ?? 0) - (a[1] ?? 0) * (b[0] ?? 0)];
        const u0 = cross([ax, ay, az], other);
        const length = Math.hypot(...u0);
        const u = u0.map((value) => value / length);
        const v = cross([ax, ay, az], u);
        // Equal areas: rings at r·√((k + ½) / 3), eight points each.
        const spots = [0, 1, 2].flatMap((k) => Array.from({ length: 8 }, (_, j) => {
          const r = (params.diameter / 2) * Math.sqrt((k + 0.5) / 3);
          const angle = (j / 8) * 2 * Math.PI + k * 0.4;
          return u.map((value, i) => r * (Math.cos(angle) * value + Math.sin(angle) * (v[i] ?? 0)));
        }));
        const pieces = 400;
        let count = 0;
        for (let n = 0; n < pieces; n += 1) {
          const t = ((n + 0.5) / pieces) * params.height;
          for (const spot of spots) if (inside(body, params.base.map((value, i) => value + (params.axis[i] ?? 0) * t + (spot[i] ?? 0)))) count += 1;
        }
        return count / (pieces * spots.length);
      };
      const results = commands.map((step) => {
        if (step.command === 'inspect.clearance' && rods.size > 0) {
          const against = step.params.against as string[];
          return {
            overlaps: (step.params.bodies as string[]).flatMap((rod) =>
              against.flatMap((body) => {
                const part = share(rod, body);
                const params = rods.get(rod);
                return part > 0 && params ? [{ a: rod, b: body, volume_mm3: ((part * Math.PI * params.diameter ** 2) / 4) * params.height }] : [];
              }),
            ),
          };
        }
        if (step.command === 'inspect.interference') return { count: 0 };
        // Each body's box, from its boxes; a print face on the flat face at the point (the boxes' faces are all flat).
        // A face at a point: the side of the first box the point lies on, with its area and perimeter.
        const item = (step.params.items as { body: string; point: number[] }[] | undefined)?.[0];
        if (step.command === 'inspect.measure' && item) {
          for (const [min, max] of bodies[item.body] ?? []) {
            const on = [0, 1, 2].find((i) => Math.abs((item.point[i] ?? 0) - (min[i] ?? 0)) < 1e-6 || Math.abs((item.point[i] ?? 0) - (max[i] ?? 0)) < 1e-6);
            const others = [0, 1, 2].filter((i) => i !== on);
            if (on === undefined || !others.every((i) => (item.point[i] ?? 0) >= (min[i] ?? 0) && (item.point[i] ?? 0) <= (max[i] ?? 0))) continue;
            const [a = 0, b = 0] = others.map((i) => (max[i] ?? 0) - (min[i] ?? 0));
            return { items: [{ type: 'face', area_mm2: a * b, perimeter_mm: 2 * (a + b) }] };
          }
          return { items: [] };
        }
        if (step.command === 'inspect.measure') {
          return {
            bodies: ((step.params.bodies as string[] | undefined) ?? names).map((body) => {
              const corners = (bodies[body] ?? []).flat();
              return { name: body, bbox: { min: [0, 1, 2].map((i) => Math.min(...corners.map((corner) => corner[i] ?? 0))), max: [0, 1, 2].map((i) => Math.max(...corners.map((corner) => corner[i] ?? 0))) } };
            }),
          };
        }
        if (step.command === 'body.print_face') return { body: step.params.body, face: `F${JSON.stringify(step.params.point)}` };
        if (step.command === 'component.list') return together ? { components: [{ id: 0, parent: null, bodies: [] }, ...names.map((body, i) => ({ id: i + 1, parent: 0, bodies: [body], occurrences: [{ id: 10 + i, name: `${body}:1` }] }))] } : { components: [] };
        if (step.command === 'joint.list') return { joints: together ? [{ name: 'Hinge', type: 'revolute', a: 10, b: 11, values: [{ value: 0 }] }] : [] };
        if (step.command === 'component.metadata') return { metadata: together ? { [`${TOGETHER_KEY}ab12cd34`]: { joint: 'Hinge' } } : {} };
        return {};
      });
      return reply({ results });
    },
  };
}

describe('snap hooks with their windows (standards)', () => {
  // A base with a cover over it: the cover's wall stands from y = 20 to y = 22, the hooks stand on the base's top at z = 4.
  const args = { kind: 'snap', fixed: 'Base', moving: 'Cover', from: [20, 20, 4], to: [20, 22, 4], more: [[32, 20, 4]] };

  it('cuts each window through the wall first and stands each hook a gap off it, the catch over the window\'s edge', () => {
    const spec = snapOf(args);
    if (typeof spec === 'string') throw new Error(spec);
    expect(spec).toMatchObject({ up: [0, 0, 1], toward: [0, 2, 0], wall: 2, name: 'Snap hook' });
    const steps = snapSteps(spec);
    expect(steps.map((step) => step.command)).toEqual(['sketch.create', 'sketch.line', 'solid.extrude', 'sketch.create', 'sketch.line', 'solid.extrude', 'plastic.snap_fit', 'plastic.snap_fit']);
    // The arm is 12.4 mm long, to bend within 1 % (snapHook: √(150 · 1.5 · 0.6 / 1) + 0.75 = 12.37, up to 12.4).
    // The window's lower edge lies 0.2 mm under the catch (12.4 − 1.5 above the face); x × y points into the wall.
    // The cut starts at the arm's face, 0.2 mm before the wall, and goes that much further.
    expect(steps[0]?.params.plane).toEqual({ origin: [20, 19.8, 14.7], x_dir: [-1, 0, 0], y_dir: [0, 0, 1] });
    expect(steps[1]?.params).toEqual({ points: [[-2.8, 0], [2.8, 0], [2.8, 2.2], [-2.8, 2.2]], closed: true });
    expect(steps[2]?.params).toMatchObject({ distance: '2.2 mm', operation: 'cut', targets: ['Cover'], name: 'Snap hook 1 □' });
    expect(steps[3]?.params.plane).toMatchObject({ origin: [32, 19.8, 14.7] });
    expect(steps[6]?.params).toEqual({ position: [20, 19.8, 4], direction: [0, 0, 1], hook: [0, 1, 0], length: '12.4 mm', thickness: '1.5 mm', width: '5 mm', catch_depth: '0.8 mm', catch_length: '1.5 mm', body: 'Base' });
    expect(steps[7]?.params).toMatchObject({ position: [32, 19.8, 4] });
    expect(SNAP).toEqual({ length: 12, thickness: 1.5, width: 5, catch: 0.8, catchLength: 1.5, gap: 0.2, side: 0.3, seat: 0.2, air: 0.5 });
  });

  it('refuses what cannot catch, and builds the hook with its own body\'s component active', () => {
    expect(snapOf({ ...args, to: [20, 20, 9] })).toContain('to must lie beside from');
    expect(snapOf({ ...args, wall: 1 })).toBe('wall must be 1.6–10 mm');
    expect(snapOf({ ...args, moving: 'Base' })).toBe('fixed and moving must be two bodies');
    const spec = snapOf(args);
    if (typeof spec === 'string') throw new Error(spec);
    expect(snapProblem(spec)).toBeNull();
    // A to that also runs up the hook only names the wall's side.
    expect(snapSteps({ ...spec, toward: [0, 1, 5] })[6]?.params).toMatchObject({ hook: [0, 1, 0] });
    const listing = { components: [{ id: 0, parent: null, bodies: [] }, { id: 3, parent: 0, bodies: ['Base'], occurrences: [{ name: 'Base:1' }] }, { id: 4, parent: 0, bodies: ['Cover'], occurrences: [{ name: 'Cover:1' }] }] };
    expect(activated(snapSteps({ ...spec, more: [] }), listing).map((step) => (step.command === 'component.activate' ? `activate ${String(step.params.component)}` : step.command))).toEqual(['activate 4', 'sketch.create', 'sketch.line', 'solid.extrude', 'activate 3', 'plastic.snap_fit', 'activate 0']);
    expect(decide('partbuddy_mechanism', { kind: 'snap' })).toEqual({ allow: true });
    expect(describeToolCall('partbuddy_mechanism', { kind: 'snap', name: 'Cover clips' })).toEqual([{ key: 'snapHooks', values: { name: 'Cover clips' } }]);
  });

  // The cover's wall from y = 20 to y = 20 + thick, standing from z = 4.5 to z = top, along x from 0 to long.
  const cover = ({ thick = 2, top = 24.5, long = 40, face = 20 } = {}): Record<string, Box[]> => ({ Base: [[[0, 0, 0], [40, 40, 4]]], Cover: [[[0, face, 4.5], [long, 20 + thick, top]]] });
  const built = async (world: Record<string, Box[]>, extra: Record<string, unknown> = {}, nozzle = 0.4, layer = 0.2) => {
    const sent: string[][] = [];
    const answer = await withMechanismTool(boxWorld(world, { sent }), () => nozzle, undefined, () => 45, () => layer).callTool(MECHANISM_TOOL, { ...args, ...extra }, undefined);
    return { text: answer.content[0]?.type === 'text' ? answer.content[0].text : '', isError: answer.isError === true, cut: sent.some((batch) => batch.includes('plastic.snap_fit')) };
  };

  it('refuses snap hooks on a lid that prints with its box on a hinge and points to closure', async () => {
    const sent: string[][] = [];
    const answer = await withMechanismTool(boxWorld(cover(), { sent, together: true }), () => 0.4).callTool(MECHANISM_TOOL, args, undefined);
    expect(answer.isError).toBe(true);
    expect(String(answer.content[0]?.text)).toContain('Not built: Cover and Base print as one piece');
    expect(String(answer.content[0]?.text)).toContain('for a lid on a hinge use kind closure');
    expect(sent.some((batch) => batch.includes('plastic.snap_fit'))).toBe(false);
  });

  it('says how far the catch holds and the arm bends: the catch less the room to the wall (audit T58, W23)', () => {
    expect(snapHold()).toBe(0.6);
    // The window goes from 0.2 mm under the catch to 0.5 mm over the hook's tip, 0.3 mm wider than the hook each side.
    expect(snapWindow()).toEqual({ from: 10.3, to: 12.5, half: 2.8 });
  });

  it('measures the wall at each hook before it cuts a window: thickness, face, height and width (audit N-mechanik-11, W23)', async () => {
    const good = await built(cover());
    expect(good.isError).toBe(false);
    expect(good.text).toContain("an arm 12.4 mm long, 1.5 mm thick and 5 mm wide, 0.2 mm off the wall, with a catch 0.8 mm deep that reaches 0.6 mm over the window's edge (on the 0.4 mm nozzle in PLA: an arm of two lines at the least, a catch of the narrowest line a slicer lays, and long enough to hold printed standing too), less by as much as from stands before the wall's face (at most 0.1 mm).");
    expect(good.text).toContain('(the arm bends 0.6 mm, about 1 % strain at the root)');
    // Two lines (0.9 mm) or four layers (0.8 mm), whichever is more, all round: how the part lies to print is not known (BC-11 review).
    expect(good.text).toContain('PartBuddy measured that wall at each hook first: 2 mm thick behind from and whole round the window, from 9.8 to 13.8 mm above the foot and 7.4 mm wide.');
    expect(good.text).toContain('That strain is within the 1 %, what an arm takes printed standing (70 % of the 1.5 % at which upright bars broke), under the 2 % printed PLA takes lying; for a cover taken off often keep under 0.6 % (60 % of that, Bayer).');
    // Review of BC-17 S5: the hooks' roots are sharp, where Bayer's formula assumes a radius.
    expect(good.text).toContain("The arms meet their foot in a sharp edge (SolidCraft's hook has no radius, and one beside the wall would run into it), where the formula assumes a round one: count about 2 % there (a sharp root about 2 times as strained, Bayer), more than those 1 %: print a test piece first.");
    expect(good.text).toContain('Each arm is sized to hold printed standing too, where it bends across its layers: upright test bars of PLA, ABS and PC broke at 1.5 to 2 % without yielding, bent or pulled (Ultimaker data sheets), so it is held to 1 % whichever way the part lies.');
    expect(good.cut).toBe(true);
    // A wall of 4 mm said to be 2: the window would have been a pocket (harness snap-wall-said-2-is-4).
    const thick = await built(cover({ thick: 4 }));
    expect(thick).toMatchObject({ isError: true, cut: false });
    expect(thick.text).toBe("Not built: Cover's wall at hook 1 (from [20,20,4]) is thicker than 2 mm behind from, or something stands right behind it: 1 mm of plastic lie within 1 mm past it, so the window would leave a skin instead of going through. Give wall as the wall's thickness there");
    // Just over what was said is a skin too; just under still opens.
    expect((await built(cover({ thick: 2.01 }))).text).toContain('is thicker than 2 mm behind from');
    expect((await built(cover({ thick: 1.99 }))).isError).toBe(false);
    const thin = await built(cover({ thick: 1.6 }));
    expect(thin.text).toContain("Cover's wall at hook 1 (from [20,20,4]) is not 2 mm thick behind from: through the middle of the window, from 0.1 mm behind from, only 1.5 of 1.8 mm are plastic.");
    // A wall 10.4 mm high ends 0.2 mm into the window (as in harness snap-low-wall); the bar over it needs 13.8 mm above the foot.
    const low = await built(cover({ top: 14.9 }));
    expect(low).toMatchObject({ isError: true, cut: false });
    expect(low.text).toContain("Cover's wall at hook 1 (from [20,20,4]) does not stand whole round the window, which goes from 10.7 to 12.9 mm above the foot: it needs 0.9 mm of wall under and over it (from 9.8 to 13.8 mm above the foot) and 0.9 mm beside it (7.4 mm wide in all), its face at most 0.1 mm behind from; over the window only 0 of 7.4 mm are plastic.");
    // As high as the bar needs passes; ending short of the rod, which lies half its width inside the bar's edge, does not.
    expect((await built(cover({ top: 4 + 13.8 }))).isError).toBe(false);
    expect((await built(cover({ top: 4 + 13.79 }))).text).toContain('over the window only');
    // The face standing in the arm's way, and the second hook at the end of a wall too short for its window's posts.
    expect((await built(cover({ face: 19.8 }))).text).toContain('Cover stands in front of from at hook 1 (from [20,20,4]): in the 0.2 mm the arm keeps off the wall, up to 12.4 mm above the foot,');
    expect((await built(cover({ long: 35 }))).text).toContain("Cover's wall at hook 2 (from [32,20,4]) does not stand whole round the window");
    expect((await built(cover({ long: 35.8 }))).isError).toBe(false);
    // Two windows keep two lines of wall between them: 5.6 + 0.9 mm from middle to middle.
    expect((await built(cover(), { more: [[26.49, 20, 4]] })).text).toBe('Not built: hooks 1 and 2 stand 6.49 mm apart along the wall: their windows are 5.6 mm wide and keep 0.9 mm of wall between them, so the middles must be at least 6.5 mm apart');
    expect((await built(cover(), { more: [[26.5, 20, 4]] })).isError).toBe(false);
    // A wall that comes further towards the hook than the cut starts, at the window's side (a round wall of small radius).
    const wedge = cover();
    wedge.Cover?.push([[22.5, 19.6, 14], [23, 20, 16]]);
    // The plastic share is the fake's sample of the rod (0.29–0.3 mm).
    expect((await built(wedge)).text).toMatch(/Cover's wall at hook 1 \(from \[20,20,4\]\) curves towards the hook by more than the 0\.2 mm the arm keeps off it, across the window's 5\.6 mm \(0\.(29|3) mm of a line there are plastic\)/);
  });

  it('lays the cover on its parting face where that face is whole, and sets no print face under the arms (BC-28, W48)', async () => {
    const faces: [string, string][] = [];
    const keep = (body: string, face: string) => faces.push([body, face]);
    // The cover's wall standing on the base's top, where the hooks' feet are (z = 4).
    const onBase: Box = [[0, 20, 4], [40, 22, 24.5]];
    const wall = String((await withMechanismTool(boxWorld({ ...cover(), Cover: [onBase] }), () => 0.4, keep).callTool(MECHANISM_TOOL, args)).content[0]?.text);
    expect(wall).toContain('Cover prints on its parting face, the face where it meets Base, which is set as its print face, in place of any it had. PartBuddy does not set a print face for Base: its arms stand out of its parting face, so it cannot lie on that face, and laid on the face opposite they would stand upright. Each arm is sized to hold printed standing too');
    expect(faces).toEqual([['Cover', 'F[20,21,4]']]);
    // Review of BC-28, S2: a wall 0.5 mm over the feet's face is not laid on, whatever its bottom measures.
    expect(String((await withMechanismTool(boxWorld(cover()), () => 0.4, keep).callTool(MECHANISM_TOOL, args)).content[0]?.text)).toContain('Cover was not laid on its parting face, the face where it meets Base (Cover reaches 0.5 mm past the face where the two meet on that side: a spigot, a peg or a step stands out of it)');
    expect(faces).toHaveLength(1);
    // A hollow cover (walls and a top) stands on its rim: the middle of that side is open, as SolidCraft answers (measured 2026-11-14).
    const hollow = boxWorld({ ...cover(), Cover: [onBase, [[0, -2, 4], [40, 0, 24.5]], [[0, -2, 24.5], [40, 22, 26.5]]] });
    const inner = hollow.callTool.bind(hollow);
    hollow.callTool = async (name, call, id) => {
      const result = await inner(name, call, id);
      const empty = (call.commands as { params: Record<string, unknown> }[] | undefined)?.[0]?.params.items && (JSON.parse(String(result.content[0]?.text)) as { results: { items?: unknown[] }[] }).results[0]?.items?.length === 0;
      return empty ? { content: [{ type: 'text', text: JSON.stringify({ results: [], failed: { command: 'inspect.measure', error: "invalid parameters for `inspect.measure`: no face of 'Cover' at the picked point" } }) }], isError: true } : result;
    };
    const rim = String((await withMechanismTool(hollow, () => 0.4, keep).callTool(MECHANISM_TOOL, args)).content[0]?.text);
    expect(rim).toContain('Cover was not laid on its parting face, the face where it meets Base (nothing flat of Cover lies at the middle of that side, [20,10,4]): set its print face there if it stands flat on it, else on a face from which nothing of it hangs.');
    expect(faces).toHaveLength(1);
  });

  it('takes the bars and posts round the window from the nozzle and the layer of the profile', async () => {
    // Nozzle 0.6 with 0.3 mm layers: two lines (1.35 mm) are more than four layers (1.2 mm), all round.
    expect((await built(cover(), {}, 0.6, 0.3)).text).toContain('whole round the window, from 9.35 to 14.25 mm above the foot and 8.3 mm wide.');
    // Four layers of 0.3 mm on a 0.25 mm nozzle: 1.2 mm, more than two lines (0.56).
    expect(snapNeeds(snapOf(args, 0.25) as SnapSpec, { nozzle: 0.25, layer: 0.3 })).toEqual({ low: 9.5, high: 14.1, wide: 8, bar: 1.2, post: 1.2 });
    // A hook lying (standing out of a side face): the same all round.
    const spec = snapOf({ ...args, from: [4, 20, 10], to: [4, 22, 10], up: [1, 0, 0], more: [] }) as SnapSpec;
    const rods: { name: string; base: number[]; axis: number[]; height: number }[] = [];
    const upstream = boxWorld({ Base: [[[0, 0, 0], [4, 40, 40]]], Cover: [[[4.5, 20, 0], [40, 22, 40]]] });
    const probed: UpstreamTools = { ...upstream, callTool: (name, call, id) => {
      for (const step of (call.commands ?? []) as { command: string; params: { body_name: string; base: number[]; axis: number[]; height: number } }[]) if (step.command === 'solid.cylinder') rods.push({ name: step.params.body_name, base: step.params.base, axis: step.params.axis, height: step.params.height });
      return upstream.callTool(name, call, id);
    } };
    expect(await snapTrial(probed, spec, { nozzle: 0.4, layer: 0.2 }, undefined)).toBeNull();
    // The bar under the window: from 4 + 10.7 − 0.9 + 0.1 = 13.9 (written out, as the sum rounds to 13.899…).
    expect(rods.find((rod) => rod.name.endsWith('under'))).toMatchObject({ base: [13.9, 20.2, 10 - 2.8 - 0.9], axis: [0, 0, 1], height: 7.4 });
  });

  it('builds nothing when the wall could not be measured', async () => {
    const answer = await withMechanismTool(boxWorld(cover(), { silent: true }), () => 0.4).callTool(MECHANISM_TOOL, args, undefined);
    expect(answer.isError).toBe(true);
    expect(answer.content[0]).toMatchObject({ text: expect.stringContaining('Not built: PartBuddy could not measure the wall of Cover at the hooks: the trial gave no answer. So it could not check that each window goes through a wall that holds the catch, and nothing was built') as string });
  });
});

describe('a plugged connection (standards)', () => {
  // Two halves of a block meet at x = 30; the pegs grow out of the left half into the right one.
  const args = { kind: 'plug', fixed: 'Left', moving: 'Right', from: [30, 10, 10], to: [35, 10, 10], more: [[30, 20, 10]] };
  const upstream = (calls: string[][]): UpstreamTools => ({
    instructions: () => undefined,
    listTools: () => Promise.resolve([]),
    callTool: (name, input) => {
      if (name === 'inspect_design') return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ bodies: [{ name: 'Left' }, { name: 'Right' }] }) }] });
      const commands = input.commands as { command: string }[];
      calls.push(commands.map((step) => step.command));
      return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results: commands.map((step) => (step.command === 'inspect.interference' ? { count: 0 } : step.command === 'component.list' ? { components: [] } : step.command === 'inspect.measure' ? { bodies: [{ bbox: { min: [0, 0, 4.2], max: [40, 30, 16] } }] } : {})) }) }] });
    },
  });

  it('cuts each pocket with its chamfered mouth, then grows the peg out of its body with a chamfered tip', () => {
    const spec = pegOf(args);
    if (typeof spec === 'string') throw new Error(spec);
    // PLA's push fit per side (audit W16: 0.2 mm for every material before); PETG's 0.2, on a 0.8 mm nozzle PLA's doubles.
    expect(spec).toMatchObject({ diameter: 5, gap: 0.15, name: 'Peg' });
    expect(pegOf(args, { nozzle: 0.4, layer: 0.2, material: PETG })).toMatchObject({ gap: 0.2, material: PETG });
    expect(pegOf(args, { nozzle: 0.8, layer: 0.2 })).toMatchObject({ gap: 0.3 });
    const steps = pegSteps(spec);
    expect(steps.map((step) => [step.command, step.params.operation, (step.params.targets as string[])[0], step.params.name])).toEqual([
      ['solid.cylinder', 'cut', 'Right', 'Peg 1 ○'],
      ['solid.cone', 'cut', 'Right', 'Peg 1 ◣'],
      ['solid.cylinder', 'join', 'Left', 'Peg 1'],
      ['solid.cone', 'join', 'Left', 'Peg 1 ◢'],
      ['solid.cylinder', 'cut', 'Right', 'Peg 2 ○'],
      ['solid.cone', 'cut', 'Right', 'Peg 2 ◣'],
      ['solid.cylinder', 'join', 'Left', 'Peg 2'],
      ['solid.cone', 'join', 'Left', 'Peg 2 ◢'],
    ]);
    // The pocket: 0.15 mm of room per side as printed, drawn 0.15 mm wider (PLA), 1 mm deeper than the peg is long (7.5 mm); its mouth opens by 0.5 mm.
    expect(steps[0]?.params).toMatchObject({ diameter: '5.45 mm', height: '8.5 mm', base: [30, 10, 10], axis: [1, 0, 0] });
    expect(steps[1]?.params).toMatchObject({ diameter: '6.45 mm', top_diameter: '5.45 mm', height: '0.5 mm', base: [30, 10, 10] });
    expect(pegSteps({ ...spec, material: PP })[0]?.params).toMatchObject({ diameter: '5.6 mm' });
    // The peg is rooted 0.5 mm in its body and ends in a tip chamfered by 0.5 mm.
    expect(steps[2]?.params).toMatchObject({ diameter: '5 mm', height: '7.5 mm', base: [29.5, 10, 10] });
    expect(steps[3]?.params).toMatchObject({ diameter: '5 mm', top_diameter: '4 mm', height: '0.5 mm', base: [37, 10, 10] });
    expect(steps[6]?.params).toMatchObject({ base: [29.5, 20, 10] });
    expect(pegLength(8)).toBe(12);
    expect(PEG).toEqual({ ratio: 1.5, deeper: 1, chamfer: 0.5, root: 0.5, least: 5, wall: 2 });
    // Under the pocket what the print check takes for a floor or a wall (measured 2026-11-13: 0.6 mm was a thin floor).
    expect([0.25, 0.4, 0.6, 0.8].map((nozzle) => pegFloor(nozzle))).toEqual([0.8, 0.9, 1.35, 1.8]);
    // With the profile's layer (the pegs' shortcut of 0.2 mm layers is gone): four 0.3 mm layers are 1.2 mm.
    expect([pegFloor(0.4, 0.3), pegFloor(0.4, 0.12)]).toEqual([1.2, 0.9]);
    // T59: from and to the same point has no way to point.
    expect(pegProblem({ ...spec, to: spec.from })).toBe('from and to must be two points: to lies further into the moving body');
    // W24: the plastic each pocket needs, 2 mm round it and 0.9 mm under it, from 0.5 mm under the face on.
    expect(pegStock(spec)).toEqual([
      { at: [30, 10, 10], base: [30.5, 10, 10], axis: [1, 0, 0], diameter: 9.45, depth: 8.9, from: 0.5, hole: 0 },
      { at: [30, 20, 10], base: [30.5, 20, 10], axis: [1, 0, 0], diameter: 9.45, depth: 8.9, from: 0.5, hole: 0 },
    ]);
  });

  it('lays the halves on their parting face, the pegs standing upright, and sets both print faces (BC-28, N-mechanik-19)', async () => {
    const faces: [string, string][] = [];
    const halves = { Left: [[[0, 0, 0], [30, 30, 20]]] as Box[], Right: [[[30, 0, 0], [60, 30, 20]]] as Box[] };
    const text = String((await withMechanismTool(boxWorld(halves), () => 0.4, (body, face) => faces.push([body, face])).callTool(MECHANISM_TOOL, { ...args, from: [30, 8, 10], to: [35, 8, 10], more: [[30, 22, 10]] })).content[0]?.text);
    expect(text).toContain('Right prints on its parting face, the face where it meets Left, which is set as its print face, in place of any it had; Left prints on the face opposite its parting face, which is set as its print face, in place of any it had, so that the pegs stand upright and come out round.');
    expect(faces).toEqual([['Right', 'F[30,15,10]'], ['Left', 'F[0,15,10]']]);
    expect(text).not.toContain('flat ceiling');
    // Review of BC-28, S3: four pockets in the parting face, measured as SolidCraft does (the mouths, 6.45 mm, cut out), on a
    // face 30 × 15.2 of the body's 30 × 20: set only with all four mouths added back, at the mouth's width.
    const mouth = Math.PI * 3.225 ** 2;
    const four = boxWorld(halves);
    const measure = four.callTool.bind(four);
    four.callTool = async (name, call, id) => ((call.commands as { params: { items?: { body: string }[] } }[] | undefined)?.[0]?.params.items?.[0]?.body === 'Right' ? { content: [{ type: 'text', text: JSON.stringify({ results: [{ items: [{ area_mm2: 30 * 15.2 - 4 * mouth, outer_perimeter_mm: 90.4 }] }] }) }] } : measure(name, call, id));
    const pegs4 = { ...args, from: [30, 8, 6], to: [35, 8, 6], more: [[30, 22, 6], [30, 8, 14], [30, 22, 14]] };
    const kept: string[] = [];
    expect(String((await withMechanismTool(four, () => 0.4, (body) => kept.push(body)).callTool(MECHANISM_TOOL, pegs4)).content[0]?.text)).toContain('Right prints on its parting face, the face where it meets Left, which is set as its print face');
    expect(kept).toEqual(['Right', 'Left']);
    // A pocket's mouth that lies off the parting face is not counted: one moved 1 mm in leaves three mouths, too few.
    kept.length = 0;
    expect(String((await withMechanismTool(four, () => 0.4, (body) => kept.push(body)).callTool(MECHANISM_TOOL, { ...pegs4, more: [[30, 22, 6], [30, 8, 14], [31, 22, 14]] })).content[0]?.text)).toContain('Right prints on its parting face, the face where it meets Left, which PartBuddy did not set as its print face (the face at the middle of that side is about');
    expect(kept).toEqual(['Left']);
    // A pocket wider than a bridge (10 mm, as the print check counts) is said.
    expect(String((await withMechanismTool(boxWorld(halves), () => 0.4).callTool(MECHANISM_TOOL, { ...args, from: [30, 8, 10], to: [35, 8, 10], more: [[30, 22, 10]], diameter: 10 })).content[0]?.text)).toContain("Each pocket's end is then a flat ceiling 10.452 mm across, more than the 10 mm the print check counts as a bridge: it may sag into the 1 mm the pocket is deeper than the peg.");
    // Not along an axis: said and asked for.
    const askew = String((await withMechanismTool(upstream([]), () => 0.4).callTool(MECHANISM_TOOL, { ...args, to: [35, 15, 10] })).content[0]?.text);
    expect(askew).toContain('Right prints on its parting face, the face where it meets Left, which PartBuddy did not set as its print face (that face does not lie square to an axis): set its print face there if it stands flat on it, else on a face from which nothing of it hangs;');
    // As measured in SolidCraft on the split block (2026-11-14): the parting face with two pockets' mouths (6.45 mm) cut out.
    const parting = (area: number): Run => (steps) => Promise.resolve(steps.map((step) => (step.command === 'body.print_face' ? { face: 'F2:-x' } : (step.params.items ? { items: [{ area_mm2: area, inner_perimeter_mm: 40.53, outer_perimeter_mm: 100, perimeter_mm: 140.53 }] } : { bodies: [{ bbox: { min: [30, 0, 0], max: [60, 30, 20] } }] }))));
    const at: [number, number, number] = [30, 8, 10];
    expect(await layOn(parting(534.65), 'Right', [-1, 0, 0], () => undefined, { at, open: 2 * mouth })).toBeNull();
    // Four pockets read as a face about 37 × 13 without their mouths added back.
    expect(await layOn(parting(600 - 4 * mouth), 'Right', [-1, 0, 0], () => undefined, { at })).toContain('about 37 × 13 mm');
    expect(await layOn(parting(600 - 4 * mouth), 'Right', [-1, 0, 0], () => undefined, { at, open: 4 * mouth })).toBeNull();
    // Review of BC-28, S2: the box's side lies off the parting plane (a second call's moving body over the first call's peg
    // tips, a lid's centring spigot 3 mm under its flange): refused, not laid on.
    expect(await layOn(parting(600), 'Right', [-1, 0, 0], () => undefined, { at: [37.5, 8, 10] })).toBe('Right reaches 7.5 mm past the face where the two meet on that side: a spigot, a peg or a step stands out of it');
    const spigot = boxWorld({ Lid: [[[0, 0, 3], [80, 60, 10]], [[7, 7, 0], [73, 53, 3]]] });
    const run: Run = (commands) => spigot.callTool('batch', { commands }).then((result) => (JSON.parse(String(result.content[0]?.text)) as { results: unknown[] }).results);
    expect(await layOn(run, 'Lid', [0, 0, -1], () => undefined)).toBeNull();
    expect(await layOn(run, 'Lid', [0, 0, -1], () => undefined, { at: [5, 5, 3] })).toContain('Lid reaches 3 mm past the face where the two meet');
    // Within PARTING_SLACK (0.05 mm) it passes.
    expect(await layOn(parting(600), 'Right', [-1, 0, 0], () => undefined, { at: [30.04, 8, 10] })).toBeNull();
    expect(await layOn(parting(600), 'Right', [-1, 0, 0], () => undefined, { at: [30.06, 8, 10] })).toContain('reaches 0.06 mm past');
    // A point in a pocket: SolidCraft finds no face there (measured), said as such.
    const hollow: Run = (steps) => (steps[0]?.params.items ? Promise.reject(new Error("SolidCraft refused inspect.measure: invalid parameters for `inspect.measure`: no face of 'Right' at the picked point")) : parting(600)(steps));
    expect(await layOn(hollow, 'Right', [-1, 0, 0], () => undefined)).toBe('nothing flat of Right lies at the middle of that side, [30,15,10]');
  });

  it('refuses what cannot be plugged and warns of a single or a thin peg', async () => {
    expect(pegOf({ ...args, diameter: 2 })).toBe('diameter must be 3–20 mm');
    expect(pegOf({ ...args, gap: 0.8 })).toBe('gap must be 0.05–0.5 mm');
    expect(pegOf({ ...args, moving: 'Left' })).toBe('fixed and moving must be two bodies');
    const tools = withMechanismTool(upstream([]), () => 0.4);
    const two = String((await tools.callTool('partbuddy_mechanism', args)).content[0]?.text);
    expect(two).toContain(`Built 2 pegs "Peg" on Left with their pockets in Right: 5 mm thick and 7.5 mm long, 0.15 mm clear per side as printed (the pocket drawn 5.45 mm wide, the material's hole allowance wider), the pocket 1 mm deeper for air and glue, tip and mouth chamfered. It makes no joint.`);
    expect(two).not.toContain('lets the parts turn');
    const one = String((await tools.callTool('partbuddy_mechanism', { ...args, more: undefined, diameter: 4, gap: 0.1 })).content[0]?.text);
    expect(one).toContain('One round peg lets the parts turn about it');
    expect(one).toContain('A peg under 5 mm printed standing is weak.');
    // A gap the model gave is not the profile's: nothing said of the fit's source.
    expect(one).not.toContain("The fit is the profile's");
    // A measured push fit over what a peg takes is held at 0.5 and said, in the answer and the log (BC-16 review S2).
    const lines: string[] = [];
    const wide = { holeShrink: 0.15, clearance: { clamp: 0.3, push: 0.6, slide: 0.7, turn: 0.8 }, measuredNozzle: 0.4, fitsAfterPrint: true as const };
    const held = String((await withMechanismTool(upstream([]), () => 0.4, undefined, undefined, undefined, () => wide, (line) => lines.push(line)).callTool('partbuddy_mechanism', args)).content[0]?.text);
    expect(held).toContain("0.5 mm clear per side as printed");
    expect(held).toContain(" The profile's push fit makes it 0.6 mm, outside what a peg takes (0.05 to 0.5 mm a side); 0.5 mm used.");
    expect(lines).toEqual(["partbuddy_mechanism plug: The profile's push fit makes it 0.6 mm, outside what a peg takes (0.05 to 0.5 mm a side); 0.5 mm used."]);
    expect(await tools.callTool('partbuddy_mechanism', { ...args, shape: 'star' })).toMatchObject({ isError: true, content: [{ text: 'Not built: shape must be peg, dovetail or tabs' }] });
    expect(describeToolCall('partbuddy_mechanism', { kind: 'plug' })).toEqual([{ key: 'plug', values: { name: 'Peg' } }]);
    expect(describeToolCall('partbuddy_mechanism', { kind: 'plug', shape: 'dovetail' })).toEqual([{ key: 'plug', values: { name: 'Dovetail' } }]);
  });

  it('measures the plastic round and under each pocket before it cuts (audit W24, N-mechanik-12)', async () => {
    // Left from z 0 to 10, Right on it from z 10 to `top`: the peg points up from [20, 20, 10].
    const plate = (top: number) => {
      const sent: string[] = [];
      const box: Record<string, [number, number]> = { Left: [0, 10], Right: [10, top] };
      let probe = { r: 0, low: 0, high: 0 };
      const upstream: UpstreamTools = {
        instructions: () => undefined,
        listTools: () => Promise.resolve([]),
        callTool: (name, input) => {
          if (name === 'inspect_design') return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ bodies: [{ name: 'Left' }, { name: 'Right' }] }) }] });
          const commands = input.commands as { command: string; params: Record<string, unknown> }[];
          sent.push(commands.map((step) => step.command).join(' '));
          const results = commands.map((step) => {
            if (step.command === 'solid.cylinder' && step.params.operation === 'new') {
              const z = (step.params.base as number[])[2] ?? 0;
              probe = { r: parseFloat(String(step.params.diameter)) / 2, low: z, high: z + parseFloat(String(step.params.height)) };
            }
            if (step.command === 'inspect.interference' && (step.params.bodies as string[]).length === 2 && String((step.params.bodies as string[])[1]).startsWith('PartBuddy probe')) {
              const [z0, z1] = box[(step.params.bodies as string[])[0] ?? ''] ?? [0, 0];
              return { interferences: [{ volume_mm3: Math.PI * probe.r ** 2 * Math.max(0, Math.min(z1, probe.high) - Math.max(z0, probe.low)) }] };
            }
            return step.command === 'inspect.interference' ? { count: 0 } : step.command === 'component.list' ? { components: [] } : step.command === 'document.inspect' ? { undo: 1, timeline: [], sketches: [] } : {};
          });
          const trial = input.rollback === true;
          return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify(trial ? { results: results.slice(0, -1), failed: { command: 'sketch.inspect' } } : { results }) }], ...(trial ? { isError: true } : {}) });
        },
      };
      return { tools: withMechanismTool(upstream, () => 0.4), sent };
    };
    const peg = { kind: 'plug', fixed: 'Left', moving: 'Right', from: [20, 20, 10], to: [20, 20, 20] };
    // N-mechanik-12: a top of 6 mm took a pocket of 8.5 mm through it; the pocket and its floor need 9.4 mm.
    const thin = plate(16);
    const refused = await thin.tools.callTool('partbuddy_mechanism', peg);
    expect(refused.isError).toBe(true);
    expect(String(refused.content[0]?.text)).toBe('Not built: at [20, 20, 10] Right has 6 mm of plastic where 9.4 mm are needed (the mean over a width of 9.45 mm; the far side, an edge or another cut takes the rest); each pocket needs 2 mm of plastic round it and 0.9 mm under it, 9.4 mm from the face in all. Make Right thicker there, move the peg away from its edges, or use a smaller diameter (a peg is 1.5 diameters long).');
    expect(thin.sent.some((batch) => batch.includes('solid.cone'))).toBe(false);
    expect(String((await plate(19.39).tools.callTool('partbuddy_mechanism', peg)).content[0]?.text)).toContain('Not built: at [20, 20, 10] Right has 9.39 mm of plastic where 9.4 mm are needed');
    const thick = plate(19.4);
    const built = String((await thick.tools.callTool('partbuddy_mechanism', peg)).content[0]?.text);
    expect(built).toContain('PartBuddy measured Right: each pocket has at least 2 mm of plastic round it and at least 0.9 mm under it.');
    expect(built).not.toContain('round each pocket\'s axis');
    expect(thick.sent.some((batch) => batch.includes('solid.cone'))).toBe(true);
  });

  it('plugs a wall into a floor with tabs in slots, the push fit each side (SolidCraft 0.53 solid.tab_slot)', async () => {
    const calls: string[][] = [];
    const world = (): Record<string, Box[]> => ({ Floor: [[[0, 0, 0], [80, 40, 4]]], Wall: [[[10, 18, 4], [70, 22, 34]]] });
    const built = String((await withMechanismTool(boxWorld(world(), { sent: calls }), () => 0.4).callTool('partbuddy_mechanism', { kind: 'plug', shape: 'tabs', fixed: 'Floor', moving: 'Wall' })).content[0]?.text);
    expect(built).toContain('Built "Tabs": tabs on the edge of Wall where it meets Floor, in slots cut through Floor, 0.15 mm clear each side as printed');
    expect(calls.flat()).toContain('solid.tab_slot');
    expect(calls.flat()).not.toContain('joint.as_built');
    expect(String((await withMechanismTool(boxWorld(world()), () => 0.4).callTool('partbuddy_mechanism', { kind: 'plug', shape: 'tabs', fixed: 'Floor', moving: 'Wall', gap: 0.6 })).content[0]?.text)).toBe('Not built: gap must be 0.05–0.5 mm');
    // A plate given twice is no joint.
    expect(String((await withMechanismTool(boxWorld(world()), () => 0.4).callTool('partbuddy_mechanism', { kind: 'plug', shape: 'tabs', fixed: 'Wall', moving: 'Wall' })).content[0]?.text)).toContain('fixed and moving must be the two plates');
    expect(describeToolCall('partbuddy_mechanism', { kind: 'plug', shape: 'tabs' })).toEqual([{ key: 'plug', values: { name: 'Tabs' } }]);
    expect(unusedSaid({ kind: 'plug', shape: 'tabs', to: [0, 0, 0] })).toBe(' tabs takes no to: it was not used.');
  });

  it('builds a dovetail as the guide\'s rail and groove with a close fit, and makes no joint', async () => {
    const calls: string[][] = [];
    // A plate 4 mm high and the block over it, 0.2 mm up: the rail stands on the plate's top face.
    const plate = (): Record<string, Box[]> => ({ Left: [[[0, 0, 0], [40, 30, 4]]], Right: [[[0, 0, 4.2], [40, 30, 16]]] });
    const upstream = (sent: string[][]) => boxWorld(plate(), { sent });
    const built = await withMechanismTool(upstream(calls), () => 0.4).callTool('partbuddy_mechanism', { kind: 'plug', shape: 'dovetail', fixed: 'Left', moving: 'Right', from: [0, 15, 4], to: [40, 15, 4] });
    expect(String(built.content[0]?.text)).toContain('Built the dovetail "Dovetail" between Left (carries the rail) and Right (has the groove): 6 mm wide at its foot and 3 mm high with 45° flanks, 0.15 mm clear, 0.2 mm over the rail\'s head (whole layers of 0.2 mm). It makes no joint');
    expect(calls.flat()).not.toContain('joint.as_built');
    expect(calls.flat().filter((command) => command === 'solid.extrude')).toHaveLength(2);
    // W25: pressed together with 0.1 mm, as the description offers; a guide that slides keeps 0.2 at the least.
    const pressed = await withMechanismTool(upstream([]), () => 0.4).callTool('partbuddy_mechanism', { kind: 'plug', shape: 'dovetail', fixed: 'Left', moving: 'Right', from: [0, 15, 4], to: [40, 15, 4], gap: 0.1 });
    // Audit W14: over the rail's head the gap is a gap in Z, and goes to whole layers: 0.1 mm there were half a layer.
    expect(String(pressed.content[0]?.text)).toContain("0.1 mm clear, 0.2 mm over the rail's head (whole layers of 0.2 mm)");
    expect(String((await withMechanismTool(upstream([]), () => 0.4).callTool('partbuddy_mechanism', { kind: 'plug', shape: 'dovetail', fixed: 'Left', moving: 'Right', from: [0, 15, 4], to: [40, 15, 4], gap: 0.09 })).content[0]?.text)).toBe('Not built: gap must be 0.1–1 mm');
    expect(slideOf({ fixed: 'Left', moving: 'Right', from: [0, 15, 4], to: [40, 15, 4], gap: 0.1 }, 0.4)).toBe('gap must be 0.2–1 mm');
    // W10, MV-03: the 0.2 mm floor grows with a nozzle over 0.4, as the lines spread: 0.2 on an 0.8 mm nozzle fuses.
    expect(slideOf({ fixed: 'Left', moving: 'Right', from: [0, 15, 4], to: [40, 15, 4], gap: 0.3 }, 0.8)).toBe('gap must be 0.4–1 mm');
    expect(slideOf({ fixed: 'Left', moving: 'Right', from: [0, 15, 4], to: [40, 15, 4], gap: 0.3 }, 0.6)).toMatchObject({ gap: 0.3 });
  });
});

describe('a snap latch outside a box (standards)', () => {
  // A box 20 mm high with its lid on it; their front walls lie in the plane y = 0, which faces −Y.
  const args = { kind: 'latch', fixed: 'Box', moving: 'Lid', from: [20, 0, 20], to: [20, -5, 20] };

  it('grows the bead out of the box and the arm with its hook out of the lid, 45° faces a seat apart', () => {
    const spec = latchOf(args);
    if (typeof spec === 'string') throw new Error(spec);
    expect(spec).toMatchObject({ up: [0, 0, 1], out: [0, -5, 0], width: 10, name: 'Latch' });
    const steps = latchSteps(spec);
    expect(steps.map((step) => [step.command, step.params.name ?? '', (step.params.targets as string[] | undefined)?.[0] ?? ''])).toEqual([
      ['sketch.create', 'Latch ◁', ''],
      ['sketch.line', '', ''],
      ['solid.extrude', 'Latch ◁', 'Box'],
      ['sketch.create', 'Latch', ''],
      ['sketch.line', '', ''],
      ['sketch.arc.center_point', '', ''],
      ['sketch.line', '', ''],
      ['solid.extrude', 'Latch', 'Lid'],
    ]);
    // Sketch x runs out of the wall and y up; the profiles run along the wall from one edge of the latch to the other.
    expect(steps[0]?.params.plane).toEqual({ origin: [26, 0, 20], x_dir: [0, -1, 0], y_dir: [0, 0, 1] });
    expect(steps[2]?.params).toMatchObject({ distance: '12 mm', operation: 'join' });
    // The lever is 14.7 mm, not the standard's 12, to bend within 1 % (latchArm: 0.8 + √(150 · 1.6 · 0.8 / 1) = 14.66, up to 14.7).
    // The bead: a ridge 1.2 mm high with 45° faces, its crest 12.9 mm under the joint, rooted 0.5 mm in the wall.
    expect(steps[1]?.params.points).toEqual([[-0.5, -11.7], [0, -11.7], [1.2, -12.9], [0, -14.1], [-0.5, -14.1]]);
    expect(steps[3]?.params.plane).toMatchObject({ origin: [25, 0, 20] });
    expect(steps[7]?.params).toMatchObject({ distance: '10 mm', operation: 'join' });
    // The arm: a 45° slope out of the lid's wall, 1.6 mm thick and 1.5 mm off the wall, the hook's crest 0.4 mm off it
    // and 0.8 mm under the bead's, so its upper face lies on the bead's lower one without play, then 2 mm of tab.
    expect(steps[4]?.params).toEqual({ points: [[-0.5, 8.1], [0, 8.1], [3.1, 5], [3.1, -16.8], [1.5, -16.8], [1.5, -14.8], [0.4, -13.7], [1.5, -12.6], [1.5, 0.2]] });
    // Audit MV-11: the arm's inner face meets the root's underside in a radius of half its thickness, not a sharp corner;
    // the three curves end where the next one starts, so they close (the radius ends 0.2 mm above the joint).
    expect(steps[5]?.params).toEqual({ center: [0.7, 0.2], start: [1.5, 0.2], end: [0.7, 1] });
    expect(steps[6]?.params).toEqual({ points: [[0.7, 1], [-0.5, 1], [-0.5, 8.1]] });
    expect(LATCH.root).toBe(LATCH.thick / 2);
    expect(LATCH.foot - LATCH.root).toBeGreaterThan(0);
    expect(latchReach()).toEqual({ above: 8.1, below: 14.1 });
    // The strain at the root as the hook passes the bead: 1.5 · thickness · overlap / lever², the lever from where the
    // radius starts (1.33 % from the root's flat underside).
    expect(latchStrain()).toBeCloseTo((150 * 1.6 * 0.8) / 11.2 ** 2, 9);
    expect(Math.round(latchStrain() * 10) / 10).toBe(1.5);
  });

  it('refuses what is no wall, and is allowed and named in the work log', () => {
    expect(latchOf({ ...args, to: [20, 0, 25] })).toContain('to must lie straight out of the wall');
    expect(latchOf({ ...args, width: 3 })).toBe('width must be 5–40 mm');
    expect(latchOf({ ...args, moving: 'Box' })).toBe('fixed and moving must be two bodies');
    // On a side wall, and with a point that also lies higher: only the way out of the wall counts.
    const side = latchOf({ ...args, from: [40, 15, 20], to: [45, 15, 23] });
    if (typeof side === 'string') throw new Error(side);
    expect(latchSteps(side)[0]?.params.plane).toEqual({ origin: [40, 21, 20], x_dir: [1, 0, 0], y_dir: [0, 0, 1] });
    expect(decide('partbuddy_mechanism', { kind: 'latch' })).toEqual({ allow: true });
    expect(describeToolCall('partbuddy_mechanism', { kind: 'latch', name: 'Front latch' })).toEqual([{ key: 'latch', values: { name: 'Front latch' } }]);
  });

  // A box 40 × 30 and its lid on it, the joint at z = joint; their front walls lie in y = 0.
  const closed = ({ joint = 20, lid = 10, lidFront = 0, lidLong = 40 } = {}): Record<string, Box[]> => ({ Box: [[[0, 0, 0], [40, 30, joint]]], Lid: [[[0, lidFront, joint], [lidLong, 30, joint + lid]]] });
  const latched = async (world: Record<string, Box[]>, extra: Record<string, unknown> = {}, together = false) => {
    const sent: string[][] = [];
    const answer = await withMechanismTool(boxWorld(world, { sent, together }), () => 0.4).callTool(MECHANISM_TOOL, { ...args, ...extra }, undefined);
    // The fake samples each probe rod's cross-section, so a depth it finds may read a hundredth over the box's (5.01 for 5).
    const text = answer.content[0]?.type === 'text' ? String(answer.content[0].text).replace(/least found is (\d+)\.0\d /g, 'least found is $1 ') : '';
    return { text, isError: answer.isError === true, built: sent.some((batch) => batch.includes('sketch.arc.center_point')) };
  };

  it('measures both walls before it builds, and says what it measured and the root\'s radius (audit N-mechanik-10, R50, MV-11)', async () => {
    const good = await latched(closed());
    expect(good).toMatchObject({ isError: false, built: true });
    expect(good.text).toContain('Built the latch "Latch": an arm 10 mm wide and 1.6 mm thick grows out of the wall of Lid (the lid), hangs 1.5 mm off the wall over the joint and snaps with its hook under a bead 1.2 mm high on Box (the box); the two overlap by 0.8 mm on 45° faces, and the arm meets its root in a 0.8 mm radius (on the 0.4 mm nozzle: an arm of two lines at the least, 14.7 mm from its root to the hook).');
    expect(good.text).toContain("(about 1 % strain at the arm's root)");
    // Audit R31, H-21, N-nach-7: the layers with a source, and that the latch's arm, which never lies flat, is sized for that.
    expect(good.text).toContain('The arm is sized to hold printed standing too, where it bends across its layers: upright test bars of PLA, ABS and PC broke at 1.5 to 2 % without yielding, bent or pulled (Ultimaker data sheets), so it is held to 1 % whichever way the part lies. No way of printing the lid lays the arm flat, so its lever is as long as that needs.');
    expect(good.text).not.toContain('print a test piece');
    expect(good.text).not.toContain('about half the strain');
    expect(good.text).toContain('PartBuddy measured both walls first: flat and plastic 0.5 mm deep across the latch, on Lid from 1 to 8.1 mm above the joint and on Box from 1 to 16.8 mm below it.');
    // A lid 6 mm high: the arm's root stood 2.1 mm over its top (harness latch-lid-6); 8.1 mm passes, a hair less not.
    const short = await latched(closed({ lid: 6 }));
    expect(short).toMatchObject({ isError: true, built: false });
    expect(short.text).toBe("Not built: Lid (the lid) is not plastic 0.5 mm deep behind its outer face at from, from 1 to 8.1 mm above the joint across the latch's 10 mm, where the arm's root goes into it (the least found is 5 of 7.1 mm). Make Lid at least 8.1 mm high there with a flat wall that wide, give from on the line where the two meet, or move the latch away from an edge");
    expect((await latched(closed({ lid: 8.1 }))).isError).toBe(false);
    expect((await latched(closed({ lid: 8.05 }))).isError).toBe(true);
    // A box 10 mm high: the bead and the arm hung under its floor (harness latch-box-10).
    const shallow = await latched(closed({ joint: 10 }), { from: [20, 0, 10], to: [20, -5, 10] });
    expect(shallow.text).toContain('Not built: Box (the box) is not plastic 0.5 mm deep behind its outer face at from, from 1 to 16.8 mm below the joint across 12 mm, where the bead goes into it and the arm hangs (the least found is 9 of 15.8 mm). Make Box at least 16.8 mm high there');
    expect((await latched(closed({ joint: 16.8 }), { from: [20, 0, 16.8], to: [20, -5, 16.8] })).isError).toBe(false);
    // A lid that stands 1 mm out over the box, and one narrower than the latch.
    expect((await latched(closed({ lidFront: -1 }))).text).toContain("Not built: Lid stands out of the wall's plane at from: 0.15 mm in front of it, from 16.8 mm below the joint to 8.1 mm above it, up to 8.09 mm of the way are plastic");
    // The latch's edge rod (0.2 mm across) reaches 25 mm: the wall must reach it whole (review of BC-11: 24.95 passed only on the rod's axis).
    expect((await latched(closed({ lidLong: 24.95 }))).text).toContain('Not built: Lid (the lid) is not plastic 0.5 mm deep');
    expect((await latched(closed({ lidLong: 25.01 }))).isError).toBe(false);
    // Given from 2 mm above the joint, the box's wall ends short of the stretch it is tried on.
    expect((await latched(closed({ lid: 12 }), { from: [20, 0, 22], to: [20, -5, 22] })).text).toContain('Not built: Box (the box) is not plastic 0.5 mm deep');
  });

  it('refuses a lid that prints with its box on a hinge, where hook and bead would fuse (audit R40, H-24)', async () => {
    const hinged = await latched(closed(), {}, true);
    expect(hinged).toMatchObject({ isError: true, built: false });
    expect(hinged.text).toBe("Not built: Lid and Box print as one piece, joined by a print-in-place hinge. A latch needs the lid closed on its box: built open beside it (as a hinged box prints), the two walls share no seam for arm and bead; built closed, the hook lies on its bead without room and printed together they would fuse. A latch is for a lid that lifts off and prints apart; for a lid on a hinge use kind closure, which takes the hinge line");
    expect(MECHANISM_GUIDANCE).not.toContain('opposite the hinge');
    expect(MECHANISM_GUIDANCE).toContain('a lid on a hinge prints with its box and is held by kind closure instead');
    const [tool] = (await withMechanismTool(boxWorld({}), () => 0.4).listTools()).filter((entry) => entry.name === MECHANISM_TOOL);
    // Audit R50: the reach comes from latchReach(), not typed into the text.
    expect(tool?.description).toContain("on a 0.4 mm nozzle in PLA the lid's from 1 to 8.1 mm above the joint, the box's from 1 to 16.8 mm below it (on a coarser nozzle the arm is thicker and needs more: the answer says).");
    expect(tool?.description).toContain('A lid on a print-in-place hinge prints with its box, where hook and bead would fuse: use closure there.');
    expect(tool?.description).not.toContain("Opposite the lid's hinge");
    expect(tool?.description).toContain('which goes from 10.7 to 12.9 mm above the foot and is 5.6 mm wide');
  });

  it('builds nothing when the walls could not be measured', async () => {
    const answer = await withMechanismTool(boxWorld(closed(), { silent: true }), () => 0.4).callTool(MECHANISM_TOOL, args, undefined);
    expect(answer.content[0]).toMatchObject({ text: expect.stringContaining('Not built: PartBuddy could not measure the walls of Lid and Box at the latch: the trial gave no answer.') as string });
  });

  it('tries the walls with rods in each wall and in front of its plane, at the latch\'s middle and edges', async () => {
    const rods: { name: string; base: number[]; height: number }[] = [];
    const upstream = boxWorld(closed());
    const probed: UpstreamTools = { ...upstream, callTool: (name, call, id) => {
      for (const step of (call.commands ?? []) as { command: string; params: { body_name: string; base: number[]; height: number } }[]) if (step.command === 'solid.cylinder') rods.push({ name: step.params.body_name, base: step.params.base, height: step.params.height });
      return upstream.callTool(name, call, id);
    } };
    expect(await latchTrial(probed, latchOf(args) as LatchSpec, undefined)).toBeNull();
    // Sketch x out of the wall is −Y here, along the wall +X: the rods in the walls lie 0.4 mm behind the face.
    expect(rods.map((rod) => [rod.name.replace('PartBuddy probe ', ''), rod.base, rod.height])).toEqual([
      ['lid 0', [24.9, 0.4, 21], 7.1],
      ['lid 1', [20, 0.4, 21], 7.1],
      ['lid 2', [15.1, 0.4, 21], 7.1],
      ['box 0', [25.9, 0.4, 3.2], 15.8],
      ['box 1', [20, 0.4, 3.2], 15.8],
      ['box 2', [14.1, 0.4, 3.2], 15.8],
      ['front 0 0', [25.9, -0.15, 3.2], 24.9],
      ['front 0 1', [25.9, -0.15, 3.2], 24.9],
      ['front 1 0', [20, -0.15, 3.2], 24.9],
      ['front 1 1', [20, -0.15, 3.2], 24.9],
      ['front 2 0', [14.1, -0.15, 3.2], 24.9],
      ['front 2 1', [14.1, -0.15, 3.2], 24.9],
    ]);
  });
});

describe('what the tool answers and what the guide checks (audit BC-15)', () => {
  type Step = { command: string; params: Record<string, unknown> };
  /** SolidCraft for a call that builds without trials: `answer` answers a step, everything else as built. */
  const plain = (answer: (step: Step) => unknown = () => undefined, bodies = ['Box', 'Lid']): UpstreamTools => ({
    instructions: () => undefined,
    listTools: () => Promise.resolve([]),
    callTool: (name, args) => {
      if (name === 'inspect_design') return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ bodies: bodies.map((body) => ({ name: body })) }) }] });
      const commands = args.commands as Step[];
      return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results: commands.map((step) => answer(step) ?? (step.command === 'inspect.interference' ? { count: 0 } : step.command === 'component.list' ? { components: [] } : step.command === 'document.inspect' ? { undo: 1, timeline: [{ id: 1 }] } : {})) }) }] });
    },
  });
  const closure = { kind: 'closure', fixed: 'Box', moving: 'Lid', from: [2, 2, 20], to: [58, 38, 20], up: [0, 0, -1], side: 'y-' };

  it('passes on a failed answer of SolidCraft as its step and reason, never as its JSON (N-mechanik-17)', async () => {
    const failed = JSON.stringify({ applied: [], completed: 0, failed: { command: 'solid.extrude', error: 'the profile is open', index: 3 }, results: [] }, null, 2);
    expect(refusal(failed)).toBe('SolidCraft refused solid.extrude: the profile is open');
    expect(refusal(JSON.stringify({ error: { message: 'no body named "Lid"' } }))).toBe('SolidCraft refused it: no body named "Lid"');
    expect(refusal(JSON.stringify({ results: [] }))).toBe('SolidCraft answered with an error and gave no reason');
    expect(refusal('timed out')).toBe('timed out');
    expect(refusal(undefined)).toBe('SolidCraft gave no answer');
    // JSON that is no object is SolidCraft's sentence, not "no reason" (review of BC-15).
    expect(refusal(JSON.stringify('the design is locked'))).toBe('the design is locked');
    expect(refusal('42')).toBe('42');
    // A design that cannot be read: the reason, without the JSON round it.
    const upstream: UpstreamTools = { ...plain(), callTool: () => Promise.resolve({ content: [{ type: 'text', text: failed }], isError: true }) };
    const built = await withMechanismTool(upstream, () => 0.4).callTool(MECHANISM_TOOL, closure);
    expect(built.content[0]).toMatchObject({ text: 'Not built: SolidCraft refused solid.extrude: the profile is open' });
  });

  it('takes the build back when the two bodies share volume after it, and passes on every other warning (W26, H-09)', async () => {
    const undos: string[] = [];
    let depth = 1;
    const clash = (count: number, before = false) => (step: Step) => {
      if (step.command === 'edit.undo') {
        undos.push('undo');
        depth -= 1;
      }
      if (step.command === 'solid.extrude' && step.params.operation === 'join') depth += 1;
      if (step.command === 'document.inspect') return { undo: depth, timeline: Array.from({ length: depth }, (_, i) => ({ id: i + 1 })) };
      // Before the build nothing overlaps (`before` overlaps already), after it `count` pairs.
      if (step.command === 'inspect.interference') return depth > 1 || before ? { count, interferences: count > 0 ? [{ volume_mm3: 12.345 }] : [] } : { count: 0, interferences: [] };
      return step.command === 'solid.chamfer' ? { warning: 'the chamfer was made smaller where it met the face' } : undefined;
    };
    const shared = await withMechanismTool(plain(clash(1)), () => 0.4).callTool(MECHANISM_TOOL, closure);
    expect(shared.isError).toBe(true);
    expect(shared.content[0]).toMatchObject({ text: 'Not built: after the build Box and Lid share volume (12.35 mm³): the mechanism runs into the other body. Make room between them (inspect.interference shows where), then call again. Everything was taken back.' });
    expect(undos.length).toBeGreaterThan(0);
    expect(depth).toBe(1);
    // Review of BC-15, S3: bodies that overlap already are refused before anything is built, so nothing needs undoing.
    undos.length = 0;
    const already = await withMechanismTool(plain(clash(1, true)), () => 0.4).callTool(MECHANISM_TOOL, closure);
    expect(already.content[0]).toMatchObject({ text: 'Not built: Box and Lid overlap already (12.35 mm³), before anything is built. Make room between them (inspect.interference shows where), then call again' });
    expect(undos).toHaveLength(0);
    expect(depth).toBe(1);
    // A count SolidCraft leaves out is the pairs it lists.
    const uncounted = await withMechanismTool(plain((step) => (step.command === 'inspect.interference' ? { interferences: [{ volume_mm3: 1 }] } : undefined)), () => 0.4).callTool(MECHANISM_TOOL, closure);
    expect(String(uncounted.content[0]?.text)).toContain('overlap already (1 mm³)');
    const clear = String((await withMechanismTool(plain(clash(0)), () => 0.4).callTool(MECHANISM_TOOL, closure)).content[0]?.text);
    expect(clear).toMatch(/^Built the closure/);
    // The same warning of the two chamfers once, as SolidCraft said it.
    expect(clear.endsWith(' SolidCraft warns: the chamfer was made smaller where it met the face')).toBe(true);
    expect(clear).not.toContain('Warning: the two bodies still share volume');
  });

  it('asks for no joint command by hand, and says it is a mechanism or a connection (H-26, R49)', async () => {
    const description = await withMechanismDescription();
    expect(description.startsWith('Build a mechanism or a connection between two bodies from proven geometry; the answer says how it prints. hinge: knuckles in turn on both bodies and a pin through them, the same gap everywhere, printed in place as one piece. Leave out from and to when the two stand side by side')).toBe(true);
    expect(description).not.toMatch(/joint\.(limits|as_built)/);
  });

  it('keeps its schema to what each kind takes (R51)', async () => {
    const [tool] = await withMechanismTool(plain(), () => 0.4).listTools();
    const properties = (tool?.inputSchema as unknown as { properties: Record<string, { maximum?: number; maxItems?: number; description?: string }> }).properties;
    expect(properties.radius?.maximum).toBeUndefined();
    expect(properties.radius?.description).toContain("at most half the room's shorter side less 1 mm");
    expect(properties.wall?.description).toContain('Not used by the other kinds');
    expect(properties.more?.maxItems).toBe(SCREWS_MORE);
    expect(properties.more?.description).toContain(`(up to ${String(HOOKS_MORE)})`);
    const snap = { kind: 'snap', fixed: 'Base', moving: 'Cover', from: [20, 28, 4], to: [20, 30, 4] };
    const feet = (count: number) => Array.from({ length: count }, (_, i) => [i * 7, 28, 4]);
    expect(snapOf({ ...snap, more: feet(HOOKS_MORE) })).not.toBeTypeOf('string');
    expect(snapOf({ ...snap, more: feet(HOOKS_MORE + 1) })).toBe(`at most ${String(HOOKS_MORE)} further hooks`);
    expect(pegOf({ kind: 'plug', fixed: 'Left', moving: 'Right', from: [30, 10, 10], to: [35, 10, 10], more: feet(PEGS_MORE + 1) })).toBe(`at most ${String(PEGS_MORE)} further pegs`);
  });

  it('sets the print face where it is fixed: the flat lid on its outer face, the latched lid on its top (W48, R29, N-mechanik-19)', async () => {
    const faces: [string, string][] = [];
    const keep = (body: string, face: string) => faces.push([body, face]);
    // A box 60 × 40 × 20 with walls 2 mm thick and no top, and a plate 1.6 mm thick lying on it.
    const box: Box[] = [[[0, 0, 0], [60, 40, 2]], [[0, 0, 0], [2, 40, 20]], [[58, 0, 0], [60, 40, 20]], [[0, 0, 0], [60, 2, 20]], [[0, 38, 0], [60, 40, 20]]];
    const plate = await withMechanismTool(boxWorld({ Box: box, Lid: [[[0, 0, 20], [60, 40, 21.6]]] }), () => 0.4, keep).callTool(MECHANISM_TOOL, { ...closure, flat: true });
    expect(String(plate.content[0]?.text)).toContain("It prints with the lip up, lying on the plate's outer face, which is set as its print face, in place of any it had. It makes no joint.");
    expect(String(plate.content[0]?.text)).not.toContain('set the print face');
    // The lip stands down out of the plate: its outer face is its top.
    expect(faces).toEqual([['Lid', 'F[30,20,21.6]']]);
    const latched = await withMechanismTool(boxWorld({ Box: [[[0, 0, 0], [40, 30, 20]]], Lid: [[[0, 0, 20], [40, 30, 30]]] }), () => 0.4, keep).callTool(MECHANISM_TOOL, { kind: 'latch', fixed: 'Box', moving: 'Lid', from: [20, 0, 20], to: [20, -5, 20] });
    expect(String(latched.content[0]?.text)).toContain('The lid prints on its top, which is set as its print face, in place of any it had: the arm then grows out of it without support; the box prints standing.');
    expect(faces[1]).toEqual(['Lid', 'F[20,15,30]']);
    // Where SolidCraft cannot, the answer says so and what to do.
    const refused = boxWorld({ Box: [[[0, 0, 0], [40, 30, 20]]], Lid: [[[0, 0, 20], [40, 30, 30]]] });
    const inner = refused.callTool.bind(refused);
    refused.callTool = (name, args, id) => ((args.commands as Step[] | undefined)?.[0]?.command === 'body.print_face' ? Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results: [], failed: { command: 'body.print_face', error: 'no flat face at the point' } }) }], isError: true }) : inner(name, args, id));
    const unset = String((await withMechanismTool(refused, () => 0.4, keep).callTool(MECHANISM_TOOL, { kind: 'latch', fixed: 'Box', moving: 'Lid', from: [20, 0, 20], to: [20, -5, 20] })).content[0]?.text);
    expect(unset).toContain('The lid prints on its top, which PartBuddy could not set as its print face (SolidCraft refused body.print_face: no flat face at the point): set it there:');
    expect(faces).toHaveLength(2);
    // Review of BC-15, S1: a knob 10 × 10 mm in the middle of the lid's top stands highest; the face at the box's middle is
    // its top, which would lay the lid on the knob. Not set, and asked for.
    const knob = boxWorld({ Box: [[[0, 0, 0], [40, 30, 20]]], Lid: [[[0, 0, 20], [40, 30, 30]], [[15, 10, 30], [25, 20, 35]]] });
    const knobbed = String((await withMechanismTool(knob, () => 0.4, keep).callTool(MECHANISM_TOOL, { kind: 'latch', fixed: 'Box', moving: 'Lid', from: [20, 0, 20], to: [20, -5, 20] })).content[0]?.text);
    expect(knobbed).toContain("The lid prints on its top, which PartBuddy could not set as its print face (the face at the middle of that side is about 10 × 10 mm of the body's 40 × 30 mm: a knob, a step or a hollow stands there): set it there:");
    expect(faces).toHaveLength(2);
    // At the bound: a top 30 × 22.5 of 40 × 30 (three quarters each way) is set, a hair less not.
    const top = (width: number) => boxWorld({ Box: [[[0, 0, 0], [40, 30, 20]]], Lid: [[[0, 0, 20], [40, 30, 30]], [[20 - width / 2, 15 - (width * 0.75) / 2, 30], [20 + width / 2, 15 + (width * 0.75) / 2, 31]]] });
    expect(await layOn((commands) => top(30).callTool('batch', { commands }).then((result) => (JSON.parse(String(result.content[0]?.text)) as { results: unknown[] }).results), 'Lid', [0, 0, 1], keep)).toBeNull();
    expect(await layOn((commands) => top(29.9).callTool('batch', { commands }).then((result) => (JSON.parse(String(result.content[0]?.text)) as { results: unknown[] }).results), 'Lid', [0, 0, 1], keep)).toContain('a knob, a step or a hollow stands there');
  });

  it("says when SolidCraft could not read whether a latch's bodies print as one piece (review of BC-11)", async () => {
    const world = boxWorld({ Box: [[[0, 0, 0], [40, 30, 20]]], Lid: [[[0, 0, 20], [40, 30, 30]]] }, { together: true });
    const inner = world.callTool.bind(world);
    world.callTool = (name, args, id) => ((args.commands as Step[] | undefined)?.some((step) => step.command === 'component.metadata') ? Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results: [], failed: { command: 'component.metadata', error: 'no component 2' } }) }], isError: true }) : inner(name, args, id));
    const answer = await withMechanismTool(world, () => 0.4).callTool(MECHANISM_TOOL, { kind: 'latch', fixed: 'Box', moving: 'Lid', from: [20, 0, 20], to: [20, -5, 20] });
    expect(answer.content[0]).toMatchObject({ text: 'Not built: PartBuddy could not read whether Lid and Box print as one piece (SolidCraft refused component.metadata: no component 2), so it could not check that a latch may join them, and nothing was built' });
  });

  it('numbers a screw lid whose name the design has, so its thread and flutes take their own sketches (G3)', async () => {
    const sent: Step[] = [];
    const timeline = [{ id: 1, name: 'Thread 1' }, { id: 2, name: 'Thread ◆' }, { id: 3, name: 'Thread (2) 1' }];
    const answer = (step: Step) => {
      sent.push(step);
      return step.command === 'document.inspect' ? { undo: 3, timeline } : undefined;
    };
    const built = await withMechanismTool(plain(answer, ['Jar']), () => 0.4).callTool(MECHANISM_TOOL, { kind: 'lid', fixed: 'Jar', moving: 'Second lid', from: [10, 20, 50], diameter: 60 });
    expect(built.isError).toBeUndefined();
    expect(sent.find((step) => step.command === 'solid.coil')?.params.sketch).toBe('Thread (3) 1');
    expect(sent.find((step) => step.command === 'solid.pattern.circular')?.params.features).toEqual(['Thread (3) ◆']);
    expect(String(built.content[0]?.text)).toContain(' Its thread and flutes are named "Thread (3)": the design has "Thread" already.');
    const run = (names: string[]) => () => Promise.resolve([{ timeline: names.map((name, id) => ({ id, name })) }]);
    expect(await freeName(run(['Threaded insert']), 'Thread')).toBe('Thread');
    expect(await freeName(run(['Thread']), 'Thread')).toBe('Thread (2)');
    expect(await freeName(run(['THREAD △', 'thread (2)']), 'Thread')).toBe('Thread (3)');
    expect(await freeName(() => Promise.reject(new Error('no answer')), 'Thread')).toBe('Thread');
  });

  // A base plate 60 × 30 × 4; the rail goes along its top face at y 15.
  const base: Box[] = [[[0, 0, 0], [60, 30, 4]]];
  const rail: SlideSpec = { fixed: 'Base', moving: 'Carriage', from: [0, 15, 4], to: [60, 15, 4], up: [0, 0, 1], width: 6, height: 3, gap: 0.4, name: 'Guide' };

  it('refuses a rail whose up is not the normal of the face it stands on, or that lies off that face (N-mechanik-13)', async () => {
    const tried = (spec: Partial<SlideSpec>) => railFace(boxWorld({ Base: base }), { ...rail, ...spec }, undefined);
    expect(await tried({})).toBeNull();
    // As measured on rc.4: up [0, 1, 1] on the level plate was built.
    expect(await tried({ up: [0, 1, 1] })).toContain("Base has no face under the whole rail: 0.1 mm under from–to, at the edges of the rail's 6 mm foot, only");
    // From–to 1 mm under the face, and 0.05 / 0.15 mm over it: within FACE_SLACK it passes.
    expect(await tried({ from: [0, 15, 3], to: [60, 15, 3] })).toContain('Base stands over the line the rail goes on: 0.1 mm over from–to');
    expect(await tried({ from: [0, 15, 4.05], to: [60, 15, 4.05] })).toBeNull();
    expect(await tried({ from: [0, 15, 4.15], to: [60, 15, 4.15] })).toContain('Base has no face under the whole rail');
    // A rail longer than the plate.
    expect(await tried({ to: [70, 15, 4] })).toMatch(/only 60(\.\d+)? of 70 mm are plastic/);
    // Turned: along Y on a block's side face (up +X) and on its underside (up −Z); the wrong way round is refused.
    const block: Box[] = [[[0, 0, 0], [30, 60, 10]]];
    const turned = (spec: Partial<SlideSpec>) => railFace(boxWorld({ Base: block }), { ...rail, ...spec }, undefined);
    expect(await turned({ from: [30, 0, 5], to: [30, 60, 5], up: [1, 0, 0] })).toBeNull();
    expect(await turned({ from: [30, 0, 5], to: [30, 60, 5], up: [-1, 0, 0] })).toContain('Base has no face under the whole rail');
    expect(await turned({ from: [15, 60, 0], to: [15, 0, 0], up: [0, 0, -1] })).toBeNull();
    expect(await turned({ from: [15, 60, 0], to: [15, 0, 0], up: [0, 0, 1] })).toContain('Base has no face under the whole rail');
    // Through the tool: nothing is built.
    const sent: string[][] = [];
    const answer = await withMechanismTool(boxWorld({ Base: base, Carriage: [[[20, 0, 4.4], [40, 30, 12]]] }, { sent }), () => 0.4).callTool(MECHANISM_TOOL, { kind: 'slide', fixed: 'Base', moving: 'Carriage', from: [0, 15, 4], to: [60, 15, 4], up: [0, 1, 1] });
    expect(String(answer.content[0]?.text)).toMatch(/^Not built: Base has no face under the whole rail/);
    expect(sent.flat()).not.toContain('sketch.create');
  });

  it('refuses a guide whose moving body lies over the whole rail, where it has no way to slide (W13)', async () => {
    const sent: string[][] = [];
    const call = (carriage: Box) => withMechanismTool(boxWorld({ Base: base, Carriage: [carriage] }, { sent }), () => 0.4).callTool(MECHANISM_TOOL, { kind: 'slide', fixed: 'Base', moving: 'Carriage', from: [0, 15, 4], to: [60, 15, 4] });
    const long = await call([[-5, 0, 4.4], [65, 30, 12]]);
    expect(long.content[0]).toMatchObject({ text: 'Not built: Carriage lies over the whole rail (from–to, 60 mm) or reaches past both its ends, so it has no way to slide while it stays on the rail. Make the rail longer than Carriage is along it, or Carriage shorter' });
    expect(sent.flat()).not.toContain('sketch.create');
    // A tenth of a millimetre shorter than the rail at one end: it has that way to slide, and is built.
    sent.length = 0;
    expect(String((await call([[0.1, 0, 4.4], [60, 30, 12]])).content[0]?.text)).not.toContain('lies over the whole rail');
    expect(sent.flat()).toContain('sketch.create');
    // The dovetail to plug together has no travel to find: it is pushed on from an end.
    const plugged = await withMechanismTool(boxWorld({ Base: base, Carriage: [[[-5, 0, 4.4], [65, 30, 12]]] }), () => 0.4).callTool(MECHANISM_TOOL, { kind: 'plug', shape: 'dovetail', fixed: 'Base', moving: 'Carriage', from: [0, 15, 4], to: [60, 15, 4] });
    expect(String(plugged.content[0]?.text)).toMatch(/^Built the dovetail/);
    // Review of BC-15, S2: askew the travel goes by the body's box, which reads [0, 0] for a carriage 30 × 10 at 45° on a 40 mm
    // rail: not refused for that.
    const askew = withMechanismTool(boxWorld({ Base: [[[0, 0, 0], [60, 60, 4]]], Carriage: [[[5, 5, 4.4], [55, 55, 12]]] }), () => 0.4);
    expect(String((await askew.callTool(MECHANISM_TOOL, { kind: 'slide', fixed: 'Base', moving: 'Carriage', from: [10, 10, 4], to: [38.28, 38.28, 4] })).content[0]?.text)).not.toContain('lies over the whole rail');
  });

  it("lays the gap over the rail's head to whole layers where the rail stands upright (W14)", () => {
    expect(slideOver({ gap: 0.3, up: [0, 0, 1] }, 0.2)).toBe(0.4);
    expect(slideOver({ gap: 0.4, up: [0, 0, 1] }, 0.2)).toBeUndefined();
    expect(slideOver({ gap: 0.4, up: [0, 0, -2] }, 0.28)).toBe(0.56);
    expect(slideOver({ gap: 0.41, up: [0, 0, 1] }, 0.2)).toBe(0.6);
    expect(slideOver({ gap: 0.3, up: [1, 0, 0] }, 0.2)).toBeUndefined();
    expect(slideOver({ gap: 0.3, up: [0, 0.1, 1] }, 0.2)).toBeUndefined();
    const spec = slideOf({ fixed: 'Base', moving: 'Carriage', from: [0, 15, 4], to: [60, 15, 4], gap: 0.3 }, 0.4, 0.2, 0.2);
    if (typeof spec === 'string') throw new Error(spec);
    expect(spec.over).toBe(0.4);
    // The flanks keep 0.3 mm square to them; the ceiling stands 0.4 mm over the head, the roof that much higher too.
    expect(slideSteps(spec)[1]?.params.points).toEqual([[-3.424, -0.3], [3.424, -0.3], [3.424, 0], [6.824, 3.4], [-6.824, 3.4], [-3.424, 0]]);
    expect(slideRoof(spec)).toEqual({ ceiling: 13.649, ridge: 5, top: 7.724 });
    expect(slideRoof({ width: spec.width, height: spec.height, gap: spec.gap })).toEqual({ ceiling: 13.449, ridge: 5, top: 7.524 });
  });

  it('refuses a rail higher than its foot is wide, whose head would stand on a thin neck (T16)', () => {
    expect(slideProblem({ ...rail, width: 6, height: 6 })).toBeNull();
    expect(slideProblem({ ...rail, width: 6, height: 6.01 })).toBe('height must be at most width (6 mm): the rail widens by its height on each side, and its head may be at most three times as wide as its foot');
    // As the audit found it: a 2 mm foot under 20 mm.
    expect(slideOf({ fixed: 'Base', moving: 'Carriage', from: [0, 15, 4], to: [60, 15, 4], width: 2, height: 20 }, 0.4)).toContain('height must be at most width (2 mm)');
  });
});

describe('the print profile in the mechanism tool (audit BC-16)', () => {
  it('sizes snap hooks and the latch to the nozzle instead of refusing them, at the boundary (W15 rest, BC-16)', () => {
    const printer = (nozzle: number) => ({ nozzle, layer: 0.2 });
    // Two lines of 0.66 mm are 1.49, under the 1.5 mm arm; of 0.67 mm 1.51. The narrowest line of 0.78 mm is 0.8, of 0.79 0.81.
    // Every arm is long enough to bend 0.6 mm within 1 % (UPRIGHT_STRAIN): √(150 · 1.5 · 0.6 / 1) + 0.75 = 12.37, up to 12.4;
    // 1.51 thick, 12.41 up to 12.5.
    expect(snapHook(printer(0.66))).toEqual({ ...SNAP, length: 12.4 });
    expect(snapHook(printer(0.67))).toMatchObject({ thickness: 1.51, catch: 0.8, gap: 0.2, length: 12.5 });
    expect(snapHook(printer(0.78))).toMatchObject({ catch: 0.8, gap: 0.2 });
    expect(snapHook(printer(0.79))).toMatchObject({ catch: 0.81, gap: 0.21 });
    // On 0.8 mm: arm 1.8, catch 0.82, standing 0.22 off the wall, so it still bends 0.6 mm (SNAP_CATCH in actions.ts holds);
    // √(150 · 1.8 · 0.6 / 1) + 0.75 = 13.48, up to 13.5 long. The deeper catch does not move the window, only the length does.
    const coarse = snapHook(printer(0.8));
    expect(coarse).toMatchObject({ thickness: 1.8, catch: 0.82, gap: 0.22, length: 13.5 });
    expect(Math.round((coarse.catch - coarse.gap) * 1000) / 1000).toBe(snapHold());
    expect(snapWindow(coarse)).toEqual(snapWindow({ ...SNAP, length: coarse.length }));
    // On 2 mm: 4.5 thick, a catch of 2.02, and 150 · 4.5 · 0.6 / 1 % gives a lever of 20.12, 20.9 mm with the catch's half.
    const wide = snapHook(printer(2));
    expect(wide).toMatchObject({ thickness: 4.5, catch: 2.02, length: 20.9 });
    expect(snapStrain({ length: wide.length, thickness: wide.thickness, catchDepth: snapHold(), catchLength: wide.catchLength })).toBeLessThanOrEqual(1);
    expect(snapStrain({ length: wide.length - 0.1, thickness: wide.thickness, catchDepth: snapHold(), catchLength: wide.catchLength })).toBeGreaterThan(1);
    const snap = snapOf({ kind: 'snap', fixed: 'Base', moving: 'Cover', from: [0, 20, 2], to: [-1, 20, 2] }, 0.8) as SnapSpec;
    expect(snap.hook).toEqual(coarse);
    expect(snapSteps(snap).at(-1)?.params).toMatchObject({ position: [0.22, 20, 2], thickness: '1.8 mm', catch_depth: '0.82 mm', length: '13.5 mm' });
    // The latch: 1.6 mm holds two lines up to 0.71 mm (1.6), not on 0.72 (1.62); its root's radius half the arm, kept 0.2 mm above the joint.
    // The lever bends 0.8 mm within 1 % (UPRIGHT_STRAIN) from where the radius starts: 0.8 + √(150 · 1.6 · 0.8 / 1) = 14.66, up to 14.7;
    // 0.81 + 13.94 up to 14 for 1.62.
    expect(latchArm(printer(0.71))).toEqual({ ...LATCH, lever: 14.7 });
    expect(latchArm(printer(0.72))).toMatchObject({ thick: 1.62, root: 0.81, foot: 1.01, lever: 14.81 });
    const latch = latchOf({ kind: 'latch', fixed: 'Box', moving: 'Lid', from: [0, 20, 10], to: [-1, 20, 10] }, 0.8) as LatchSpec;
    // 1.8 thick: 0.9 + √(150 · 1.8 · 0.8 / 1) = 15.6, and the box needs 15.6 − 1.1 + 1.1 + 2 below the joint.
    expect(latch.arm).toMatchObject({ thick: 1.8, root: 0.9, foot: 1.1, lever: 15.6 });
    expect(latchStrain(latch.arm)).toBeCloseTo((150 * 1.8 * 0.8) / 14.7 ** 2, 9);
    expect(latchReach(latch.arm)).toEqual({ above: 8.3, below: 17.6 });
    // The profile still closes: the arc ends where the root's underside starts.
    const curves = latchSteps(latch).filter((step) => step.command.startsWith('sketch.')).slice(-3);
    expect(curves.map((step) => step.command)).toEqual(['sketch.line', 'sketch.arc.center_point', 'sketch.line']);
    expect(curves[1]?.params).toEqual({ center: [0.6, 0.2], start: [1.5, 0.2], end: [0.6, 1.1] });
    // On 1 mm the arm of 2.25 bends 2.28 % on a lever of 12: lengthened to 1.125 + 16.5 = 17.625 it bends 0.99 %.
    const long = latchArm(printer(1));
    expect(long).toMatchObject({ thick: 2.25, root: 1.125, lever: 17.625 });
    expect(latchStrain(long)).toBeLessThanOrEqual(1);
    expect(latchStrain({ ...long, lever: 17.525 })).toBeGreaterThan(1);
  });

  it('holds snap hooks and the latch to what the profile\'s material takes, from two sources each (audit MV-12, S-13)', () => {
    // Lying, PLA: 70 % of 2.9 % (Prusament; Ultimaker 3.4); PETG of 5.1 % (Prusament; Ultimaker 5.9); PC capped at Bayer's 4 %
    // (Ultimaker 5.9). Any arm is held to the 1 % it takes standing (UPRIGHT_STRAIN, N-nach-7), and 60 % of that often.
    expect(snapLimit()).toMatchObject({ strain: 1, often: 0.6, lying: 2, type: 'PLA', known: true });
    expect(snapLimit({ name: 'PLA Matte' })).toMatchObject({ strain: 1, lying: 2, type: 'PLA', known: true });
    expect(snapLimit({ name: 'Prusament PETG Galaxy Black' })).toMatchObject({ strain: 1, often: 0.6, lying: 3.5, type: 'PETG', known: true });
    expect(snapLimit({ name: 'pc blend' })).toMatchObject({ strain: 1, often: 0.6, lying: 4, type: 'PC', known: true });
    // Several types in a name: the lowest. None, or a fibre-filled one: PLA's, said as such.
    expect(snapLimit({ name: 'PETG PLA' })).toMatchObject({ lying: 2, type: 'PLA' });
    for (const name of ['ABS', 'PA (Nylon)', 'TPU 95A', 'PC-ABS']) expect(snapLimit({ name }), name).toMatchObject({ strain: 1, lying: 2, type: 'PLA', known: false, fibre: false, name });
    // Fibres (review of BC-17 S1): never the base type's value, but half of PLA's, said as an own choice.
    for (const name of ['PETG CF', 'Bambu PETG CF', 'PETG-CF', 'PLA-CF', 'Prusament PC Blend Carbon Fiber', 'PA6-GF25', 'Fiberon PETG-rCF08', 'XT-CF20', 'PA12 fibre', 'Glass Fiber PETG'])
      expect(snapLimit({ name }), name).toMatchObject({ strain: 1, often: 0.6, known: false, fibre: true, name });
    // Second review S3: colours and brands are no fibres.
    expect(snapLimit({ name: 'Fiberlogy Easy PLA' })).toMatchObject({ fibre: false, known: true, type: 'PLA', lying: 2 });
    expect(snapLimit({ name: 'Fiberlogy FiberSilk' })).toMatchObject({ fibre: false, known: false });
    expect(snapLimit({ name: 'PLA Glass Blue' })).toMatchObject({ fibre: false, type: 'PLA' });
    expect(snapLimit({ name: 'Sunlu PETG Glass' })).toMatchObject({ fibre: false, type: 'PETG', lying: 3.5 });
    expect(snapLimit({ name: 'PETG Carbon Black' })).toMatchObject({ fibre: false, type: 'PETG' });
    expect(limitWords(snapLimit({ name: 'PETG CF' }))).toBe("1 %: PETG CF is fibre-filled, and fibres lower what a plastic takes (Bayer: moulded PC with glass 2 to 2.2 % against 4 % without); with no value for it PartBuddy holds it to 50 % of PLA's, its own choice");
    expect(snapLimit({ name: 'PETG Galaxy' })).toMatchObject({ fibre: false, type: 'PETG' });
    expect(limitWords(snapLimit({ name: 'ABS' }))).toBe("1 %, what an arm takes printed standing (70 % of the 1.5 % at which upright bars broke), under the 2 % printed PLA takes lying (no allowed strain is known for ABS, so PartBuddy holds it to PLA's)");
    // Standing holds every material to the same 1 %: PETG's hook on the 2 mm nozzle is as long as ABS's.
    expect(snapHook({ nozzle: 2, layer: 0.2 }, { name: 'PETG' }).length).toBe(20.9);
    expect(snapHook({ nozzle: 2, layer: 0.2 }, { name: 'ABS' }).length).toBe(20.9);
  });

  it('says what a kind does not read, and nothing where all is read (W15)', () => {
    expect(unusedSaid({ kind: 'snap', fixed: 'A', moving: 'B', from: [0, 0, 0], gap: 0.2, wall: 2 })).toBe(' snap takes no gap: it was not used.');
    expect(unusedSaid({ kind: 'screw', fixed: 'A', moving: 'B', from: [0, 0, 0], gap: 0.2, width: 4 })).toBe(' screw takes no gap, width: they were not used.');
    expect(unusedSaid({ kind: 'plug', shape: 'dovetail', fixed: 'A', moving: 'B', from: [0, 0, 0], to: [1, 0, 0], gap: 0.1, width: 6 })).toBe('');
    expect(unusedSaid({ kind: 'plug', fixed: 'A', moving: 'B', from: [0, 0, 0], width: 6 })).toBe(' peg takes no width: it was not used.');
    expect(unusedSaid({ kind: 'hinge', fixed: 'A', moving: 'B', from: [0, 0, 0], to: [1, 0, 0], gap: 0.4, name: 'Hinge' })).toBe('');
  });

  it('keeps fits from a measured profile within what each kind takes, and says when a fit was not measured (BC-16 review)', async () => {
    const args = { kind: 'plug', fixed: 'Left', moving: 'Right', from: [30, 10, 10], to: [40, 10, 10] };
    const fit = (push: number, measuredNozzle?: number) => ({ nozzle: 0.4, layer: 0.2, material: { holeShrink: 0.15, clearance: { clamp: 0, push, slide: 0.6, turn: 0.7 }, measuredNozzle } });
    // Pegs take 0.05 to 0.5 mm a side: a push fit read at 0.02 or 0.6 is held there, never refused as a size nobody gave.
    expect([0.02, 0.05, 0.3, 0.5, 0.6].map((push) => (pegOf(args, fit(push)) as PegSpec).gap)).toEqual([0.05, 0.05, 0.3, 0.5, 0.5]);
    // Knob bores take 0 to 0.6 mm: a clamp fit below zero is none.
    const { knobClearance } = await import('../src/shared/knob');
    expect([-0.1, 0, 0.35].map((clamp) => knobClearance('d', { nozzle: 0.4, layer: 0.2, material: { holeShrink: 0.15, clearance: { clamp, push: 0.4, slide: 0.5, turn: 0.6 } } }))).toEqual([0, 0, 0.6]);
    const { unmeasuredSaid } = await import('../src/shared/toolFit');
    // Not read with this version's pieces, read off the older comb (the allowance counted twice), or read off the new one.
    expect(unmeasuredSaid(fit(0.15))).toBe(" The fit is the profile's, not read off this version's tolerance pieces: if it binds or rattles, read them (Settings › Print profiles) and build it again.");
    expect(unmeasuredSaid(fit(0.15, 0.4))).toContain("The profile's fits were read off the older fit comb, drilled without the hole allowance, so the allowance is counted twice here: read the fits again");
    expect(unmeasuredSaid({ ...fit(0.15, 0.4), material: { ...fit(0.15, 0.4).material, fitsAfterPrint: true } })).toBe('');
  });

  it('writes a refusal to the log as well as to the model (BC-15 rest)', async () => {
    const lines: string[] = [];
    const tools = withMechanismTool({ instructions: () => undefined, listTools: () => Promise.resolve([]), callTool: () => Promise.reject(new Error('not reached')) }, () => 0.8, undefined, undefined, undefined, undefined, (line) => lines.push(line));
    const refused = await tools.callTool('partbuddy_mechanism', { kind: 'snap', fixed: 'Base', moving: 'Cover', from: [0, 20, 2], to: [-1, 20, 2], wall: 1 });
    expect(refused.isError).toBe(true);
    expect(lines).toEqual([expect.stringMatching(/^partbuddy_mechanism snap not built: wall must be 1\.6–10 mm/) as string]);
  });
});

// #446 (run of 2026-11-15): a hinged box took five mechanism calls, three refused, before it was built.
describe('the line and the hinge found from the design (issue 446)', () => {
  type Step = { command: string; params: Record<string, unknown> };
  const box = (min: [number, number, number], max: [number, number, number]) => ({ min, max });
  const tool = (answer: (step: Step) => unknown, sent: Step[][] = []): UpstreamTools => ({
    instructions: () => undefined,
    listTools: () => Promise.resolve([]),
    callTool: (name, args) => {
      if (name === 'inspect_design') return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ bodies: [{ name: 'Base' }, { name: 'Flap' }, { name: 'Box' }, { name: 'Lid' }] }) }] });
      const commands = args.commands as Step[];
      sent.push(commands);
      return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ results: commands.map((step) => answer(step) ?? (step.command === 'inspect.interference' ? { count: 0 } : step.command === 'component.list' ? { components: [{ id: 3, parent: 0, bodies: ['Base'], occurrences: [{ name: 'Base:1' }] }, { id: 5, parent: 0, bodies: ['Flap'], occurrences: [{ name: 'Flap:1' }] }] } : step.command === 'joint.sweep' ? { stopped_at: step.params.to } : {})) }) }] });
    },
  });
  const plates = { bodies: [{ name: 'Base', bbox: { min: [0, 0, 0], max: [40, 30, 4] } }, { name: 'Flap', bbox: { min: [44, 0, 0], max: [84, 30, 4] } }] };

  it('puts the line in the middle of the gap, at the rims of a box built open or half the barrel above the bed of plates', () => {
    expect(hingeLine(box([0, 0, 0], [80, 60, 20]), box([0, 60.8, 0], [80, 120.8, 20]), 6)).toEqual({ from: [0, 60.4, 20], to: [80, 60.4, 20], gap: 0.8 });
    expect(hingeLine(box([0, 0, 0], [40, 30, 4]), box([44, 0, 0], [84, 30, 4]), 6)).toEqual({ from: [42, 0, 3], to: [42, 30, 3], gap: 4 });
    // The run's first try: a lid 8 mm high beside a box of 32 mm, whose rims no level line reaches both.
    expect(hingeLine(box([0, 0, 0], [80, 60, 32]), box([0, 60.8, 0], [80, 120.8, 8]), 6, ['Box', 'Lid'])).toBe("Box's top lies at 32 mm and Lid's at 8 mm: a lid built open beside its box folds shut about a line at both rims, so both must be equally high (split the outer height evenly, for example), or build the lid closed on its box and give from and to");
    expect(hingeLine(box([0, 0, 0], [40, 30, 4]), box([50, 0, 0], [90, 30, 4]), 6, ['Base', 'Flap'])).toContain('stand 10 mm apart, more than a barrel of 6 mm bridges with 0.5 mm on each (at most 5 mm)');
    expect(hingeLine(box([0, 0, 0], [40, 30, 4]), box([44, 34, 0], [84, 64, 4]), 6)).toContain('they stand apart diagonally');
    expect(hingeLine(box([0, 0, 0], [40, 30, 4]), box([44, 28, 0], [84, 60, 4]), 6)).toContain('share 2 mm along the gap');
  });

  it('builds a hinge without from and to on the line between the bodies, and says where', async () => {
    const sent: Step[][] = [];
    const answer = (step: Step) => (step.command === 'inspect.measure' ? plates : trial(step));
    const built = await withMechanismTool(tool(answer, sent), () => 0.4).callTool('partbuddy_mechanism', { kind: 'hinge', fixed: 'Base', moving: 'Flap', name: 'Lid hinge' });
    expect(built.isError).toBeUndefined();
    expect(String(built.content[0]?.text)).toContain(' PartBuddy put the line in the middle of the 4 mm between the two, from [42, 0, 3] to [42, 30, 3].');
    expect(sent.flat().find((step) => step.command === 'joint.as_built')?.params).toMatchObject({ at: { point: [42, 15, 3], z: [0, 30, 0] } });
    // What stands in the way is said, and nothing is built.
    const far = await withMechanismTool(tool((step) => (step.command === 'inspect.measure' ? { bodies: [plates.bodies[0], { name: 'Flap', bbox: { min: [50, 0, 0], max: [90, 30, 4] } }] } : undefined)), () => 0.4).callTool('partbuddy_mechanism', { kind: 'hinge', fixed: 'Base', moving: 'Flap' });
    expect(far).toMatchObject({ isError: true, content: [{ text: expect.stringContaining('Not built: Base and Flap stand 10 mm apart') as string }] });
  });

  it('answers a line that misses a body with the line that reaches both', async () => {
    // The rod on the line given (x 45) meets only the base: the flap is further than the barrel is wide.
    const answer = (step: Step) => {
      if (step.command === 'inspect.measure') return plates;
      if (step.command === 'inspect.clearance' && (step.params.bodies as string[])[0] === 'PartBuddy probe') return { overlaps: [], near: [{ a: 'Base', b: 'PartBuddy probe', distance_mm: 0.95, from: [44, 15, 3], to: [44.95, 15, 3] }] };
      return undefined;
    };
    const refused = await withMechanismTool(tool(answer), () => 0.4).callTool('partbuddy_mechanism', { kind: 'hinge', fixed: 'Base', moving: 'Flap', from: [45, 0, 3], to: [45, 30, 3] });
    expect(refused.isError).toBe(true);
    expect(String(refused.content[0]?.text)).toMatch(/^Not built: Flap is further from the hinge line than the barrel is wide \(6 mm\).* A line within reach of both: from \[42, 0, 3\] to \[42, 30, 3\]; leave from and to out, and PartBuddy puts it there\./);
  });

  it('says how thick the wall behind the rooms must be, or how thin to open through (the third refusal of the run)', () => {
    const lies = { fixed: { inside: false, distance: 1.8, toward: null }, moving: { inside: false, distance: 1.8, toward: null } };
    expect(skinProblem({ fixed: { mm: null, least: 0.9, floor: false, along: 38.2 }, moving: null }, { fixed: 'Box', moving: 'Lid', diameter: 6, gap: 0.4 }, lies, 0.4)).toBe(
      "the rooms of the knuckles would leave a skin under two lines of the 0.4 mm nozzle (0.9 mm) of Box's wall behind them, along about 38.2 mm of the line. Make that wall at least 2.5 mm thick there, so it keeps 0.9 mm behind the rooms, which go 1.6 mm into it, or under 1.6 mm, so they open through it. Nothing was built.",
    );
  });

  // The run's closure: its foot filled the rooms of the box's knuckles that open through the lid's wall (17 mm³), and it was taken back.
  const timeline = (step: Step) => {
    const features = [
      { id: 1, name: 'Lid hinge 1 ·', definition: { axis: [1, 0, 0], base: [-0.4, 60.4, 20], height: '9.333 mm', operation: 'cut', participants: ['Lid'], radius: '(6.8 mm) / 2' } },
      { id: 2, name: 'Lid hinge 2 ·', definition: { axis: [1, 0, 0], base: [8.533, 60.4, 20], height: '9.333 mm', operation: 'cut', participants: ['Box'], radius: '(6.8 mm) / 2' } },
      { id: 3, name: 'Lid hinge 3 ·', definition: {} },
      { id: 4, name: 'Lid hinge 1', definition: { axis: [1, 0, 0], base: [0, 60.4, 20], height: '8.533 mm', operation: 'join', participants: ['Box'], radius: '(6 mm) / 2' } },
      { id: 5, name: 'Lid hinge ●', definition: { axis: [1, 0, 0], base: [0, 60.4, 20], height: '26.4 mm', operation: 'join', participants: ['Box'], radius: '(3 mm) / 2' } },
      { id: 6, name: 'Box block', definition: {} },
    ];
    if (step.command === 'document.inspect') return { undo: 1, timeline: features.map(({ id, name }) => ({ id, name })) };
    if (step.command !== 'timeline.inspect') return undefined;
    return { suppressed: false, definition: features.find((feature) => feature.id === step.params.feature)?.definition };
  };
  // What of a hinge of three knuckles from [0, 60.4, 20] to [26.4, 60.4, 20] goes into the lid, as hingeSteps makes it.
  const inLid = (() => {
    const steps = hingeSteps({ fixed: 'Box', moving: 'Lid', from: [0, 60.4, 20], to: [26.4, 60.4, 20], diameter: 6, gap: 0.4, knuckles: 3, name: 'Lid hinge' });
    const roof = steps.findIndex((step) => step.params.name === 'Lid hinge △');
    return [...steps.filter((step) => (step.params.targets as string[] | undefined)?.[0] === 'Lid' && step.params.name !== 'Lid hinge △' && !String(step.params.name).endsWith('▬')), ...steps.slice(roof, steps.findIndex((step, i) => i > roof && step.command === 'solid.extrude') + 1)];
  })();

  it('reads the hinges built into a lid: the line of the pin, and what of each goes into the lid, as the hinge made it', async () => {
    const run = (commands: Step[]) => Promise.resolve(commands.map(timeline));
    const [found, ...more] = await builtHinges(run, 'Lid');
    expect(more).toEqual([]);
    expect(found).toMatchObject({ name: 'Lid hinge', from: [0, 60.4, 20], to: [26.4, 60.4, 20] });
    // The rooms of the box's knuckles, the lid's knuckle, the bore, and the roof over it with its sketch; nothing of the box.
    expect(found?.steps.filter((step) => !step.command.startsWith('sketch.')).map((step) => [step.params.name, step.params.operation, (step.params.targets as string[])[0]])).toEqual([
      ['Lid hinge 1 · (2)', 'cut', 'Lid'],
      ['Lid hinge 3 · (2)', 'cut', 'Lid'],
      ['Lid hinge 2 (2)', 'join', 'Lid'],
      ['Lid hinge ○ (2)', 'cut', 'Lid'],
      ['Lid hinge △ (2)', 'cut', 'Lid'],
      ...(found?.steps.some((step) => String(step.params.name).endsWith('▬ (2)')) ? [['Lid hinge 2 ▬ (2)', 'cut', 'Lid']] : []),
    ]);
    // SolidCraft refuses a name twice: made again, each step gets a number (run of 2026-11-22).
    const numbered = (step: Step) => ({ ...step, params: { ...step.params, name: `${String(step.params.name)} (2)` } });
    expect(found?.steps.filter((step) => !step.command.startsWith('sketch.'))).toEqual(expect.arrayContaining(inLid.filter((step) => !step.command.startsWith('sketch.')).map(numbered)));
    expect(found?.steps.filter((step) => step.command === 'sketch.create').every((step) => String(step.params.name).endsWith(' (2)'))).toBe(true);
    expect(await builtHinges(() => Promise.reject(new Error('no')), 'Lid')).toEqual([]);
    expect(await builtHinges((commands) => Promise.resolve(commands.map(() => ({ timeline: [{ id: 1, name: 'Box block' }] }))), 'Lid')).toEqual([]);
    // A hinge between two other bodies is not the lid's.
    expect(await builtHinges(run, 'Flap')).toEqual([]);
  });

  it('closes about a hinge PartBuddy built without its line given, and makes the lid\'s part of it again after the lip', async () => {
    const sent: Step[][] = [];
    const args = { kind: 'closure', fixed: 'Box', moving: 'Lid', from: [1.8, 62.6, 20], to: [24.6, 119, 20], wall: 1.8, radius: 0.4, side: 'y+', name: 'Snap' };
    const built = await withMechanismTool(tool(timeline, sent), () => 0.4).callTool('partbuddy_mechanism', args);
    expect(built.isError).toBeUndefined();
    const text = String(built.content[0]?.text);
    expect(text).toContain(' It closes about the hinge "Lid hinge", whose line PartBuddy took from the design.');
    expect(text).toContain(' What of the hinge "Lid hinge" lies in Lid was made again after the lip, as the hinge made it: the lip fills none of its rooms and cuts none of its knuckles.');
    const spec = lipOf({ ...args, hinge_from: [0, 60.4, 20], hinge_to: [26.4, 60.4, 20] });
    if (typeof spec === 'string') throw new Error(spec);
    const [found] = await builtHinges((commands) => Promise.resolve(commands.map(timeline)), 'Lid');
    const steps = sent.find((batch) => batch.some((step) => step.params.name === 'Lid hinge ○ (2)'));
    expect(steps?.filter((step) => step.command !== 'component.activate')).toEqual([...lipSteps(spec), ...(found?.steps ?? [])]);
    // A lid that sits closed on its box (lip down) takes no line, but its part of the hinge is still made again.
    const closed = String((await withMechanismTool(tool(timeline), () => 0.4).callTool('partbuddy_mechanism', { ...args, from: [1.8, 1.8, 20], to: [24.6, 58.2, 20], up: [0, 0, -1] })).content[0]?.text);
    expect(closed).not.toContain('closes about the hinge');
    expect(closed).toContain('was made again after the lip');
  });

  it('lets the foot reach no further than the room at the wall with the hinge (issue 446)', () => {
    const spec = lipOf({ kind: 'closure', fixed: 'Box', moving: 'Lid', from: [1.8, 62.6, 20], to: [78.2, 119, 20], side: 'y+', hinge_from: [0, 60.4, 20], hinge_to: [80, 60.4, 20] });
    if (typeof spec === 'string') throw new Error(spec);
    const foot = lipSteps(spec).find((step) => step.command === 'sketch.rectangle.two_point');
    expect(foot?.params).toEqual({ p0: ['1.8 mm - 0.2 mm', '62.6 mm'], p1: ['78.2 mm + 0.2 mm', '119 mm + 0.2 mm'] });
  });
});
