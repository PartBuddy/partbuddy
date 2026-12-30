import { betweenFaces } from '@partbuddy/geometry';
import { IconAlertTriangle } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { CONTROL_LIMIT } from '../../../shared/scan';
import { useStudio, type ScanModel } from '../state/store';
import { Button } from '../ui/Button';
import { NumberField } from '../ui/Field';
import { noteControl, scaleScan } from './actions';

/** What the clicked faces measure, and the control measure: the one check of a scan's scale. */
export function ScanFaces({ scan }: { scan: ScanModel }) {
  const { t, i18n } = useTranslation();
  const faces = useStudio((s) => s.scanFaces);
  const busy = useStudio((s) => s.scanBusy);
  const [real, setReal] = useState(Number.NaN);
  // The size that was compared and is off: the question whether to bring the scan to it.
  const [off, setOff] = useState<{ scan: number; real: number } | null>(null);
  const number = (value: number, digits = 2) => new Intl.NumberFormat(i18n.language, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
  const [first, second] = faces.map((entry) => entry.face);
  const between = first && second ? betweenFaces(first, second) : null;
  const surface = first?.surface;
  const size = between ? between.distance : surface?.kind === 'cylinder' || surface?.kind === 'sphere' ? surface.radius * 2 : undefined;
  // Another face, another size: the question from before is about none of them.
  const [asked, setAsked] = useState(size);
  if (asked !== size) {
    setAsked(size);
    setOff(null);
  }
  const compare = () => {
    if (size === undefined || !(real > 0)) return;
    if (Math.abs(size / real - 1) > CONTROL_LIMIT) setOff({ scan: size, real });
    else void noteControl(scan.id, { scan: size, real }, t);
  };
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
      {off ? (
        <div className="flex flex-col gap-2 rounded-md border border-warning-border bg-warning-subtle p-2" data-testid="scan-control-off">
          <p className="text-xs text-text" role="status">
            {t('scan.control.off', { percent: number(Math.abs(off.scan / off.real - 1) * 100, 1), way: off.scan > off.real ? 'large' : 'small', scan: number(off.scan), real: number(off.real) })}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" isDisabled={busy} onPress={() => void noteControl(scan.id, off, t).then(() => setOff(null))} data-testid="scan-control-leave">
              {t('scan.control.leave')}
            </Button>
            <Button size="sm" variant="primary" isDisabled={busy} onPress={() => void scaleScan(scan.id, off.scan, off.real, t)} data-testid="scan-control-scale">
              {t('scan.control.scale')}
            </Button>
          </div>
        </div>
      ) : control === 'stated' ? (
        <p className="px-1 text-xs text-text-muted" data-testid="scan-control" data-state="stated">
          {t('scan.control.stated')}
        </p>
      ) : typeof control === 'object' ? (
        <p className="px-1 text-xs text-text-muted tabular-nums" data-testid="scan-control" data-state="checked">
          {t(control.scaled ? 'scan.control.scaled' : Math.abs(control.scan / control.real - 1) > CONTROL_LIMIT ? 'scan.control.left' : 'scan.control.checked', { scan: number(control.scan), real: number(control.real) })}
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
