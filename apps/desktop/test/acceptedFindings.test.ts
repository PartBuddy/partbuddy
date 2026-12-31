import type { PrintCheck } from '@partbuddy/geometry';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { ACCEPTED_FINDINGS_FILE, acceptedOf, apartAccepted, findingId, type AcceptedFinding } from '../src/shared/acceptedFindings';
import type { PrintCheckReport } from '../src/shared/contract';
import type { UpstreamTools } from '../src/main/agents/gateProxy';
import { ACCEPT_TOOL, AcceptedKeeper, withAcceptTool } from '../src/main/print/acceptedFindings';
import { printCheckNote } from '../src/main/print/printCheckNote';
import { useStudio } from '../src/renderer/src/state/store';

type Finding = PrintCheckReport['findings'][number];

const overhang = (bodies: string[], area = 40): Finding => ({ kind: 'overhang', severity: 'warn', area, limit: 45, places: bodies.map((body) => ({ body, faces: ['Face1'] })) });
const size: Finding = { kind: 'size', severity: 'block', body: 'Rahmen', size: [400, 300, 50], bed: [256, 256, 256], lying: false };
const floor: Finding = { kind: 'thinWall', severity: 'warn', floor: true, thickness: 0.4, minimum: 0.8, area: 10, places: [{ body: 'Deckel', faces: ['F'] }] };

