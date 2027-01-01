import { IconArrowBackUp, IconBoxAlignBottom, IconBoxModel2, IconBoxModel2Off, IconCircleDashedCheck, IconDownload, IconEraser, IconLasso, IconLayersSubtract, IconLayersUnion, IconPointer, IconPuzzle, IconRotate, IconRulerMeasure, IconSquareArrowDown, IconSquareArrowLeft, IconStack2, IconTableMinus, IconTemperature, IconTool, IconVectorSpline, IconWaveSine, type Icon } from '@tabler/icons-react';
import { useEffect } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { useStudio, type ScanModel, type ScanTool, type ScanToolView } from '../state/store';
import { Button } from '../ui/Button';
import { failureNotice } from '../ui/failure';
import { cutThrough, fillScan, leaveScanTools, markScan, resetScan, setGuide, smoothScan, standScan, undoScan } from './actions';
import { seatedIn, unseat } from './follow';
import { ScanDeviation } from './ScanDeviation';
import { ScanExport } from './ScanExport';
import { ScanFaces } from './ScanFaces';
import { ScanFreeform } from './ScanFreeform';
import { ScanInsert } from './ScanInsert';
import { ScanMerge } from './ScanMerge';
import { ScanPocket } from './ScanPocket';
import { ScanRestore } from './ScanRestore';
import { ScanSection } from './ScanSection';
import { ScanShell } from './ScanShell';
import { ScanSmooth } from './ScanSmooth';

/** The scan picked in the view or the tree, once it is read. */
export function useSelectedScan(): ScanModel | null {
  return useStudio((s) => {
    const picked = s.treeSelection?.kind === 'scan' ? s.treeSelection.id : null;
    return s.scans.find((scan) => scan.id === picked && scan.status === 'ready' && !s.scanHidden.includes(scan.id)) ?? null;
  });
}

/** Selects a scan for the tools, which work on the selected one. At once: leaving the scan before ends its tools, not the next one's. */
export function pickScan(id: string): void {
  const { treeSelection, selectInTree } = useStudio.getState();
  if (treeSelection?.kind === 'scan' && treeSelection.id === id) return;
  flushSync(() => selectInTree({ kind: 'scan', id }));
}

/** Takes up a tool of the view, or puts it away when it is in hand. */
export function takeScanTool(next: ScanTool): void {
  const { scanTool } = useStudio.getState();
  leaveScanTools();
  if (scanTool !== next) useStudio.setState({ scanTool: next, measuring: false });
}

type Doing = 'table' | 'loose' | 'lasso' | 'fill' | 'smoothAll' | 'straight' | 'down' | 'front';
const GROUPS: [string, [Doing | ScanToolView, Icon][]][] = [
  ['clean', [['table', IconTableMinus], ['loose', IconLayersSubtract], ['lasso', IconLasso], ['fill', IconCircleDashedCheck], ['smooth', IconPointer], ['smoothAll', IconEraser]]],
  ['place', [['merge', IconLayersUnion], ['straight', IconBoxAlignBottom], ['down', IconSquareArrowDown], ['front', IconSquareArrowLeft]]],
  ['check', [['face', IconRulerMeasure], ['compare', IconTemperature]]],
  ['rebuild', [['section', IconVectorSpline], ['form', IconWaveSine], ['restore', IconPuzzle], ['shell', IconStack2]]],
  ['use', [['pocket', IconBoxModel2], ['insert', IconTool], ['export', IconDownload]]],
];

