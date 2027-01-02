import { IconBox, IconCircleCheck, IconCircleDashed, IconEye, IconEyeCheck, IconEyeOff, IconFocus2, IconFileImport, IconZoomScan, IconPencil, IconPencilPlus, IconNut, IconPalette, IconPolygon, IconPrinter, IconPrinterOff, IconScanCube, IconShoppingCart, IconSparkles, IconTransform, IconTool, IconTrash } from '@tabler/icons-react';
import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToggleButton } from 'react-aria-components';
import { Box3, Vector3 } from 'three';

import { BodyColour, useShownColours } from './BodyColour';
import { bodyKindOf } from './bodyKinds';
import { useConvertMesh, useRepairBody } from './bodyFixes';
import { useFileImport } from './fileImport';
import { ExpandToggle, NEW_PART, PartDetails, PrintedToggle, useParts } from './PartDetails';
import { useBodyVisibility } from './visibility';
import { hideInView, isolateInView, showInView } from '../viewer/viewHidden';
import { NoChevron, RenameField, Tree, TreeEmpty, TreeExtra, TreeItem, TreeSection, rowIcon, rowTool, type TreeAction } from './Tree';
import { NoPart } from './NoPart';
import { useDeleteStep } from './Timeline';
import type { TimelineCommand } from '../../../shared/contract';
import { filamentOf } from '../../../shared/partNotes';
import { platform } from '../platform';
import { treeBodies, useStudio, type ModelState } from '../state/store';
import { Button, IconButton, iconButtonClass } from '../ui/Button';
import { Tip } from '../ui/Tooltip';
import { CadIcon } from '../ui/CadIcon';
import { failureNotice } from '../ui/failure';
import { EmptyState } from '../ui/Feedback';
import { useShownName } from './shownName';

/** Row tools in the tree: as tall as the row, reached by the tree's own keys, not by Tab. */
const tool = iconButtonClass('sm');

/** The eye; on a body that is not printed (SolidCraft hides it, so the view has nothing to show) it prints it again. */
function EyeToggle({ name, visible, onToggle, printed = true }: { name: string; visible: boolean; onToggle: (visible: boolean) => void; printed?: boolean }) {
  const { t } = useTranslation();
  const label = printed ? t(visible ? 'structure.hide' : 'structure.show', { name }) : t('structure.showPrinted', { name });
  return (
    <Tip label={label} command="tree.toggle">
      <ToggleButton
        aria-label={label}
        isSelected={visible}
        onChange={onToggle}
        excludeFromTabOrder
        // Shown on hover, focus and selection, always for a hidden item (a state), like a CAD browser.
        className={`${tool} ${visible ? rowTool : ''}`}
      >
        {!printed ? <IconPrinterOff className="size-icon" aria-hidden /> : visible ? <IconEye className="size-icon" aria-hidden /> : <IconEyeOff className="size-icon" aria-hidden />}
      </ToggleButton>
    </Tip>
  );
}

/** "Repair" at an imported part the print check finds open; parts that are closed, mesh bodies (converted first) and modelled ones get nothing. */
function RepairButton({ body }: { body: string }) {
  const { t } = useTranslation();
  const repair = useRepairBody();
  const [busy, setBusy] = useState(false);
  const run = () => {
    setBusy(true);
    void repair(body).finally(() => {
      setBusy(false);
    });
  };
  return (
    <IconButton label={t('structure.repair', { name: body })} tooltip={t('structure.repairHint')} isPending={busy} onPress={run} excludeFromTabOrder data-testid="structure-repair">
      <IconTool className="size-icon" aria-hidden />
    </IconButton>
  );
}

