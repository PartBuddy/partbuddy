import { IconCheck, IconCopy, IconRuler2, IconTrash } from '@tabler/icons-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ListBox, ListBoxItem, Tab, TabList, TabPanel, Tabs } from 'react-aria-components';

import { FIT_KINDS, fitsInOrder, layerFitsNozzle, MAX_MATERIALS, MAX_PRINTERS, printSettingsProblem, type MaterialProfile, type PrinterProfile, type PrintSettings } from '../../../shared/contract';
import { platform } from '../platform';
import { useStudio, type ProfilesTab } from '../state/store';
import { Button, IconButton } from '../ui/Button';
import { AlertDialog } from '../ui/Dialog';
import { badgeClass, ErrorState, Skeleton } from '../ui/Feedback';
import { rawMessage } from '../ui/failure';
import { fieldLabelClass, NumberField, TextField } from '../ui/Field';
import { listItemClass, Select } from '../ui/Choice';
import { MATERIAL_CATALOG } from '../../../shared/materialCatalog';
import { PRINTER_CATALOG } from '../../../shared/printerCatalog';
import { fitsSource } from '../../../shared/toolFit';
import { Group, Setting, useHighlight } from '../shell/SettingsParts';
import { CatalogPicker, type CatalogSection } from './CatalogPicker';
import { withProfiles } from './settingsMerge';
import { ToleranceAssistant } from './ToleranceAssistant';
import { tabClass, tabListClass } from '../ui/Navigation';

const printerSections: CatalogSection[] = [...new Set(PRINTER_CATALOG.map((entry) => entry.brand))].map((brand) => ({
  id: brand,
  header: brand,
  items: PRINTER_CATALOG.filter((entry) => entry.brand === brand).map((entry) => ({ id: `${entry.brand} ${entry.model}`, label: entry.model, detail: `${entry.bed.join(' × ')} mm` })),
}));

let serial = 0;
/** A new profile id; the contract allows lower-case letters, digits and dashes. */
function newId(prefix: string): string {
  serial += 1;
  return `${prefix}-${Date.now().toString(36)}${serial.toString(36)}`;
}

/** Copies a profile under a new id and name, as the start for a new one. */
function copyOf<T extends { id: string; name: string }>(profile: T, prefix: string, suffix: string): T {
  return { ...structuredClone(profile), id: newId(prefix), name: `${profile.name} ${suffix}`.slice(0, 60) };
}

function Measure({
  label,
  value,
  onChange,
  min,
  max,
  step,
  unit,
  testId,
  hint,
  error = null,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  unit: string;
  testId: string;
  hint?: string;
  error?: string | null;
}) {
  return (
    <NumberField
      label={label}
      value={value}
      minValue={min}
      maxValue={max}
      step={step}
      unit={unit}
      size="sm"
      formatOptions={{ maximumFractionDigits: 2 }}
      onChange={(next) => {
        if (Number.isFinite(next)) onChange(next);
      }}
      hint={hint}
      error={error}
      testId={testId}
    />
  );
}

function Name({ value, onChange, label, testId }: { value: string; onChange: (value: string) => void; label: string; testId: string }) {
  const { t } = useTranslation();
  return <TextField label={label} value={value} onChange={onChange} maxLength={60} isRequired size="sm" error={value.trim() === '' ? t('print.nameRequired') : null} testId={testId} />;
}

/**
 * The profiles of one kind: the list on the left (picking one only opens it, the one in use is chosen above, audit
 * DR-093), adding, copying and deleting below it, and the form of the picked one on the right.
 */
