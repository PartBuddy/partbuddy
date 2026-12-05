import { IconChevronDown, IconCopy, IconFileExport, IconFileImport, IconFilePlus, IconFolderOpen, IconFolderSearch, IconPackageImport, IconPencil, IconTrash } from '@tabler/icons-react';
import type { TFunction } from 'i18next';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button as AriaButton,
  Dialog,
  Heading,
  Input,
  Label,
  MenuTrigger,
  Modal,
  ModalOverlay,
  TextField,
} from 'react-aria-components';

import type { ProjectInfo } from '../../../shared/contract';
import { beforeProjectSwitch } from '../assistant/useAssistantBridge';
import { useCommand } from '../commands/useCommand';
import { platform } from '../platform';
import { useStudio } from '../state/store';
import { Button } from '../ui/Button';
import { useFileImport } from './fileImport';
import { useProjectSwitch } from './projectSwitch';
import { FieldMessage, fieldLabelClass, inputClass } from '../ui/Field';
import { Menu, MenuItem, MenuPopover, MenuSection } from '../ui/Menu';
import { modalClass, overlayClass } from '../ui/Dialog';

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
  const [dialog, setDialog] = useState<'rename' | 'trash' | null>(null);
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
    useStudio.getState().setNotice({ tone: 'danger', text: t('project.failed', { detail: (error as Error).message.slice(0, 200) }) });
  };

  useCommand('app.newProject', create, { enabled: ready });
  useCommand('app.openProject', open, { enabled: ready });

  return (
    <>
      <MenuTrigger>
        <AriaButton
          className="inline-flex min-w-0 items-center gap-1 rounded-sm px-1 font-medium text-text outline-none hover:bg-surface-hover focus-visible:focus-ring pressed:bg-surface-pressed"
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
            </MenuSection>
            <MenuSection>
              <MenuItem id="rename" icon={<IconPencil className="size-icon-sm" aria-hidden />} label={t('project.rename')} reason={noProject ?? notReady} onAction={() => setDialog('rename')} testId="project-rename" />
              <MenuItem id="duplicate" icon={<IconCopy className="size-icon-sm" aria-hidden />} label={t('project.duplicate')} reason={noProject ?? notReady} onAction={() => run(() => api.duplicate())} testId="project-duplicate" />
              <MenuItem id="reveal" icon={<IconFolderSearch className="size-icon-sm" aria-hidden />} label={t('project.reveal')} reason={noProject} onAction={() => void api.reveal().catch(failed)} testId="project-reveal" />
              <MenuItem id="export" icon={<IconFileExport className="size-icon-sm" aria-hidden />} label={t('project.exportPackage')} reason={noProject} onAction={() => exportProject(api.exportPackage(), t)} testId="project-export-package" />
            </MenuSection>
            <MenuSection>
              <MenuItem id="trash" icon={<IconTrash className="size-icon-sm" aria-hidden />} label={t('project.trash')} reason={noProject ?? notReady} danger onAction={() => setDialog('trash')} testId="project-trash" />
            </MenuSection>
          </Menu>
        </MenuPopover>
      </MenuTrigger>
      {project ? <RenameDialog open={dialog === 'rename'} name={project.name} onClose={() => setDialog(null)} /> : null}
      {project ? (
        <TrashDialog
          open={dialog === 'trash'}
          name={project.name}
          opensNew
          onClose={() => setDialog(null)}
          onConfirm={() => {
            // Afterwards the start page with the bin, and a note where it went (audit A-22).
            const name = project.name;
            void beforeProjectSwitch()
              .then(() => api.trash())
              .then(() => {
                useStudio.getState().setHomeOpen(true);
                useStudio.getState().setNotice({ tone: 'success', text: t('project.trashed', { name }) });
              })
              .catch((error: unknown) => {
                useStudio.getState().setNotice({ tone: 'danger', text: t('project.failed', { detail: (error as Error).message.slice(0, 200) }) });
              });
          }}
        />
      ) : null}
    </>
  );
}

/** Reports how writing a project package (P3) went; a cancelled save dialog says nothing. */
export function exportProject(work: Promise<{ saved: boolean }>, t: TFunction): void {
  void work
    .then((result) => {
      if (result.saved) useStudio.getState().setNotice({ tone: 'success', text: t('project.exportedPackage') });
    })
    .catch((error: unknown) => {
      useStudio.getState().setNotice({ tone: 'danger', text: t('project.failed', { detail: (error as Error).message.slice(0, 200) }) });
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
        setError(t('project.failed', { detail: (failure as Error).message.slice(0, 200) }));
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <ModalOverlay
      isOpen={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      isDismissable
      className={overlayClass}
    >
      <Modal className={modalClass('sm')}>
        <Dialog className="flex flex-col gap-4 p-5 outline-none" data-testid="project-rename-dialog">
          <Heading slot="title" className="text-lg font-semibold text-text">
            {t('project.renameTitle')}
          </Heading>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            <TextField
              value={value}
              onChange={(next) => {
                setValue(next);
                setError(null);
              }}
              autoFocus
              isInvalid={shown !== null}
              className="flex flex-col gap-1"
            >
              <Label className={fieldLabelClass}>{t('project.name')}</Label>
              <Input className={inputClass('md')} data-testid="project-name-input" />
              <FieldMessage error={shown} hint={t('project.renameHint')} testId="project-rename-error" />
            </TextField>
            <div className="flex justify-end gap-2">
              <Button onPress={onClose}>{t('project.cancel')}</Button>
              <Button type="submit" variant="primary" isDisabled={value.trim() === '' || forbidden} isPending={busy} data-testid="project-rename-save">
                {t('project.renameSave')}
              </Button>
            </div>
          </form>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

/** Asks before a project goes to the recycle bin; `opensNew` when it is the open one and a new design follows. */
export function TrashDialog({ open, name, opensNew, onClose, onConfirm }: { open: boolean; name: string; opensNew?: boolean; onClose: () => void; onConfirm: () => void }) {
  const { t } = useTranslation();
  return (
    <ModalOverlay
      isOpen={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      isDismissable
      className={overlayClass}
    >
      <Modal className={modalClass('sm')}>
        <Dialog role="alertdialog" className="flex flex-col gap-4 p-5 outline-none" data-testid="project-trash-dialog">
          <Heading slot="title" className="text-lg font-semibold text-text">
            {t('project.trashTitle', { name })}
          </Heading>
          <p className="text-sm text-text-muted">{t(opensNew ? 'project.trashBody' : 'project.trashBodyKeep')}</p>
          <div className="flex justify-end gap-2">
            <Button onPress={onClose} autoFocus>
              {t('project.cancel')}
            </Button>
            <Button
              variant="danger"
              onPress={() => {
                onClose();
                onConfirm();
              }}
              data-testid="project-trash-confirm"
            >
              {t('project.trashConfirm')}
            </Button>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
