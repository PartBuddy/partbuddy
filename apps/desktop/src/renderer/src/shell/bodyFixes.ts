import { useTranslation } from 'react-i18next';
import { platform } from '../platform';
import { useStudio } from '../state/store';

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
        if (!result.ok) setNotice({ tone: 'danger', text: t('structure.repairRefused', { name: body, detail: result.detail.slice(0, 200) }) });
        else setNotice(result.closed ? { tone: 'success', text: t('structure.repairDone', { name: body }) } : { tone: 'info', text: t('structure.repairOpen', { name: body }) });
      })
      .catch((error: unknown) => {
        setNotice({ tone: 'danger', text: t('actions.failed', { detail: (error as Error).message.slice(0, 200) }) });
      });
}

/** "Convert to faces" a mesh body (B4, `mesh.convert`, closed meshes only), from the structure tree and the chat's buttons. */
export function useConvertMesh(): (body: string) => Promise<void> {
  const { t, i18n } = useTranslation();
  const setNotice = useStudio((s) => s.setNotice);
  return (body) =>
    platform()
      .design.convertMesh(body)
      .then((result) => {
        // The volume's change, so a conversion that lost or added material shows (audit S-28).
        if (result.ok) {
          const count = new Intl.NumberFormat(i18n.language);
          const reduced = result.reduced ? ` ${t('structure.convertReduced', { from: count.format(result.reduced.from), to: count.format(result.reduced.to), name: result.reduced.body })}` : '';
          setNotice({ tone: 'success', text: t('structure.convertDone', { name: result.reduced?.body ?? body }) + reduced + (result.change === undefined ? '' : ` ${t('structure.convertChange', { change: new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2, signDisplay: 'exceptZero' }).format(result.change) })}`) });
        } else if (result.reason === 'openMesh') setNotice({ tone: 'danger', text: t('structure.openMesh', { name: body }) });
        else setNotice({ tone: 'danger', text: t('actions.failed', { detail: result.detail.slice(0, 200) }) });
      })
      .catch((error: unknown) => {
        setNotice({ tone: 'danger', text: t('actions.failed', { detail: (error as Error).message.slice(0, 200) }) });
      });
}
