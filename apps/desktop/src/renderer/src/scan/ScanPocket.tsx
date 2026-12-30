import { IconAlertTriangle, IconBoxModel2 } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { POCKET_FITS, SCAN_ROOM, type PocketFit } from '../../../shared/scan';
import { DEFAULT_PRINTER, fitClearance, type ToolPrinter } from '../../../shared/toolFit';
import { bodyKindOf } from '../shell/bodyKinds';
import { currentRoom, useStudio, type ScanModel } from '../state/store';
import { Button } from '../ui/Button';
import { SegmentedControl, Select } from '../ui/Choice';
import { cutPocket, dropHull, hullScan } from './actions';

/** Where the thing goes into its pocket: the direction it comes out to. */
const OPENINGS = { top: [0, 0, 1], bottom: [0, 0, -1], front: [0, -1, 0], back: [0, 1, 0], left: [-1, 0, 0], right: [1, 0, 0] } as const;
type Opening = keyof typeof OPENINGS;
const FITS = Object.keys(POCKET_FITS) as PocketFit[];

/** The room of a pocket per side, in mm: the material's fit and what a scan adds; never none. */
function roomOf(fit: PocketFit, printer: ToolPrinter): number {
  return Math.max(0.1, Math.round((fitClearance(POCKET_FITS[fit], printer) + SCAN_ROOM) * 100) / 100);
}

/** A pocket the scanned thing fits into: the hull first, to look at, then cut out of a body and measured. */
export function ScanPocket({ scan }: { scan: ScanModel }) {
  const { t, i18n } = useTranslation();
  const busy = useStudio((s) => s.scanBusy);
  const hull = useStudio((s) => s.scanHull);
  const room = useStudio(currentRoom);
  const print = useStudio((s) => s.print);
  const model = useStudio((s) => s.model);
  const [opening, setOpening] = useState<Opening>('top');
  const [fit, setFit] = useState<PocketFit>('fitting');
  const [picked, setPicked] = useState<string | null>(null);
  const number = (value: number) => new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
  const clearance = roomOf(fit, print ? { ...print.printer, material: print.material } : DEFAULT_PRINTER);
  // SolidCraft cuts solids only: a mesh body is converted first, a bought part is not cut.
  const bodies = model.status === 'ready' ? model.structure.bodies.filter((body) => bodyKindOf(body, model.structure.features) !== 'mesh' && !model.structure.standardParts?.includes(body.name)).map((body) => body.name) : [];
  const body = picked !== null && bodies.includes(picked) ? picked : bodies[0];
  if (scan.control === undefined)
    return (
      <p className="px-1 text-xs text-text-muted" data-testid="scan-pocket-control">
        {t('scan.pocket.control')}
      </p>
    );
  return (
    <>
      <div className="flex flex-col gap-2 px-1">
        <Select
          label={t('scan.pocket.opening')}
          value={opening}
          isDisabled={busy}
          items={(Object.keys(OPENINGS) as Opening[]).map((id) => ({ id, label: t(`scan.pocket.from.${id}`) }))}
          onChange={(next) => {
            setOpening(next);
            dropHull();
          }}
          testId="scan-pocket-opening"
        />
        <SegmentedControl
          aria-label={t('scan.pocket.fit')}
          value={fit}
          isDisabled={busy}
          options={FITS.map((id) => ({ id, label: t(`scan.pocket.fits.${id}`), testId: `scan-pocket-${id}` }))}
          onChange={(next) => {
            setFit(next);
            dropHull();
          }}
        />
        <p className="text-xs text-text-muted tabular-nums">{t('scan.pocket.room', { room: number(clearance) })}</p>
      </div>
      {hull ? (
        <div className="flex flex-col gap-2 rounded-md bg-surface-sunken p-2" data-testid="scan-hull" data-triangles={hull.triangles}>
          <p className="text-xs text-text" role="status">
            {t(hull.filled ? 'scan.pocket.hullFilled' : 'scan.pocket.hull')}
          </p>
          {hull.step > hull.clearance + 1e-6 ? (
            <p className="flex gap-1 text-xs text-text" data-testid="scan-hull-coarse">
              <IconAlertTriangle className="size-icon-sm shrink-0 text-warning" aria-hidden />
              <span>{t('scan.pocket.coarse', { step: number(hull.step), room: number(hull.clearance) })}</span>
            </p>
          ) : null}
          {body === undefined ? (
            <p className="text-xs text-text-muted" data-testid="scan-pocket-no-body">
              {t('scan.pocket.noBody')}
            </p>
          ) : (
            <Select label={t('scan.pocket.body')} value={body} isDisabled={busy} items={bodies.map((id) => ({ id, label: id }))} onChange={setPicked} testId="scan-pocket-body" />
          )}
          <div className="flex justify-end gap-2">
            <Button size="sm" isDisabled={busy} onPress={dropHull} data-testid="scan-hull-drop">
              {t('scan.pocket.drop')}
            </Button>
            <Button size="sm" variant="primary" isDisabled={busy || body === undefined} onPress={() => body !== undefined && void cutPocket(scan.id, body, t)} data-testid="scan-pocket-cut">
              {t('scan.pocket.cut')}
            </Button>
          </div>
        </div>
      ) : (
        <Button size="sm" isDisabled={busy} onPress={() => void hullScan(scan.id, clearance, [...OPENINGS[opening]], t)} className="justify-start" data-testid="scan-pocket-hull">
          <IconBoxModel2 className="size-icon-sm" aria-hidden />
          {t('scan.pocket.make')}
        </Button>
      )}
      {busy ? (
        <p className="px-1 text-xs text-text-muted" role="status">
          {t('scan.pocket.working')}
        </p>
      ) : null}
      {room ? (
        <p
          className={room.tight ? 'rounded-md border border-warning-border bg-warning-subtle p-2 text-xs text-text' : 'px-1 text-xs text-text-muted tabular-nums'}
          role="status"
          data-testid="scan-room"
          data-state={room.tight ? 'tight' : 'free'}
        >
          {t(room.least < 0 ? 'scan.pocket.collides' : room.tight ? 'scan.pocket.tight' : 'scan.pocket.free', { least: number(Math.abs(room.least)), low: number(room.low), wanted: number(room.clearance) })}
        </p>
      ) : null}
    </>
  );
}