/** "Convert to faces" at a mesh body (B4, `mesh.convert`, closed meshes only). */
function ConvertButton({ body }: { body: string }) {
  const { t } = useTranslation();
  const convert = useConvertMesh();
  const [busy, setBusy] = useState(false);
  const label = t('structure.convert', { name: body });
  const run = () => {
    setBusy(true);
    void convert(body).finally(() => {
      setBusy(false);
    });
  };
  return (
    <IconButton label={label} tooltip={t('structure.convertHint')} isPending={busy} onPress={run} excludeFromTabOrder data-testid="structure-convert">
      <IconTransform className="size-icon" aria-hidden />
    </IconButton>
  );
}

type Ready = Extract<ModelState, { status: 'ready' }>;

/** Where the camera goes on a double click: the body's or the sketch's box; null when it is not on screen. */
export function boxOf(model: Ready, item: { kind: 'body'; name: string } | { kind: 'sketch'; id: number }): { min: [number, number, number]; max: [number, number, number] } | null {
  const box = new Box3();
  if (item.kind === 'body') {
    const geometry = model.bodies.find((body) => body.name === item.name)?.model.geometry;
    if (!geometry) return null;
    geometry.computeBoundingBox();
    if (geometry.boundingBox) box.copy(geometry.boundingBox);
  } else {
    const sketch = model.sketches.find((entry) => entry.id === item.id);
    if (!sketch) return null;
    const point = new Vector3();
    for (let i = 0; i < sketch.positions.length; i += 3) box.expandByPoint(point.fromArray(sketch.positions, i));
  }
  return box.isEmpty() ? null : { min: box.min.toArray(), max: box.max.toArray() };
}

/**
 * The structure tab of the project panel (M1c, CAD-style browser; UI 2027, A10): bodies and sketches
 * in folding sections; parameters and notes have tabs of their own. A row selects its body or sketch in the view and the view's selection marks
 * its body's row; a double click frames it. The eye shows or hides it; SolidCraft hides a sketch
 * once a feature uses it.
 */
