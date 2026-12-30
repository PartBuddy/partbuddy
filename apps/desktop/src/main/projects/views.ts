import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { savedViewSchema, type SavedView } from '../../shared/contract';

/**
 * Named views of a project (UI 2027 B9, as Onshape's named views): camera, projection, display mode, section and the
 * bodies hidden in the view, in `views.json` next to the design. Alt+1…9 recall them, so there are at most nine.
 */

export const VIEWS_FILE = 'views.json';
export const MAX_VIEWS = 9;

/** The saved views; a project without the file, or with a broken one, has none. Bad entries are left out. */
export function readViews(folder: string): SavedView[] {
  try {
    const raw: unknown = JSON.parse(readFileSync(join(folder, VIEWS_FILE), 'utf8'));
    const list = typeof raw === 'object' && raw !== null && Array.isArray((raw as { views?: unknown }).views) ? (raw as { views: unknown[] }).views : [];
    return list.flatMap((entry) => {
      const parsed = savedViewSchema.safeParse(entry);
      return parsed.success ? [parsed.data] : [];
    }).slice(0, MAX_VIEWS);
  } catch {
    return [];
  }
}

/** Replaces the saved views in one step. */
export function writeViews(folder: string, views: SavedView[]): SavedView[] {
  const file = join(folder, VIEWS_FILE);
  writeFileSync(`${file}.tmp`, `${JSON.stringify({ schema: 1, views: views.slice(0, MAX_VIEWS) }, null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
  return readViews(folder);
}
