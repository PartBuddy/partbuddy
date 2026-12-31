import { IconArrowLeft, IconZoomIn } from '@tabler/icons-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton, Heading } from 'react-aria-components';

import { FIT_KINDS, layerFitsNozzle, type FitKind, type MaterialProfile, type PrinterProfile, type Slicer } from '../../../shared/contract';
import { testPieceSizes } from '../../../shared/testPieces';
import { applyReadings, FIT_STEPS, HOLE_SIZES, OVERHANG_STEPS, type ToleranceReadings } from '../../../shared/tolerances';
import { onceFilePicked, platform } from '../platform';
import { Button, pressable } from '../ui/Button';
import { Select } from '../ui/Choice';
import { AlertDialog, Dialog } from '../ui/Dialog';
import { badgeClass, Busy } from '../ui/Feedback';
import { NumberField } from '../ui/Field';
import { StepMark } from '../ui/Navigation';
import { Tip } from '../ui/Tooltip';

const STEPS = ['material', 'pieces', 'results', 'preview'] as const;
type Step = (typeof STEPS)[number];
const NONE = 'none';

/** Stands in for the picture when it could not be made. */
const PICTURE_FAILED = 'failed';

/** Where an export of the test pieces stands: under way, done (in words) or failed. */
type ExportState = { state: 'working' } | { state: 'done'; text: string } | { state: 'failed' };

/**
 * "Measure tolerances" (decided 2026-11-08): test pieces from SolidCraft for the printer in use, a
 * short print guide, the readings and a before/after preview. Applying writes the material into
 * the material like any change. Only the material's design values change, never slicer settings.
 * It takes the place of the profiles in the settings instead of a second dialog above them (audit
 * N-05); Escape and "Back to the profiles" return there, after asking once when readings would be lost (audit DR-129).
 * UI 2027, A17: the steps as a stepper like the first start's, the export's progress and failure in their own tones.
 */