export function StructurePanel() {
  const { t } = useTranslation();
  const shown = useShownName();
  const convertMesh = useConvertMesh();
  const repairBody = useRepairBody();
  const model = useStudio((s) => s.model);
  const setNotice = useStudio((s) => s.setNotice);
  const treeSelection = useStudio((s) => s.treeSelection);
  const picks = useStudio((s) => s.selections);
  const selectInTree = useStudio((s) => s.selectInTree);
  const requestFocus = useStudio((s) => s.requestFocus);
  const requestAssistant = useStudio((s) => s.requestAssistant);
  const { intoDesign, loadScan } = useFileImport();
  const scans = useStudio((s) => s.scans);
  const scanHidden = useStudio((s) => s.scanHidden);
  const setScanShown = useStudio((s) => s.setScanShown);
  const [renamingScan, setRenamingScan] = useState<string | null>(null);
  const ready = model.status === 'ready' ? model : null;
  // The parts list (P6): printed bodies get a printed switch, every body its copies and a note.
  const printable = ready ? ready.structure.bodies.map((body) => body.name).filter((name) => ready.structure.standardParts?.includes(name) !== true) : [];
  const { parts, save } = useParts(printable);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  // Whose colour is being picked, and for which bodies: a change of the design clears the faces picked in the view.
  const [colouring, setColouring] = useState<{ body: string; bodies: string[] } | null>(null);
  const shownColour = useShownColours();
  const [renamingSketch, setRenamingSketch] = useState<number | null>(null);
  const findings = useStudio((s) => s.printCheck?.result.findings);
  // Hiding is a view action (B8); SolidCraft's visibility decides what is printed ("Don't print").
  const { set: toggle } = useBodyVisibility();
  const viewHidden = useStudio((s) => s.viewHidden);
  // A sketch goes with the steps built on it, after a question (W4).
  const deleting = useDeleteStep((command) => {
    void platform()
      .design.timeline(command)
      .catch((error: unknown) => {
        setNotice(failureNotice(error, t));
      });
  });
  // The panel stays and says why it is empty (UI 2027 concept, section 3).
  if (model.status !== 'ready') return <NoPart body={t('layout.empty.structure')} testId="structure" />;
  const { bodies, sketches } = model.structure;
  // A part with nothing in it yet: the tab's empty state with the next steps (A7), not two folded heads with a 0.
  if (bodies.length === 0 && sketches.length === 0 && scans.length === 0) {
    return (
      <EmptyState
        icon={<IconBox className="size-control-md" stroke={1.5} aria-hidden />}
        title={t('structure.noBodies')}
        body={t('structure.emptyBody')}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button size="sm" variant="primary" onPress={() => requestAssistant('describe')} data-testid="structure-empty-describe">
              <IconSparkles className="size-icon-sm" aria-hidden />
              {t('layout.empty.describe')}
            </Button>
            <Button size="sm" onPress={() => intoDesign()} data-testid="structure-empty-insert">
              <IconFileImport className="size-icon-sm" aria-hidden />
              {t('structure.insertFile')}
            </Button>
            <Button size="sm" onPress={() => loadScan()} data-testid="structure-empty-scan">
              <IconScanCube className="size-icon-sm" aria-hidden />
              {t('scan.load')}
            </Button>
          </div>
        }
        testId="structure-empty"
      />
    );
  }
  // Imported parts the print check found open get a repair (audit S-25).
  const openBodies = new Set(findings?.flatMap((finding) => (finding.kind === 'open' ? finding.bodies : [])));
  const editing = new Set(model.sketches.filter((sketch) => sketch.active).map((sketch) => sketch.id));
  // Bodies with a face, edge or vertex selected in the view.
  const pickedInView = new Set(picks.map((pick) => model.bodies[pick.body]?.name));

  const isPicked = (name: string) => treeBodies(treeSelection).includes(name) || pickedInView.has(name);
  // Only what is printed has a colour and a filament to choose; a bought part comes as it is.
  const printedIn = (body: (typeof bodies)[number]) => ({ colour: shownColour(body), filament: filamentOf(parts, body.name).trim() });
  const used = bodies.filter((body) => printable.includes(body.name) && (body.colour || filamentOf(parts, body.name).trim())).map((body) => ({ ...printedIn(body), colour: body.colour }));
  const openColour = (name: string) => {
    setColouring({ body: name, bodies: isPicked(name) ? printable.filter(isPicked) : [name] });
  };
  const pickBody = (name: string, adding: boolean) => {
    const before = adding ? bodies.map((body) => body.name).filter(isPicked) : [];
    const names = before.includes(name) ? before.filter((entry) => entry !== name) : [...before, name];
    selectInTree(names.length > 1 ? { kind: 'bodies', names } : names[0] === undefined ? null : { kind: 'body', name: names[0] });
  };

  const fail = (error: unknown) => {
    setNotice(failureNotice(error, t));
  };
  const focus = (item: { kind: 'body'; name: string } | { kind: 'sketch'; id: number }) => {
    selectInTree(item);
    const box = boxOf(model, item);
    if (box) requestFocus(box);
  };
  const rename = (body: string, name: string | null) => {
    setRenaming(null);
    if (name === null) return;
    void platform()
      .design.renameBody(body, name)
      .then(() => {
        // The parts list is kept by body name; its note moves with the body.
        const filament = filamentOf(parts, body);
        if (parts[body] || filament) save({ [name]: { ...(parts[body] ?? NEW_PART), filament } }, printable.map((entry) => (entry === body ? name : entry)));
        if (treeSelection?.kind === 'body' && treeSelection.name === body) selectInTree({ kind: 'body', name });
        // Open details stay open under the new name.
        setExpanded((open) => (open === body ? name : open));
      })
      .catch(fail);
  };
  // Renaming and deleting a sketch, taking a body out: steps of the timeline, undone with the work log's Undo (A16).
  const timeline = (command: TimelineCommand) => {
    void platform().design.timeline(command).catch(fail);
  };
  const renameSketch = (id: number, name: string | null) => {
    setRenamingSketch(null);
    if (name !== null) timeline({ action: 'rename', feature: id, name });
  };
  const progress = {
    printed: printable.reduce((sum, name) => sum + (parts[name]?.printed ?? 0), 0),
    total: printable.reduce((sum, name) => sum + (parts[name]?.quantity ?? 1), 0),
  };

  return (
    // What the part is made of first, sketches last (decided 2026-11-14).
    <>
      <Tree label={t('structure.title')} first="section:bodies" several testId="structure">
        <TreeSection
          id="section:bodies"
          testId="bodies"
          icon={<IconBox className="size-icon" aria-hidden />}
          title={t('structure.bodiesTitle')}
          label={t('structure.bodies', { count: bodies.length })}
          count={bodies.length}
          meta={
            // Once something is printed: "0 of 6 printed" on a list nobody uses is noise (audit SH-390).
            progress.printed > 0 ? (
              <span className="shrink-0 text-sm font-normal text-text-subtle tabular-nums" data-testid="parts-progress">
                {t('parts.progress', progress)}
              </span>
            ) : null
          }
        >
          {bodies.length === 0 ? (
            <TreeEmpty
              icon={<IconBox className="size-icon" aria-hidden />}
              text={t('structure.noBodies')}
              action={{ label: t('structure.insertFile'), icon: <IconFileImport className="size-icon-sm" aria-hidden />, onPress: () => intoDesign(), testId: 'structure-empty-insert' }}
            />
          ) : null}
          {bodies.map((body) => {
            const kind = bodyKindOf(body, model.structure.features);
            const standard = model.structure.standardParts?.includes(body.name) === true;
            const placeholder = model.structure.placeholders?.includes(body.name) === true;
            const note = { ...(parts[body.name] ?? NEW_PART), filament: filamentOf(parts, body.name) };
            const keep = (next: typeof note) => {
              save({ [body.name]: next });
            };
            const open = expanded === body.name;
            // One symbol per kind (audit SH-396): modelled, imported, mesh, standard part.
            const icon = placeholder ? <IconShoppingCart className={rowIcon} aria-hidden /> : standard ? <IconNut className={rowIcon} aria-hidden /> : kind === 'mesh' ? <IconPolygon className={rowIcon} aria-hidden /> : kind === 'imported' ? <IconFileImport className={rowIcon} aria-hidden /> : <IconBox className={rowIcon} aria-hidden />;
            const item = { kind: 'body', name: body.name } as const;
            const done = note.printed >= note.quantity;
            const shown = body.visible && !viewHidden.includes(body.name);
            // The eye and Space hide in the view; a body that is not printed they print again, the only way to see it.
            const flip = () => {
              if (!body.visible) toggle({ bodies: [body.name], sketches: [], visible: true });
              else if (shown) hideInView([body.name]);
              else showInView([body.name]);
            };
            // UI 2027 concept, section 7: symbol row, then edit, view, structure; a row that does not fit says why.
            const actions: TreeAction[] = [
              { id: 'rename', group: 'edit', tool: true, label: t('structure.rename'), icon: <IconPencil className="size-icon-sm" aria-hidden />, command: 'tree.rename', onAction: () => setRenaming(body.name) },
              // Only what fits the body (concept section 7): a standard part is bought, not printed.
              ...(standard
                ? []
                : [
                    { id: 'colour', group: 'edit', label: t('structure.colour.menu'), icon: <IconPalette className="size-icon-sm" aria-hidden />, onAction: () => openColour(body.name) } satisfies TreeAction,
                    {
                      id: 'printed',
                      group: 'structure',
                      label: t(done ? 'structure.markOpen' : 'structure.markPrinted'),
                      icon: done ? <IconCircleDashed className="size-icon-sm" aria-hidden /> : <IconCircleCheck className="size-icon-sm" aria-hidden />,
                      onAction: () => keep({ ...note, printed: done ? 0 : note.quantity }),
                    } satisfies TreeAction,
                  ]),
              {
                id: 'visibility',
                group: 'view',
                tool: true,
                label: t(shown ? 'structure.hideShort' : 'structure.showShort'),
                icon: shown ? <IconEyeOff className="size-icon-sm" aria-hidden /> : <IconEye className="size-icon-sm" aria-hidden />,
                command: 'tree.toggle',
                reason: body.visible ? undefined : t('structure.notPrinted'),
                onAction: flip,
              },
              {
                id: 'isolate',
                group: 'view',
                tool: true,
                label: t('structure.isolate'),
                icon: <IconFocus2 className="size-icon-sm" aria-hidden />,
                command: 'view.isolate',
                reason: body.visible ? undefined : t('structure.notPrinted'),
                onAction: () => {
                  isolateInView([body.name]);
                },
              },
              {
                id: 'showAll',
                group: 'view',
                label: t('structure.showAll'),
                icon: <IconEyeCheck className="size-icon-sm" aria-hidden />,
                reason: viewHidden.length === 0 ? t('structure.reason.allShown') : undefined,
                onAction: () => {
                  showInView();
                },
              },
              { id: 'focus', group: 'view', label: t('structure.focus'), icon: <IconZoomScan className="size-icon-sm" aria-hidden />, onAction: () => focus(item) },
              // Not printing is a change of the design (a revision): checked, exported and sent to the slicer without it.
              ...(standard
                ? []
                : [
                    {
                      id: 'print',
                      group: 'structure',
                      label: t(body.visible ? 'structure.printOff' : 'structure.printOn'),
                      icon: body.visible ? <IconPrinterOff className="size-icon-sm" aria-hidden /> : <IconPrinter className="size-icon-sm" aria-hidden />,
                      onAction: () => toggle({ bodies: [body.name], sketches: [], visible: !body.visible }),
                    } satisfies TreeAction,
                  ]),
              // A library part is bought by itself; any other body can be marked as a placeholder for a bought part (placeholders.json).
              ...(standard && !placeholder
                ? []
                : [
                    {
                      id: 'placeholder',
                      group: 'structure',
                      label: t(placeholder ? 'structure.placeholderOff' : 'structure.placeholderOn'),
                      icon: placeholder ? <IconPrinter className="size-icon-sm" aria-hidden /> : <IconShoppingCart className="size-icon-sm" aria-hidden />,
                      onAction: () => {
                        void platform().design.setPlaceholder(body.name, !placeholder).catch(fail);
                      },
                    } satisfies TreeAction,
                  ]),
              // Converting fits a mesh, repairing an imported part; a part that is closed says why it needs none.
              ...(kind === 'mesh' && !standard
                ? [{ id: 'convert', group: 'structure', label: t('structure.convertShort'), icon: <IconTransform className="size-icon-sm" aria-hidden />, onAction: () => void convertMesh(body.name) } satisfies TreeAction]
                : []),
              ...(kind === 'imported' && !standard
                ? [
                    {
                      id: 'repair',
                      group: 'structure',
                      label: t('structure.repairShort'),
                      icon: <IconTool className="size-icon-sm" aria-hidden />,
                      reason: openBodies.has(body.name) ? undefined : t('structure.reason.notOpen'),
                      onAction: () => void repairBody(body.name),
                    } satisfies TreeAction,
                  ]
                : []),
              // Concept section 7: dangerous last, not in the symbol row (three fit). A Remove step from the marker on; Undo brings the body back.
              { id: 'delete', group: 'danger', label: t('structure.delete'), icon: <IconTrash className="size-icon-sm" aria-hidden />, command: 'tree.delete', onAction: () => timeline({ action: 'removeBody', body: body.name }) },
            ];
            return (
              <Fragment key={body.name}>
                <TreeItem
                  id={`body:${body.name}`}
                  // The name says what the row shows, its kind too (WCAG 2.5.3 label in name, usability U-27).
                  label={`${standard ? `${body.name} ${t('structure.standardPart')}` : kind === 'mesh' ? `${body.name} ${t('structure.mesh')}` : body.name}${body.visible || standard ? '' : ` ${t('structure.notPrinted')}`}${standard || !note.filament ? '' : ` ${note.filament}`}`}
                  selected={isPicked(body.name)}
                  dimmed={!shown}
                  expanded={open}
                  onExpand={(next) => setExpanded(next ? body.name : null)}
                  onSelect={(adding) => pickBody(body.name, adding)}
                  onOpen={() => focus(item)}
                  onSpace={flip}
                  onRename={() => setRenaming(body.name)}
                  // H and I act on this row, as in the view on what is picked (B8); the eye's own rules for an unprinted body.
                  commands={{
                    'view.hide': () => {
                      if (shown) hideInView([body.name]);
                    },
                    'view.isolate': () => {
                      if (body.visible) isolateInView([body.name]);
                    },
                  }}
                  // The field takes the name's place; the symbol stays, as in the explorer.
                  rename={
                    renaming === body.name ? (
                      <>
                        {icon}
                        <RenameField name={body.name} label={t('structure.renameLabel', { name: body.name })} onDone={(name) => rename(body.name, name)} />
                      </>
                    ) : undefined
                  }
                  actions={actions}
                  menuHead={`${body.name} · ${t(`structure.kind.${standard ? 'standard' : kind}`)}`}
                  testId="structure-body"
                  data={{ visible: shown, printed: body.visible }}
                  lead={<ExpandToggle body={body.name} open={open} onToggle={() => setExpanded(open ? null : body.name)} />}
                >
                  {icon}
                  <span className="min-w-0 flex-1 truncate">{body.name}</span>
                  {/* A space between name and kind, so the row's text reads as its name does ("CableClip mesh", U-27); a flex row shows none. */}
                  {standard || kind === 'mesh' ? ' ' : null}
                  {/* The kind fades with a hidden body's name (re-review B8). */}
                  {standard || kind === 'mesh' ? <span className={`shrink-0 text-sm font-normal ${shown ? 'text-text-muted' : 'text-text-subtle'}`}>{t(standard ? 'structure.standardPart' : 'structure.mesh')}</span> : null}
                  {body.visible || standard ? null : (
                    <>
                      {' '}
                      <span className="shrink-0 text-sm font-normal text-text-muted">{t('structure.notPrinted')}</span>
                    </>
                  )}
                  {standard || !note.filament ? null : (
                    <>
                      {' '}
                      <span className="max-w-2/5 truncate text-sm font-normal text-text-muted" data-testid="structure-body-filament">
                        {note.filament}
                      </span>
                    </>
                  )}
                  {standard ? (
                    // As wide as the dot, so every row's words end in one column.
                    <span aria-hidden className="w-control-sm shrink-0" />
                  ) : (
                    <BodyColour
                      body={body.name}
                      colour={shownColour(body)}
                      bodies={colouring?.body === body.name ? colouring.bodies : [body.name]}
                      used={used}
                      now={bodies.filter((entry) => (colouring?.body === body.name ? colouring.bodies.includes(entry.name) : entry === body)).map(printedIn)}
                      printed={printable}
                      isOpen={colouring?.body === body.name}
                      onOpenChange={(next) => {
                        if (next) openColour(body.name);
                        else setColouring(null);
                      }}
                    />
                  )}
                  {kind === 'mesh' && !standard ? <ConvertButton body={body.name} /> : null}
                  {kind === 'imported' && !standard && openBodies.has(body.name) ? <RepairButton body={body.name} /> : null}
                  {standard ? null : <PrintedToggle body={body.name} note={note} onChange={keep} />}
                  <EyeToggle name={body.name} visible={shown} printed={body.visible || standard} onToggle={flip} />
                </TreeItem>
                {open ? (
                  <TreeExtra level={3} indent className="mr-2 mt-hairline mb-2">
                    <PartDetails key={`${body.name}:${model.documentId}`} body={body.name} note={note} standard={standard} onChange={keep} />
                  </TreeExtra>
                ) : null}
              </Fragment>
            );
          })}
        </TreeSection>
        {scans.length === 0 ? null : (
          <TreeSection id="section:scans" testId="scans" icon={<IconScanCube className="size-icon" aria-hidden />} title={t('scan.title')} label={t('scan.count', { count: scans.length })} count={scans.length}>
            {scans.map((scan) => {
              const shown = !scanHidden.includes(scan.id);
              const flip = () => setScanShown(scan.id, !shown);
              const open = () => {
                selectInTree({ kind: 'scan', id: scan.id });
                const box = scan.geometry?.boundingBox;
                if (box) requestFocus({ min: box.min.toArray(), max: box.max.toArray() });
              };
              const remove = () => {
                void platform()
                  .scans.remove(scan.id)
                  .then(() => setNotice({ tone: 'success', text: t('scan.removed', { name: scan.name }) }), fail);
              };
              const state = scan.status === 'ready' ? null : t(`scan.${scan.status}`);
              return (
                <TreeItem
                  key={scan.id}
                  id={`scan:${scan.id}`}
                  label={state ? `${scan.name} ${state}` : scan.name}
                  selected={treeSelection?.kind === 'scan' && treeSelection.id === scan.id}
                  dimmed={!shown}
                  onSelect={() => selectInTree({ kind: 'scan', id: scan.id })}
                  onOpen={open}
                  onSpace={flip}
                  onRename={() => setRenamingScan(scan.id)}
                  rename={
                    renamingScan === scan.id ? (
                      <>
                        <IconScanCube className={rowIcon} aria-hidden />
                        <RenameField
                          name={scan.name}
                          label={t('structure.renameLabel', { name: scan.name })}
                          onDone={(name) => {
                            setRenamingScan(null);
                            if (name !== null) void platform().scans.rename(scan.id, name).catch(fail);
                          }}
                        />
                      </>
                    ) : undefined
                  }
                  commands={{
                    'view.hide': () => {
                      if (shown) flip();
                    },
                  }}
                  actions={[
                    { id: 'rename', group: 'edit', tool: true, label: t('structure.rename'), icon: <IconPencil className="size-icon-sm" aria-hidden />, command: 'tree.rename', onAction: () => setRenamingScan(scan.id) },
                    {
                      id: 'visibility',
                      group: 'view',
                      tool: true,
                      label: t(shown ? 'structure.hideShort' : 'structure.showShort'),
                      icon: shown ? <IconEyeOff className="size-icon-sm" aria-hidden /> : <IconEye className="size-icon-sm" aria-hidden />,
                      command: 'tree.toggle',
                      onAction: flip,
                    },
                    { id: 'focus', group: 'view', label: t('structure.focus'), icon: <IconZoomScan className="size-icon-sm" aria-hidden />, onAction: open },
                    { id: 'delete', group: 'danger', label: t('scan.remove'), icon: <IconTrash className="size-icon-sm" aria-hidden />, command: 'tree.delete', onAction: remove },
                  ]}
                  menuHead={`${scan.name} · ${t('scan.kind')}`}
                  testId="structure-scan"
                  data={{ visible: shown, status: scan.status }}
                  lead={<NoChevron />}
                >
                  <IconScanCube className={rowIcon} aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{scan.name}</span>
                  {state ? <span className="shrink-0 text-sm font-normal text-text-muted">{state}</span> : null}
                  <EyeToggle name={scan.name} visible={shown} onToggle={flip} />
                </TreeItem>
              );
            })}
          </TreeSection>
        )}
        <TreeSection
          id="section:sketches"
          icon={<CadIcon name="sketch" className="size-icon" />}
          title={t('structure.sketchesTitle')}
          label={t('structure.sketches', { count: sketches.length })}
          count={sketches.length}
          // A template's many hidden helper sketches start folded: a newcomer never needs them (usability U-22).
          empty={sketches.length === 0 || (sketches.length > 5 && sketches.every((sketch) => !sketch.visible))}
        >
          {sketches.length === 0 ? (
            <TreeEmpty
              icon={<IconPencil className="size-icon" aria-hidden />}
              text={t('structure.noSketches')}
              action={{ label: t('structure.drawSketch'), icon: <IconPencilPlus className="size-icon-sm" aria-hidden />, onPress: () => requestAssistant('sketch'), testId: 'structure-empty-sketch' }}
            />
          ) : null}
          {sketches.map((sketch) => {
            // A sketch without a name is "Sketch 12", not "#12" (audit SH-413).
            const name = sketch.name ? shown(sketch.name) : t('structure.sketchNumber', { id: sketch.id });
            const item = { kind: 'sketch', id: sketch.id } as const;
            return (
              <TreeItem
                key={sketch.id}
                id={`sketch:${String(sketch.id)}`}
                label={name}
                selected={treeSelection?.kind === 'sketch' && treeSelection.id === sketch.id}
                dimmed={!sketch.visible}
                onSelect={() => selectInTree(item)}
                onOpen={() => focus(item)}
                onSpace={() => toggle({ bodies: [], sketches: [sketch.id], visible: !sketch.visible })}
                onRename={() => setRenamingSketch(sketch.id)}
                rename={
                  renamingSketch === sketch.id ? (
                    <>
                      <CadIcon name="sketch" className={rowIcon} />
                      <RenameField name={name} label={t('structure.renameLabel', { name })} onDone={(next) => renameSketch(sketch.id, next)} />
                    </>
                  ) : undefined
                }
                commands={{
                  'view.hide': () => {
                    if (sketch.visible) toggle({ bodies: [], sketches: [sketch.id], visible: false });
                  },
                }}
                actions={[
                  { id: 'rename', group: 'edit', tool: true, label: t('structure.rename'), icon: <IconPencil className="size-icon-sm" aria-hidden />, command: 'tree.rename', onAction: () => setRenamingSketch(sketch.id) },
                  {
                    id: 'visibility',
                    group: 'view',
                    tool: true,
                    label: t(sketch.visible ? 'structure.hideShort' : 'structure.showShort'),
                    icon: sketch.visible ? <IconEyeOff className="size-icon-sm" aria-hidden /> : <IconEye className="size-icon-sm" aria-hidden />,
                    command: 'tree.toggle',
                    onAction: () => toggle({ bodies: [], sketches: [sketch.id], visible: !sketch.visible }),
                  },
                  { id: 'focus', group: 'view', label: t('structure.focus'), icon: <IconZoomScan className="size-icon-sm" aria-hidden />, onAction: () => focus(item) },
                  // SolidCraft takes the steps built on the sketch along, after a question (W4); Undo brings them back in one step.
                  { id: 'delete', group: 'danger', label: t('structure.delete'), icon: <IconTrash className="size-icon-sm" aria-hidden />, command: 'tree.delete', onAction: () => deleting.remove({ id: sketch.id, name }) },
                ]}
                menuHead={`${name} · ${t('structure.kind.sketch')}`}
                testId="structure-sketch"
                data={{ visible: sketch.visible }}
                lead={<NoChevron />}
              >
                <CadIcon name="sketch" className={rowIcon} />
                <span className="min-w-0 flex-1 truncate">{name}</span>
                {editing.has(sketch.id) ? <span className="shrink-0 text-sm font-normal text-accent-text">{t('structure.editing')}</span> : null}
                <EyeToggle name={name} visible={sketch.visible} onToggle={(visible) => toggle({ bodies: [], sketches: [sketch.id], visible })} />
              </TreeItem>
            );
          })}
        </TreeSection>
      </Tree>
      {deleting.dialog}
    </>
  );
}
