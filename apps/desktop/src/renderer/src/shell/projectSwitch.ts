import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { beforeProjectSwitch } from '../assistant/useAssistantBridge';
import { useStudio } from '../state/store';
import { failureNotice, withWarnings } from '../ui/failure';

/**
 * Runs a project action that switches the design (new, open, import, duplicate, trash): the
 * conversation is saved first, the start page closes once the next project is open, and a failure
 * shows as a notice. `then` runs once the next project is open. Shared by the project menu and the start page (B2, B3).
 */
export function useProjectSwitch(): (work: () => Promise<unknown>, then?: () => void) => void {
  const { t, i18n } = useTranslation();
  return useCallback(
    (work: () => Promise<unknown>, then?: () => void) => {
      void beforeProjectSwitch()
        .then(work)
        .then((result) => {
          // A cancelled dialog leaves everything as it was, the start page included.
          const cancelled = typeof result === 'object' && result !== null && 'opened' in result && result.opened === false;
          if (!cancelled) useStudio.getState().setHomeOpen(false);
          if (typeof result === 'object' && result !== null && 'imported' in result && result.imported === true && !('scan' in result)) {
            // A mesh has no sizes to change: the notice says how to go on and stays until it is read (usability U-14).
            const mesh = 'mesh' in result && result.mesh === true;
            // Its size as it came in, so a file in the wrong unit shows at once (audit D44).
            const size = 'size' in result && Array.isArray(result.size) ? ` ${t('project.importedSize', { size: (result.size as number[]).map((value) => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(value)).join(' × ') })}` : '';
            const warnings = 'warnings' in result && Array.isArray(result.warnings) ? (result.warnings as string[]) : [];
            // What SolidCraft says of an imported design's file is on screen already (useMirror) and weighs more than the success.
            if (useStudio.getState().connection.openWarnings) return;
            useStudio.getState().setNotice(withWarnings(mesh ? { tone: 'info', text: t('project.importedMesh') + size } : { tone: 'success', text: t('project.imported') }, warnings, t));
          }
        })
        .then(then)
        .catch((error: unknown) => {
          useStudio.getState().setNotice(failureNotice(error, t));
        });
    },
    [t, i18n.language],
  );
}
