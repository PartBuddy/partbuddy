import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { FilamentSteps } from '../src/main/projects/filamentSteps';
import { readParts, writePart } from '../src/main/projects/parts';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** A design whose metadata has an undo history, as SolidCraft's. */
function project() {
  const folder = mkdtempSync(join(tmpdir(), 'partbuddy-filament-'));
  dirs.push(folder);
  const history: Record<string, object>[] = [{}];
  let at = 0;
  const told: unknown[] = [];
  const steps = new FilamentSteps({ folder: () => folder, read: () => Promise.resolve({ documentId: 'doc', metadata: history[at] }), changed: (state) => told.push(state) });
  const apply = (mark?: Record<string, object>) => {
    if (!mark) return Promise.resolve();
    // SolidCraft 0.79.0: "must hold an object".
    if (Object.values(mark).some((value) => typeof value !== 'object')) return Promise.reject(new Error('must hold an object'));
    history.splice(at + 1, Infinity, mark);
    at += 1;
    return Promise.resolve();
  };
  return {
    folder,
    steps,
    told,
    choose: (bodies: string[], filament: string, run = apply) => steps.choose(bodies, filament, ['Box', 'Lid'], run),
    marks: () => at,
    go: (by: number) => {
      at += by;
      steps.follow('doc', history[at]);
    },
    filaments: () => Object.fromEntries(Object.entries(readParts(folder).parts).map(([body, note]) => [body, note.filament])),
  };
}

describe('filament choices as steps of the design', () => {
  it('goes back and on with the design for several bodies, one step or many at once', async () => {
    const { choose, go, filaments, told } = project();
    await choose(['Box', 'Lid'], 'PETG');
    await choose(['Lid'], 'PLA');
    await choose(['Box', 'Lid'], '');
    expect(filaments()).toEqual({ Box: '', Lid: '' });
    go(-1);
    expect(filaments()).toEqual({ Box: 'PETG', Lid: 'PLA' });
    go(-2);
    expect(filaments()).toEqual({ Box: '', Lid: '' });
    go(2);
    expect(filaments()).toEqual({ Box: 'PETG', Lid: 'PLA' });
    expect(told).toHaveLength(6);
  });

  it('takes every copy of a part along, whichever was chosen', async () => {
    const { choose, go, filaments } = project();
    await choose(['Foot (Foot:2)'], 'PETG');
    expect(filaments()).toEqual({ Foot: 'PETG', 'Foot (Foot:2)': 'PETG' });
    await choose(['Foot', 'Foot (Foot:3)'], 'ASA');
    go(-1);
    expect(new Set(Object.values(filaments()))).toEqual(new Set(['PETG']));
    go(-1);
    expect(new Set(Object.values(filaments()))).toEqual(new Set(['']));
  });

  it('keeps the rest of the note and what was typed since', async () => {
    const { folder, choose, go, filaments } = project();
    writePart(folder, 'Box', { quantity: 3, printed: 1, filament: 'PLA black', note: 'top first' }, ['Box', 'Lid']);
    await choose(['Box', 'Lid'], 'PETG');
    writePart(folder, 'Lid', { quantity: 1, printed: 0, filament: 'PETG red', note: '' }, ['Box', 'Lid']);
    go(-1);
    expect(filaments()).toEqual({ Box: 'PLA black', Lid: 'PETG red' });
    expect(readParts(folder).parts.Box).toEqual({ quantity: 3, printed: 1, filament: 'PLA black', note: 'top first' });
  });

  it('leaves no mark for a filament the bodies have already', async () => {
    const { choose, marks } = project();
    await choose(['Box'], 'PETG');
    await choose(['Box'], 'PETG');
    expect(marks()).toBe(1);
  });

  it('follows with the next revision when the list could not be written', async () => {
    const { folder, choose, go, filaments } = project();
    await choose(['Box'], 'PETG');
    // A folder where the new list is written first: the write fails.
    mkdirSync(join(folder, 'parts.json.tmp'));
    expect(() => { go(-1); }).toThrow();
    expect(filaments()).toEqual({ Box: 'PETG' });
    rmSync(join(folder, 'parts.json.tmp'), { recursive: true });
    go(0);
    expect(filaments()).toEqual({ Box: '' });
  });

  it('leaves the parts list alone when the design refuses, and for marks it does not know', async () => {
    const { steps, choose, filaments, told } = project();
    await expect(choose(['Box'], 'PETG', () => Promise.reject(new Error('refused')))).rejects.toThrow('refused');
    expect(filaments()).toEqual({});
    await choose(['Box'], 'PETG');
    steps.follow('doc', { 'io.github.manuelstaggl.partbuddy.filament': { choice: 'unknown' } });
    steps.follow('other', {});
    expect(filaments()).toEqual({ Box: 'PETG' });
    expect(told).toHaveLength(1);
  });
});
