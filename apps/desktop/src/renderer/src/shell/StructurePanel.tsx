import { IconBox, IconCircleCheck, IconCircleDashed, IconEye, IconEyeCheck, IconEyeOff, IconFocus2, IconFileImport, IconFocusCentered, IconPencil, IconPencilPlus, IconNut, IconPolygon, IconSparkles, IconTransform, IconTool } from '@tabler/icons-react';
import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToggleButton } from 'react-aria-components';
import { Box3, Vector3 } from 'three';

import { bodyKindOf } from './bodyKinds';
import { useConvertMesh, useRepairBody } from './bodyFixes';
import { useFileImport } from './fileImport';
import { ExpandToggle, NEW_PART, PartDetails, PrintedToggle, useParts } from './PartDetails';
import { NoChevron, RenameField, Tree, TreeEmpty, TreeExtra, TreeItem, TreeSection, rowIcon, rowTool, type TreeAction } from './Tree';
import { NoPart } from './NoPart';
import { platform } from '../platform';
import { useStudio, type ModelState } from '../state/store';
import { Button, IconButton, iconButtonClass } from '../ui/Button';
import { Tip } from '../ui/Tooltip';
import { CadIcon } from '../ui/CadIcon';
import { failureNotice } from '../ui/failure';
import { EmptyState } from '../ui/Feedback';

/** Row tools in the tree: as tall as the row, reached by the tree's own keys, not by Tab. */
const tool = iconButtonClass('sm');

