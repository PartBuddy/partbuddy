import type { TFunction } from 'i18next';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { platform } from '../platform';
import { useStudio, type Notice } from '../state/store';
import { useProjectSwitch } from './projectSwitch';
import { failureKind, failureNotice, noticeOfSeveral, rawMessage, withWarnings } from '../ui/failure';

/** The kinds of file PartBuddy imports (B4); the main process checks them again. */
const PROJECT_FILES = /\.(partbuddy|sc|step|stp|stpz|step\.gz|iges|igs|stl|3mf|obj|ply|kicad_pcb|zip)$/i;
const INSERT_FILES = /\.(step|stp|stpz|step\.gz|iges|igs|stl|3mf|obj|ply|kicad_pcb|zip)$/i;

export function importable(name: string): boolean {
  return PROJECT_FILES.test(name);
}

export function insertable(name: string): boolean {
  return INSERT_FILES.test(name);
}

interface Refused {
  name: string;
  why: string;
}

/** Of several files the ones that did not come in, and what to do where that is the same for all. */
function refusedNotice(refused: Refused[], t: TFunction): Notice {
  const [kind, ...more] = new Set(refused.map(({ why }) => failureKind(why)));
  const text = t('project.notInserted', { names: refused.map(({ name }) => name).join(', ') });
  return { tone: 'danger', text: kind && more.length === 0 ? `${text} ${t(`errors.kind.${kind}`)}` : text, detail: refused.map(({ name, why }) => `${name}: ${why}`).join('\n').slice(0, 2000) };
}

/**
 * Import (B4): a file becomes a new project, or is inserted into the open design. Without a path
 * the main process asks with the open dialog. Shared by the start page, the project menu and
 * dropping files onto the window: of several the first becomes the project, the others go into it.
 */
export function useFileImport(): { asProject: (path?: string, others?: string[]) => void; intoDesign: (paths?: string[]) => void; loadScan: () => void } {
  const { t } = useTranslation();
  const run = useProjectSwitch();
  const intoDesign = useCallback(
    (paths?: string[]) => {
      const { setNotice } = useStudio.getState();
      const insert = async () => {
        if (!paths || paths.length < 2) {
          const result = await platform().design.insert(paths?.[0]);
          // A scan says so itself once it is read (scan/useScans.ts).
          if (result.inserted && !result.scan) setNotice(withWarnings({ tone: 'success', text: t('project.inserted', { name: result.name ?? '', count: result.bodies.length }) }, result.warnings, t));
          return;
        }
        const [bodies, warnings, refused]: [number[], string[], Refused[]] = [[], [], []];
        for (const [i, path] of paths.entries()) {
          const name = path.replace(/^.*[\\/]/, '');
          try {
            const result = await platform().design.insert(path, paths.slice(i + 1));
            if (!result.inserted || result.scan) continue;
            bodies.push(result.bodies.length);
            warnings.push(...(result.warnings ?? []).map((warning) => `${name}: ${warning}`));
          } catch (error) {
            // The others still go in.
            refused.push({ name, why: rawMessage(error) });
          }
        }
        if (refused.length > 0) noticeOfSeveral(refusedNotice(refused, t));
        else if (bodies.length > 0) noticeOfSeveral(withWarnings({ tone: 'success', text: t('project.insertedAll', { files: bodies.length, count: bodies.reduce((sum, count) => sum + count, 0) }) }, warnings, t));
      };
      void insert().catch((error: unknown) => {
        setNotice(failureNotice(error, t));
      });
    },
    [t],
  );
  const asProject = useCallback(
    (path?: string, others: string[] = []) => {
      run(() => platform().project.import(path, others), () => {
        if (others.length > 0) intoDesign(others);
      });
    },
    [run, intoDesign],
  );
  const loadScan = useCallback(() => {
    void platform()
      .scans.load()
      .then(({ refused }) => {
        if (refused.length > 0) noticeOfSeveral(refusedNotice(refused, t));
      })
      .catch((error: unknown) => {
        useStudio.getState().setNotice(failureNotice(error, t));
      });
  }, [t]);
  return { asProject, intoDesign, loadScan };
}