export function ToleranceAssistant({
  materials,
  material: initial,
  printer,
  onApply,
  onClose,
}: {
  materials: MaterialProfile[];
  material: string;
  printer: PrinterProfile;
  onApply: (material: MaterialProfile) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [index, setIndex] = useState(0);
  const [materialId, setMaterialId] = useState(initial);
  const [readings, setReadings] = useState<ToleranceReadings>({ fits: {}, holes: HOLE_SIZES.map(() => null), overhang: null });
  const [picture, setPicture] = useState<string | null>(null);
  // The picture large: at 1024 × 640 its digits are about 8 px high in the step (A17 rests).
  const [large, setLarge] = useState(false);
  const [slicers, setSlicers] = useState<Slicer[]>([]);
  const [status, setStatus] = useState<ExportState | null>(null);
  // Leaving with readings asks first: they are typed off a caliper and lost with the assistant.
  const [asking, setAsking] = useState(false);
  const read = Object.keys(readings.fits).length > 0 || readings.holes.some((hole) => hole !== null) || readings.overhang !== null;
  const leave = () => {
    if (read) setAsking(true);
    else onClose();
  };
  /** The export that runs: `''` to a file, else the slicer's id; its button spins, the others wait. */
  const [exporting, setExporting] = useState<string | null>(null);
  const number = useMemo(() => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 }), [i18n.language]);
  const step: Step = STEPS[index] ?? 'material';
  const material = materials.find((item) => item.id === materialId) ?? materials[0];

  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [index]);

  // The picture and the slicers are read when the step with the test pieces comes up.
  // A printer saved before BC-14 may have a layer over its nozzle: no test pieces for it, and the step says why.
  const layerFits = layerFitsNozzle(printer);
  // A piece larger than the bed either way round (BC-20 review): said, not blocked, since the bed in the profile may be the user's guess.
  const [bedX, bedY] = printer.bed;
  const tooLarge = useMemo(() => Object.values(testPieceSizes(printer)).find(([x, y]) => !((x <= bedX && y <= bedY) || (x <= bedY && y <= bedX))) ?? null, [printer, bedX, bedY]);
  useEffect(() => {
    if (step !== 'pieces') return;
    let live = true;
    if (layerFits)
      void platform()
        .print.testPiecesPicture({ nozzle: printer.nozzle, layer: printer.layer, holeShrink: material?.holeShrink })
        .then((result) => {
          if (live) setPicture(result.picture);
        })
        .catch((reason: unknown) => {
          console.warn('PartBuddy: the test pieces could not be pictured', reason);
          // The step works without it; it says the picture is missing instead of leaving a gap (audit DR-139).
          if (live) setPicture(PICTURE_FAILED);
        });
    void platform()
      .design.slicers()
      .then((found) => {
        if (live) setSlicers(found);
      })
      .catch(() => {
        if (live) setSlicers([]);
      });
    return () => {
      live = false;
    };
  }, [step, printer.nozzle, printer.layer, layerFits, material?.holeShrink]);

  if (!material) return null;
  const result = applyReadings(material, readings, printer.nozzle);

  const exportPieces = (slicer: string | null) => {
    const say = () => {
      setStatus({ state: 'working' });
      setExporting(slicer ?? '');
    };
    // To a file only once its place is chosen, not behind the save dialog.
    if (slicer) say();
    onceFilePicked(platform().print.exportTestPieces({ nozzle: printer.nozzle, layer: printer.layer, holeShrink: material.holeShrink, slicer }), say)
      .then((done) => {
        setStatus(done ? { state: 'done', text: done.slicer ? t('print.tolerance.opened', { name: done.slicer }) : t('print.tolerance.saved', { file: done.file ?? '' }) } : null);
      })
      .catch((reason: unknown) => {
        console.warn('PartBuddy: exporting the test pieces failed', reason);
        setStatus({ state: 'failed' });
      })
      .finally(() => {
        setExporting(null);
      });
  };

  const fitItems = [{ id: NONE, label: t('print.tolerance.notRead') }, ...FIT_STEPS.map((value) => ({ id: String(value), label: `${number.format(value)} mm` }))];
  const overhangItems = [{ id: NONE, label: t('print.tolerance.notRead') }, ...OVERHANG_STEPS.map((value) => ({ id: String(value), label: `${String(value)}°` }))];
  const setFit = (fit: FitKind, id: string) => {
    const fits: ToleranceReadings['fits'] = Object.fromEntries(Object.entries(readings.fits).filter(([key]) => key !== fit));
    if (id !== NONE) fits[fit] = Number(id);
    setReadings({ ...readings, fits });
  };
  const rows: { key: string; label: string; before: string; after: string }[] = [
    { key: 'overhang', label: t('print.overhang'), before: `${String(material.overhang)}°`, after: `${String(result.material.overhang)}°` },
    { key: 'hole', label: t('print.holeShrink'), before: `${number.format(material.holeShrink)} mm`, after: `${number.format(result.material.holeShrink)} mm` },
    ...FIT_KINDS.map((fit) => ({ key: fit, label: `${t('print.clearance')}: ${t(`print.fit.${fit}`)}`, before: `${number.format(material.clearance[fit])} mm`, after: `${number.format(result.material.clearance[fit])} mm` })),
  ];
  // Holes larger than drawn are said but do not hold the profile back: the allowance is 0, the rest applies (audit MG-31).
  const oversize = result.problems.flatMap((problem) => (problem.field === 'oversize' ? [problem.by] : []))[0];
  const problems = result.problems.flatMap((problem) =>
    problem.field === 'oversize'
      ? []
      : problem.field === 'fit'
        ? [t('print.tolerance.problem.fit', { fit: t(`print.fit.${problem.fit}`) })]
        : problem.field === 'hole'
          ? [t('print.tolerance.problem.hole', { size: problem.size })]
          : [t(`print.tolerance.problem.${problem.field}`)],
  );
  const last = index === STEPS.length - 1;
  const progress = t('print.tolerance.progress', { step: index + 1, count: STEPS.length, name: t(`print.tolerance.step.${step}`) });

  return (
          <section
            aria-labelledby="tolerance-title"
            className="flex flex-1 flex-col gap-3"
            data-testid="tolerance-assistant"
            data-step={step}
            data-section-takeover
            onKeyDown={(event) => {
              // Escape goes back to the profiles, not out of the settings; the question above it handles its own.
              if (event.key !== 'Escape' || event.defaultPrevented || asking || large) return;
              event.stopPropagation();
              leave();
            }}
          >
            <AlertDialog
              isOpen={asking}
              onClose={() => setAsking(false)}
              title={t('print.tolerance.discardTitle')}
              body={<p>{t('print.tolerance.discardBody')}</p>}
              confirmLabel={t('print.tolerance.discard')}
              onConfirm={onClose}
              testId="tolerance-discard"
              confirmTestId="tolerance-discard-confirm"
            />
            {large && picture && picture !== PICTURE_FAILED ? (
              <Dialog onClose={() => setLarge(false)} size="xl" centered className="" title={t('print.tolerance.pictureAlt')} testId="tolerance-picture-dialog" bodyClassName="flex justify-center bg-surface">
                <img src={picture} alt="" className="block max-h-dialog-max max-w-full object-contain" draggable={false} />
              </Dialog>
            ) : null}
            <div className="flex flex-col gap-3">
              {/* Title and the way back in one row: at 1024 × 640 the steps need the height (A17 review). */}
              <div className="flex items-center gap-2">
                <Heading ref={heading} id="tolerance-title" level={3} tabIndex={-1} className="flex-1 text-xl font-semibold text-text outline-none">
                  {t('print.tolerance.title')}
                </Heading>
                <Button variant="quiet" onPress={leave} className="-mr-2" data-testid="tolerance-cancel">
                  <IconArrowLeft className="size-icon-sm" aria-hidden />
                  {t('print.tolerance.backToMaterials')}
                </Button>
              </div>
              {/* The steps as the first start shows them (A13): done ones ticked, the current one filled. */}
              <ol aria-label={progress} className="flex items-center gap-2 rounded-lg bg-surface-sunken p-2" data-testid="tolerance-steps">
                {STEPS.map((name, n) => (
                  <li key={name} aria-current={n === index ? 'step' : undefined} className="flex min-w-0 flex-1 items-center gap-2 last:flex-none">
                    <StepMark n={n + 1} state={n < index ? 'done' : 'open'} current={n === index} />
                    <span className={`truncate text-sm ${n === index ? 'font-semibold text-text' : 'text-text-muted'}`}>{t(`print.tolerance.step.${name}`)}</span>
                    {n < STEPS.length - 1 ? <span aria-hidden className="h-hairline min-w-2 flex-1 bg-border-strong" /> : null}
                  </li>
                ))}
              </ol>
            </div>
            {step === 'material' ? (
              <div className="flex flex-col gap-3">
                <p className="text-sm text-text">{t('print.tolerance.intro')}</p>
                <Select label={t('print.tolerance.material')} value={material.id} items={materials.map((item) => ({ id: item.id, label: item.name }))} onChange={setMaterialId} testId="tolerance-material" />
                <p className="text-xs text-text-subtle">{t('print.tolerance.printer', { name: printer.name, nozzle: number.format(printer.nozzle), layer: number.format(printer.layer) })}</p>
              </div>
            ) : step === 'pieces' ? (
              <div className="flex flex-col gap-3">
                {/* Picture and words side by side (Feinschliff 1 review): the picture gets the wider column instead of half
                    of one full-width row. A wide picture is about 1.7:1. The export sits under the words, before the slicer
                    hints, so it shows without scrolling at 1024 × 640 too. */}
                <div className={layerFits ? 'grid grid-cols-[3fr_2fr] items-start gap-4' : 'flex flex-col gap-3'}>
                  {picture === PICTURE_FAILED ? (
                    <p className="flex aspect-[7/4] w-full items-center justify-center rounded-md border border-dashed border-border bg-surface-sunken px-4 text-center text-sm text-text-muted" data-testid="tolerance-picture-failed">
                      {t('print.tolerance.pictureFailed')}
                    </p>
                  ) : picture ? (
                    // Framed round the pieces in the main process, so all of it shows, pin included; a click shows it large.
                    // The tooltip goes below: above the picture it covered the steps.
                    <Tip label={t('print.tolerance.pictureLarge')} placement="bottom">
                      <AriaButton onPress={() => setLarge(true)} aria-label={t('print.tolerance.pictureLarge')} className={`relative block w-full cursor-zoom-in overflow-hidden rounded-md border border-border hover:border-border-strong pressed:border-accent ${pressable}`} data-testid="tolerance-picture-large">
                        <img src={picture} alt={t('print.tolerance.pictureAlt')} className="block aspect-[7/4] w-full bg-surface object-contain" draggable={false} data-testid="tolerance-picture" />
                        {/* The magnifier says the picture opens large; the tooltip names it. */}
                        <span aria-hidden className="absolute right-2 bottom-2 inline-flex rounded-md border border-border bg-surface-raised p-1 text-text-muted shadow-1">
                          <IconZoomIn className="size-icon-sm" />
                        </span>
                      </AriaButton>
                    </Tip>
                  ) : layerFits ? (
                    <div role="status" aria-label={t('print.tolerance.pictureLoading')} className="aspect-[7/4] w-full rounded-md bg-surface-sunken motion-safe:animate-skeleton" data-testid="tolerance-picture-loading" />
                  ) : null}
                  <div className="flex flex-col gap-2">
                    <p className="text-sm text-text">
                      {t('print.tolerance.pieces', { from: number.format(Math.min(...FIT_STEPS)), to: number.format(Math.max(...FIT_STEPS)) })}
                    </p>
                    {layerFits ? null : (
                      <p role="alert" className="text-sm text-danger" data-testid="tolerance-layer">
                        {t('print.tolerance.layerOverNozzle', { nozzle: number.format(printer.nozzle), layer: number.format(printer.layer) })}
                      </p>
                    )}
                    {tooLarge ? (
                      <p className="text-sm text-warning" data-testid="tolerance-too-large">
                        {t('print.tolerance.piecesTooLarge', { length: number.format(tooLarge[0]), width: number.format(tooLarge[1]), x: number.format(bedX), y: number.format(bedY) })}
                      </p>
                    ) : null}
                    <div className="flex flex-wrap gap-2">
                      <Button
                        isPending={exporting === ''}
                        isDisabled={!layerFits || (exporting !== null && exporting !== '')}
                        disabledReason={layerFits ? t('reasons.waitForAction') : t('reasons.layerOverNozzle')}
                        onPress={() => exportPieces(null)}
                        data-testid="tolerance-save"
                      >
                        {t('print.tolerance.save3mf')}
                      </Button>
                      {slicers.map((slicer) => (
                        <Button
                          key={slicer.id}
                          isPending={exporting === slicer.id}
                          isDisabled={!layerFits || (exporting !== null && exporting !== slicer.id)}
                          disabledReason={layerFits ? t('reasons.waitForAction') : t('reasons.layerOverNozzle')}
                          onPress={() => exportPieces(slicer.id)}
                          data-testid="tolerance-slicer"
                        >
                          {t('print.tolerance.openIn', { name: slicer.name })}
                        </Button>
                      ))}
                    </div>
                    {status?.state === 'working' ? (
                      <div data-testid="tolerance-status">
                        <Busy label={t('print.tolerance.working')} />
                      </div>
                    ) : status?.state === 'failed' ? (
                      <p role="alert" className="text-sm text-danger" data-testid="tolerance-status">
                        {t('print.tolerance.exportFailed')}
                      </p>
                    ) : status ? (
                      <p role="status" className="text-sm text-text-muted" data-testid="tolerance-status">
                        {status.text}
                      </p>
                    ) : null}
                    <ul className="list-disc pl-5 text-sm text-text">
                      {(['print', 'noCompensation', 'cool'] as const).map((key) => (
                        <li key={key}>{t(`print.tolerance.guide.${key}`, { material: material.name })}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ) : step === 'results' ? (
              <div className="flex flex-col gap-3">
                <fieldset className="flex flex-col gap-2">
                  <legend className="text-sm font-medium text-text">{t('print.tolerance.combTitle')}</legend>
                  <p className="text-xs text-text-subtle">{t('print.tolerance.comb')}</p>
                  {/* Four in a row, bottom-aligned should a label wrap (A17 rests). */}
                  <div className="grid grid-cols-4 items-end gap-2">
                    {FIT_KINDS.map((fit) => (
                      <Select
                        key={fit}
                        label={t(`print.tolerance.fitRule.${fit}`)}
                        value={readings.fits[fit] === undefined ? NONE : String(readings.fits[fit])}
                        items={fitItems}
                        onChange={(id) => setFit(fit, id)}
                        testId={`tolerance-fit-${fit}`}
                      />
                    ))}
                  </div>
                </fieldset>
                <fieldset className="flex flex-col gap-2">
                  <legend className="text-sm font-medium text-text">{t('print.tolerance.holesTitle')}</legend>
                  <p className="text-xs text-text-subtle">{t('print.tolerance.holes', { size: number.format(HOLE_SIZES[0]) })}</p>
                  <div className="grid grid-cols-4 gap-2">
                    {HOLE_SIZES.map((size, i) => (
                      <NumberField
                        key={size}
                        label={t('print.tolerance.hole', { size })}
                        unit="mm"
                        size="sm"
                        value={readings.holes[i] ?? Number.NaN}
                        minValue={0}
                        maxValue={20}
                        step={0.01}
                        formatOptions={{ maximumFractionDigits: 2 }}
                        onChange={(value) => {
                          setReadings({ ...readings, holes: readings.holes.map((old, j) => (j === i ? (Number.isFinite(value) ? value : null) : old)) });
                        }}
                        testId={`tolerance-hole-${String(size)}`}
                      />
                    ))}
                  </div>
                </fieldset>
                {/* Title and hint beside the one select, in the fourth column of the rows above: at 1024 × 640 the
                    step shows whole before the foot (A17 rests). A group, since a legend cannot sit in a grid cell. */}
                <div role="group" aria-labelledby="tolerance-overhang-title" className="grid grid-cols-4 items-end gap-2">
                  <div className="col-span-3 flex flex-col">
                    <span id="tolerance-overhang-title" className="text-sm font-medium text-text">
                      {t('print.tolerance.overhangTitle')}
                    </span>
                    {/* Audit T57: the staircase leans one way; a fan on one side prints the other way worse. */}
                    <p className="text-xs text-text-subtle">{t('print.tolerance.overhangHint')}</p>
                  </div>
                  <Select
                    label={t('print.tolerance.overhang')}
                    value={readings.overhang === null ? NONE : String(readings.overhang)}
                    items={overhangItems}
                    onChange={(id) => setReadings({ ...readings, overhang: id === NONE ? null : Number(id) })}
                    testId="tolerance-overhang"
                  />
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <p className="text-sm text-text">{t('print.tolerance.preview', { material: material.name })}</p>
                <table className="w-full text-sm tabular-nums" data-testid="tolerance-preview">
                  <thead>
                    <tr className="text-left text-xs text-text-muted">
                      <th className="py-1 font-medium">{t('print.tolerance.value')}</th>
                      <th className="py-1 font-medium">{t('print.tolerance.before')}</th>
                      <th className="py-1 font-medium">{t('print.tolerance.after')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.key} className="border-t border-border" data-testid={`tolerance-row-${row.key}`} data-changed={row.before !== row.after}>
                        <td className="py-1 text-text">{row.label}</td>
                        <td className="py-1 text-text-muted">{row.before}</td>
                        <td className={`py-1 ${row.before === row.after ? 'text-text-muted' : 'font-semibold text-text'}`}>
                          <span className="inline-flex items-center gap-2">
                            {row.after}
                            {/* Changed is said in words, not by the weight alone (audit DR-170). */}
                            {row.before === row.after ? null : <span className={badgeClass('neutral')}>{t('print.tolerance.changed')}</span>}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {oversize !== undefined ? (
                  <p role="status" className="text-sm text-warning" data-testid="tolerance-oversize">
                    {t('print.tolerance.problem.oversize', { by: oversize })}
                  </p>
                ) : null}
                {problems.length > 0 ? (
                  <ul role="alert" className="list-disc pl-5 text-sm text-danger" data-testid="tolerance-problems">
                    {problems.map((problem) => (
                      <li key={problem}>{problem}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-text-subtle" data-testid="tolerance-apply-hint">
                    {t(read ? 'print.tolerance.applyHint' : 'print.tolerance.noReadings')}
                  </p>
                )}
              </div>
            )}
            {/* The step's buttons stay at the foot of the settings, also under a short step, while a long one scrolls (A17 review). */}
            <div className="sticky -bottom-5 -mb-5 mt-auto flex items-center gap-2 border-t border-border bg-surface-raised pt-3 pb-5">
              <span className="flex-1" />
              {index > 0 ? (
                <Button onPress={() => setIndex(index - 1)} data-testid="tolerance-back">
                  {t('print.tolerance.back')}
                </Button>
              ) : null}
              <Button
                variant="primary"
                isDisabled={last && problems.length > 0}
                onPress={() => {
                  if (!last) {
                    setIndex(index + 1);
                    return;
                  }
                  onApply(result.material);
                  onClose();
                }}
                data-testid="tolerance-next"
              >
                {last ? t('print.tolerance.apply') : t('print.tolerance.next')}
              </Button>
            </div>
          </section>
  );
}
