import { IconChevronDown, IconCopy, IconFileExport, IconFileImport, IconFilePlus, IconFolderOpen, IconFolderSearch, IconPackageImport, IconPencil, IconScanCube, IconTrash } from '@tabler/icons-react';
import type { TFunction } from 'i18next';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton, MenuTrigger } from 'react-aria-components';

import type { ProjectInfo } from '../../../shared/contract';
import { beforeProjectSwitch } from '../assistant/useAssistantBridge';
import { useCommand } from '../commands/useCommand';
import { platform, revealKey } from '../platform';
import { useStudio } from '../state/store';
import { Button } from '../ui/Button';
import { useFileImport } from './fileImport';
import { useProjectSwitch } from './projectSwitch';
import { TextField } from '../ui/Field';
import { Menu, MenuItem, MenuPopover, MenuSection } from '../ui/Menu';
import { Dialog } from '../ui/Dialog';
import { failureNotice, failureText } from '../ui/failure';

/**
 * The project of the open design in the title bar (B2, decided 2026-11-05): its name, and a menu to
 * start a new project, open one, rename, duplicate, show it in Explorer or move it to the recycle
 * bin. Every switch saves first; the conversation goes with the project. Works while PartBuddy runs
 * SolidCraft without a window.
 */
export function ProjectMenu({ designName }: { designName: string }) {
  const { t } = useTranslation();
  const connection = useStudio((s) => s.connection);
  const revision = useStudio((s) => (s.model.status === 'ready' ? `${s.model.documentId}:${String(s.model.revision)}` : null));
  const run = useProjectSwitch();
  const files = useFileImport();
  const [project, setProject] = useState<ProjectInfo>(null);
  const [dialog, setDialog] = useState<'rename' | null>(null);
  const ready = connection.state === 'connected' && connection.engine === 'headless';
  // Why a row is locked (UI 2027 concept, principle 3): SolidCraft missing, or running with its window.
  const notConnected = connection.state === 'connected' ? undefined : t('reasons.notConnected');
  const notReady = ready ? undefined : (notConnected ?? t('reasons.needsHeadless'));
  const noProject = project ? undefined : t('reasons.noProject');
  const api = platform().project;

  useEffect(() => {
    let live = true;
    void api
      .info()
      .then((info) => {
        if (live) setProject(info);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [api, revision, connection.save]);

  const create = () => {
    run(() => api.create());
  };
  const open = () => {
    run(() => api.open());
  };
  const failed = (error: unknown) => {
    useStudio.getState().setNotice(failureNotice(error, t));
  };

  const notReadyKey = connection.state === 'connected' ? 'reasons.needsHeadless' : 'reasons.notConnected';
  useCommand('app.newProject', create, { enabled: ready || notReadyKey });
  useCommand('app.openProject', open, { enabled: ready || notReadyKey });
  // Without a key: the command search and the empty work area's offers run them (A8, A9).
  useCommand('project.import', files.asProject, { enabled: ready || notReadyKey });
  useCommand('project.insert', files.intoDesign, { enabled: connection.state === 'connected' || 'reasons.notConnected' });
  useCommand('project.loadScan', files.loadScan, { enabled: connection.state === 'connected' || 'reasons.notConnected' });
  useCommand('project.fromTemplate', () => {
    useStudio.getState().setHomeOpen(true);
  });

  return (
    <>
      <MenuTrigger>
        <AriaButton
          className="inline-flex h-control-md max-w-menu-min min-w-0 items-center gap-1 rounded-md px-2 font-semibold text-text outline-none hover:bg-surface-hover focus-visible:focus-ring pressed:bg-surface-pressed"
          aria-label={t('project.menu', { name: designName })}
          data-testid="project-menu"
        >
          <span className="truncate" data-testid="design-name">
            {designName}
          </span>
          <IconChevronDown className="size-icon-sm shrink-0 text-text-subtle" aria-hidden />
        </AriaButton>
        <MenuPopover placement="bottom start">
          <Menu aria-label={t('project.title')}>
            <MenuSection>
              <MenuItem id="new" icon={<IconFilePlus className="size-icon-sm" aria-hidden />} label={t('project.new')} command="app.newProject" reason={notReady} onAction={create} testId="project-new" />
              <MenuItem id="open" icon={<IconFolderOpen className="size-icon-sm" aria-hidden />} label={t('project.open')} command="app.openProject" reason={notReady} onAction={open} testId="project-open" />
              <MenuItem id="import" icon={<IconFileImport className="size-icon-sm" aria-hidden />} label={t('project.import')} reason={notReady} onAction={files.asProject} testId="project-import" />
              <MenuItem id="insert" icon={<IconPackageImport className="size-icon-sm" aria-hidden />} label={t('project.insert')} reason={notConnected} onAction={files.intoDesign} testId="project-insert" />
              <MenuItem id="scan" icon={<IconScanCube className="size-icon-sm" aria-hidden />} label={t('scan.load')} reason={notConnected} onAction={files.loadScan} testId="project-load-scan" />
            </MenuSection>
            <MenuSection>
              <MenuItem id="rename" icon={<IconPencil className="size-icon-sm" aria-hidden />} label={t('project.rename')} reason={noProject ?? notReady} onAction={() => setDialog('rename')} testId="project-rename" />
              <MenuItem id="duplicate" icon={<IconCopy className="size-icon-sm" aria-hidden />} label={t('project.duplicate')} reason={noProject ?? notReady} onAction={() => run(() => api.duplicate())} testId="project-duplicate" />
              <MenuItem id="reveal" icon={<IconFolderSearch className="size-icon-sm" aria-hidden />} label={t(revealKey)} reason={noProject} onAction={() => void api.reveal().catch(failed)} testId="project-reveal" />
              <MenuItem id="export" icon={<IconFileExport className="size-icon-sm" aria-hidden />} label={t('project.exportPackage')} reason={noProject} onAction={() => exportProject(api.exportPackage(), t)} testId="project-export-package" />
            </MenuSection>
            <MenuSection>
              <MenuItem id="trash" icon={<IconTrash className="size-icon-sm" aria-hidden />} label={t('project.trash')} reason={noProject ?? notReady} danger onAction={() => {
                if (!project) return;
                // Afterwards the start page with the bin, and Undo in the notice (audit A-22, UI 2027 A5).
                const name = project.name;
                void beforeProjectSwitch().then(() => {
                  trashProject(undefined, name, t, () => useStudio.getState().setHomeOpen(true));
                }, failed);
              }} testId="project-trash" />
            </MenuSection>
          </Menu>
        </MenuPopover>
      </MenuTrigger>
      {project ? <RenameDialog open={dialog === 'rename'} name={project.name} onClose={() => setDialog(null)} /> : null}
    </>
  );
}

/** Reports how writing a project package (P3) went; a cancelled save dialog says nothing. */
export function exportProject(work: Promise<{ saved: boolean }>, t: TFunction): void {
  useStudio.getState().setNotice({ tone: 'progress', text: t('actions.exporting') });
  void work
    .then((result) => {
      if (result.saved) useStudio.getState().setNotice({ tone: 'success', text: t('project.exportedPackage') });
      else useStudio.getState().setNotice(null);
    })
    .catch((error: unknown) => {
      useStudio.getState().setNotice(failureNotice(error, t));
    });
}

/** Renames the open project, or with `folder` a project of the start page; `onDone` instead of closing the start page. */
export function RenameDialog({ open, name, folder, onClose, onDone }: { open: boolean; name: string; folder?: string; onClose: () => void; onDone?: () => void }) {
  const { t } = useTranslation();
  const [value, setValue] = useState(name);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Folders and files take the name: Windows' forbidden characters are named while typing (audit A-04).
  const forbidden = /[\\/:*?"<>|]/.test(value);
  const shown = error ?? (forbidden ? t('project.renameError.chars') : null);
  const submit = () => {
    if (forbidden) return;
    setBusy(true);
    void beforeProjectSwitch()
      .then(() => platform().project.rename(value, folder))
      .then((result) => {
        if (result.ok) {
          onClose();
          if (onDone) onDone();
          else useStudio.getState().setHomeOpen(false);
        }
        else setError(t(`project.renameError.${result.reason}`));
      })
      .catch((failure: unknown) => {
        setError(failureText(failure, t));
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <Dialog
      isOpen={open}
      onClose={onClose}
      onSubmit={submit}
      title={t('project.renameTitle')}
      testId="project-rename-dialog"
      footer={
        <>
          <Button onPress={onClose}>{t('project.cancel')}</Button>
          <Button type="submit" variant="primary" isDisabled={value.trim() === '' || forbidden} isPending={busy} data-testid="project-rename-save">
            {t('project.renameSave')}
          </Button>
        </>
      }
    >
      <TextField
        label={t('project.name')}
        value={value}
        onChange={(next) => {
          setValue(next);
          setError(null);
        }}
        autoFocus
        error={shown}
        hint={t('project.renameHint')}
        inputTestId="project-name-input"
        errorTestId="project-rename-error"
      />
    </Dialog>
  );
}

/**
 * Moves a project to the bin at once and offers Undo for 10 s (UI 2027 A5): the bin keeps it for 30 days anyway, so a
 * question before would only slow down. Undo restores the newest entry of that name; the start page reads its list again.
 */
export function trashProject(folder: string | undefined, name: string, t: TFunction, after: () => void): void {
  const api = platform().project;
  const studio = useStudio.getState();
  const undo = () =>
    void api
      .trashList()
      .then((entries) => {
        const entry = entries.find((item) => item.name === name);
        if (!entry) throw new Error(`no entry "${name}" in the bin`);
        return api.restoreTrashed(entry.id);
      })
      .then(() => {
        studio.noteProjectsChanged();
        studio.setNotice({ tone: 'success', text: t('project.untrashed', { name }) });
      })
      .catch((error: unknown) => {
        studio.setNotice(failureNotice(error, t));
      });
  void api.trash(folder).then(
    () => {
      after();
      studio.setNotice({ tone: 'success', text: t('project.trashed', { name }), action: { label: t('dialog.undo'), testId: 'notice-undo', run: undo } });
    },
    (error: unknown) => {
      studio.setNotice(failureNotice(error, t));
    },
  );
}
