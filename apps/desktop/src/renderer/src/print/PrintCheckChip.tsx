import { withinTurn, type AssumedSize, type PrintCheck, type PrintFinding, type PrintStatus } from '@partbuddy/geometry';
import { IconAlertCircle, IconAlertTriangle, IconArrowBackUp, IconChevronDown, IconCircleCheck, IconCircleDashed, IconCircleCheckFilled, IconCircleMinus, IconInfoCircle, IconLoader2, IconRefresh, IconSparkles, IconZoomScan } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton, Dialog, DialogTrigger, Heading, OverlayArrow, Popover } from 'react-aria-components';

import type { MaterialProfile, PrinterProfile } from '../../../shared/contract';
import { askAssistant } from '../commands/useOffers';
import { platform } from '../platform';
import { useStudio, type StudioPrintCheck, type Unmeasured } from '../state/store';
import { POPOVER_OFFSET, popoverPanelClass } from '../ui/Overlay';
import { Banner, ErrorState, type Tone } from '../ui/Feedback';
import { checkNow, lateOn, PENDING_SHOWN_MS } from './report';
import { Button, IconButton } from '../ui/Button';
import { Select } from '../ui/Choice';
import { DialogClose } from '../ui/Dialog';
import { failureNotice, rawMessage } from '../ui/failure';
import { LOCAL_COMMAND_EVENT, type LocalCommand } from '../assistant/localCommand';
import { useCommand } from '../commands/useCommand';
import { FindingNumber } from './FindingNumber';
import { bodiesOf, markNumbers } from './findingPlaces';

/** The chip in the title bar (UI 2027, A11): framed and filled in the tone of the check, the text stays in the text colour. */
const CHIP: Record<Exclude<Tone, 'accent' | 'info'>, string> = {
  neutral: 'border-border bg-surface text-text-muted',
  success: 'border-success-border bg-success-subtle text-success',
  warning: 'border-warning-border bg-warning-subtle text-warning',
  danger: 'border-danger-border bg-danger-subtle text-danger',
};
const TONE: Record<PrintStatus, keyof typeof CHIP> = { ready: 'success', warn: 'warning', block: 'danger' };
/** Checking without a finding: the dashed frame in the strong border, the plain one read faint on the light title bar (#766 review). */
const CHECKING = 'border-dashed border-border-strong bg-surface text-text-muted';

/** A joint value as the check words it. */
function useAmount(): (value: number, unit: 'deg' | 'mm') => string {
  const { i18n } = useTranslation();
  const number = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 });
  return (value, unit) => `${number.format(value)}${unit === 'deg' ? '°' : ' mm'}`;
}

