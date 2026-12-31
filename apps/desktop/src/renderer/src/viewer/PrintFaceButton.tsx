import { IconPrinter } from '@tabler/icons-react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton, TooltipTrigger } from 'react-aria-components';

import { platform } from '../platform';
import { useStudio, type BodyModel, type Pick } from '../state/store';
import { buttonClass } from '../ui/Button';
import { TipArrow, TipSurface, TOOLTIP_OFFSET, tooltipClass } from '../ui/Tooltip';
import { failureNotice } from '../ui/failure';

/** The one picked flat face a print face can go on, with its body; null otherwise. A standard part is bought, not printed. */
export function printFaceOf(bodies: BodyModel[], picks: Pick[]): { body: BodyModel; pick: Extract<Pick, { kind: 'face' }> } | null {
  const [pick] = picks;
  if (picks.length !== 1 || pick?.kind !== 'face') return null;
  const body = bodies[pick.body];
  if (!body?.model.table.faces[pick.face]?.planeNormal) return null;
  const model = useStudio.getState().model;
  if (model.status === 'ready' && model.structure.standardParts?.includes(body.name)) return null;
  return { body, pick };
}

/** Sets SolidCraft's print face on that face and says so (the dock's button and the 3D view's menu). */
export function setPrintFace({ body, pick }: NonNullable<ReturnType<typeof printFaceOf>>, t: TFunction): void {
  const name = body.model.table.faces[pick.face]?.name;
  void platform()
    .design.setPrintFace(body.name, pick.point, name)
    .then(() => {
      useStudio.getState().setPrintFaces({ ...useStudio.getState().printFaces, [body.name]: name ?? '' });
      useStudio.getState().setNotice({ tone: 'success', text: t('printFace.done', { name: body.name }) });
    })
    .catch((error: unknown) => {
      useStudio.getState().setNotice(failureNotice(error, t));
    });
}

/**
 * "Print on this face" at one picked flat face (plan step B8): SolidCraft's own print face
 * (`body.print_face`), which its slicer export lays down at Z = 0. PartBuddy adds no orientation
 * logic of its own.
 */
export function PrintFaceButton({ bodies, picks, busy }: { bodies: BodyModel[]; picks: Pick[]; busy: boolean }) {
  const { t } = useTranslation();
  const target = printFaceOf(bodies, picks);
  if (!target) return null;
  return (
    <TooltipTrigger delay={500} closeDelay={0}>
      <AriaButton
        isDisabled={busy}
        onPress={() => {
          setPrintFace(target, t);
        }}
        className={`self-start ${buttonClass('secondary', 'sm')}`}
        data-testid="action-print-face"
      >
        <IconPrinter className="size-icon-sm" aria-hidden />
        {t('printFace.action')}
      </AriaButton>
      <TipSurface placement="top" offset={TOOLTIP_OFFSET} className={tooltipClass}>
        <TipArrow />
        {t('printFace.hint')}
      </TipSurface>
    </TooltipTrigger>
  );
}