function ProfileColumns<T extends { id: string; name: string }>({
  label,
  items,
  selected,
  onSelect,
  badge,
  onCopy,
  onDelete,
  children,
  testId,
  add,
  full = null,
}: {
  label: string;
  items: T[];
  selected: string;
  onSelect: (id: string) => void;
  badge: (item: T) => string | null;
  onCopy: () => void;
  onDelete: () => void;
  children: ReactNode;
  testId: string;
  /** A way to add a new profile, before Copy. */
  add?: ReactNode;
  /** Why no more profiles fit, or null. */
  full?: string | null;
}) {
  const { t } = useTranslation();
  // A deleted profile is gone with its values: ask first (UI 2027 A5, audit "Löschen ohne Rückfrage").
  const [confirming, setConfirming] = useState(false);
  const name = items.find((item) => item.id === selected)?.name ?? '';
  return (
    <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-5">
      <AlertDialog
        isOpen={confirming}
        onClose={() => setConfirming(false)}
        title={t('print.deleteTitle', { name })}
        body={<p>{t('print.deleteBody')}</p>}
        confirmLabel={t('print.deleteConfirm')}
        onConfirm={onDelete}
        testId={`${testId}-delete-dialog`}
        confirmTestId={`${testId}-delete-confirm`}
      />
      <div className="flex min-w-0 flex-col gap-2">
        {/* The opened one has a quiet fill, no accent (calm selection of the click dummy); "In use" is said by its badge. */}
        <ListBox
          aria-label={label}
          items={items}
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[selected]}
          onSelectionChange={(keys) => {
            if (keys === 'all') return;
            const [key] = [...keys];
            if (typeof key === 'string') onSelect(key);
          }}
          className="flex max-h-menu-max flex-col overflow-auto rounded-md border border-border bg-surface p-1 outline-none"
          data-testid={`${testId}-list`}
        >
          {(item) => (
            <ListBoxItem id={item.id} textValue={item.name} className={`${listItemClass} selected:bg-surface-pressed`}>
              <span className="min-w-0 flex-1 break-words">{item.name}</span>
              {badge(item) ? <span className={badgeClass()}>{badge(item)}</span> : null}
            </ListBoxItem>
          )}
        </ListBox>
        {/* Adding in words, copying and deleting as symbols with their names as tooltips: one row in the narrow column. */}
        <div className="flex flex-wrap items-center gap-1">
          {add}
          <span aria-hidden className="flex-1" />
          <IconButton label={t('print.copy')} tone="secondary" onPress={onCopy} isDisabled={full !== null} disabledReason={full ?? undefined} data-testid={`${testId}-copy`}>
            <IconCopy className="size-icon-sm" aria-hidden />
          </IconButton>
          <IconButton label={t('print.delete')} tone="secondary" onPress={() => setConfirming(true)} isDisabled={items.length <= 1} disabledReason={t('reasons.lastProfile')} data-testid={`${testId}-delete`}>
            <IconTrash className="size-icon-sm" aria-hidden />
          </IconButton>
        </div>
        {full ? (
          <p className="text-xs text-text-muted" data-testid={`${testId}-full`}>
            {full}
          </p>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-3">{children}</div>
    </div>
  );
}

function PrinterForm({ printer, onChange }: { printer: PrinterProfile; onChange: (printer: PrinterProfile) => void }) {
  const { t } = useTranslation();
  const axes = ['x', 'y', 'z'] as const;
  return (
    <>
      <Name label={t('print.name')} value={printer.name} onChange={(name) => onChange({ ...printer, name })} testId="printer-name" />
      <fieldset className="flex flex-col gap-1">
        <legend className={fieldLabelClass}>{t('print.bed')}</legend>
        <div className="grid grid-cols-3 gap-2">
          {axes.map((axis, i) => (
            <Measure
              key={axis}
              label={axis.toUpperCase()}
              value={printer.bed[i] ?? 0}
              min={20}
              max={2000}
              step={1}
              unit="mm"
              testId={`printer-bed-${axis}`}
              onChange={(value) => {
                const bed: PrinterProfile['bed'] = [...printer.bed];
                bed[i] = value;
                onChange({ ...printer, bed });
              }}
            />
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-2">
        <Measure label={t('print.nozzle')} value={printer.nozzle} min={0.1} max={2} step={0.05} unit="mm" testId="printer-nozzle" onChange={(nozzle) => onChange({ ...printer, nozzle })} />
        <Measure
          label={t('print.layer')}
          value={printer.layer}
          min={0.04}
          max={1.2}
          step={0.02}
          unit="mm"
          testId="printer-layer"
          error={layerFitsNozzle(printer) ? null : t('print.layerOverNozzle')}
          onChange={(layer) => onChange({ ...printer, layer })}
        />
      </div>
      <p className="text-xs text-text-muted">{t('print.printerHint')}</p>
    </>
  );
}

/** `onMeasure` null: no tolerance assistant here (the first start, where a wizard inside the setup's steps confused, A13). */
function MaterialForm({ material, onChange, onMeasure, returned, onReturned }: { material: MaterialProfile; onChange: (material: MaterialProfile) => void; onMeasure: (() => void) | null; returned: boolean; onReturned: () => void }) {
  const { t } = useTranslation();
  return (
    <>
      <Name label={t('print.name')} value={material.name} onChange={(name) => onChange({ ...material, name })} testId="material-name" />
      <div className="grid grid-cols-2 gap-2">
        <Measure label={t('print.overhang')} value={material.overhang} min={20} max={70} step={1} unit="°" testId="material-overhang" onChange={(overhang) => onChange({ ...material, overhang })} />
        <Measure label={t('print.holeShrink')} hint={t('print.holeShrinkHint')} value={material.holeShrink} min={0} max={1} step={0.05} unit="mm" testId="material-hole" onChange={(holeShrink) => onChange({ ...material, holeShrink })} />
      </div>
      <fieldset className="flex flex-col gap-1">
        <legend className={fieldLabelClass}>{t('print.clearance')}</legend>
        {/* What each fit means stands under its field (audit DR-114), in the words of the tolerance assistant. */}
        <div className="grid grid-cols-2 gap-x-2 gap-y-3">
          {FIT_KINDS.map((fit) => (
            <Measure
              key={fit}
              label={t(`print.fit.${fit}`)}
              hint={t(`print.tolerance.fitRule.${fit}`)}
              value={material.clearance[fit]}
              min={-0.5}
              max={2}
              step={0.05}
              unit="mm"
              testId={`material-fit-${fit}`}
              onChange={(value) => onChange({ ...material, clearance: { ...material.clearance, [fit]: value } })}
            />
          ))}
        </div>
        {fitsSource(material) === 'olderComb' ? (
          <p className="text-xs text-warning" data-testid="material-fits-older-comb">
            {t('print.fitsOlderComb')}
          </p>
        ) : null}
        {fitsInOrder(material.clearance) ? null : (
          <p role="alert" className="text-xs text-danger" data-testid="material-fit-order">
            {t('print.fitOrder')}
          </p>
        )}
      </fieldset>
      <div className="flex flex-col items-start gap-1 border-t border-border pt-3">
        <p className="text-xs text-text-muted">{t('print.materialHint')}</p>
        {onMeasure ? (
          <Button autoFocus={returned} onFocus={onReturned} onPress={onMeasure} data-testid="tolerance-start">
            <IconRuler2 className="size-icon-sm" aria-hidden />
            {t('print.tolerance.start')}
          </Button>
        ) : null}
      </div>
    </>
  );
}

/** Changes wait this long, so typing a name writes the file once and not per letter. */
const SAVE_DELAY_MS = 400;

/**
 * "Printer and material" (UI 2027, A17, in the A14 frame of the settings and in the first start): which printer is in
 * use and which material new parts get, as rows of their own; then the profiles, each kind a list and the form of the
 * picked one. Every change applies at once, as in the other settings (audit A-23), and says it is saved. A profile
 * without a name, a layer over its nozzle or fits that do not grow from clamp to turn are held back and say so until
 * fixed (`printSettingsProblem`). `inDialog`: inside the first start, which has steps of its own, the tolerance
 * assistant stays in the settings (A13).
 */
export function PrintProfilesEditor({ after, inDialog = false }: { after?: ReactNode; inDialog?: boolean } = {}) {
  const { t } = useTranslation();
  const part = useStudio((s) => s.print);
  const tab = useStudio((s) => s.profilesTab);
  const setTab = useStudio((s) => s.setProfilesTab);
  const [draft, setLoaded] = useState<PrintSettings | null>(null);
  // The change still waiting for its save; written at once when the editor closes.
  const pending = useRef<PrintSettings | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The profiles open in the forms; the printer in use and the default material are chosen apart from them.
  const [printerId, setPrinterId] = useState<string | null>(null);
  const [materialId, setMaterialId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A quiet "Saved" after a write, so an automatic save is seen (audit DR-127); gone with the next change.
  const [saved, setSaved] = useState(false);
  // Measuring tolerances replaces the profiles; coming back puts the focus on its button again (APG dialog).
  const [measuring, setMeasuring] = useState(false);
  const [returned, setReturned] = useState(false);
  // Why the profiles could not be read (the raw message, for "Details"); "Try again" reads them once more.
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loads, setLoads] = useState(0);
  const { ref: profilesRef, hit } = useHighlight(['printers', 'materials', 'tolerance']);
  useEffect(() => {
    let live = true;
    void platform()
      .print.settings()
      .then((settings) => {
        if (!live) return;
        setLoaded(settings);
        setMaterialId(part?.material.id ?? settings.material);
      })
      .catch((reason: unknown) => {
        console.warn('PartBuddy: reading the print profiles failed', reason);
        if (live) setLoadError(rawMessage(reason));
      });
    return () => {
      live = false;
    };
    // Loaded once when the dialog opens (and again on "Try again"); the draft is the user's from then on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loads]);
  const write = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const next = pending.current;
    pending.current = null;
    if (!next) return;
    const trimmed: PrintSettings = {
      ...next,
      printers: next.printers.map((item) => ({ ...item, name: item.name.trim() })),
      materials: next.materials.map((item) => ({ ...item, name: item.name.trim() })),
    };
    // The design rules and the check's extra checks are switched beside the editor (BC-24): kept as saved, not as loaded here.
    platform()
      .print.settings()
      .then((stored) => platform().print.saveSettings(withProfiles(trimmed, stored)))
      .then(() => {
        setError(null);
        setSaved(true);
      })
      .catch((reason: unknown) => {
        console.warn('PartBuddy: saving the print profiles failed', reason);
        setError(t('print.saveFailed'));
      });
  };
  const writeRef = useRef(write);
  useEffect(() => {
    writeRef.current = write;
  });
  // Closing the settings saves what is still waiting.
  useEffect(
    () => () => {
      writeRef.current();
    },
    [],
  );
  if (!draft)
    return loadError === null ? (
      <Skeleton label={t('print.loading')} rows={4} testId="print-loading" />
    ) : (
      <ErrorState
        text={t('print.loadFailed')}
        detail={loadError}
        onRetry={() => {
          setLoadError(null);
          setLoads((count) => count + 1);
        }}
        testId="print-load-failed"
      />
    );

  const inUse = draft.printers.find((item) => item.id === draft.printer) ?? draft.printers[0];
  const printer = draft.printers.find((item) => item.id === printerId) ?? inUse;
  const material = draft.materials.find((item) => item.id === materialId) ?? draft.materials[0];
  if (!printer || !material || !inUse) return null;
  const setPrinter = (next: PrinterProfile) => {
    setDraft({ ...draft, printers: draft.printers.map((item) => (item.id === next.id ? next : item)) });
  };
  const setMaterial = (next: MaterialProfile) => {
    setDraft({ ...draft, materials: draft.materials.map((item) => (item.id === next.id ? next : item)) });
  };
  const invalid = printSettingsProblem(draft);
  function setDraft(next: PrintSettings) {
    setLoaded(next);
    setSaved(false);
    if (timer.current) clearTimeout(timer.current);
    // A missing name, a layer over the nozzle or fits out of order keep the last saved profiles; the field says why.
    if (printSettingsProblem(next)) {
      pending.current = null;
      return;
    }
    pending.current = next;
    timer.current = setTimeout(write, SAVE_DELAY_MS);
  }

  if (measuring) {
    return (
      <ToleranceAssistant
        materials={draft.materials}
        material={material.id}
        printer={inUse}
        onApply={(next) => {
          setMaterial(next);
          setMaterialId(next.id);
        }}
        onClose={() => {
          setMeasuring(false);
          setReturned(true);
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6" data-testid="print-profiles-editor">
      <Group id="inUse">
        <Setting id="printerInUse">
          <Select
            aria-label={t('print.printerInUse')}
            value={inUse.id}
            items={draft.printers.map((item) => ({ id: item.id, label: item.name }))}
            onChange={(id) => {
              setDraft({ ...draft, printer: id });
            }}
            className="w-field-select"
            testId="printer-in-use"
            itemTestId="printer-in-use-option"
          />
        </Setting>
        <Setting id="defaultMaterial">
          <Select
            aria-label={t('print.defaultMaterial')}
            value={draft.material}
            items={draft.materials.map((item) => ({ id: item.id, label: item.name }))}
            onChange={(id) => {
              setDraft({ ...draft, material: id });
            }}
            className="w-field-select"
            testId="material-default"
            itemTestId="material-default-option"
          />
        </Setting>
      </Group>
      <div ref={profilesRef} data-highlighted={hit || undefined} className="rounded-lg data-[highlighted]:outline-2 data-[highlighted]:outline-offset-4 data-[highlighted]:outline-accent">
        <Group id="profiles">
          <Tabs className="flex flex-col gap-4 px-4 pt-2 pb-4" selectedKey={tab} onSelectionChange={(key) => setTab(key as ProfilesTab)}>
            <TabList aria-label={t('print.title')} className={tabListClass()}>
              {(['printer', 'material'] as const).map((id) => (
                <Tab key={id} id={id} className={tabClass()} data-testid={`print-tab-${id}`}>
                  {t(`print.tab.${id}`)}
                </Tab>
              ))}
            </TabList>
            <TabPanel id="printer" className="outline-none">
              <ProfileColumns
                label={t('print.printers')}
                items={draft.printers}
                selected={printer.id}
                onSelect={setPrinterId}
                badge={(item) => (item.id === draft.printer ? t('print.inUse') : null)}
                onCopy={() => {
                  const copy = copyOf(printer, 'printer', t('print.copySuffix'));
                  setDraft({ ...draft, printers: [...draft.printers, copy] });
                  setPrinterId(copy.id);
                }}
                onDelete={() => {
                  const printers = draft.printers.filter((item) => item.id !== printer.id);
                  // The one in use deleted, the first left takes over.
                  setDraft({ ...draft, printers, printer: draft.printer === printer.id ? (printers[0]?.id ?? draft.printer) : draft.printer });
                  setPrinterId(null);
                }}
                testId="printers"
                full={draft.printers.length >= MAX_PRINTERS ? t('print.printersFull', { count: MAX_PRINTERS }) : null}
                add={
                  <CatalogPicker
                    sections={printerSections}
                    texts="print"
                    addTestId="printers-add"
                    testId="printer-catalog"
                    isDisabled={draft.printers.length >= MAX_PRINTERS}
                    onPick={(id) => {
                      const entry = PRINTER_CATALOG.find((item) => `${item.brand} ${item.model}` === id);
                      if (!entry) return;
                      const added: PrinterProfile = { id: newId('printer'), name: `${entry.brand} ${entry.model}`.slice(0, 60), bed: [...entry.bed], nozzle: entry.nozzle, layer: entry.layer };
                      setDraft({ ...draft, printers: [...draft.printers, added] });
                      setPrinterId(added.id);
                    }}
                  />
                }
              >
                <PrinterForm key={printer.id} printer={printer} onChange={setPrinter} />
              </ProfileColumns>
            </TabPanel>
            <TabPanel id="material" className="outline-none">
              <ProfileColumns
                label={t('print.materials')}
                items={draft.materials}
                selected={material.id}
                onSelect={setMaterialId}
                badge={(item) => (item.id === part?.material.id ? t('print.thisPart') : item.id === draft.material ? t('print.default') : null)}
                onCopy={() => {
                  const copy = copyOf(material, 'material', t('print.copySuffix'));
                  setDraft({ ...draft, materials: [...draft.materials, copy] });
                  setMaterialId(copy.id);
                }}
                onDelete={() => {
                  const materials = draft.materials.filter((item) => item.id !== material.id);
                  const fallback = materials[0]?.id ?? draft.material;
                  setDraft({ ...draft, materials, material: draft.material === material.id ? fallback : draft.material });
                  setMaterialId(fallback);
                }}
                testId="materials"
                full={draft.materials.length >= MAX_MATERIALS ? t('print.materialsFull', { count: MAX_MATERIALS }) : null}
                add={
                  <CatalogPicker
                    sections={[{ id: 'materials', items: MATERIAL_CATALOG.map((entry) => ({ id: entry.name, label: entry.name, detail: t('print.overhangShort', { degrees: entry.overhang }) })) }]}
                    texts="print.materialCatalog"
                    addTestId="materials-add"
                    testId="material-catalog"
                    isDisabled={draft.materials.length >= MAX_MATERIALS}
                    onPick={(id) => {
                      const entry = MATERIAL_CATALOG.find((item) => item.name === id);
                      if (!entry) return;
                      const added: MaterialProfile = { id: newId('material'), name: entry.name, overhang: entry.overhang, holeShrink: entry.holeShrink, clearance: { ...entry.clearance } };
                      setDraft({ ...draft, materials: [...draft.materials, added] });
                      setMaterialId(added.id);
                    }}
                  />
                }
              >
                <MaterialForm
                  key={material.id}
                  material={material}
                  onChange={setMaterial}
                  onMeasure={inDialog ? null : () => setMeasuring(true)}
                  returned={returned}
                  onReturned={() => setReturned(false)}
                />
              </ProfileColumns>
            </TabPanel>
          </Tabs>
        </Group>
      </div>
      {error || invalid ? (
        <p role="alert" className="-mt-3 px-1 text-sm text-danger" data-testid="print-unsaved">
          {error ?? t(`print.${invalid?.problem ?? 'nameMissing'}`, { name: invalid?.name ?? '' })}
        </p>
      ) : saved ? (
        <p role="status" className="-mt-3 flex items-center gap-1 px-1 text-sm text-text-muted" data-testid="print-saved">
          <IconCheck className="size-icon-sm text-success" aria-hidden />
          {t('print.saved')}
        </p>
      ) : null}
      {after}
    </div>
  );
}