/** One finding in words, with the numbers that matter. */
export function useFindingText(): (finding: PrintFinding) => string {
  const { t, i18n } = useTranslation();
  const nozzle = useStudio((s) => s.print?.printer.nozzle ?? 0.4);
  const number = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 });
  const amount = useAmount();
  // Gaps to the thousandth, like the fits of the print profile: a push fit of 0.075 mm does not read 0.08.
  const gap = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 3 });
  return (finding) => {
    switch (finding.kind) {
      case 'size':
        return t(finding.lying ? 'check.finding.sizeLying' : 'check.finding.size', {
          body: finding.body,
          size: finding.size.map((value) => number.format(value)).join(' × '),
          bed: finding.bed.map((value) => number.format(value)).join(' × '),
        });
      case 'thinWall':
        if (finding.floor) return t(finding.severity === 'block' ? 'check.finding.floorTooThin' : 'check.finding.floorThin', { thickness: number.format(finding.thickness), minimum: number.format(finding.minimum), layers: finding.layers === undefined ? 'none' : number.format(finding.layers) });
        return finding.severity === 'block'
          ? t('check.finding.wallTooThin', { thickness: number.format(finding.thickness), nozzle: number.format(nozzle) })
          : t('check.finding.wallThin', { thickness: number.format(finding.thickness), minimum: number.format(finding.minimum) });
      case 'overhang':
        return t('check.finding.overhang', { area: number.format(finding.area), limit: finding.limit });
      case 'roundBedEdge':
        return t('check.finding.roundBedEdge', { area: number.format(finding.area), limit: finding.limit, chamfer: Math.min(45, finding.limit) });
      case 'smallHole':
        return t('check.finding.smallHole', { count: finding.holes, diameter: number.format(finding.diameter), minimum: number.format(finding.minimum) });
      case 'thinPin':
        return t('check.finding.thinPin', { count: finding.pins, diameter: number.format(finding.diameter), minimum: number.format(finding.minimum) });
      case 'sharpEdge':
        return t('check.finding.sharpEdge', { count: finding.edges, length: number.format(finding.length), radii: finding.bodies.map((body) => `${number.format(body.radius)} mm (${body.body})`).join(', ') });
      case 'edgeRadii':
        return t('check.finding.edgeRadii', { count: finding.families, radii: finding.radii.map((value) => number.format(value)).join(', '), most: finding.most });
      case 'rootCorner':
        return t('check.finding.rootCorner', { count: finding.roots, thickness: number.format(finding.thickness), length: number.format(finding.length), radius: number.format(finding.radius) });
      case 'shallowSlope':
        return t('check.finding.shallowSlope', { count: finding.faces, angle: number.format(finding.angle), step: number.format(finding.step), limit: finding.limit });
      case 'shellCorner':
        return t('check.finding.shellCorner', { count: finding.corners, thickness: number.format(finding.thickness), wall: number.format(finding.wall), radius: number.format(finding.radius), inner: number.format(finding.inner) });
      case 'narrowGap':
        return t('check.finding.narrowGap', { gap: gap.format(finding.gap), minimum: gap.format(finding.minimum) });
      case 'contact':
      {
        // Three names, and how many more: fifty pins do not fit a line.
        const names = finding.places.slice(0, 3).map((place) => place.body);
        const rest = finding.bodies - names.length;
        const bodies = new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(rest > 0 ? [...names, t('check.more', { count: rest })] : names);
        return t('check.finding.contact', { count: finding.bodies, area: number.format(finding.area), bodies });
      }
      case 'open':
        return t('check.finding.open', { count: finding.bodies.length, bodies: new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(finding.bodies) });
      case 'noFaces':
        return t('check.finding.noFaces', { count: finding.bodies.length, bodies: new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(finding.bodies) });
      case 'faceLost':
        return t('check.finding.faceLost', { count: finding.bodies.length, bodies: new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(finding.bodies) });
      case 'separate':
        return t('check.finding.separate', { bodies: new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(finding.bodies) });
      case 'fused':
        return t('check.finding.fused', { bodies: new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(finding.bodies) });
      case 'feature':
        return t('check.finding.feature', { feature: finding.feature, message: finding.message });
      case 'overlap':
        return t('check.finding.overlap', { a: finding.bodies[0], b: finding.bodies[1], volume: number.format(finding.volume) });
      case 'tight':
        return t(finding.inPlace ? 'check.finding.tightInPlace' : 'check.finding.tight', { a: finding.bodies[0], b: finding.bodies[1], gap: gap.format(finding.gap), minimum: gap.format(finding.minimum) });
      case 'screwBlocked':
        return t('check.finding.screwBlocked', { body: finding.body, diameter: gap.format(finding.diameter), from: gap.format(finding.from) });
      case 'layerLoad':
        return t(`check.finding.layerLoad.${finding.load}`, { count: finding.count });
      case 'holesOffset':
        return t('check.finding.holesOffset', { a: finding.bodies[0], b: finding.bodies[1], offset: gap.format(finding.offset), diameter: gap.format(finding.diameter) });
      case 'blocked':
        return t(finding.free ? 'check.finding.blockedFree' : 'check.finding.blocked', { joint: finding.joint, a: finding.bodies[0], b: finding.bodies[1], at: amount(finding.free && finding.unit === 'deg' ? withinTurn(finding.at) : finding.at, finding.unit), limit: amount(finding.limit, finding.unit) });
      case 'leftOut':
        return t(finding.rolledBack ? 'check.finding.rolledBack' : 'check.finding.suppressed', { count: finding.features.length, features: new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(finding.features.slice(0, 3)), more: Math.max(0, finding.features.length - 3) });
      case 'assumed':
        return t('check.finding.assumed', { count: finding.parameters.length });
      case 'posed':
        return t('check.finding.posed', { joint: finding.joint, value: amount(finding.value, finding.unit) });
    }
  };
}

/**
 * What the check could not do, as sentences: the measures SolidCraft left out in one, a view that could not read the
 * newest state and a check that broke off each in its own. `confirm`: worded for the question before an export.
 */
export function useLackingLines(): (unmeasured: readonly Unmeasured[], confirm?: boolean) => string[] {
  const { t, i18n } = useTranslation();
  return (unmeasured, confirm = false) => {
    const measures = unmeasured.filter((what) => what === 'clearance' || what === 'joints' || what === 'parameters');
    const what = new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(measures.map((measure) => t(`check.measure.${measure}`)));
    const own = unmeasured.filter((item) => item === 'mirror' || item === 'check').map((item) => t(`check.lacking.${item}`));
    return [...(measures.length > 0 ? [t(confirm ? 'check.confirm.unmeasured' : 'check.unmeasured', { what })] : []), ...own];
  };
}

