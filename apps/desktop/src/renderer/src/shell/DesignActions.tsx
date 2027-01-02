import { IconArrowBackUp, IconArrowForwardUp, IconChevronDown, IconExternalLink, IconEyeOff, IconFileExport, IconCube, IconFile3d, IconHistory, IconLoader2, IconStack2, IconPrinter, IconShare } from '@tabler/icons-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { MenuTrigger } from 'react-aria-components';

import type { ExportFormat, Slicer } from '../../../shared/contract';
import { FINE_CHORD } from '../../../shared/exportQuality';
import { LOCAL_COMMAND_EVENT, type LocalCommand } from '../assistant/localCommand';
import type { CommandId } from '../commands/registry';
import { useCommand } from '../commands/useCommand';
import { useAssistant, selectedStatus } from '../assistant/store';
import { ExportConfirm } from '../print/ExportConfirm';
import { SlicerLossConfirm, type SlicerLoss } from '../print/SlicerLossConfirm';
import { asksBeforeExport } from '../print/report';
import { onceFilePicked, platform } from '../platform';
import { useStudio, type ExportTarget, type Notice } from '../state/store';
import { Button, IconButton } from '../ui/Button';
import { colourNames } from './BodyColour';
import { VersionsDialog } from './VersionsDialog';
import { Menu, MenuItem, MenuPopover, MenuSection } from '../ui/Menu';
import { failureNotice, type FailureOptions } from '../ui/failure';

const FORMATS: ExportFormat[] = ['3mf', 'stl', 'step'];
/** One symbol per format, so 3MF and STL tell apart at a glance. */
const FORMAT_ICONS: Record<ExportFormat, ReactNode> = {
  '3mf': <IconStack2 className="size-icon-sm" aria-hidden />,
  stl: <IconFile3d className="size-icon-sm" aria-hidden />,
  step: <IconCube className="size-icon-sm" aria-hidden />,
};

type ToolButtonProps = { label: string; command?: CommandId; reason: string | null; onPress: () => void; children: React.ReactNode; testId: string };

function ToolButton({ label, command, reason, onPress, children, testId }: ToolButtonProps) {
  return (
    <IconButton size="md" label={label} command={command} tooltipPlacement="bottom" isDisabled={reason !== null} disabledReason={reason ?? undefined} onPress={onPress} data-testid={testId}>
      {children}
    </IconButton>
  );
}

/** The pieces the title bar places apart (UI 2027, A11): versions beside the project, undo and redo, the export at the right. */
export interface DesignActionParts {
  versions: ReactNode;
  history: ReactNode;
  exporting: ReactNode;
}

/**
 * The user's own actions on the design (ADR 0016): undo, redo, versions, export and "Open in SolidCraft".
 * They work without the assistant and wait while it changes the design. Mounted only with a project open; the
 * title bar lays the pieces out.
 */
