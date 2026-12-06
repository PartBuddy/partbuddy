import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import type { SavedView } from '../src/shared/contract';
import { MAX_VIEWS, readViews, writeViews } from '../src/main/projects/views';
import { sameView } from '../src/renderer/src/viewer/lastView';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});
function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'partbuddy-views-'));
  dirs.push(dir);
  return dir;
}
const view = (name: string): SavedView => ({
  name,
  position: [10, -20, 30],
  target: [0, 0, 5],
  projection: 'orthographic',
  displayMode: 'xray',
  section: { axis: 'z', position: 0.4, flip: true },
  hidden: ['Lid'],
});

describe('named views (UI 2027 B9)', () => {
  it('has none in an old project or with a broken file', () => {
    const dir = folder();
    expect(readViews(dir)).toEqual([]);
    writeFileSync(join(dir, 'views.json'), 'not json');
    expect(readViews(dir)).toEqual([]);
  });

  it('keeps camera, projection, display mode, section and hidden bodies, and leaves bad entries out', () => {
    const dir = folder();
    expect(writeViews(dir, [view('Front'), view('Inside')])).toEqual([view('Front'), view('Inside')]);
    writeFileSync(join(dir, 'views.json'), JSON.stringify({ schema: 1, views: [view('Front'), { name: '', position: [0] }, { ...view('Odd'), extra: 1 }] }));
    expect(readViews(dir)).toEqual([view('Front')]);
  });

  it('keeps at most nine', () => {
    const dir = folder();
    expect(writeViews(dir, Array.from({ length: 12 }, (_, i) => view(`V${String(i)}`)))).toHaveLength(MAX_VIEWS);
  });
});

describe('saved views with a picture, marked when on screen (UI 2027 W5)', () => {
  it('keeps a small picture and refuses anything but an image data URL', () => {
    const dir = folder();
    const pictured = { ...view('Front'), thumbnail: 'data:image/webp;base64,UklGRh4AAABXRUJQ' };
    expect(writeViews(dir, [pictured])).toEqual([pictured]);
    writeFileSync(join(dir, 'views.json'), JSON.stringify({ schema: 1, views: [{ ...view('Bad'), thumbnail: 'https://example.com/a.png' }] }));
    expect(readViews(dir)).toEqual([]);
  });

  it('knows the view on screen within a thousandth of the distance, with the same projection and display mode', () => {
    const saved = view('Front');
    const now = { position: [10, -20, 30.02], target: [0, 0, 5], projection: 'orthographic', displayMode: 'xray' };
    expect(sameView(saved, now)).toBe(true);
    expect(sameView(saved, { ...now, position: [10, -20, 31] })).toBe(false);
    expect(sameView(saved, { ...now, projection: 'perspective' })).toBe(false);
    expect(sameView(saved, { ...now, displayMode: 'shaded' })).toBe(false);
  });
});
