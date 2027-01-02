import { useTranslation } from 'react-i18next';

import { OfferActions } from '../commands/OfferActions';
import { keyLabel } from '../commands/registry';
import { useStudio } from '../state/store';
import { dragAction, navigationKeys, type DragAction } from '../viewer/navigation';
import { selectionLabel, selectionName, selectionOf } from '../viewer/viewState';
import { TextTip, tipTextClass } from '../ui/Tooltip';
import { barGroup } from './barGroup';
import { ConnectionStatus } from './ConnectionStatus';
import { useShownLayout } from './layout';
import { useShownName } from './shownName';

const group = `${barGroup} shrink-0 gap-3`;

/**
 * The status bar after the target picture (UI 2027, A11): connection | bodies and faces | selection or how to pick |
 * the offer, then the print check's material | unit on the right. On a narrow window the hint goes first, then the offer (SH-372). The
 * material is only shown here: it and the printer are chosen in the print check's popover (A17).
 */
export function StatusBar() {
  const { t, i18n } = useTranslation();
  const model = useStudio((s) => s.model);
  const selection = useStudio((s) => s.selection);
  // On the start page no part is shown: only the connection (polish round 3, A11).
  const homeOpen = useStudio((s) => s.homeOpen);
  const hover = useStudio((s) => s.hover);
  const latency = useStudio((s) => s.latency);
  // What the print check calculates with, and said so: a body's own filament changes nothing in it (Manuel, 2027-01-02).
  const material = useStudio((s) => s.print?.material.name);
  const navigation = useStudio((s) => s.navigation);
  const shownName = useShownName();
  // The open assistant shows the same offers above its input: one call to the same step is enough (A17 review).
  const chatOpen = useShownLayout().shown.assistant.open;
  // Another program's navigation (B14) names its own buttons; PartBuddy's keeps the short sentence.
  const gesture = (action: DragAction) => (navigationKeys(navigation, action)[0] ?? []).map((key) => keyLabel(key, t)).join('+');
  // Where a left drag does not move the view, it draws a selection frame (B14): the hint names it too.
  const frames = dragAction(navigation, 'left', { shiftKey: false, ctrlKey: false, metaKey: false }) === null;
  const viewHint =
    navigation === 'partbuddy'
      ? null
      : t(frames ? 'viewer.hintNavigationFrame' : 'viewer.hintNavigation', { frame: keyLabel('drag', t), rotate: gesture('rotate'), pan: gesture('pan'), zoom: gesture('zoom') });
  const number = new Intl.NumberFormat(i18n.language);
  const focus = hover ?? selection;
  const bodies = model.status === 'ready' ? model.bodies : [];
  const sketches = model.status === 'ready' ? model.sketches : [];
  const editing = sketches.find((sketch) => sketch.active);
  const focused = selectionOf(model, focus);
  const focusName = focused ? selectionName(focused) : undefined;
  const focusLabel = focused ? `${selectionLabel(t, focused)} · ${focused.body}` : undefined;
  const faces = bodies.reduce((sum, body) => sum + body.model.table.faces.length, 0);
  const triangles = bodies.reduce((sum, body) => sum + body.model.triangleFaces.length, 0);
  const shown = bodies.length > 0 || sketches.length > 0;

  return (
    // The last F6 region of the work area (UI 2027, A10).
    <footer
      data-region="status"
      tabIndex={-1}
      aria-label={t('layout.status')}
      className="@container flex h-statusbar shrink-0 items-center gap-3 overflow-hidden whitespace-nowrap border-t border-border bg-surface px-3 text-sm text-text-muted tabular-nums outline-none focus-visible:focus-ring-inset"
    >
      <ConnectionStatus />
      {homeOpen ? null : (
        <>
          {shown ? (
            <span className={group}>
              {bodies.length > 0 ? (
                <TextTip label={t('status.details', { triangles: number.format(triangles), ms: latency ? latency.mirrorMs + latency.parseMs : 0 })}>
                  <span className={tipTextClass} data-testid="mesh-summary" data-revision={model.status === 'ready' ? model.revision : undefined}>
                    {t('status.mesh', { bodies: bodies.length, faces })}
                  </span>
                </TextTip>
              ) : null}
              {sketches.length > 0 ? (
                <span data-testid="sketch-summary">
                  {editing ? t('status.sketchesEditing', { count: sketches.length, name: shownName(editing.name) }) : t('status.sketches', { count: sketches.length })}
                </span>
              ) : null}
            </span>
          ) : null}
          {focusName ? (
            <span className={`${barGroup} gap-3`}>
              <TextTip label={focusName}>
                <span className={`min-w-0 truncate ${tipTextClass}`} data-testid="focus-name" data-name={focusName}>
                  {focusLabel}
                </span>
              </TextTip>
            </span>
          ) : shown ? (
            // How to select and move the view, once there is something to pick; the first to go when the window narrows.
            <span className={`${barGroup} gap-3 @max-5xl:hidden`}>
              <TextTip label={viewHint ?? t('viewer.hint')}>
                <span className={`min-w-0 truncate ${tipTextClass}`} data-testid="view-hint">
                  {viewHint ?? t('viewer.hintShort')}
                </span>
              </TextTip>
            </span>
          ) : null}
          {/* Empty when nothing helps now; the second to go. */}
          {chatOpen ? null : (
            <span className={`${group} empty:hidden @max-4xl:hidden`}>
              <OfferActions place="status" />
            </span>
          )}
          <span aria-hidden className="flex-1" />
          {material ? (
            <span className={group}>
              <TextTip label={t('status.materialTitle')}>
                <span className={tipTextClass} data-testid="status-material">
                  {t('status.material', { material })}
                </span>
              </TextTip>
            </span>
          ) : null}
          <span className={group}>
            <TextTip label={t('status.unitsTitle')}>
              <span className={tipTextClass}>{t('status.units')}</span>
            </TextTip>
          </span>
        </>
      )}
    </footer>
  );
}
