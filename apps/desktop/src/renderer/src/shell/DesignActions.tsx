import { IconArrowBackUp, IconArrowForwardUp, IconChevronDown, IconDownload, IconExternalLink, IconFile3d, IconFileExport, IconHistory, IconPrinter, IconShare } from '@tabler/icons-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Header, Menu, MenuItem, MenuSection, MenuTrigger, Popover, Separator } from 'react-aria-components';

import type { ExportFormat, Slicer } from '../../../shared/contract';
import { FINE_CHORD } from '../../../shared/exportQuality';
import { LOCAL_COMMAND_EVENT, type LocalCommand } from '../assistant/localCommand';
import type { CommandId } from '../commands/registry';
import { useCommand } from '../commands/useCommand';
import { useAssistant, selectedStatus } from '../assistant/store';
import { ExportConfirm } from '../print/ExportConfirm';
import { asksBeforeExport } from '../print/report';
import { platform } from '../platform';
import { useStudio, type ExportTarget } from '../state/store';
import { Button, IconButton } from '../ui/Button';
import { VersionsDialog } from './VersionsDialog';
import { POPOVER_OFFSET, menuClass, menuHeaderClass, menuItemTwoLineClass, menuSeparatorClass, popoverClass } from '../ui/Overlay';

const FORMATS: ExportFormat[] = ['3mf', 'stl', 'step'];
const iconItemClass = `${menuItemTwoLineClass} flex-row! gap-2!`;
const itemIcon = 'mt-hairline size-icon-sm shrink-0 text-text-muted';

type ToolButtonProps = { label: string; command?: CommandId; reason: string | null; onPress: () => void; children: React.ReactNode; testId: string };

function ToolButton({ label, command, reason, onPress, children, testId }: ToolButtonProps) {
  return (
    <IconButton label={label} command={command} tooltipPlacement="bottom" isDisabled={reason !== null} disabledReason={reason ?? undefined} onPress={onPress} data-testid={testId}>
      {children}
    </IconButton>
  );
}

/**
 * The user's own actions on the design (ADR 0016): undo, redo, export and "Open in SolidCraft".
 * They work without the assistant and wait while it changes the design.
 */
