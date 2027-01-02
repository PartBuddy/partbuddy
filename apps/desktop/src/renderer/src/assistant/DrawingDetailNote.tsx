import { IconAlertTriangle, IconChevronDown } from '@tabler/icons-react';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';

import { thinnestLine } from '@partbuddy/geometry';

import { detailCoarse, drawingDetail, type DetailBuild, type DrawingDetail } from '../../../shared/drawingDetail';
import type { Drawing } from '../../../shared/svgDrawing';
import { useStudio } from '../state/store';
import { buttonClass, pressable } from '../ui/Button';
import { markedPicture } from './drawing';

/** Quiet time after a change of the width before the check runs (up to a few hundred ms on a large drawing). */
const CHECK_DELAY_MS = 300;

/**
 * A warning under an SVG drawing when parts of it are narrower than the printer's nozzle at the
 * chosen width: first how many and the width from which all print, the narrowest and why under "Details"
 * (AS-228, UI 2027 A15b), a button to take that width and, where the caller can show a picture, one to see the
 * places marked.
 */
export function DrawingDetailNote({ drawing, width, build, most, onWiden, onShow }: { drawing: Drawing | null; width: number; build?: DetailBuild; /** The widest it may get: a width past it is not offered. */ most?: number; onWiden: (width: number) => void; onShow?: (png: Uint8Array) => void }) {
  const { t } = useTranslation();
  const nozzle = useStudio((s) => s.print?.printer.nozzle ?? 0.4);
  // The last check with its drawing: while the width is typed it stays up, another drawing hides it.
  const [why, setWhy] = useState(false);
  const whyId = useId();
  const [checked, setChecked] = useState<{ drawing: Drawing; detail: DrawingDetail | null; coarse: number | null } | null>(null);
  const detail = checked && checked.drawing === drawing ? checked.detail : null;
  const coarse = checked && checked.drawing === drawing ? checked.coarse : null;

  useEffect(() => {
    if (!drawing) return;
    const timer = setTimeout(() => {
      setChecked({ drawing, detail: drawingDetail(drawing, width, nozzle, build), coarse: detailCoarse(drawing, width, nozzle) });
    }, CHECK_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [drawing, width, nozzle, build]);

  // A raster too coarse to tell the finest places is said, also when it found none (audit T52).
  const coarseNote = coarse === null ? null : (
    <p className="text-sm text-text-muted" data-testid="drawing-detail-coarse">
      {t('drawingDetail.coarse', { mmPerPx: coarse, gap: thinnestLine(nozzle) })}
    </p>
  );
  if (!drawing) return null;
  if (!detail) return coarseNote;
  return (
    <div className="flex flex-col gap-1 text-sm" role="status" data-testid="drawing-detail">
      <p className="flex items-start gap-1 text-warning">
        <IconAlertTriangle className="mt-hairline size-icon-sm shrink-0" aria-hidden />
        <span className="tabular-nums">{t('drawingDetail.fineShort', { places: detail.places, nozzle, fineFrom: detail.fineFrom })}</span>
      </p>
      <p id={whyId} hidden={!why} className="text-text-muted tabular-nums" data-testid="drawing-detail-why">
        {t('drawingDetail.fineWhy', { thinnest: detail.thinnest, stroke: detail.stroke, gap: detail.gap })}
      </p>
      {coarseNote}
      <div className="flex flex-wrap gap-1">
        {most !== undefined && detail.fineFrom > most ? null : (
          <AriaButton onPress={() => onWiden(detail.fineFrom)} className={buttonClass('secondary', 'sm')} data-testid="drawing-detail-widen">
            {t('drawingDetail.widen', { width: detail.fineFrom })}
          </AriaButton>
        )}
        {onShow ? (
          <AriaButton
            onPress={() => {
              void markedPicture(drawing, width, detail.mask).then(onShow);
            }}
            className={buttonClass('quiet', 'sm')}
            data-testid="drawing-detail-show"
          >
            {t('drawingDetail.show')}
          </AriaButton>
        ) : null}
        <AriaButton
          aria-expanded={why}
          aria-controls={whyId}
          onPress={() => {
            setWhy(!why);
          }}
          className={`${buttonClass('quiet', 'sm')} ${pressable}`}
          data-testid="drawing-detail-details"
        >
          {t('errors.details')}
          <IconChevronDown className={`size-icon-sm transition-transform ${why ? 'rotate-180' : ''}`} aria-hidden />
        </AriaButton>
      </div>
    </div>
  );
}
