import { useTranslation } from 'react-i18next';

import { OfferActions } from '../commands/OfferActions';
import { MaterialMenu } from '../print/MaterialMenu';
import { PrintCheckChip } from '../print/PrintCheckChip';
import { useStudio } from '../state/store';
import { selectionLabel, selectionName, selectionOf } from '../viewer/viewState';
import { TextTip, tipTextClass } from '../ui/Tooltip';

export function StatusBar() {
  const { t, i18n } = useTranslation();
  const model = useStudio((s) => s.model);
  const selection = useStudio((s) => s.selection);
  // On the start page no part is shown: no counts of bodies and faces, no hints how to pick (polish round 3).
  const homeOpen = useStudio((s) => s.homeOpen);
  const hover = useStudio((s) => s.hover);
  const latency = useStudio((s) => s.latency);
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

  return (
    // The last F6 region of the work area (UI 2027, A10).
    <footer
      data-region="status"
      tabIndex={-1}
      aria-label={t('layout.status')}
      className="flex h-statusbar shrink-0 items-center gap-4 overflow-hidden whitespace-nowrap border-t border-border bg-surface px-3 text-xs text-text-muted outline-none focus-visible:focus-ring-inset"
    >
      {homeOpen ? null : (
        <>
          <TextTip label={t('status.unitsTitle')}>
            <span className={tipTextClass}>{t('status.units')}</span>
          </TextTip>
          <MaterialMenu />
          <PrintCheckChip />
          <OfferActions place="status" />
        </>
      )}
      {bodies.length > 0 && !homeOpen ? (
        <TextTip label={t('status.details', { triangles: number.format(triangles), ms: latency ? latency.mirrorMs + latency.parseMs : 0 })}>
          <span className={tipTextClass} data-testid="mesh-summary" data-revision={model.status === 'ready' ? model.revision : undefined}>
            {t('status.mesh', { bodies: bodies.length, faces })}
          </span>
        </TextTip>
      ) : null}
      {sketches.length > 0 && !homeOpen ? (
        <span data-testid="sketch-summary">
          {editing
            ? t('status.sketchesEditing', { count: sketches.length, name: editing.name })
            : t('status.sketches', { count: sketches.length })}
        </span>
      ) : null}
      {homeOpen ? null : focusName ? (
        <span className="min-w-0 truncate tabular-nums" title={focusName} data-testid="focus-name" data-name={focusName}>
          {focusLabel}
        </span>
      ) : (
        // The hint how to select and move the view lives here, not on top of the part.
        <TextTip label={t('viewer.hint')}>
          <span className={`truncate ${tipTextClass}`} data-testid="view-hint">
            {t('viewer.hintShort')}
          </span>
        </TextTip>
      )}
    </footer>
  );
}
