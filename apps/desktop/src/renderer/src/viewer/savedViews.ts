import { useEffect } from 'react';
import type { TFunction } from 'i18next';

import type { SavedView } from '../../../shared/contract';
import { platform } from '../platform';
import { useStudio } from '../state/store';
import { failureNotice } from '../ui/failure';
import { currentCamera } from './lastView';
import { takeShot } from './screenshot';

/** At most nine named views: Alt+1…9 recall them. */
export const MAX_SAVED_VIEWS = 9;

/** Reads the open project's named views whenever another design is on screen. */
export function useSavedViewsLoader(): void {
  const documentId = useStudio((s) => (s.model.status === 'ready' ? s.model.documentId : null));
  useEffect(() => {
    let live = true;
    void platform()
      .project.views()
      .then((views) => {
        if (live) useStudio.getState().setSavedViews(views);
      })
      .catch(() => {
        if (live) useStudio.getState().setSavedViews([]);
      });
    return () => {
      live = false;
    };
  }, [documentId]);
}

/** Keeps `views` in the project; on a failure the list goes back to what the file has. */
function keep(views: SavedView[], t: TFunction): void {
  const { setSavedViews, setNotice } = useStudio.getState();
  setSavedViews(views);
  void platform()
    .project.setViews(views)
    .then(setSavedViews)
    .catch((error: unknown) => {
      console.warn('PartBuddy: saving the named views failed', error);
      setNotice(failureNotice(error, t));
      void platform()
        .project.views()
        .then(setSavedViews)
        .catch(() => undefined);
    });
}

/** The view on screen now under `name`. */
export function captureView(name: string): SavedView {
  const { projection, displayMode, section, extraSections, viewHidden, measurements } = useStudio.getState();
  return { name, ...currentCamera(), projection, displayMode, section: section ?? null, extraSections: section ? [...extraSections] : [], hidden: [...viewHidden], measurements: measurements.flatMap(({ kind, points }) => (kind === 'wall' ? [] : [{ kind, points }])) };
}

/** "View N" with the first N no saved view has. */
export function nextViewName(t: TFunction): string {
  const views = useStudio.getState().savedViews;
  let n = views.length + 1;
  while (views.some((view) => view.name === t('viewer.saved.defaultName', { n }))) n += 1;
  return t('viewer.saved.defaultName', { n });
}

/** Adds a view captured before (named in the save dialog, W5); a tenth replaces nothing and is refused. Gives the name kept. */
export function saveView(view: SavedView, t: TFunction): string | null {
  const views = useStudio.getState().savedViews;
  const name = view.name.trim().slice(0, 80);
  if (views.length >= MAX_SAVED_VIEWS || !name) return null;
  keep([...views, { ...view, name }], t);
  return name;
}

/** Gives the saved view `name` its picture, taken after it was kept; a view renamed or deleted meanwhile goes without. */
export function addThumbnail(name: string, thumbnail: string, t: TFunction): void {
  const views = useStudio.getState().savedViews;
  // The last of that name: the one just added.
  const at = views.map((view) => view.name).lastIndexOf(name);
  if (at < 0) return;
  keep(views.map((view, i) => (i === at ? { ...view, thumbnail } : view)), t);
}

/** A saved view's picture: the view as a screenshot takes it, shrunk to 112 × 72 px from its middle (W5). */
const THUMBNAIL = { width: 112, height: 72 };
export async function viewThumbnail(): Promise<string | undefined> {
  try {
    const png = await takeShot({ factor: 1, transparent: false });
    const bitmap = await createImageBitmap(new Blob([png.slice().buffer], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    canvas.width = THUMBNAIL.width;
    canvas.height = THUMBNAIL.height;
    const context = canvas.getContext('2d');
    if (!context) return undefined;
    context.imageSmoothingQuality = 'high';
    const s = Math.max(THUMBNAIL.width / bitmap.width, THUMBNAIL.height / bitmap.height);
    context.drawImage(bitmap, (THUMBNAIL.width - bitmap.width * s) / 2, (THUMBNAIL.height - bitmap.height * s) / 2, bitmap.width * s, bitmap.height * s);
    bitmap.close();
    return canvas.toDataURL('image/webp', 0.8);
  } catch (error) {
    // The view is saved without one; the menu shows its symbol instead.
    console.warn('PartBuddy: the saved view gets no picture', error);
    return undefined;
  }
}

export function renameView(index: number, name: string, t: TFunction): void {
  const views = useStudio.getState().savedViews;
  const trimmed = name.trim();
  if (!trimmed || views[index]?.name === trimmed) return;
  keep(views.map((view, i) => (i === index ? { ...view, name: trimmed.slice(0, 80) } : view)), t);
}

export function deleteView(index: number, t: TFunction): void {
  keep(useStudio.getState().savedViews.filter((_, i) => i !== index), t);
}

/** Shows a saved view: projection, display mode, section, hidden bodies and its measures at once, the camera moves there. */
export function applyView(view: SavedView): void {
  const state = useStudio.getState();
  state.setProjection(view.projection);
  state.setDisplayMode(view.displayMode);
  state.setSection(view.section);
  if (view.section) state.setExtraSections(view.extraSections ?? []);
  // A body gone since is simply not there to hide.
  state.setViewHidden(view.hidden);
  // A view saved before measures were kept (W5) leaves the ones on screen alone.
  if (view.measurements) state.setMeasurements(view.measurements);
  state.requestCamera(view.position, view.target);
}