export function DesignActions() {
  const { t } = useTranslation();
  const connection = useStudio((s) => s.connection);
  const history = useStudio((s) => s.history);
  const model = useStudio((s) => s.model);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [slicers, setSlicers] = useState<Slicer[]>([]);
  const setNotice = useStudio((s) => s.setNotice);
  const assistantBusy = useAssistant((s) => selectedStatus(s.state).state === 'busy');
  const working = useRef(false);

  const connected = connection.state === 'connected';
  const idle = connected && !assistantBusy;
  const hasBodies = model.status === 'ready' && model.bodies.length > 0;

  const run = useCallback(
    async (action: () => Promise<string | null | { text: string; reveal: true }>) => {
      if (working.current) return;
      working.current = true;
      try {
        const done = await action();
        // An exported file says where it went, with a way to it (usability U-07).
        if (typeof done === 'object' && done !== null)
          setNotice({ tone: 'success', text: done.text, action: { label: t('actions.showInFolder'), testId: 'notice-reveal', run: () => void platform().design.revealExport() } });
        else if (done) setNotice({ tone: 'success', text: done });
      } catch (error) {
        setNotice({ tone: 'danger', text: t('actions.failed', { detail: (error as Error).message.slice(0, 200) }) });
      } finally {
        working.current = false;
      }
    },
    [setNotice, t],
  );

  const undo = useCallback(() => {
    void run(async () => {
      await platform().design.undo();
      return null;
    });
  }, [run]);
  const redo = useCallback(() => {
    void run(async () => {
      await platform().design.redo();
      return null;
    });
  }, [run]);

  // Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z (Cmd on macOS), except while typing in a field.
  const canUndo = idle && history.undo > 0;
  const canRedo = idle && history.redo > 0;
  // Why an action waits (UI 2027 principle 3): no SolidCraft, the assistant at work, or nothing to do.
  const waits = !connected ? t('reasons.notConnected') : assistantBusy ? t('reasons.assistantWorking') : null;
  const undoReason = waits ?? (history.undo > 0 ? null : t('reasons.nothingToUndo'));
  const redoReason = waits ?? (history.redo > 0 ? null : t('reasons.nothingToRedo'));
  const versionsReason = !connected ? t('reasons.notConnected') : connection.engine !== 'headless' ? t('reasons.needsHeadless') : null;
  const exportReason = waits ?? (hasBodies ? null : t('reasons.noBodies'));
  useCommand('design.undo', undo, { enabled: canUndo });
  useCommand('design.redo', redo, { enabled: canRedo });

  // Undo, redo and export typed in the chat run here, as their buttons (issue #446).
  const exportRef = useRef<(target: ExportTarget) => void>(() => undefined);
  useEffect(() => {
    const onCommand = (event: Event) => {
      const command = (event as CustomEvent<LocalCommand>).detail;
      if (command.kind === 'undo' && canUndo) undo();
      if (command.kind === 'redo' && canRedo) redo();
      if (command.kind === 'export') exportRef.current(command.format);
    };
    window.addEventListener(LOCAL_COMMAND_EVENT, onCommand);
    return () => {
      window.removeEventListener(LOCAL_COMMAND_EVENT, onCommand);
    };
  }, [canUndo, canRedo, undo, redo]);

  // Bodies that look like bought standard parts but could not be checked went along as printed ones: the user hears it with the result.
  const unchecked = (bodies: string[] | undefined) => (bodies && bodies.length > 0 ? ` ${t('actions.uncheckedParts', { bodies: bodies.slice(0, 5).join(', '), count: bodies.length })}` : '');
  // Hidden bodies are not mirrored, so neither checked nor exported: the result names them (audit D24).
  const hidden = () => {
    const { model: now } = useStudio.getState();
    if (now.status !== 'ready') return '';
    const left = now.structure.bodies.filter((body) => !body.visible && !now.structure.standardParts?.includes(body.name)).map((body) => body.name);
    return left.length > 0 ? ` ${t('actions.hiddenLeftOut', { bodies: left.slice(0, 5).join(', ') + (left.length > 5 ? ' …' : '') })}` : '';
  };

  // A red ready-to-print check, or one still measuring or not fully measured, asks once before the export (M7, X-1); it does not stop it.
  const exportNow = (target: ExportTarget) => {
    void run(async () => {
      if (target.startsWith('slicer:')) {
        // To the slicer (B8): SolidCraft starts it with the printable bodies on their print faces.
        const { name, unverified } = await platform().design.sendToSlicer(target.slice('slicer:'.length));
        return `${t('actions.sentToSlicer', { name })}${unchecked(unverified)}${hidden()}`;
      }
      if (target === 'share') {
        // The sharing package (F5): the main process opens its folder in Explorer.
        const { folder, unverified } = await platform().design.share();
        return `${t('actions.share.done', { folder })}${unchecked(unverified)}${hidden()}`;
      }
      const result = await platform().design.export(target as ExportFormat);
      if (!result) return null;
      return { text: `${t('actions.exported', { file: result.file })}${unchecked(result.unverified)}${hidden()}`, reveal: true as const };
    });
  };

  const exportAs = (target: ExportTarget) => {
    const { printCheck, model, connection: now } = useStudio.getState();
    if (asksBeforeExport(printCheck, model, now)) {
      useStudio.getState().setExportConfirm(target);
      return;
    }
    exportNow(target);
  };
  useEffect(() => {
    exportRef.current = exportAs;
  });


  // The slicers SolidCraft finds, read each time the menu opens (one may have been installed since).
  const loadSlicers = (open: boolean) => {
    if (!open || !connected) return;
    void platform()
      .design.slicers()
      .then(setSlicers)
      .catch(() => {
        setSlicers([]);
      });
  };

  const openInSolidCraft = () => {
    void run(async () => {
      await platform().design.openInSolidCraft();
      return t('actions.openedInSolidCraft');
    });
  };

  return (
    <div role="toolbar" aria-label={t('actions.toolbar')} className="flex items-center gap-1" data-testid="design-actions">
      <ToolButton label={t('actions.undo')} command="design.undo" reason={undoReason} onPress={undo} testId="undo">
        <IconArrowBackUp className="size-icon-sm" aria-hidden />
      </ToolButton>
      <ToolButton label={t('actions.redo')} command="design.redo" reason={redoReason} onPress={redo} testId="redo">
        <IconArrowForwardUp className="size-icon-sm" aria-hidden />
      </ToolButton>
      <ToolButton label={t('versions.title')} reason={versionsReason} onPress={() => setVersionsOpen(true)} testId="versions-button">
        <IconHistory className="size-icon-sm" aria-hidden />
      </ToolButton>
      <span aria-hidden className="mx-1 h-icon w-hairline bg-border" />
      <MenuTrigger onOpenChange={loadSlicers}>
        <Button variant="quiet" size="sm" isDisabled={exportReason !== null} disabledReason={exportReason ?? undefined} tooltipPlacement="bottom" data-testid="export">
          <IconDownload className="size-icon-sm" aria-hidden />
          {t('actions.export')}
          <IconChevronDown className="size-icon-sm text-text-subtle" aria-hidden />
        </Button>
        <Popover placement="bottom start" offset={POPOVER_OFFSET} className={popoverClass}>
          <Menu
            aria-label={t('actions.export')}
            className={menuClass}
            onAction={(key) => {
              exportAs(key as ExportTarget);
            }}
          >
            <MenuSection>
              {FORMATS.map((format) => (
                <MenuItem
                  key={format}
                  id={format}
                  textValue={t(`actions.format.${format}.name`)}
                  className={iconItemClass}
                  data-testid={`export-${format}`}
                >
                  {format === 'step' ? <IconFileExport className={itemIcon} aria-hidden /> : <IconFile3d className={itemIcon} aria-hidden />}
                  <span className="flex flex-col">
                    <span className="text-sm font-medium text-text">{t(`actions.format.${format}.name`)}</span>
                    <span className="text-xs text-text-muted">{t(`actions.format.${format}.hint`, { chord: FINE_CHORD * 100 })}</span>
                  </span>
                </MenuItem>
              ))}
            </MenuSection>
            <Separator className={menuSeparatorClass} />
            <MenuSection>
              <MenuItem
                id="share"
                textValue={t('actions.share.name')}
                className={iconItemClass}
                data-testid="export-share"
              >
                <IconShare className={itemIcon} aria-hidden />
                <span className="flex flex-col">
                  <span className="text-sm font-medium text-text">{t('actions.share.name')}</span>
                  <span className="text-xs text-text-muted">{t('actions.share.hint')}</span>
                </span>
              </MenuItem>
            </MenuSection>
            {slicers.length > 0 ? (
              <>
                <Separator className={menuSeparatorClass} />
                <MenuSection>
                  <Header className={`${menuHeaderClass} uppercase tracking-wide`}>{t('actions.slicer.title')}</Header>
                  {slicers.map((slicer) => (
                    <MenuItem
                      key={slicer.id}
                      id={`slicer:${slicer.id}`}
                      textValue={t('actions.slicer.open', { name: slicer.name })}
                      className={iconItemClass}
                      data-testid="export-slicer"
                      data-slicer={slicer.id}
                    >
                      <IconPrinter className={itemIcon} aria-hidden />
                      <span className="flex flex-col">
                        <span className="text-sm font-medium text-text">{t('actions.slicer.open', { name: slicer.name })}</span>
                        <span className="text-xs text-text-muted">{t('actions.slicer.hint')}</span>
                      </span>
                    </MenuItem>
                  ))}
                </MenuSection>
              </>
            ) : null}
          </Menu>
        </Popover>
      </MenuTrigger>
      {connection.engine === 'headless' ? (
        <ToolButton label={t('actions.openInSolidCraft')} reason={waits} onPress={openInSolidCraft} testId="open-in-solidcraft">
          <IconExternalLink className="size-icon-sm" aria-hidden />
        </ToolButton>
      ) : null}
      <ExportConfirm onConfirm={exportNow} />
      <VersionsDialog open={versionsOpen} onClose={() => setVersionsOpen(false)} />
    </div>
  );
}
