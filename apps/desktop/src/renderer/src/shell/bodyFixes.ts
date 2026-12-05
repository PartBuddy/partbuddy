import { useTranslation } from 'react-i18next';
import { platform } from '../platform';
import { useStudio } from '../state/store';
import { failureNotice } from '../ui/failure';

/**
 * "Repair" an imported part the print check finds open (audit S-25, `body.repair`): SolidCraft sews its gaps and patches
 * its holes, one undoable step. From the structure tree and the buttons above the chat; the result comes as a notice.
 */
export function useRepairBody(): (body: string) => Promise<void> {
  const { t } = useTranslation();
  const setNotice = useStudio((s) => s.setNotice);
  return (body) =>
    platform()
      .design.repairBody(body)
      .then((result) => {
        if (!result.ok) setNotice({ tone: 'danger', text: t('structure.repairRefused', { name: body }), detail: result.detail });
        else setNotice(result.closed ? { tone: 'success', text: t('structure.repairDone', { name: body }) } : { tone: 'info', text: t('structure.repairOpen', { name: body }) });
      })
      .catch((error: unknown) => {
        setNotice(failureNotice(error, t));
      });
}

/** "Convert to faces" a mesh body (B4, `mesh.convert`, closed meshes only), from the structure tree and the chat's buttons. */
export function useConvertMesh(): (body: string) => Promise<void> {
  const { t, i18n } = useTranslation();
  const setNotice = useStudio((s) => s.setNotice);
  const repair = useRepairBody();
  return (body) =>
    platform()
      .design.convertMesh(body)
      .then((result) => {
        // The volume's change, so a conversion that lost or added material shows (audit S-28).
        if (result.ok) {
          const count = new Intl.NumberFormat(i18n.language);
          const reduced = result.reduced ? ` ${t('structure.convertReduced', { from: count.format(result.reduced.from), to: count.format(result.reduced.to), name: result.reduced.body })}` : '';
          setNotice({ tone: 'success', text: t('structure.convertDone', { name: result.reduced?.body ?? body }) + reduced + (result.change === undefined ? '' : ` ${t('structure.convertChange', { change: new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2, signDisplay: 'exceptZero' }).format(result.change) })}`) });
        } else if (result.reason === 'openMesh')
          // The way on in the notice itself (audit SH-419): repair closes it, then it converts.
          setNotice({ tone: 'warning', text: t('structure.openMesh', { name: body }), action: { label: t('structure.repair', { name: body }), testId: 'notice-repair', run: () => void repair(body) } });
        else setNotice(failureNotice(new Error(result.detail), t));
      })
      .catch((error: unknown) => {
        setNotice(failureNotice(error, t));
      });
}