/** Every tool on its own, for what the guided steps leave open. One that has settings shows them in place of the others; "All tools" above leads back (ScanGuide.tsx). */
export function ScanTools({ scan }: { scan: ScanModel }) {
  const { t, i18n } = useTranslation();
  const view = useStudio((s) => s.scanGuide.tool);
  const tool = useStudio((s) => s.scanTool);
  const mark = useStudio((s) => s.scanMark);
  const busy = useStudio((s) => s.scanBusy);
  const merging = useStudio((s) => s.scanMerge !== null);
  const lone = useStudio((s) => s.scans.filter(({ status }) => status === 'ready').length < 2);
  useEffect(() => {
    // The first cut goes through the middle, to have something to look at.
    const box = scan.geometry?.boundingBox;
    if (view === 'section' && tool === 'cut' && useStudio.getState().scanCut === null && box) void cutThrough(scan.id, 2, Math.round((box.min.z + box.max.z) * 50) / 100, t);
  }, [view, tool, scan.id, scan.geometry, t]);
  const seated = seatedIn(scan);
  const doing: Record<Doing, () => void> = {
    table: () => void markScan(scan.id, { call: 'table' }, t),
    loose: () => (tool === 'loose' ? useStudio.setState({ scanTool: null }) : void markScan(scan.id, { call: 'loose' }, t)),
    lasso: () => (mark ? useStudio.setState({ scanTool: tool === 'lasso' ? null : 'lasso' }) : takeScanTool('lasso')),
    fill: () => void fillScan(scan.id, t, (value) => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(value)),
    smoothAll: () => void smoothScan(scan.id, null, t),
    straight: () => void standScan(scan.id, null, t),
    down: () => takeScanTool('down'),
    front: () => takeScanTool('front'),
  };
  const press = (id: Doing | ScanToolView) => {
    pickScan(scan.id);
    if (id in doing) {
      doing[id as Doing]();
      return;
    }
    leaveScanTools();
    setGuide({ tool: id as ScanToolView });
    if (id === 'face') takeScanTool('face');
    if (id === 'section') takeScanTool('cut');
  };
  const missing: Partial<Record<Doing | ScanToolView, string>> = {
    ...(lone ? { merge: t('scan.guide.why.merge') } : {}),
    ...(scan.check?.open ? {} : { shell: t('scan.guide.why.shell') }),
  };
  const again = (next: ScanTool, key: string, Glyph: Icon) =>
    tool === next ? null : (
      <Button size="sm" isDisabled={busy} onPress={() => takeScanTool(next)} className="justify-start" data-testid={`scan-${key}`}>
        <Glyph className="size-icon-sm" aria-hidden />
        {t(`scan.do.${key}`)}
      </Button>
    );
  const settings: Record<ScanToolView, () => React.ReactNode> = {
    smooth: () => <ScanSmooth scan={scan} take={takeScanTool} />,
    merge: () => <ScanMerge scan={scan} />,
    face: () => (
      <>
        {again('face', 'face', IconRulerMeasure)}
        <ScanFaces key={`faces-${scan.geometry?.uuid ?? ''}`} scan={scan} />
      </>
    ),
    compare: () => <ScanDeviation scan={scan} />,
    section: () => (
      <>
        {again('cut', 'section', IconVectorSpline)}
        {tool === 'cut' ? <ScanSection scan={scan} /> : null}
      </>
    ),
    form: () => <ScanFreeform scan={scan} />,
    restore: () => <ScanRestore scan={scan} />,
    shell: () => <ScanShell scan={scan} />,
    pocket: () => <ScanPocket scan={scan} />,
    insert: () => <ScanInsert scan={scan} />,
    // A changed scan starts over.
    export: () => <ScanExport key={scan.geometry?.uuid} scan={scan} />,
  };
  return (
    <div className="flex flex-col gap-2 pt-1">
      {view ? (
        <div className="flex flex-col gap-2">{settings[view]()}</div>
      ) : (
        GROUPS.map(([group, entries]) => (
          <section key={group} aria-label={t(`scan.guide.group.${group}`)}>
            <h4 className="px-2 text-xs font-medium text-text-subtle">{t(`scan.guide.group.${group}`)}</h4>
            <div className="grid grid-cols-2">
              {entries.map(([id, Glyph]) => (
                <Button key={id} size="sm" variant={tool === id ? 'primary' : 'quiet'} isDisabled={busy || id in missing} disabledReason={missing[id]} {...(id === 'lasso' || id === 'loose' || id === 'down' || id === 'front' ? { 'aria-pressed': tool === id } : {})} onPress={() => press(id)} className="justify-start" data-testid={`scan-tool-${id}`}>
                  <Glyph className="size-icon-sm" aria-hidden />
                  {t(`scan.guide.tool.${id}`)}
                </Button>
              ))}
            </div>
          </section>
        ))
      )}
      {tool === 'down' || tool === 'front' || tool === 'face' || tool === 'cut' || tool === 'break' ? (
        <p className="px-2 text-xs text-text-muted" role="status" data-testid="scan-hint">
          {t(`scan.hint.${tool}`)}
        </p>
      ) : null}
      {(scan.undo || scan.edited || seated !== undefined) && !merging ? (
        <div className="flex flex-wrap gap-1 border-t border-border pt-2">
          {seated !== undefined ? (
            <Button size="sm" variant="quiet" isDisabled={busy} tooltip={t('scan.unseatHint')} onPress={() => void unseat(scan.id).catch((error: unknown) => useStudio.getState().setNotice(failureNotice(error, t)))} data-testid="scan-unseat">
              <IconBoxModel2Off className="size-icon-sm" aria-hidden />
              {t('scan.do.unseat', { body: seated })}
            </Button>
          ) : null}
          {scan.undo ? (
            <Button size="sm" variant="quiet" isDisabled={busy} onPress={() => void undoScan(scan.id, t)} data-testid="scan-undo">
              <IconArrowBackUp className="size-icon-sm" aria-hidden />
              {t('scan.do.undo')}
            </Button>
          ) : null}
          {scan.edited ? (
            <Button size="sm" variant="quiet" isDisabled={busy} tooltip={t('scan.resetHint')} onPress={() => void resetScan(scan.id, t)} data-testid="scan-reset">
              <IconRotate className="size-icon-sm" aria-hidden />
              {t('scan.do.reset')}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