/** Bodies by name, five at most and how many more. */
function useBodyList(): (bodies: readonly string[]) => string {
  const { t, i18n } = useTranslation();
  return (bodies) => {
    const names = bodies.slice(0, 5);
    const rest = bodies.length - names.length;
    return new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(rest > 0 ? [...names, t('check.more', { count: rest })] : names);
  };
}

const LOADED = ['boss', 'snapFit', 'snap', 'latch', 'hinge'] as const;

/** Features PartBuddy built that the check could not hold against the layers, as they no longer lie where they were built. */
export function SkippedLoads({ skipped }: { skipped: readonly { kind: string; body: string }[] }) {
  const { t } = useTranslation();
  const list = useBodyList();
  const counts = new Map<string, { kind: (typeof LOADED)[number] | 'other'; body: string; count: number }>();
  for (const { kind, body } of skipped) {
    const known = LOADED.find((item) => item === kind) ?? 'other';
    const key = JSON.stringify([known, body]);
    counts.set(key, { kind: known, body, count: (counts.get(key)?.count ?? 0) + 1 });
  }
  if (counts.size === 0) return null;
  return (
    <p className="text-sm text-text-muted" data-testid="print-check-loads-skipped">
      {t('check.loadsSkipped.text', { features: list([...counts.values()].map(({ kind, body, count }) => t(`check.loadsSkipped.${kind}`, { count, body }))) })}
    </p>
  );
}

/** Joints that stand elsewhere in the design: checked and printed as designed all the same, so said without a colour. */
function RestedJoints({ joints }: { joints: NonNullable<PrintCheck['rested']> }) {
  const { t } = useTranslation();
  const amount = useAmount();
  return joints.map(({ joint, value, unit }, i) => (
    <p key={`${joint}-${String(i)}`} className="text-sm text-text-muted" data-testid="print-check-rested">
      {t('check.rested', { joint, value: amount(value, unit) })}
    </p>
  ));
}

/** `on` once it held for {@link PENDING_SHOWN_MS}; false at once when it ends. */
function useLate(on: boolean): boolean {
  const [late, setLate] = useState(false);
  const [follow] = useState(() => lateOn(PENDING_SHOWN_MS, setLate));
  useEffect(() => {
    follow(on);
  }, [follow, on]);
  useEffect(
    () => () => {
      follow(false);
    },
    [follow],
  );
  return on && late;
}


/** A finding as its head and the rest: most say what is wrong before a colon and why or what to do after it. */
function splitFinding(text: string): [string, string | null] {
  const at = text.indexOf(': ');
  return at > 0 ? [text.slice(0, at), text.slice(at + 2)] : [text, null];
}

/** The assumed sizes, each with its value and the user's word that it is right as it is; a wrong one is changed in the parameters. */
function AssumedSizes({ sizes }: { sizes: readonly AssumedSize[] }) {
  const { t, i18n } = useTranslation();
  const setNotice = useStudio((s) => s.setNotice);
  const number = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 3 });
  return (
    <ul className="flex flex-col gap-1">
      {sizes.map(({ name, label, value, unit }) => (
        <li key={name} className="flex items-center gap-2 text-sm text-text" data-testid="check-assumed" data-name={name}>
          <span className="min-w-0 flex-1 truncate">{label}</span>
          <span className="tabular-nums">{`${number.format(value)}${unit === 'deg' ? '°' : ` ${unit}`}`}</span>
          <Button
            size="sm"
            aria-label={`${t('check.confirmSize')}: ${label}`}
            onPress={() => {
              void platform()
                .design.confirmParameter({ parameter: name, label })
                .catch((error: unknown) => {
                  setNotice(failureNotice(error, t));
                });
            }}
            data-testid="check-confirm-size"
          >
            {t('check.confirmSize')}
          </Button>
        </li>
      ))}
    </ul>
  );
}

/**
 * One finding (target picture `druckpruefung.webp`): its tone's sign, what is wrong in the text tone and the rest quiet
 * below; "Show on the model" for a finding with a place (pointed at or focused, it lights the faces up) and for one
 * that names bodies only (it selects them and frames the selection, Manuel 2026-12-07), and "Have it fixed", which
 * only fills the assistant's input (Manuel, 2026-12-04).
 */
