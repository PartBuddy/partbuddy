import { IconAlertTriangle, IconTool } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';

import { useStudio, type ScanInsert as Insert, type ScanModel } from '../state/store';
import { Button } from '../ui/Button';
import { Checkbox, Slider } from '../ui/Choice';
import { NumberField } from '../ui/Field';
import { buildInsert, laidOut, leaveScanTools, outlineScans } from './actions';
import { RoomNote } from './ScanPocket';

/** The room (mm) a tool gets first; not tried in print. */
const ROOM = 0.5;
/** Rims and floors thinner than this (mm) are not built, and thinner than `good` are warned of. */
const THIN = { least: 0.8, good: 2 } as const;
/** The panel is taller than the view: what a button opened must not stay below its edge. */
const reveal = (opened: HTMLElement | null) => opened?.scrollIntoView({ block: 'nearest' });

/** A flat insert for a drawer, with a place for the scanned tool: its outline from above, a trough to take it out by. */
export function ScanInsert({ scan }: { scan: ScanModel }) {
  const { t, i18n } = useTranslation();
  const busy = useStudio((s) => s.scanBusy);
  const insert = useStudio((s) => s.scanInsert);
  const scans = useStudio((s) => s.scans);
  const others = scans.filter(({ id, status }) => id !== scan.id && status === 'ready');
  const number = (value: number) => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(value);
  const field = (key: string, value: number, onChange: (value: number) => void, most: number, step = 1, least = 1) => (
    <NumberField label={t(`scan.insert.${key}`)} size="sm" unit="mm" value={Math.round(value * 100) / 100} minValue={least} maxValue={most} step={step} isDisabled={busy} onChange={(next) => Number.isFinite(next) && onChange(next)} formatOptions={{ maximumFractionDigits: 2 }} className="min-w-0 flex-1" stepper={false} inputTestId={`scan-insert-${key}`} />
  );
  const body = () => {
    if (scan.control === undefined) return <p className="px-1 text-xs text-text-muted">{t('scan.pocket.control')}</p>;
    if (!insert)
      return (
        <>
          <Button size="sm" isDisabled={busy} tooltip={t('scan.insert.hint')} onPress={() => void outlineScans(scan.id, [], ROOM, t)} className="justify-start" data-testid="scan-insert-outline">
            <IconTool className="size-icon-sm" aria-hidden />
            {t('scan.insert.make')}
          </Button>
          <RoomNote insert />
        </>
      );
    const plan = laidOut(insert);
    const set = (change: Partial<Insert>) => useStudio.setState({ scanInsert: { ...insert, ...change } });
    const taken = insert.tools.slice(1).map((tool) => tool.scan);
    const apart = insert.tools.reduce((sum, tool) => sum + tool.apart, 0);
    const thinnest = Math.min(plan.wall, plan.floor);
    const sizes = { wall: number(plan.wall), floor: number(plan.floor), least: number(THIN.least), good: number(THIN.good) };
    return (
      <div ref={reveal} className="flex flex-col gap-2 px-1" data-testid="scan-insert" data-wall={plan.wall} data-curves={insert.tools[0]?.curves.length}>
        <p className="text-xs text-text-muted">{t('scan.insert.hint')}</p>
        {field('room', insert.room, (room) => void outlineScans(scan.id, taken, room, t), 10, 0.1, 0.1)}
        {others.length > 0 ? (
          <div role="group" aria-label={t('scan.insert.others')} className="flex flex-col gap-1">
            <span className="text-xs text-text-subtle">{t('scan.insert.others')}</span>
            {others.map(({ id, name }) => (
              <Checkbox key={id} isSelected={taken.includes(id)} isDisabled={busy} onChange={(on) => void outlineScans(scan.id, on ? [...taken, id] : taken.filter((entry) => entry !== id), insert.room, t)} testId="scan-insert-other">
                <span className="text-xs">{name}</span>
              </Checkbox>
            ))}
            {taken.length > 0 ? <p className="text-xs text-text-muted">{t('scan.insert.beside')}</p> : null}
          </div>
        ) : null}
        <div className="flex items-end gap-2">
          {field('x', plan.size[0], (x) => set({ size: [x, plan.size[1]] }), 2000)}
          {field('y', plan.size[1], (y) => set({ size: [plan.size[0], y] }), 2000)}
        </div>
        <div className="flex items-end gap-2">
          {field('height', plan.height, (height) => set({ height }), 500)}
          {field('depth', insert.depth, (depth) => set({ depth }), 499)}
        </div>
        <Checkbox isSelected={insert.grip !== null} isDisabled={busy} onChange={(on) => set({ grip: on ? 0.5 : null })} testId="scan-insert-grip">
          <span className="text-xs">{t('scan.insert.grip')}</span>
        </Checkbox>
        {insert.grip === null ? null : (
          <>
            <Slider label={t('scan.insert.gripAt')} output formatOptions={{ style: 'percent' }} value={insert.grip} minValue={0} maxValue={1} step={0.05} isDisabled={busy} onChange={(grip) => set({ grip })} testId="scan-insert-grip-at" />
            {field('gripDepth', plan.gripDepth, (gripDepth) => set({ gripDepth }), 499)}
          </>
        )}
        {apart > 0 ? <p className="text-xs text-text" data-testid="scan-insert-apart">{t('scan.insert.apart', { count: apart })}</p> : null}
        <p className="flex gap-1 text-xs text-text tabular-nums" role="status" data-testid="scan-insert-left" data-state={thinnest < THIN.least ? 'thin' : thinnest < THIN.good ? 'weak' : 'good'}>
          {thinnest < THIN.good ? <IconAlertTriangle className="size-icon-sm shrink-0 text-warning" aria-hidden /> : null}
          <span>{t(`scan.insert.${thinnest < THIN.least ? 'thin' : thinnest < THIN.good ? 'weak' : 'left'}`, sizes)}</span>
        </p>
        <div className="flex justify-end gap-2">
          <Button size="sm" isDisabled={busy} onPress={leaveScanTools} data-testid="scan-insert-drop">
            {t('scan.pocket.drop')}
          </Button>
          <Button size="sm" variant="primary" isDisabled={busy || thinnest < THIN.least} onPress={() => void buildInsert(scan.id, t)} data-testid="scan-insert-build">
            {t('scan.insert.build')}
          </Button>
        </div>
      </div>
    );
  };
  return (
    <section aria-label={t('scan.insert.title')} className="flex flex-col gap-2">
      <h4 className="px-1 text-xs font-medium text-text-subtle">{t('scan.insert.title')}</h4>
      {body()}
    </section>
  );
}