function EyeToggle({ name, visible, onToggle }: { name: string; visible: boolean; onToggle: (visible: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <Tip label={t(visible ? 'structure.hide' : 'structure.show', { name })} command="tree.toggle">
      <ToggleButton
        aria-label={t(visible ? 'structure.hide' : 'structure.show', { name })}
        isSelected={visible}
        onChange={onToggle}
        excludeFromTabOrder
        // Shown on hover, focus and selection, always for a hidden item (a state), like a CAD browser.
        className={`${tool} ${visible ? rowTool : ''}`}
      >
        {visible ? <IconEye className="size-icon" aria-hidden /> : <IconEyeOff className="size-icon" aria-hidden />}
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
  const convertMesh = useConvertMesh();
  const repairBody = useRepairBody();
  const model = useStudio((s) => s.model);
  const setNotice = useStudio((s) => s.setNotice);
  const treeSelection = useStudio((s) => s.treeSelection);
  const picks = useStudio((s) => s.selections);
  const selectInTree = useStudio((s) => s.selectInTree);
  const requestFocus = useStudio((s) => s.requestFocus);
  const requestAssistant = useStudio((s) => s.requestAssistant);
  const { intoDesign } = useFileImport();
  const ready = model.status === 'ready' ? model : null;
  // The parts list (P6): printed bodies get a printed switch, every body its copies and a note.
  const printable = ready ? ready.structure.bodies.map((body) => body.name).filter((name) => ready.structure.standardParts?.includes(name) !== true) : [];
  const { parts, save } = useParts(ready?.documentId ?? null, printable);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const findings = useStudio((s) => s.printCheck?.result.findings);
  // The panel stays and says why it is empty (UI 2027 concept, section 3).
  if (model.status !== 'ready') return <NoPart body={t('layout.empty.structure')} testId="structure" />;
  const { bodies, sketches } = model.structure;
  // A part with nothing in it yet: the tab's empty state with the next steps (A7), not two folded heads with a 0.
  if (bodies.length === 0 && sketches.length === 0) {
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

  const fail = (error: unknown) => {
    setNotice(failureNotice(error, t));
  };
  const toggle = (command: { bodies: string[]; sketches: number[]; visible: boolean }) => {
    void platform().design.visibility(command).catch(fail);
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
        const note = parts[body];
        if (note) save(name, note, printable.map((entry) => (entry === body ? name : entry)));
        if (treeSelection?.kind === 'body' && treeSelection.name === body) selectInTree({ kind: 'body', name });
        // Open details stay open under the new name.
        setExpanded((open) => (open === body ? name : open));
      })
      .catch(fail);
  };
  const progress = {
    printed: printable.reduce((sum, name) => sum + (parts[name]?.printed ?? 0), 0),
    total: printable.reduce((sum, name) => sum + (parts[name]?.quantity ?? 1), 0),
  };

  return (
    // What the part is made of first, sketches last (decided 2026-11-14).
    <Tree label={t('structure.title')} first="section:bodies" testId="structure">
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
          const note = parts[body.name] ?? NEW_PART;
          const keep = (next: typeof note) => {
            save(body.name, next);
          };
          const open = expanded === body.name;
          // One symbol per kind (audit SH-396): modelled, imported, mesh, standard part.
          const icon = standard ? <IconNut className={rowIcon} aria-hidden /> : kind === 'mesh' ? <IconPolygon className={rowIcon} aria-hidden /> : kind === 'imported' ? <IconFileImport className={rowIcon} aria-hidden /> : <IconBox className={rowIcon} aria-hidden />;
          const item = { kind: 'body', name: body.name } as const;
          const done = note.printed >= note.quantity;
          const hidden = bodies.filter((other) => !other.visible).map((other) => other.name);
          // UI 2027 concept, section 7: symbol row, then edit, view, structure; a row that does not fit says why.
          const actions: TreeAction[] = [
            { id: 'rename', group: 'edit', tool: true, label: t('structure.rename'), icon: <IconPencil className="size-icon-sm" aria-hidden />, command: 'tree.rename', onAction: () => setRenaming(body.name) },
            // Only what fits the body (concept section 7): a standard part is bought, not printed.
            ...(standard
              ? []
              : [
                  {
                    id: 'printed',
                    group: 'edit',
                    label: t(done ? 'structure.markOpen' : 'structure.markPrinted'),
                    icon: done ? <IconCircleDashed className="size-icon-sm" aria-hidden /> : <IconCircleCheck className="size-icon-sm" aria-hidden />,
                    onAction: () => keep({ ...note, printed: done ? 0 : note.quantity }),
                  } satisfies TreeAction,
                ]),
            {
              id: 'visibility',
              group: 'view',
              tool: true,
              label: t(body.visible ? 'structure.hideShort' : 'structure.showShort'),
              icon: body.visible ? <IconEyeOff className="size-icon-sm" aria-hidden /> : <IconEye className="size-icon-sm" aria-hidden />,
              command: 'tree.toggle',
              onAction: () => toggle({ bodies: [body.name], sketches: [], visible: !body.visible }),
            },
            {
              id: 'isolate',
              group: 'view',
              tool: true,
              label: t('structure.isolate'),
              icon: <IconFocus2 className="size-icon-sm" aria-hidden />,
              onAction: () => {
                const others = bodies.filter((other) => other.name !== body.name && other.visible).map((other) => other.name);
                if (others.length > 0) toggle({ bodies: others, sketches: [], visible: false });
                if (!body.visible) toggle({ bodies: [body.name], sketches: [], visible: true });
              },
            },
            {
              id: 'showAll',
              group: 'view',
              label: t('structure.showAll'),
              icon: <IconEyeCheck className="size-icon-sm" aria-hidden />,
              reason: hidden.length === 0 ? t('structure.reason.allShown') : undefined,
              onAction: () => toggle({ bodies: hidden, sketches: [], visible: true }),
            },
            { id: 'focus', group: 'view', label: t('structure.focus'), icon: <IconFocusCentered className="size-icon-sm" aria-hidden />, onAction: () => focus(item) },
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
          ];
          return (
            <Fragment key={body.name}>
              <TreeItem
                id={`body:${body.name}`}
                // The name says what the row shows, its kind too (WCAG 2.5.3 label in name, usability U-27).
                label={standard ? `${body.name} ${t('structure.standardPart')}` : kind === 'mesh' ? `${body.name} ${t('structure.mesh')}` : body.name}
                selected={(treeSelection?.kind === 'body' && treeSelection.name === body.name) || pickedInView.has(body.name)}
                dimmed={!body.visible}
                expanded={open}
                onExpand={(next) => setExpanded(next ? body.name : null)}
                onSelect={() => selectInTree(item)}
                onOpen={() => focus(item)}
                onSpace={() => toggle({ bodies: [body.name], sketches: [], visible: !body.visible })}
                onRename={() => setRenaming(body.name)}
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
                data={{ visible: body.visible }}
                lead={<ExpandToggle body={body.name} open={open} onToggle={() => setExpanded(open ? null : body.name)} />}
              >
                {icon}
                <span className="min-w-0 flex-1 truncate">{body.name}</span>
                {/* A space between name and kind, so the row's text reads as its name does ("CableClip mesh", U-27); a flex row shows none. */}
                {standard || kind === 'mesh' ? ' ' : null}
                {standard ? <span className="shrink-0 text-sm font-normal text-text-muted">{t('structure.standardPart')}</span> : kind === 'mesh' ? <span className="shrink-0 text-sm font-normal text-text-muted">{t('structure.mesh')}</span> : null}
                {/* A body's own colour (a colour of a logo for a multi-colour print), as the slicer gets its filament. */}
                {body.colour ? <span className="size-dot shrink-0 rounded-full border border-border-strong" style={{ background: body.colour }} title={body.colour} data-testid="structure-body-colour" /> : null}
                {kind === 'mesh' && !standard ? <ConvertButton body={body.name} /> : null}
                {kind === 'imported' && !standard && openBodies.has(body.name) ? <RepairButton body={body.name} /> : null}
                {standard ? null : <PrintedToggle body={body.name} note={note} onChange={keep} />}
                <EyeToggle name={body.name} visible={body.visible} onToggle={(visible) => toggle({ bodies: [body.name], sketches: [], visible })} />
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
          const name = sketch.name || t('structure.sketchNumber', { id: sketch.id });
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
              actions={[
                {
                  id: 'visibility',
                  group: 'view',
                  label: t(sketch.visible ? 'structure.hideShort' : 'structure.showShort'),
                  icon: sketch.visible ? <IconEyeOff className="size-icon-sm" aria-hidden /> : <IconEye className="size-icon-sm" aria-hidden />,
                  command: 'tree.toggle',
                  onAction: () => toggle({ bodies: [], sketches: [sketch.id], visible: !sketch.visible }),
                },
                { id: 'focus', group: 'view', label: t('structure.focus'), icon: <IconFocusCentered className="size-icon-sm" aria-hidden />, onAction: () => focus(item) },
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
  );
}
