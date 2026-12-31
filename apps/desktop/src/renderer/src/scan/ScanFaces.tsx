import { betweenFaces, layerSides, oversizeOf, type SizeCheck } from '@partbuddy/geometry';
import { IconAlertTriangle } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { CONTROL_LIMIT } from '../../../shared/scan';
import { useStudio, type ScanModel } from '../state/store';
import { Button } from '../ui/Button';
import { NumberField } from '../ui/Field';
import { dropFaces, noteControl, rightSizeScan } from './actions';

/** So little (mm of layer, share of scale) two sizes show of a scan that is right. */
const RIGHT = { layer: 0.03, scale: 0.002 };

/** What the clicked faces measure, and the control measure: the one check of a scan's size. A second, long one tells its scale from a layer on its surface. */
export function ScanFaces({ scan }: { scan: ScanModel }) {
  const { t, i18n } = useTranslation();
  const faces = useStudio((s) => s.scanFaces);
  const busy = useStudio((s) => s.scanBusy);
  const [real, setReal] = useState(Number.NaN);
  // The size that was compared and is off: the question whether to bring the scan to it. `before`: another one compared earlier.
  const [off, setOff] = useState<{ size: SizeCheck; before: SizeCheck | null } | null>(null);
  const [last, setLast] = useState<SizeCheck | null>(null);
  const number = (value: number, digits = 2) => new Intl.NumberFormat(i18n.language, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
  const [first, second] = faces.map((entry) => entry.face);
  const between = first && second ? betweenFaces(first, second) : null;
  const surface = first?.surface;
  const size = between ? between.distance : surface?.kind === 'cylinder' || surface?.kind === 'sphere' ? surface.radius * 2 : undefined;
  // Another face, another size: the question from before is about none of them.
  const [asked, setAsked] = useState(size);
  if (asked !== size) {
    setAsked(size);
    // The faces are put away with the question, for a second size.
    if (size !== undefined) setOff(null);
  }
  const compare = () => {
    if (size === undefined || !first || !(real > 0)) return;
    const now = { scan: size, real, sides: layerSides(first, second) };
    const before = last && Math.abs(last.scan / size - 1) > 0.01 ? last : null;
    setLast(now);
    const both = before && oversizeOf(now, before);
    const right = both && typeof both === 'object' ? Math.abs(both.layer) < RIGHT.layer && Math.abs(both.scale - 1) < RIGHT.scale : !before && Math.abs(size / real - 1) <= CONTROL_LIMIT;
    if (right) void noteControl(scan.id, { scan: size, real }, t);
    else {
      setOff({ size: now, before });
      setReal(Number.NaN);
      dropFaces();
    }
  };
  const two = off?.before ? oversizeOf(off.size, off.before) : null;
  const found = off && (two && typeof two === 'object' ? two : oversizeOf(off.size));
  const percent = (scale: number) => ({ percent: number(Math.abs(scale - 1) * 100, 1), way: Math.abs(scale - 1) < 0.0005 ? 'right' : scale > 1 ? 'large' : 'small' });
  const { control } = scan;
  return (
    <>
      {faces.map(({ face }, i) => (
        <div key={i} className="flex flex-col px-1 text-xs text-text tabular-nums" data-testid="scan-measured">
          <span>
            {t(`scan.face.${face.surface.kind}`, {
              size: face.surface.kind === 'cylinder' || face.surface.kind === 'sphere' ? number(face.surface.radius * 2) : face.surface.kind === 'cone' ? number((face.surface.half * 360) / Math.PI, 1) : '',
              side: face.hollow ? 'hollow' : 'solid',
            })}
          </span>
          <span className="text-text-muted">{t('scan.spread', { spread: number(face.spread) })}</span>
          {face.round < 120 && face.surface.kind !== 'cone' ? <span className="text-text-muted">{t('scan.part', { degrees: Math.round(face.round) })}</span> : null}
        </div>
      ))}
      {between ? (
        <p className="px-1 text-sm font-medium text-text tabular-nums" data-testid="scan-between">
          {[between.distance === undefined ? null : t('scan.distance', { size: number(between.distance) }), between.angle === undefined ? null : t('scan.angle', { angle: number(between.angle, 1) })].filter(Boolean).join(' · ')}
        </p>
      ) : null}
      {size !== undefined && size > 0 ? (
        <div className="flex items-end gap-2 px-1">
          <NumberField
            label={t('scan.control.label')}
            size="sm"
            unit="mm"
            stepper={false}
            minValue={0.1}
            value={real}
            onChange={setReal}
            formatOptions={{ maximumFractionDigits: 3 }}
            className="min-w-0 flex-1"
            inputTestId="scan-control-real"
          />
          {/* Not locked while the field is empty: it takes its value when it is left, which is with this press. */}
          <Button size="sm" isDisabled={busy} onPress={compare} data-testid="scan-control-compare">
            {t('scan.control.compare')}
          </Button>
        </div>
      ) : null}
      {off && found && typeof found === 'object' ? (
        <div className="flex flex-col gap-2 rounded-md border border-warning-border bg-warning-subtle p-2 text-xs text-text" data-testid="scan-control-off" data-layer={found.layer.toFixed(3)} data-scale={found.scale.toFixed(4)}>
          <p role="status">
            {two === 'twisted'
              ? t('scan.control.twisted')
              : t(found.told ? 'scan.control.both' : found.layer === 0 ? 'scan.control.off' : 'scan.control.layer', {
                  ...percent(found.told ? found.scale : off.size.scan / off.size.real),
                  scan: number(off.size.scan),
                  real: number(off.size.real),
                  layer: number(Math.abs(found.layer)),
                  side: found.layer > 0 ? 'more' : 'less',
                })}
          </p>
          {two === 'alike' ? <p>{t('scan.control.alike')}</p> : null}
          {busy ? <p role="status">{t('scan.control.working')}</p> : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" isDisabled={busy} onPress={() => void noteControl(scan.id, { scan: off.size.scan, real: off.size.real }, t).then(() => setOff(null))} data-testid="scan-control-leave">
              {t('scan.control.leave')}
            </Button>
            {two === 'twisted' || found.told ? null : (
              <Button size="sm" variant={found.layer === 0 ? 'primary' : 'secondary'} isDisabled={busy} onPress={() => void rightSizeScan(scan.id, off.size, { layer: 0, scale: off.size.scan / off.size.real, told: false }, t)} data-testid="scan-control-scale">
                {t('scan.control.scale')}
              </Button>
            )}
            {two === 'twisted' || (found.layer === 0 && !found.told) ? null : (
              <Button size="sm" variant="primary" isDisabled={busy} onPress={() => void rightSizeScan(scan.id, off.size, found, t)} data-testid="scan-control-layer">
                {t(found.told ? 'scan.control.right' : 'scan.control.move')}
              </Button>
            )}
          </div>
        </div>
      ) : control === 'stated' ? (
        <p className="px-1 text-xs text-text-muted" data-testid="scan-control" data-state="stated">
          {t('scan.control.stated')}
        </p>
      ) : typeof control === 'object' ? (
        <p className="px-1 text-xs text-text-muted tabular-nums" data-testid="scan-control" data-state="checked">
          {t(control.told ? 'scan.control.righted' : control.layer !== undefined ? 'scan.control.moved' : control.scaled ? 'scan.control.scaled' : Math.abs(control.scan / control.real - 1) > CONTROL_LIMIT ? 'scan.control.left' : 'scan.control.checked', { scan: number(control.scan), real: number(control.real), layer: number(Math.abs(control.layer ?? 0)), side: (control.layer ?? 0) >= 0 ? 'more' : 'less', ...percent(control.scale ?? 1) })}
        </p>
      ) : (
        <div className="flex gap-1 rounded-md border border-warning-border bg-warning-subtle p-2 text-xs text-text" data-testid="scan-control" data-state={control ?? 'open'}>
          <IconAlertTriangle className="size-icon-sm shrink-0 text-warning" aria-hidden />
          <div className="flex min-w-0 flex-col items-start gap-1">
            <span>{t(control === 'skipped' ? 'scan.control.skipped' : 'scan.control.open')}</span>
            {control === 'skipped' ? null : (
              <Button size="sm" variant="text" className="-ml-2" isDisabled={busy} onPress={() => void noteControl(scan.id, 'skipped', t)} data-testid="scan-control-skip">
                {t('scan.control.skip')}
              </Button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