describe('findings marked as not applicable', () => {
  it('names a finding by kind, severity and what it is about, not by its numbers', () => {
    expect(findingId(overhang(['Rad', 'Deckel']))).toBe('overhang/warn: Deckel, Rad');
    expect(findingId(overhang(['Deckel', 'Rad'], 99))).toBe(findingId(overhang(['Rad', 'Deckel'])));
    expect(findingId(size)).toBe('size/block: Rahmen');
    expect(findingId(floor)).toBe('thinWall.floor/warn: Deckel');
    const posed: Finding = { kind: 'posed', severity: 'warn', joint: 'Scharnier', value: 30, unit: 'deg' };
    expect(findingId(posed)).toBe('posed/warn: Scharnier');
    // A lying boss and a standing arm of one body are two findings; one that stands steeper than when accepted counts again.
    const load = (kind: 'bend' | 'tension', angle = 45): Finding => ({ kind: 'layerLoad', severity: 'warn', load: kind, count: 1, angle, limit: 30, places: [{ body: 'Dose', faces: ['F4:hook'] }] });
    expect(findingId(load('bend'))).toBe('layerLoad.bend/warn: Dose');
    expect(apartAccepted([load('bend'), load('tension')], [acceptedOf(load('bend'), 'so gewollt')]).open).toEqual([load('tension')]);
    expect(apartAccepted([load('bend', 90)], [acceptedOf(load('bend'), 'so gewollt')]).open).toEqual([load('bend', 90)]);
  });

  it('leaves out what is accepted, keeps a finding that names a body nobody accepted it for, and recounts the status', () => {
    const accepted = [acceptedOf(overhang(['Deckel']), 'Stützen nötig, Form vom Nutzer gewollt'), acceptedOf(floor, 'Dünn gewollt')];
    const same = apartAccepted([overhang(['Deckel'], 40.5), floor], accepted);
    expect(same.open).toEqual([]);
    expect(same.status).toBe('ready');
    expect(same.accepted.map((item) => item.reasons[0]?.reason)).toEqual(['Stützen nötig, Form vom Nutzer gewollt', 'Dünn gewollt']);
    const wider = apartAccepted([overhang(['Deckel', 'Rad']), floor], accepted);
    expect(wider.open.map(findingId)).toEqual(['overhang/warn: Deckel, Rad']);
    expect(wider.status).toBe('warn');
    // An accepted warning does not hide a block of the same kind, and a floor is no wall.
    expect(apartAccepted([{ ...overhang(['Deckel']), severity: 'block' }], accepted).status).toBe('block');
    expect(apartAccepted([{ ...floor, floor: false }], [acceptedOf(floor, 'x')]).open).toHaveLength(1);
  });

  it('never leaves out a finding that blocks printing, and brings back one that got worse (night run, 2026-12-11)', () => {
    expect(apartAccepted([size], [{ kind: 'size', severity: 'block', subjects: ['Rahmen'], reason: 'Wird geteilt' }]).status).toBe('block');
    const wall: Finding = { kind: 'thinWall', severity: 'warn', floor: false, thickness: 0.5, minimum: 0.8, area: 10, places: [{ body: 'Schublade 1', faces: ['F'] }] };
    const accepted = [acceptedOf(wall, 'Ursache noch nicht gefunden')];
    expect(accepted[0]?.worst).toBe(-0.5);
    expect(apartAccepted([{ ...wall, thickness: 0.5 }], accepted).status).toBe('ready');
    expect(apartAccepted([{ ...wall, thickness: 0.1 }], accepted).status).toBe('warn');
    expect(apartAccepted([{ ...wall, thickness: 0.7 }], accepted).status).toBe('ready');
    expect(apartAccepted([overhang(['Deckel'], 55)], [acceptedOf(overhang(['Deckel']), 'x')]).status).toBe('warn');
    // An entry from before `worst` holds nothing that has a number, only what has none.
    const old = { ...acceptedOf(wall, 'x'), worst: undefined };
    expect(apartAccepted([wall], [old]).status).toBe('warn');
    const posed: Finding = { kind: 'posed', severity: 'warn', joint: 'Scharnier', value: 30, unit: 'deg' };
    expect(apartAccepted([posed], [acceptedOf(posed, 'gewollt')]).status).toBe('ready');
  });

  it('keeps them in the project folder, replaces one for the same finding, and takes one back', () => {
    const folder = mkdtempSync(join(tmpdir(), 'accepted-'));
    cleanup.push(folder);
    const changes: AcceptedFinding[][] = [];
    const keeper = new AcceptedKeeper({ folder: () => folder, documentId: () => 'd', changed: (list) => changes.push(list), log: () => undefined });
    keeper.accept([acceptedOf(size, 'first')]);
    keeper.accept([acceptedOf(size, 'second'), acceptedOf(floor, 'thin on purpose')]);
    expect(keeper.now().map((entry) => entry.reason)).toEqual(['second', 'thin on purpose']);
    expect(JSON.parse(readFileSync(join(folder, ACCEPTED_FINDINGS_FILE), 'utf8'))).toHaveLength(2);
    const { kind, severity, subjects } = acceptedOf(size, '');
    keeper.take({ kind, severity, subjects });
    expect(keeper.now().map((item) => item.reason)).toEqual(['thin on purpose']);
    expect(changes).toHaveLength(3);
  });

  it('holds them for a design without a folder and writes them once it has one', () => {
    let folder: string | null = null;
    const keeper = new AcceptedKeeper({ folder: () => folder, documentId: () => 'd', changed: () => undefined, log: () => undefined });
    keeper.accept([acceptedOf(size, 'two pieces')]);
    expect(keeper.now()).toHaveLength(1);
    folder = mkdtempSync(join(tmpdir(), 'accepted-'));
    cleanup.push(folder);
    expect(keeper.now()).toHaveLength(1);
    expect(JSON.parse(readFileSync(join(folder, ACCEPTED_FINDINGS_FILE), 'utf8'))).toHaveLength(1);
  });

  it('lets the assistant mark only findings the current check has, and lists them on an empty call', async () => {
    const kept: AcceptedFinding[] = [];
    const upstream: UpstreamTools = { instructions: () => undefined, listTools: () => Promise.resolve([]), callTool: () => Promise.resolve({ content: [] }) };
    const tools = withAcceptTool(upstream, () => Promise.resolve([size, floor]), { accept: (entries) => (kept.push(...entries), kept) }, () => undefined);
    expect((await tools.listTools()).map((tool) => tool.name)).toEqual([ACCEPT_TOOL]);
    const listed = await tools.callTool(ACCEPT_TOOL, { findings: [] });
    expect(listed.content[0]?.text).toBe('Open findings: "size/block: Rahmen", "thinWall.floor/warn: Deckel".');
    const wrong = await tools.callTool(ACCEPT_TOOL, { findings: [{ id: 'size/block: Deckel', reason: 'x' }] });
    expect(wrong.isError).toBe(true);
    expect(kept).toEqual([]);
    const blocking = await tools.callTool(ACCEPT_TOOL, { findings: [{ id: 'size/block: Rahmen', reason: 'Wird geteilt gedruckt' }, { id: 'thinWall.floor/warn: Deckel', reason: 'x' }] });
    expect(blocking.isError).toBe(true);
    expect(blocking.content[0]?.text).toContain('"size/block: Rahmen" blocks printing');
    expect(kept).toEqual([]);
    const done = await tools.callTool(ACCEPT_TOOL, { findings: [{ id: 'thinWall.floor/warn: Deckel', reason: 'Dünn gewollt' }] });
    expect(done.isError).toBeUndefined();
    expect(kept).toEqual([{ kind: 'thinWall.floor', severity: 'warn', subjects: ['Deckel'], reason: 'Dünn gewollt', worst: -0.4 }]);
  });

  it('never leaves assumed sizes out: only the user confirms them (2026-12-31)', async () => {
    const assumed: PrintCheckReport['findings'][number] = { kind: 'assumed', severity: 'warn', parameters: [{ name: 'tiefe', label: 'Tiefe', value: 8, unit: 'mm' }] };
    expect(findingId(assumed)).toBe('assumed/warn: tiefe');
    expect(apartAccepted([assumed], [acceptedOf(assumed, 'passt schon')])).toEqual({ open: [assumed], status: 'warn', accepted: [] });
    const upstream: UpstreamTools = { instructions: () => undefined, listTools: () => Promise.resolve([]), callTool: () => Promise.resolve({ content: [] }) };
    const tools = withAcceptTool(upstream, () => Promise.resolve([assumed]), { accept: () => { throw new Error('marked'); } }, () => undefined);
    const refused = await tools.callTool(ACCEPT_TOOL, { findings: [{ id: 'assumed/warn: tiefe', reason: 'passt schon' }] });
    expect(refused.isError).toBe(true);
    expect(refused.content[0]?.text).toContain('Only the user confirms them');
  });

  it('still says what was not checked and which pose prints once a finding is left out', () => {
    const wall = { kind: 'thinWall', severity: 'warn', floor: true, thickness: 0.4, minimum: 0.8, area: 10, places: [{ body: 'Deckel', faces: ['F'] }], box: null } as const;
    const notes = { loadsSkipped: [{ kind: 'boss', body: 'Dose' }], rested: [{ joint: 'Scharnier', value: 180, unit: 'deg' as const }] };
    useStudio.getState().setPrintCheck({ documentId: 'd', revision: 3, result: { status: 'warn', findings: [wall], ...notes } as unknown as PrintCheck });
    useStudio.getState().setAcceptedFindings([acceptedOf(floor, 'so gewollt')]);
    expect(useStudio.getState().printCheck?.result).toEqual({ status: 'ready', findings: [], ...notes });
  });

  it('gives each finding its id in partbuddy_view, and says how many are left out', () => {
    const report: PrintCheckReport = { status: 'warn', findings: [floor], nozzle: 0.4, revision: 3, accepted: 2 };
    const note = printCheckNote(report, true);
    expect(note).toContain('- id "thinWall.floor/warn: Deckel": warning: floors or lids');
    expect(note).toContain('2 findings are marked as not applicable');
    expect(printCheckNote(report)).not.toContain('- id ');
  });
});

const cleanup: string[] = [];
afterEach(() => {
  for (const folder of cleanup.splice(0)) rmSync(folder, { recursive: true, force: true });
});