function FindingRow({ finding, mark, onAsk }: { finding: PrintFinding; mark: number | null; onAsk: () => void }) {
  const { t } = useTranslation();
  const text = useFindingText()(finding);
  const setStepHighlight = useStudio((s) => s.setStepHighlight);
  const requestFocus = useStudio((s) => s.requestFocus);
  const selectInTree = useStudio((s) => s.selectInTree);
  const requestView = useStudio((s) => s.requestView);
  const located = 'places' in finding ? finding : null;
  const named = located?.box ? [] : bodiesOf(finding);
  const faces = located ? located.places.reduce((sum, place) => sum + place.faces.length, 0) : 0;
  const [head, rest] = splitFinding(text);
  const highlight = () => {
    if (located) setStepHighlight(located.places);
  };
  const clear = () => {
    setStepHighlight(null);
  };
  return (
    <li className="flex gap-3 border-t border-border py-3" data-testid="check-finding" data-kind={finding.kind} data-severity={finding.severity}>
      {/* A finding with a place carries the number of its mark on the model instead of the sign (W6). */}
      {mark !== null ? (
        <span className="mt-hairline inline-flex" data-testid="check-finding-number">
          <FindingNumber number={mark} severity={finding.severity} />
        </span>
      ) : finding.severity === 'block' ? (
        <IconAlertCircle className="mt-hairline size-icon shrink-0 text-danger" aria-hidden />
      ) : (
        <IconAlertTriangle className="mt-hairline size-icon shrink-0 text-warning" aria-hidden />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-sm text-text">
          <span className="font-medium">{head}</span>
          {/* The colon stays in the text that is read out and copied; the rest stands below, in the quiet tone. */}
          {rest ? (
            <>
              <span className="sr-only">: </span>
              <span className="block text-text-muted">{rest}</span>
            </>
          ) : null}
        </p>
        {finding.kind === 'assumed' ? <AssumedSizes sizes={finding.parameters} /> : null}
        {faces > 0 ? <p className="text-xs text-text-muted tabular-nums">{t('check.faces', { count: faces })}</p> : null}
        <div className="mt-1 flex flex-wrap gap-2">
          {located?.box || named.length > 0 ? (
            <Button
              size="sm"
              aria-label={`${t('check.show')}: ${head}`}
              onHoverStart={highlight}
              onHoverEnd={clear}
              onFocus={highlight}
              onBlur={clear}
              onPress={() => {
                if (located?.box) {
                  setStepHighlight(located.places);
                  requestFocus(located.box);
                  return;
                }
                // No place to point at: the bodies it names, picked whole and framed as "Fit selection" does (B14).
                // Always `bodies`, one name too: `body` would bring the move handle, and showing opens nothing to edit.
                selectInTree({ kind: 'bodies', names: named });
                requestView('selection');
              }}
              data-testid="check-show"
            >
              <IconZoomScan className="size-icon-sm" aria-hidden />
              {t('check.show')}
            </Button>
          ) : null}
          <Button size="sm" aria-label={`${t('check.fix')}: ${head}`} tooltip={t('check.fixHint')} onPress={onAsk} data-testid="check-fix">
            <IconSparkles className="size-icon-sm" aria-hidden />
            {t('check.fix')}
          </Button>
        </div>
      </div>
    </li>
  );
}

/**
 * The findings the assistant marked as not applicable (Manuel, 2026-12-10): out of the count, each with its reason and a
 * button that takes it back, so nothing disappears without a trace.
 */
function AcceptedList({ accepted }: { accepted: NonNullable<StudioPrintCheck['accepted']> }) {
  const { t } = useTranslation();
  const findingText = useFindingText();
  const setNotice = useStudio((s) => s.setNotice);
  return (
    <section className="flex flex-col" aria-labelledby="print-check-accepted-title" data-testid="print-check-accepted">
      <h3 id="print-check-accepted-title" className="pb-1 text-sm font-medium text-text-muted">
        {t('check.accepted.title', { count: accepted.length })}
      </h3>
      <ul className="flex flex-col">
        {accepted.map(({ finding, reasons }, i) => {
          const [head] = splitFinding(findingText(finding));
          return (
            <li key={`${finding.kind}-${String(i)}`} className="flex gap-3 border-t border-border py-2" data-testid="check-accepted" data-kind={finding.kind}>
              <IconCircleMinus className="mt-hairline size-icon shrink-0 text-text-subtle" aria-hidden />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="text-sm text-text-muted">{head}</p>
                <p className="text-xs text-text-muted">{t('check.accepted.reason', { reason: [...new Set(reasons.map((entry) => entry.reason))].join(' · ') })}</p>
              </div>
              <Button
                size="sm"
                variant="quiet"
                aria-label={`${t('check.accepted.undo')}: ${head}`}
                onPress={() => {
                  for (const { kind, severity, subjects } of reasons) {
                    void platform()
                      .print.unaccept({ kind, severity, subjects })
                      .catch((error: unknown) => {
                        setNotice({ tone: 'danger', text: t('check.accepted.undoFailed'), detail: rawMessage(error) });
                      });
                  }
                }}
                data-testid="check-accepted-undo"
              >
                <IconArrowBackUp className="size-icon-sm" aria-hidden />
                {t('check.accepted.undo')}
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The printers and materials to choose from, read while the check's popover is open; the part's own until they come. */
function usePrintChoices(open: boolean) {
  const print = useStudio((s) => s.print);
  const [lists, setLists] = useState<{ printers: PrinterProfile[]; materials: MaterialProfile[] } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [loads, setLoads] = useState(0);
  useEffect(() => {
    if (!open) return;
    let live = true;
    void platform()
      .print.settings()
      .then((settings) => {
        if (!live) return;
        setLists({ printers: settings.printers, materials: settings.materials });
        setFailed(null);
      })
      .catch((error: unknown) => {
        // The lists are no secret to keep: the choice of the part's own stays, the failure is said with a retry (audit DR-003).
        console.warn('PartBuddy: reading the printers and materials failed', error);
        if (live) setFailed(rawMessage(error));
      });
    return () => {
      live = false;
    };
  }, [open, print, loads]);
  return {
    printers: lists?.printers ?? (print ? [print.printer] : []),
    materials: lists?.materials ?? (print ? [print.material] : []),
    failed,
    retry: () => {
      setFailed(null);
      setLoads((count) => count + 1);
    },
  };
}

/**
 * Material and printer of the part, in the check that depends on them (Manuel 2026-12-05: they moved here from the status
 * bar's material chip). The material is the part's own; the printer is the one in use for every part.
 */
function PrintChoices({ open }: { open: boolean }) {
  const { t } = useTranslation();
  const print = useStudio((s) => s.print);
  const setNotice = useStudio((s) => s.setNotice);
  const { printers, materials, failed, retry } = usePrintChoices(open);
  if (!print) return null;
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-3">
        <Select
          label={t('print.tab.material')}
          value={print.material.id}
          items={materials.map((material) => ({ id: material.id, label: material.name, description: t('print.overhangShort', { degrees: material.overhang }) }))}
          onChange={(id) => {
            if (id === print.material.id) return;
            void platform()
              .print.setMaterial(id)
              .catch((error: unknown) => {
                setNotice({ tone: 'danger', text: t('print.materialFailed'), detail: rawMessage(error) });
              });
          }}
          testId="check-material"
          itemTestId="check-material-option"
        />
        <Select
          label={t('print.tab.printer')}
          value={print.printer.id}
          items={printers.map((printer) => ({ id: printer.id, label: printer.name, description: t('print.printerShort', { nozzle: printer.nozzle, bed: printer.bed.join(' × ') }) }))}
          onChange={(id) => {
            if (id === print.printer.id) return;
            // The printer in use is part of the profiles: written with the rest of them as stored now.
            void platform()
              .print.settings()
              .then((stored) => platform().print.saveSettings({ ...stored, printer: id }))
              .catch((error: unknown) => {
                setNotice({ tone: 'danger', text: t('print.printerFailed'), detail: rawMessage(error) });
              });
          }}
          testId="check-printer"
          itemTestId="check-printer-option"
        />
      </div>
      {failed ? <ErrorState compact text={t('print.materialsFailed')} detail={failed} onRetry={retry} testId="check-choices-failed" /> : null}
    </div>
  );
}

/** What the mesh check passed, so green says what it looked at (target picture: the ticked lines under the findings). */
function PassedList({ findings, overhang }: { findings: readonly PrintFinding[]; overhang: number }) {
  const { t } = useTranslation();
  const has = (...kinds: PrintFinding['kind'][]) => findings.some((finding) => kinds.includes(finding.kind));
  const passed = [
    has('size') ? null : t('check.passed.size'),
    has('thinWall') ? null : t('check.passed.walls'),
    has('overhang', 'roundBedEdge') ? null : t('check.passed.overhang', { limit: overhang }),
    has('open', 'noFaces') ? null : t('check.passed.closed'),
  ].filter((line): line is string => line !== null);
  if (passed.length === 0) return null;
  return (
    <ul className="flex flex-col" data-testid="print-check-passed">
      {passed.map((line) => (
        <li key={line} className="flex items-center gap-3 border-t border-border py-2 text-sm text-text">
          <IconCircleCheck className="size-icon shrink-0 text-success" aria-hidden />
          {line}
        </li>
      ))}
    </ul>
  );
}

type Open = 'measuring' | 'unmeasured' | 'failed' | null;

/** What the check says now, for the chip and the head of its popover. */
function useCheckState() {
  const { t } = useTranslation();
  // A check of another revision or project counts as still measuring (audit X-1).
  const check = checkNow(
    useStudio((s) => s.printCheck),
    useStudio((s) => s.model),
    useStudio((s) => s.connection),
  );
  const lacking = useLackingLines()(check?.unmeasured ?? []);
  const structure = useStudio((s) => (s.model.status === 'ready' ? s.model.structure : null));
  // Hidden bodies are left out of check and export (audit D24); a hidden thin wall must not read as a plain green.
  const hidden = structure?.bodies.filter((body) => !body.visible && !structure.standardParts?.includes(body.name)).map((body) => body.name) ?? [];
  // A part SolidCraft still builds is left out until the mirror says what it is: no green before (audit N-nach-4).
  const building = (structure?.pendingParts?.length ?? 0) > 0;
  // "Checking" shows only when it lasts; the export asks all the same (review of #367).
  const checking = useLate(check?.measuring === true || building);
  const status = check?.result.status ?? 'ready';
  const findings = check?.result.findings ?? [];
  // Green only once all is measured (audit X-1): until then, or when a measure failed, the chip says so.
  const open: Open = status !== 'ready' ? null : checking ? 'measuring' : check?.unmeasured?.includes('check') ? 'failed' : lacking.length > 0 ? 'unmeasured' : null;
  const count = findings.length;
  // One word for what the check reports, "finding" (glossary, A17): on the chip, in the popover, in the offers.
  const more = status === 'ready' ? null : t('check.status.findings', { count });
  const main = open ? t(`check.status.${open}`) : status === 'ready' && hidden.length > 0 ? t('check.status.readyHidden', { count: hidden.length }) : t(`check.status.${status === 'block' ? 'block' : 'ready'}`);
  const tone: keyof typeof CHIP = open === 'measuring' ? 'neutral' : open ? 'warning' : TONE[status];
  // Findings with a measure missing: the chip says that as well, as it says "checking" (A17 review).
  const partly = status !== 'ready' && !checking && lacking.length > 0;
  return { check, lacking, hidden, checking, partly, status, findings, open, main, more, tone, label: [main, more, partly ? t('check.status.partly') : null].filter(Boolean).join(' · ') };
}

/** The sentence at the head of the popover, in the tone of the chip. */
function bannerText(t: ReturnType<typeof useTranslation>['t'], state: ReturnType<typeof useCheckState>): string {
  if (state.open === 'measuring') return t('check.banner.measuring');
  if (state.open) return t(`check.banner.${state.open}`);
  if (state.status === 'block') {
    const blocking = state.findings.filter((finding) => finding.severity === 'block').length;
    // "2 of 3": the chip counts all findings, the banner those that stop the print (A17 review).
    return blocking === state.findings.length ? t('check.banner.block', { count: blocking }) : t('check.banner.blockOf', { count: blocking, total: state.findings.length });
  }
  if (state.status === 'warn') return t('check.banner.warn', { count: state.findings.length });
  if (state.hidden.length > 0) return t('check.status.readyHidden', { count: state.hidden.length });
  // "Nothing found" over a finding marked as not applicable read as a contradiction (popover review, 2026-12-10).
  const accepted = state.check?.accepted?.length ?? 0;
  return accepted > 0 ? t('check.banner.readyAccepted', { count: accepted }) : t('check.banner.ready');
}

/**
 * The print check in the title bar (M7, ADR 0010; UI 2027, A17 after the target picture `druckpruefung.webp` and the
 * click dummy's `CheckChip`): green, yellow or red after every revision, and on a click a popover anchored to it with
 * the state, the part's material and printer, the findings with their place on the model, what passed, and the export
 * when it is green.
 */
export function PrintCheckChip() {
  const { t } = useTranslation();
  const state = useCheckState();
  const { check, lacking, hidden, checking, partly, status, findings, open } = state;
  const setStepHighlight = useStudio((s) => s.setStepHighlight);
  const setSettingsSection = useStudio((s) => s.setSettingsSection);
  const recheck = useStudio((s) => s.recheckPrint);
  const overhang = useStudio((s) => s.print?.material.overhang ?? 45);
  const materialId = useStudio((s) => s.print?.material.id);
  const bodyList = useBodyList();
  const findingText = useFindingText();
  const connected = useStudio((s) => s.connection.state === 'connected');
  // Nothing to judge without a body (a project with only scans or sketches): no green "ready to print".
  const empty = useStudio((s) => s.model.status === 'ready' && s.model.structure.bodies.length === 0);
  // Read out are the states it ends in, not "checking" after every step.
  const [said, setSaid] = useState('');
  if (check && !empty && !check.measuring && said !== state.label) setSaid(state.label);
  // The command search opens the popover too (A8).
  const [panelOpen, setPanelOpen] = useState(false);
  useCommand(
    'print.check',
    () => {
      setPanelOpen(true);
    },
    { enabled: !connected ? 'reasons.notConnected' : empty ? 'reasons.noBody' : check ? true : 'reasons.noCheck' },
  );
  // While the popover is open the findings with a place stand as numbered marks on the model (W6).
  const setCheckOpen = useStudio((s) => s.setCheckOpen);
  const marking = panelOpen && check !== null && connected && !empty;
  useEffect(() => {
    setCheckOpen(marking);
  }, [marking, setCheckOpen]);
  useEffect(
    () => () => {
      setCheckOpen(false);
    },
    [setCheckOpen],
  );
  // Without SolidCraft the check would tell of a part it cannot see now (usability U-24).
  if (!check || !connected || empty) return null;
  const marks = markNumbers(findings);
  const close = () => {
    setPanelOpen(false);
    setStepHighlight(null);
  };
  // "Have it fixed" only fills the chat's input, with the finding in the words shown here (Manuel, 2026-12-04).
  const ask = (finding: PrintFinding) => {
    askAssistant([t('assistant.context.fixFindingsDraft'), `- ${findingText(finding)}`].join('\n'));
    close();
  };
  const retry = check.unmeasured?.some((item) => item !== 'mirror') === true;
  const exportable = status === 'ready' && open === null;
  const bannerTone = state.tone === 'neutral' ? 'neutral' : state.tone;

  return (
    <>
      <span className="sr-only" aria-live="polite">
        {said}
      </span>
      <DialogTrigger
        isOpen={panelOpen}
        onOpenChange={(next) => {
          setPanelOpen(next);
          if (!next) setStepHighlight(null);
        }}
      >
        <AriaButton
          className={`inline-flex h-control-md shrink-0 items-center gap-1 rounded-md border px-2 font-medium whitespace-nowrap outline-none transition-colors hover:border-border-hover focus-visible:focus-ring ${checking && state.tone === 'neutral' ? CHECKING : `${checking ? 'border-dashed' : ''} ${CHIP[state.tone]}`}`}
          data-testid="print-check"
          data-status={status}
          data-revision={check.revision}
          data-measuring={check.measuring ? 'true' : undefined}
          data-unmeasured={check.unmeasured?.join(' ')}
          data-material={materialId}
        >
          {state.tone === 'success' ? (
            <IconCircleCheckFilled className="size-icon shrink-0" aria-hidden />
          ) : state.tone === 'danger' ? (
            <IconAlertCircle className="size-icon shrink-0" aria-hidden />
          ) : state.tone === 'warning' ? (
            <IconAlertTriangle className="size-icon shrink-0" aria-hidden />
          ) : null}
          <span className="inline-flex items-center gap-1 text-text">
            {/* A narrow bar keeps one half: the count of a print that still prints, "Not ready" of one that does not (A17 review). */}
            {status === 'warn' && state.more ? (
              <span>
                <span className="@max-4xl:sr-only">{state.main} · </span>
                {state.more}
              </span>
            ) : (
              <span>
                {state.main}
                {state.more ? <span className="@max-4xl:sr-only"> · {state.more}</span> : null}
              </span>
            )}
            {/* Incomplete as a sign, its word for the screen reader: the long chip squeezed the search (A17 review, round 2). */}
            {partly ? (
              <>
                <IconCircleDashed className="size-icon-sm text-text-muted" aria-hidden data-testid="print-check-partly" />
                <span className="sr-only">· {t('check.status.partly')}</span>
              </>
            ) : null}
            {/* Beside a finding count "checking" is the spinner's word for the screen reader; shown, it widened the chip by about 95 px. */}
            {checking && open !== 'measuring' ? <span className="sr-only">· {t('check.status.measuring')}</span> : null}
          </span>
          {/* While it checks the spinner takes the arrow's place and the frame is dashed (a sign without motion too): the
              chip keeps its width and the title bar stays put, as status chips in Fusion and Figma do (title review). */}
          {checking ? (
            // In the text colour and a heavier line: muted it read small and faint at 1024 light (#766 review); same size, same width.
            <IconLoader2 className="size-icon shrink-0 animate-spin text-text motion-reduce:animate-none" stroke={2.5} aria-hidden data-testid="print-check-spinner" />
          ) : (
            <IconChevronDown className="size-icon shrink-0 text-text-muted" aria-hidden />
          )}
        </AriaButton>
        {/* Ends above the 24-px status bar (`--cs-statusbar-height`) with the usual 12 px, not over it (A17 review, 1024 × 640). */}
        <Popover placement="bottom end" offset={POPOVER_OFFSET + 6} containerPadding={36} className={popoverPanelClass}>
          {/* Anchored to the chip (target picture review: the popover must hang from it, not read as a side panel). */}
          <OverlayArrow>
            <span aria-hidden className="block size-3 translate-y-1/2 rotate-45 border-t border-l border-border bg-surface-raised" />
          </OverlayArrow>
          <Dialog aria-labelledby="print-check-title" className="flex max-h-[inherit] flex-col gap-3 overflow-y-auto p-4 outline-none" data-testid="print-check-panel">
            <div className="flex items-center gap-1">
              <Heading slot="title" id="print-check-title" className="text-lg font-semibold text-text">
                {t('check.title')}
              </Heading>
              {/* What the check is based on, on demand: the popover keeps to the state and the findings (A17 review). */}
              <IconButton label={t('check.basisLabel')} tooltip={t('check.basis')} data-testid="print-check-basis">
                <IconInfoCircle className="size-icon-sm" aria-hidden />
              </IconButton>
              <span className="flex-1" />
              <DialogClose onPress={close} />
            </div>
            <Banner
              tone={bannerTone}
              testId="print-check-banner"
              action={
                retry && !checking ? (
                  <Button size="sm" variant="quiet" onPress={recheck} data-testid="print-check-retry">
                    <IconRefresh className="size-icon-sm" aria-hidden />
                    {t('check.recheck')}
                  </Button>
                ) : null
              }
            >
              {bannerText(t, state)}
            </Banner>
            <PrintChoices open={panelOpen} />
            {findings.length > 0 ? (
              <ul className="flex flex-col" aria-label={t('check.findings')} data-testid="print-check-findings">
                {findings.map((finding, i) => (
                  <FindingRow
                    key={`${finding.kind}-${String(i)}`}
                    finding={finding}
                    mark={marks[i] ?? null}
                    onAsk={() => {
                      ask(finding);
                    }}
                  />
                ))}
              </ul>
            ) : null}
            {check.accepted && check.accepted.length > 0 ? <AcceptedList accepted={check.accepted} /> : null}
            <RestedJoints joints={check.result.rested ?? []} />
            <PassedList findings={findings} overhang={overhang} />
            {check.measuring && open !== 'measuring' ? (
              <p role="status" className="flex items-start gap-2 text-sm text-text-muted" data-testid="print-check-measuring">
                <IconLoader2 className="mt-hairline size-icon-sm shrink-0 animate-spin motion-reduce:animate-none" aria-hidden />
                {t('check.measuring')}
              </p>
            ) : null}
            {lacking.length > 0 ? (
              <div className="flex flex-col gap-1" data-testid="print-check-unmeasured">
                {lacking.map((line) => (
                  <p key={line} className="text-sm text-text-muted">
                    {line}
                  </p>
                ))}
              </div>
            ) : null}
            {check.unchecked && check.unchecked.length > 0 ? (
              <p className="text-sm text-text-muted" data-testid="print-check-unchecked">
                {t('check.unchecked', { bodies: bodyList(check.unchecked) })}
              </p>
            ) : null}
            <SkippedLoads skipped={check.result.loadsSkipped ?? []} />
            {hidden.length > 0 ? (
              <p className="text-sm text-text-muted" data-testid="print-check-hidden">
                {t('check.hidden', { bodies: bodyList(hidden) })}
              </p>
            ) : null}
            {/* The foot stays in sight while many findings scroll (A17 review). */}
            <div className="sticky -bottom-4 -mb-4 flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-raised pt-3 pb-4">
              <Button
                size="sm"
                variant="quiet"
                className="-ml-2"
                onPress={() => {
                  close();
                  setSettingsSection('print', 'printers');
                }}
                data-testid="print-profiles-open"
              >
                {t('print.edit')}
              </Button>
              {/* Green: the next step is the slicer (usability U-15); the same export as the menu's and the chat's. */}
              {exportable ? (
                <Button
                  size="sm"
                  onPress={() => {
                    close();
                    window.dispatchEvent(new CustomEvent<LocalCommand>(LOCAL_COMMAND_EVENT, { detail: { kind: 'export', format: '3mf' } }));
                  }}
                  data-testid="print-check-export"
                >
                  {t('check.export')}
                </Button>
              ) : null}
            </div>
          </Dialog>
        </Popover>
      </DialogTrigger>
    </>
  );
}

