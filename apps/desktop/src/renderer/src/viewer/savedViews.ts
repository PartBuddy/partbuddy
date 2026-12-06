import { useEffect } from 'react';
import type { TFunction } from 'i18next';

import type { SavedView } from '../../../shared/contract';
import { platform } from '../platform';
import { useStudio } from '../state/store';
import { failureNotice } from '../ui/failure';
import { currentCamera } from './lastView';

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
function captureView(name: string): SavedView {
  const { projection, displayMode, section, extraSections, viewHidden } = useStudio.getState();
  return { name, ...currentCamera(), projection, displayMode, section: section ?? null, extraSections: section ? [...extraSections] : [], hidden: [...viewHidden] };
}

/** Saves the view on screen as "View N" (renamed in the views dialog); a tenth replaces nothing and is refused. */
export function saveCurrentView(t: TFunction): void {
  const views = useStudio.getState().savedViews;
  if (views.length >= MAX_SAVED_VIEWS) return;
  let n = views.length + 1;
  while (views.some((view) => view.name === t('viewer.saved.defaultName', { n }))) n += 1;
  keep([...views, captureView(t('viewer.saved.defaultName', { n }))], t);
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

/** Shows a saved view: projection, display mode, section and hidden bodies at once, the camera moves there. */
export function applyView(view: SavedView): void {
  const state = useStudio.getState();
  state.setProjection(view.projection);
  state.setDisplayMode(view.displayMode);
  state.setSection(view.section);
  if (view.section) state.setExtraSections(view.extraSections ?? []);
  // A body gone since is simply not there to hide.
  state.setViewHidden(view.hidden);
  state.requestCamera(view.position, view.target);
}