export function DesignActions({ children }: { children: (parts: DesignActionParts) => ReactNode }) {
  const { t } = useTranslation();
  const connection = useStudio((s) => s.connection);
  const history = useStudio((s) => s.history);
  const model = useStudio((s) => s.model);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [loss, setLoss] = useState<SlicerLoss | null>(null);
  // null while the menu looks for them (audit SH-105).
  const [slicers, setSlicers] = useState<Slicer[] | null>(null);
  const setNotice = useStudio((s) => s.setNotice);
  const assistantBusy = useAssistant((s) => selectedStatus(s.state).state === 'busy');
  const working = useRef(false);

  const connected = connection.state === 'connected';
  const idle = connected && !assistantBusy;
  const hasBodies = model.status === 'ready' && model.bodies.length > 0;

  const run = useCallback(
    async (action: () => Promise<string | null | { text: string; reveal: true } | Notice>, failure: FailureOptions = {}) => {
      if (working.current) return;
      working.current = true;
      try {
        const done = await action();
        // An exported file says where it went, with a way to it (usability U-07).
        if (typeof done === 'object' && done !== null && 'tone' in done) setNotice(done);
        else if (typeof done === 'object' && done !== null)
          setNotice({ tone: 'success', text: done.text, action: { label: t('actions.showInFolder'), testId: 'notice-reveal', run: () => void platform().design.revealExport() } });
        else if (done) setNotice({ tone: 'success', text: done });
        // A cancelled save dialog leaves no "Exporting …" behind.
        else if (useStudio.getState().notice?.tone === 'progress') setNotice(null);
      } catch (error) {
        setNotice(failureNotice(error, t, failure));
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
  // As translation keys, so the command search shows the same reasons (A8).
  const waitsKey = !connected ? 'reasons.notConnected' : assistantBusy ? 'reasons.assistantWorking' : null;
  const undoKey = waitsKey ?? (history.undo > 0 ? null : 'reasons.nothingToUndo');
  const redoKey = waitsKey ?? (history.redo > 0 ? null : 'reasons.nothingToRedo');
  const versionsKey = !connected ? 'reasons.notConnected' : connection.engine !== 'headless' ? 'reasons.needsHeadless' : null;
  const exportKey = waitsKey ?? (hasBodies ? null : 'reasons.noBodies');
  const shown = (key: string | null) => (key === null ? null : t(key));
  const waits = shown(waitsKey);
  const undoReason = shown(undoKey);
  const redoReason = shown(redoKey);
  const versionsReason = shown(versionsKey);
  const exportReason = shown(exportKey);
  useCommand('design.undo', undo, { enabled: canUndo || (undoKey ?? false) });
  useCommand('design.redo', redo, { enabled: canRedo || (redoKey ?? false) });
  useCommand('design.versions', () => setVersionsOpen(true), { enabled: versionsKey ?? true });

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

  // What goes into which filament slot: the slicer takes the slots from the file, but neither their colours nor filaments.
  const slots = (needs: { colour: string | null; filament: string; bodies: string[] }[], saved: boolean | undefined): Notice['slots'] => {
    const names = colourNames(t);
    return needs.map(({ colour, filament, bodies }, i) => ({
      slot: saved ? null : i + 1,
      colour,
      title: [colour ? (names.get(colour) ?? t('structure.colour.own')) : t('actions.slotNoColour'), filament].filter(Boolean).join(', '),
      bodies: bodies.join(', '),
    }));
  };

  // A red ready-to-print check, or one still measuring or not fully measured, asks once before the export (M7, X-1); it does not stop it.
  const exportNow = (target: ExportTarget, discard = false) => {
    // Writing and checking take seconds on a large part: the notice says it runs until the result replaces it. For a file
    // only once the place is chosen, not behind the save dialog.
    const format = target.startsWith('slicer:') ? target.slice('slicer:'.length) : target === 'share' ? t('actions.sharePackage') : target.toUpperCase();
    const say = () => setNotice({ tone: 'progress', text: t('actions.exportingAs', { format }) });
    if (target === 'share' || target.startsWith('slicer:')) say();
    void run(async () => {
      if (target.startsWith('slicer:')) {
        // To the slicer (B8): SolidCraft starts it with the printable bodies on their print faces.
        const { name, unverified, lost, filaments, needs, saved } = await platform().design.sendToSlicer(target.slice('slicer:'.length), discard);
        if (lost) {
          setLoss({ target, ...lost });
          return null;
        }
        const text = `${t('actions.sentToSlicer', { name })}${filaments ? ` ${t('actions.slicerFilaments', { count: filaments })}` : ''}${unchecked(unverified)}${hidden()}${needs ? ` ${t(saved ? 'actions.slotsSaved' : 'actions.slots')}` : ''}`;
        // Read beside the slicer while setting it up, so it stays.
        return needs ? { tone: 'info' as const, text, slots: slots(needs, saved) ?? [], sticky: true } : text;
      }
      if (target === 'share') {
        // The sharing package (F5): the main process opens its folder in Explorer.
        const { folder, unverified } = await platform().design.share();
        return `${t('actions.share.done', { folder })}${unchecked(unverified)}${hidden()}`;
      }
      const result = await onceFilePicked(platform().design.export(target as ExportFormat), say);
      if (!result) return null;
      return { text: `${t('actions.exported', { file: result.file })}${unchecked(result.unverified)}${hidden()}`, reveal: true as const };
    }, { title: t('actions.exportFailed'), retry: () => exportNow(target, discard) });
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
  const exportEnabled = { enabled: exportKey ?? true };
  useCommand('export.3mf', () => exportAs('3mf'), exportEnabled);
  useCommand('export.stl', () => exportAs('stl'), exportEnabled);
  useCommand('export.step', () => exportAs('step'), exportEnabled);
  useCommand('export.share', () => exportAs('share'), exportEnabled);


  // The slicers SolidCraft finds, read each time the menu opens (one may have been installed since).
  const [hiddenBodies, setHiddenBodies] = useState<string[]>([]);
  const loadSlicers = (open: boolean) => {
    if (!open || !connected) return;
    // Hidden bodies stay out of every export: the menu says so before, not only the result after (audit SH-112).
    const { model: now } = useStudio.getState();
    setHiddenBodies(now.status === 'ready' ? now.structure.bodies.filter((body) => !body.visible && !now.structure.standardParts?.includes(body.name)).map((body) => body.name) : []);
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
  useCommand('design.openInSolidCraft', openInSolidCraft, { enabled: connection.engine !== 'headless' ? 'reasons.needsHeadless' : (waitsKey ?? true) });

  const versions = (
    // The name goes first on a narrow window (before "Saved"); icon, tooltip and accessible name stay.
    <Button variant="quiet" isDisabled={versionsReason !== null} disabledReason={versionsReason ?? undefined} tooltip={t('versions.title')} command="design.versions" tooltipPlacement="bottom" onPress={() => setVersionsOpen(true)} className="@max-4xl:w-control-md @max-4xl:px-0" data-testid="versions-button">
      <IconHistory className="size-icon shrink-0" aria-hidden />
      <span className="@max-4xl:sr-only">{t('versions.title')}</span>
    </Button>
  );
  const undoRedo = (
    <div role="group" aria-label={t('actions.history')} className="flex items-center gap-1" data-testid="design-actions">
      <ToolButton label={t('actions.undo')} command="design.undo" reason={undoReason} onPress={undo} testId="undo">
        <IconArrowBackUp className="size-icon" aria-hidden />
      </ToolButton>
      <ToolButton label={t('actions.redo')} command="design.redo" reason={redoReason} onPress={redo} testId="redo">
        <IconArrowForwardUp className="size-icon" aria-hidden />
      </ToolButton>
    </div>
  );
  const exporting = (
    <>
      <MenuTrigger onOpenChange={loadSlicers}>
        <Button variant="quiet" isDisabled={exportReason !== null} disabledReason={exportReason ?? undefined} tooltip={t('actions.export')} tooltipPlacement="bottom" data-testid="export">
          <IconFileExport className="size-icon shrink-0" aria-hidden />
          <span className="@max-3xl:sr-only">{t('actions.export')}</span>
          <IconChevronDown className="size-icon shrink-0 text-text-subtle" aria-hidden />
        </Button>
        <MenuPopover placement="bottom end">
          <Menu aria-label={t('actions.export')}>
            <MenuSection>
              {FORMATS.map((format) => (
                <MenuItem
                  key={format}
                  id={format}
                  icon={FORMAT_ICONS[format]}
                  label={t(`actions.format.${format}.name`)}
                  description={t(`actions.format.${format}.short`)}
                  detail={format === '3mf' ? t('actions.recommended') : undefined}
                  hint={t(`actions.format.${format}.hint`, { chord: FINE_CHORD * 100 })}
                  onAction={() => {
                    exportAs(format);
                  }}
                  testId={`export-${format}`}
                />
              ))}
            </MenuSection>
            <MenuSection>
              <MenuItem
                id="share"
                icon={<IconShare className="size-icon-sm" aria-hidden />}
                label={t('actions.share.name')}
                description={t('actions.share.short')}
                hint={t('actions.share.hint')}
                onAction={() => {
                  exportAs('share');
                }}
                testId="export-share"
              />
            </MenuSection>
            <MenuSection heading={t('actions.slicer.title')}>
              {slicers === null ? (
                <MenuItem key="slicer-loading" id="slicer-loading" icon={<IconLoader2 className="size-icon-sm animate-spin motion-reduce:animate-none" aria-hidden />} label={t('actions.slicer.loading')} isDisabled testId="export-slicer-loading" />
              ) : slicers.length === 0 ? (
                <MenuItem key="slicer-none" id="slicer-none" icon={<IconPrinter className="size-icon-sm" aria-hidden />} label={t('actions.slicer.none')} description={t('actions.slicer.noneHint')} isDisabled testId="export-slicer-none" />
              ) : (
                slicers.map((slicer) => (
                  <MenuItem
                    key={slicer.id}
                    id={`slicer:${slicer.id}`}
                    icon={<IconPrinter className="size-icon-sm" aria-hidden />}
                    label={t('actions.slicer.open', { name: slicer.name })}
                    description={t('actions.slicer.short')}
                    hint={t('actions.slicer.hint')}
                    onAction={() => {
                      exportAs(`slicer:${slicer.id}`);
                    }}
                    testId="export-slicer"
                    data={{ slicer: slicer.id }}
                  />
                ))
              )}
            </MenuSection>
            {hiddenBodies.length > 0 ? (
              <MenuSection>
                <MenuItem
                  id="hidden"
                  icon={<IconEyeOff className="size-icon-sm" aria-hidden />}
                  label={t('actions.hiddenNote', { count: hiddenBodies.length })}
                  description={hiddenBodies.slice(0, 3).join(', ') + (hiddenBodies.length > 3 ? ' …' : '')}
                  isDisabled
                  testId="export-hidden"
                />
              </MenuSection>
            ) : null}
          </Menu>
        </MenuPopover>
      </MenuTrigger>
      {connection.engine === 'headless' ? (
        <ToolButton label={t('actions.openInSolidCraft')} reason={waits} onPress={openInSolidCraft} testId="open-in-solidcraft">
          <IconExternalLink className="size-icon" aria-hidden />
        </ToolButton>
      ) : null}
    </>
  );

  return (
    <>
      {children({ versions, history: undoRedo, exporting })}
      <ExportConfirm onConfirm={exportNow} />
      <SlicerLossConfirm loss={loss} onClose={() => setLoss(null)} onConfirm={(target) => exportNow(target, true)} />
      <VersionsDialog open={versionsOpen} onClose={() => setVersionsOpen(false)} />
    </>
  );
}
