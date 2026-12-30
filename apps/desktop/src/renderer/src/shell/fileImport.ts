import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { platform } from '../platform';
import { useStudio } from '../state/store';
import { useProjectSwitch } from './projectSwitch';
import { failureNotice, withWarnings } from '../ui/failure';

/** The kinds of file PartBuddy imports (B4); the main process checks them again. */
const PROJECT_FILES = /\.(partbuddy|sc|step|stp|stpz|step\.gz|iges|igs|stl|3mf|obj|ply|kicad_pcb|zip)$/i;
const INSERT_FILES = /\.(step|stp|stpz|step\.gz|iges|igs|stl|3mf|obj|ply|kicad_pcb|zip)$/i;

export function importable(name: string): boolean {
  return PROJECT_FILES.test(name);
}

export function insertable(name: string): boolean {
  return INSERT_FILES.test(name);
}

/**
 * Import (B4): a file becomes a new project, or is inserted into the open design. Without a path
 * the main process asks with the open dialog. Shared by the start page, the project menu and
 * dropping a file onto the window.
 */
export function useFileImport(): { asProject: (path?: string) => void; intoDesign: (path?: string) => void; loadScan: () => void } {
  const { t } = useTranslation();
  const run = useProjectSwitch();
  const asProject = useCallback(
    (path?: string) => {
      run(() => platform().project.import(path));
    },
    [run],
  );
  const intoDesign = useCallback(
    (path?: string) => {
      const { setNotice } = useStudio.getState();
      void platform()
        .design.insert(path)
        .then((result) => {
          // A scan says so itself once it is read (scan/useScans.ts).
          if (result.inserted && !result.scan) setNotice(withWarnings({ tone: 'success', text: t('project.inserted', { name: result.name ?? '', count: result.bodies.length }) }, result.warnings, t));
        })
        .catch((error: unknown) => {
          setNotice(failureNotice(error, t));
        });
    },
    [t],
  );
  const loadScan = useCallback(() => {
    void platform()
      .scans.load()
      .catch((error: unknown) => {
        useStudio.getState().setNotice(failureNotice(error, t));
      });
  }, [t]);
  return { asProject, intoDesign, loadScan };
}
