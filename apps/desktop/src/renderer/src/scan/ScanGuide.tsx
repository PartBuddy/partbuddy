import { IconArrowLeft, IconChevronRight, IconCircleCheck, IconMessage, IconPointer, IconScanCube, IconX } from '@tabler/icons-react';
import { useEffect, useRef, useState, type FocusEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';
import { Matrix4 } from 'three';

import { hasBuilt, selectedStatus, useAssistant } from '../assistant/store';
import { useCommand } from '../commands/useCommand';
import { BOTH_PANELS_FROM, resolveLayout, useLayout } from '../shell/layout';
import { SCAN_STEPS, useStudio, type ScanModel, type ScanStep } from '../state/store';
import { Button, IconButton, textActionClass } from '../ui/Button';
import { Busy } from '../ui/Feedback';
import { StepMark } from '../ui/Navigation';
import { cutMarked, dropMark, fillScan, leaveScanTools, markScans, setGuide, standScan, undoScan } from './actions';
import { joinHalves, layAll, layScan } from './mergeActions';
import { ScanExport } from './ScanExport';
import { ScanMerge } from './ScanMerge';
import { pickScan, ScanTools, takeScanTool, useSelectedScan } from './ScanPanel';

/** Below this window width (CSS px) the chat is folded while the panel is open: the part needs the room. */
const NARROW = 1440;

const shownOf = (scans: ScanModel[], hidden: string[]) => scans.filter((scan) => scan.status === 'ready' && !hidden.includes(scan.id));

/** Stood up, its lowest point lies on the bed; a scanner's own zero is anywhere. Nothing else tells after the project was closed. One that went along with a body was used already. */
const onBed = ({ geometry, pose }: ScanModel) => pose !== undefined || Math.abs(geometry?.boundingBox?.min.z ?? 1) < 0.01;

/** Shows scans that are not joined yet beside each other on the grid; they stay where their files put them. */
function useAside(scans: ScanModel[]): void {
  const key = scans.map(({ id, geometry }) => `${id} ${geometry?.uuid ?? ''}`).join();
  useEffect(() => {
    if (key === '') return;
    const wanted = new Set(key.split(',').map((entry) => entry.split(' ')[0]));
    let right: number | null = null;
    const change = (place: (scan: ScanModel) => Matrix4 | undefined) => {
      useStudio.setState((state) => ({ scans: state.scans.map((scan) => (wanted.has(scan.id) ? { ...scan, aside: place(scan) } : scan)) }));
      useStudio.getState().requestView('fit');
    };
    change(({ geometry }) => {
      const box = geometry?.boundingBox;
      if (!box) return undefined;
      const from: number = right ?? box.min.x;
      right = from + (box.max.x - box.min.x) * 1.15;
      return new Matrix4().makeTranslation(from - box.min.x, -(box.min.y + box.max.y) / 2, -box.min.z);
    });
    return () => change(() => undefined);
  }, [key]);
}

/** Folds the chat in a narrow window while the panel is open, and unfolds it after. */
function useRoom(): void {
  useEffect(() => {
    const layout = useLayout.getState();
    // As the window shows it: a chat it had folded already must not take the tree's place afterwards.
    if (window.innerWidth >= NARROW || !resolveLayout(layout, window.innerWidth).assistant.open) return;
    layout.setOpen('assistant', false, window.innerWidth);
    return () => {
      const now = useLayout.getState();
      // Nor may it push out the project panel, opened meanwhile where there is room for one only.
      const taken = window.innerWidth < BOTH_PANELS_FROM && now.panels.project.open;
      if (!now.panels.assistant.open && !taken) now.setOpen('assistant', true, window.innerWidth);
    };
  }, []);
}

function closeGuide(): void {
  leaveScanTools();
  setGuide({ open: false });
  // Back to the middle, once the panel is gone.
  useStudio.getState().requestView('fit');
}

/** Closes the panel where its steps are through once the assistant begins to build, so the part is seen; opened again meanwhile it stays. */
function useGivesWay(resting: boolean): void {
  useEffect(
    () =>
      resting
        ? useAssistant.subscribe(({ items }, before) => {
            if (items !== before.items && hasBuilt(items) && !hasBuilt(before.items)) closeGuide();
          })
        : undefined,
    [resting],
  );
}

/** Keeps the keyboard's and a screen reader's place in the panel when the button just pressed goes with its step: on what stands there now. */
function useKeptFocus() {
  const now = useRef<HTMLDivElement>(null);
  const inside = useRef(false);
  useEffect(() => {
    if (inside.current && document.activeElement === document.body) now.current?.focus({ preventScroll: true });
  });
  return {
    now,
    panel: {
      onFocus: () => {
        inside.current = true;
      },
      // Not heard for an element taken out of the page, only when the user goes elsewhere.
      onBlur: ({ currentTarget, relatedTarget }: FocusEvent<HTMLElement>) => {
        inside.current = currentTarget.contains(relatedTarget);
      },
    },
  };
}

/** Leads all scans of the project through what they need, one step at a time; every tool stays reachable below. */
export function ScanGuide() {
  const { t, i18n } = useTranslation();
  const all = useStudio((s) => s.scans);
  const hidden = useStudio((s) => s.scanHidden);
  const mark = useStudio((s) => s.scanMark);
  const merge = useStudio((s) => s.scanMerge);
  const busy = useStudio((s) => s.scanBusy);
  const tool = useStudio((s) => s.scanTool);
  const cutting = useStudio((s) => s.scanCutting);
  const { at, done, skipped, did, tools, tool: view } = useStudio((s) => s.scanGuide);
  /** The user marks what should go by hand: the step ends when they say so. */
  const [self, setSelf] = useState(false);
  const selected = useSelectedScan();
  const chat = useAssistant((s) => ['ready', 'busy'].includes(selectedStatus(s.state).state));
  const shown = shownOf(all, hidden);
  const reading = all.filter((scan) => scan.status === 'loading').length;
  // A downloaded model is no scan of the part: nothing to clean or join.
  const scans = shown.filter((scan) => !scan.download);
  const scan = selected ?? scans[0] ?? shown[0];
  const count = scans.length;
  const looking = reading > 0 || scans.some(({ check }) => check === undefined);
  const tables = scans.filter(({ check }) => check?.table);
  const loose = scans.filter(({ check }) => (check?.loose ?? 0) > 0);
  const halves = scans.find(({ check }) => check?.walls?.halves);
  const holes = scan?.check?.holes ?? 0;
  const has = (step: number) => step === 0 || step === 3 || (step === 1 ? count > 1 : step === 2 ? scan?.check === undefined || holes > 0 : true);
  const after = (step: number) => [1, 2, 3].find((next) => next > step && has(next)) ?? 4;

  useRoom();
  const { now, panel } = useKeptFocus();
  // The tools end with the scan they work on.
  useEffect(() => leaveScanTools, [scan?.id]);
  useAside(!tools && !merge && at !== null && at < 2 && count > 1 ? scans : []);
  useGivesWay(at === SCAN_STEPS.length && !tools && !busy);
  useCommand('scan.cut', () => void cutMarked(t), { enabled: mark !== null && !busy });

  // Where to begin, once everything is read and looked at; and on from a step that has nothing left to do.
  const still = !busy && !merge && !mark && !tool;
  const nothing = tables.length === 0 && loose.length === 0 && !halves;
  const start = !nothing ? 0 : has(1) ? 1 : holes > 0 ? 2 : count === 0 || (scan?.edited && onBed(scan)) ? 4 : 3;
  const over = at === 0 ? did?.step === 'clean' && nothing && !self : at !== null && at < 3 && !has(at);
  const next = looking || !still ? null : at === null ? start : over ? after(at) : null;
  useEffect(() => {
    if (next !== null) setGuide({ at: next });
  }, [next]);

  // The panel is another size at every step: the part goes beside it.
  useEffect(() => {
    if (at !== null) useStudio.getState().requestView('fit');
  }, [at]);

  if (!scan) return null;
  const step = SCAN_STEPS[at ?? 0];
  const number = (value: number, digits = 0) => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: digits }).format(value);
  const go = (to: number, change: Partial<Record<'done' | 'skipped', ScanStep[]>> = {}) => {
    leaveScanTools();
    setSelf(false);
    setGuide({ at: to, ...change });
  };
  const back = () => {
    setGuide({ did: null });
    go([3, 2, 1, 0].find((before) => before < (at ?? 0) && has(before)) ?? 0);
  };
  const takeBack = async () => {
    if (!did) return;
    // The worker keeps only the last few edits of a scan.
    for (const id of [...did.ids].reverse()) if (useStudio.getState().scans.some((entry) => entry.id === id && entry.undo)) await undoScan(id, t);
    setGuide({ did: null });
    go(SCAN_STEPS.indexOf(did.step), { done: done.filter((entry) => entry !== did.step) });
  };

  const say = (text: string, more?: string) => (
    <div className="flex flex-col gap-1">
      <p className="text-md font-medium text-text" role="status" data-testid="scan-guide-say">{text}</p>
      {more ? <p className="text-sm text-text-muted">{more}</p> : null}
    </div>
  );
  const main = (label: string, onPress: () => void) => <Button variant="primary" onPress={onPress} data-testid="scan-guide-main">{label}</Button>;
  const quiet = (label: string, onPress: () => void, id: string) => <Button variant="quiet" onPress={onPress} data-testid={`scan-guide-${id}`}>{label}</Button>;
  const working = (text: string, label: string) => (
    <>
      {say(text, t('scan.guide.turn'))}
      <Busy label={label} />
    </>
  );
  const byHand = (text: string, more: string) => (
    <>
      {say(text, more)}
      {main(t('scan.guide.clean.fine'), () => go(after(0)))}
      <Button
        aria-pressed={tool === 'loose'}
        onPress={() => {
          pickScan(scan.id);
          setSelf(true);
          leaveScanTools();
          useStudio.setState({ scanTool: 'loose', measuring: false });
        }}
        data-testid="scan-guide-click"
      >
        <IconPointer className="size-icon-sm" aria-hidden />
        {t('scan.guide.clean.click')}
      </Button>
      {quiet(t('scan.guide.clean.lasso'), () => {
        pickScan(scan.id);
        setSelf(true);
        takeScanTool('lasso');
      }, 'lasso')}
    </>
  );

  const clean = (): { content: ReactNode; way: 'none' | 'back' | 'both' } => {
    if (cutting) return { content: working(t('scan.guide.clean.working'), t('scan.guide.clean.of', cutting)), way: 'none' };
    if (looking || busy) return { content: working(t('scan.guide.clean.looking'), t('scan.guide.clean.lookingIn', { count: Math.max(count, 1) })), way: 'none' };
    if (mark?.guided)
      return {
        content: (
          <>
            {say(t('scan.guide.clean.marked'), t('scan.guide.clean.ask'))}
            <div className="grid grid-cols-2 gap-2">
              <Button onPress={dropMark} data-testid="scan-guide-drop">{t('scan.guide.drop')}</Button>
              {main(t('scan.do.cut'), () => void cutMarked(t))}
            </div>
          </>
        ),
        way: 'none',
      };
    if (self) return { content: byHand(t('scan.guide.clean.self'), t('scan.guide.clean.selfMore')), way: 'back' };
    const byMyself = quiet(t('scan.guide.clean.bySelf'), () => setSelf(true), 'self');
    if (tables.length > 0)
      return { content: <>{say(t(tables.length === count && count > 1 ? 'scan.guide.clean.foundAll' : 'scan.guide.clean.found', { found: tables.length, count }))}{main(t('scan.guide.clean.do'), () => void markScans(tables.map(({ id }) => id), 'table', t))}{byMyself}</>, way: 'both' };
    // Before the loose pieces: joined, most of them are gone.
    if (halves) {
      return {
        content: (
          <>
            {say(t('scan.check.halves', { apart: number(halves.check?.walls?.apart ?? 0, 2) }))}
            {main(t('scan.merge.join'), () => {
              pickScan(halves.id);
              void joinHalves(halves.id, t);
            })}
          </>
        ),
        way: 'both',
      };
    }
    if (loose.length > 0)
      return { content: <>{say(t('scan.check.loose', { count: loose.reduce((sum, { check }) => sum + (check?.loose ?? 0), 0) }))}{main(t('scan.guide.clean.loose'), () => void markScans(loose.map(({ id }) => id), 'loose', t))}{byMyself}</>, way: 'both' };
    return { content: byHand(t('scan.guide.clean.nothing'), t('scan.guide.clean.nothingMore')), way: 'none' };
  };

  /** What stands in the panel now; `way`: whether Back and Skip belong below it. */
  const body = (): ReturnType<typeof clean> => {
    if (merge) return { content: <ScanMerge scan={scan} />, way: 'none' };
    if (at === null || step === 'clean') return clean();
    // Joined just now, or taken out: what is left is still being looked at.
    if (step === 'merge' && count < 2) return { content: working(t('scan.guide.fill.looking'), scan.name), way: 'none' };
    if (step === 'merge')
      return {
        content: (
          <>
            {say(t('scan.guide.merge.found', { count }), t('scan.guide.merge.more'))}
            {main(t('scan.merge.joinAll', { count }), () => {
              const first = scans.includes(scan) ? scan : scans[0];
              if (!first) return;
              pickScan(first.id);
              const others = scans.filter(({ id }) => id !== first.id).map(({ id }) => id);
              void (others.length > 1 ? layAll(first.id, others, t) : layScan(first.id, others[0] ?? '', t));
            })}
          </>
        ),
        way: 'both',
      };
    if (step === 'fill') {
      if (busy || scan.check === undefined) return { content: working(t(busy ? 'scan.guide.fill.working' : 'scan.guide.fill.looking'), scan.name), way: 'none' };
      return {
        content: (
          <>
            {say(t('scan.check.holes', { count: holes, widest: number(scan.check?.widest ?? 0, 1) }), t('scan.guide.fill.more'))}
            {scan.check?.open ? <p className="text-sm text-text-muted">{t('scan.fill.open')}</p> : null}
            {main(t('scan.do.fill'), () => void fillScan(scan.id, t, (value) => number(value, 1)))}
          </>
        ),
        way: 'both',
      };
    }
    if (step === 'stand') {
      if (busy) return { content: working(t('scan.guide.stand.working'), scan.name), way: 'none' };
      return {
        content: (
          <>
            {say(t('scan.guide.stand.found'), t('scan.guide.stand.more'))}
            {main(t('scan.guide.stand.yes'), () => go(4, { done: [...done, 'stand'] }))}
            <Button onPress={() => void standScan(scan.id, null, t)} data-testid="scan-guide-straight">{t('scan.guide.stand.do')}</Button>
            {quiet(t('scan.guide.stand.self'), () => {
              pickScan(scan.id);
              takeScanTool('down');
            }, 'down')}
            {tool === 'down' ? <p className="text-sm text-text-muted" role="status" data-testid="scan-hint">{t('scan.hint.down')}</p> : null}
          </>
        ),
        way: 'back',
      };
    }
    return {
      content: (
        <>
          <h4 className="text-md font-semibold text-text" data-testid="scan-guide-use">{t('scan.guide.use.title')}</h4>
          {scan.check?.walls ? <p className="text-sm text-text">{t('scan.check.walls', { apart: number(scan.check.walls.apart, 2) })}</p> : null}
          {scan.check?.open ? <p className="text-sm text-text-muted">{t('scan.fill.open')}</p> : null}
          {scan.check?.heavy ? <p className="text-sm text-text-muted">{t('scan.guide.use.heavy', { triangles: number(scan.triangles) })}</p> : null}
          <Button
            variant="primary"
            isDisabled={!chat}
            disabledReason={t('scan.guide.use.noChat')}
            onPress={() => {
              // The work goes on in the chat: the panel would only cover the part. A click on the scan brings it back.
              closeGuide();
              useStudio.setState({ scanForChat: scan.id });
              useStudio.getState().requestAssistant('describe');
            }}
            data-testid="scan-guide-chat"
          >
            <IconMessage className="size-icon-sm" aria-hidden />
            {t('scan.guide.use.chat')}
          </Button>
          <p className="text-sm text-text-muted">{t(chat ? 'scan.guide.use.chatHint' : 'scan.guide.use.noChat')}</p>
          {chat ? null : quiet(t('scan.guide.use.setUp'), () => useStudio.getState().requestAssistant('describe'), 'setup')}
          <ScanExport key={scan.geometry?.uuid} scan={scan} />
        </>
      ),
      way: 'back',
    };
  };
  const { content, way } = body();
  const under = busy || cutting !== null || (at === null && looking);

  return (
    <section {...panel} aria-label={t('scan.guide.title')} aria-busy={busy} className="pointer-events-auto flex w-menu-wide animate-pop-in flex-col rounded-lg border border-border bg-surface-raised shadow-2" data-view-overlay data-testid="scan-panel" data-step={at === null ? 'looking' : (step ?? 'use')}>
      <header className="flex items-center gap-2 py-2 pr-2 pl-3">
        <IconScanCube className="size-icon shrink-0 text-text-muted" aria-hidden />
        <h3 className="flex-1 text-md font-semibold text-text">{t('scan.guide.title')}</h3>
        <span className="text-sm text-text-muted">{all.length > shown.length && reading === 0 ? t('scan.guide.from', { count: all.length }) : t('scan.guide.count', { count: all.length })}</span>
        <IconButton label={t('scan.guide.close')} onPress={closeGuide} data-testid="scan-guide-close">
          <IconX className="size-icon-sm" aria-hidden />
        </IconButton>
      </header>
      <ol className="flex flex-col px-2 pb-2" data-testid="scan-guide-steps">
        {SCAN_STEPS.map((id, n) => {
          const state = done.includes(id) ? 'done' : skipped.includes(id) ? 'skipped' : 'open';
          const current = n === (at ?? 0);
          return (
            <li key={id} aria-current={current ? 'step' : undefined} className={`flex h-control-lg items-center gap-2 rounded-md px-1 text-sm ${current ? 'bg-surface-sunken' : ''}`}>
              <StepMark n={n + 1} state={state} current={current} />
              <span className={`flex-1 ${current ? 'font-semibold text-text' : 'text-text-muted'}`}>{t(`scan.guide.step.${id}`)}</span>
              <span className={`pr-1 text-xs ${current ? 'font-medium text-accent-text' : 'text-text-muted'}`}>{t(`scan.guide.state.${current ? (under ? 'working' : 'now') : state === 'open' && n < (at ?? 0) ? 'none' : state}`)}</span>
            </li>
          );
        })}
      </ol>
      {tools ? null : (
        <div ref={now} tabIndex={-1} className="flex flex-col gap-3 border-t border-border p-3 outline-none" data-testid="scan-guide-step">
          {did && way !== 'none' ? (
            <p className="flex items-center gap-1 text-sm text-text-muted" data-testid="scan-guide-did">
              <IconCircleCheck className="size-icon-sm shrink-0 text-success" aria-hidden />
              <span className="flex-1">{t(`scan.guide.did.${did.step}`)}</span>
              <AriaButton className={textActionClass} onPress={() => void takeBack()} data-testid="scan-guide-undo">{t('scan.guide.undo')}</AriaButton>
            </p>
          ) : null}
          {content}
          {way === 'none' ? null : (
            <div className="-mx-2 -mb-1 flex justify-between">
              {at === 0 && !self ? <span /> : (
                <Button size="sm" variant="quiet" onPress={() => (self ? go(0) : back())} data-testid="scan-guide-back">
                  <IconArrowLeft className="size-icon-sm" aria-hidden />
                  {t('scan.guide.back')}
                </Button>
              )}
              {way === 'both' && step && at !== null ? (
                <Button size="sm" variant="quiet" onPress={() => go(after(at), { skipped: [...skipped, step] })} data-testid="scan-guide-skip">
                  {t('scan.guide.skip')}
                </Button>
              ) : null}
            </div>
          )}
        </div>
      )}
      <div className="border-t border-border p-2">
        {scan.download ? (
          <p className="px-2 pb-1 text-xs text-text-muted" data-testid="scan-licence">
            {t('scan.licence')}
          </p>
        ) : null}
        <Button
          size="sm"
          variant="quiet"
          // From the settings of one tool it leads back to the list of all, from there it folds.
          {...(view ? {} : { 'aria-expanded': tools })}
          onPress={() => {
            leaveScanTools();
            setGuide({ tools: view !== null || !tools, tool: null });
          }}
          className="w-full justify-start"
          data-testid="scan-guide-tools"
        >
          {view ? <IconArrowLeft className="size-icon-sm" aria-hidden /> : <IconChevronRight className={`size-icon-sm ${tools ? 'rotate-90' : ''}`} aria-hidden />}
          {t('scan.guide.tools')}
          {tools && count > 1 ? <span className="min-w-0 truncate text-text-muted">{scan.name}</span> : null}
        </Button>
        {tools ? (
          <div ref={now} tabIndex={-1} className="outline-none" data-testid="scan-guide-tool">
            <ScanTools scan={scan} />
          </div>
        ) : null}
      </div>
    </section>
  );
}
