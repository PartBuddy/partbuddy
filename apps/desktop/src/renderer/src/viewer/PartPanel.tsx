import { IconNut } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToggleButton } from 'react-aria-components';

import type { PartFamily, PartsLibrary } from '../../../shared/contract';
import { platform } from '../platform';
import { useStudio, type BodyModel, type Pick } from '../state/store';
import { holeDiameter } from './holeWall';
import { Button } from '../ui/Button';
import { Tip } from '../ui/Tooltip';
import { hasLength, suggestLength, suggestSize } from './partChoice';
import { useOneEditor } from './dockEditor';
import { chipToggleClass, Select as Choice } from '../ui/Choice';
import { failureNotice, rawMessage } from '../ui/failure';
import { ErrorState, Skeleton } from '../ui/Feedback';


/**
 * A standard part in the picked hole (plan step B7): screw, nut, washer, pin or bearing from
 * SolidCraft's library, the size suggested from the hole's diameter. The part is a counterpart:
 * it shows in the view but is not exported or checked for printing.
 */
export function PartPanel({ bodies, picks, busy, onClose }: { bodies: BodyModel[]; picks: Pick[]; busy: boolean; /** In the tools' column: its form alone, open at once. */ onClose?: () => void }) {
  const { t } = useTranslation();
  const hole = holeDiameter(bodies, picks);
  const [open, setOpen] = useState(onClose !== undefined);
  const [library, setLibrary] = useState<PartsLibrary | null>(null);
  const [family, setFamily] = useState<PartFamily>('socket_head_cap_screw');
  const [size, setSize] = useState<string | null>(null);
  const [length, setLength] = useState<number | null>(null);
  // Why the library could not be read (raw, for "Details"): a click did nothing visible before (audit VW-382).
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    if (!open || library || failed !== null) return;
    let live = true;
    void platform()
      .design.partsLibrary()
      .then((loaded) => {
        if (!live) return;
        setLibrary(loaded);
        // The first suggestion from the hole's diameter.
        if (hole !== null) {
          const suggested = suggestSize(loaded, family, hole);
          setSize(suggested);
          setLength(suggested ? suggestLength(loaded, family, suggested) : null);
        }
      })
      .catch((error: unknown) => {
        console.warn('PartBuddy: reading the parts library failed', error);
        if (live) setFailed(rawMessage(error));
      });
    return () => {
      live = false;
    };
  }, [open, library, failed, hole, family]);

  const choose = (next: PartFamily) => {
    setFamily(next);
    const list = library;
    if (!list || hole === null) return;
    const suggested = suggestSize(list, next, hole);
    setSize(suggested);
    setLength(suggested ? suggestLength(list, next, suggested) : null);
  };
  useOneEditor('part', open, () => {
    setOpen(false);
  });
  if (hole === null) return null;
  const entry = library?.find((candidate) => candidate.family === family);
  const point = picks[0]?.point;
  const insert = () => {
    if (!size || !point) return;
    setOpen(false);
    onClose?.();
    void platform()
      .design.insertPart({ family, size, ...(length && library && hasLength(library, family) ? { length } : {}), point })
      .then((result) => {
        useStudio.getState().setNotice({ tone: 'success', text: t('parts.inserted', { name: result.body ?? size }) });
      })
      .catch((error: unknown) => {
        useStudio.getState().setNotice(failureNotice(error, t));
      });
  };

  return (
    <div className="flex flex-col gap-2" data-testid="part-panel">
      {onClose ? null : (
      <Tip label={t('parts.hint')}>
        <ToggleButton
          isSelected={open}
          onChange={setOpen}
          isDisabled={busy}
          className={`${chipToggleClass} self-start`}
          data-testid="action-part"
        >
          <IconNut className="size-icon-sm" aria-hidden />
          {t('parts.action')}
          {/* Why it is offered here: it fits the picked hole (UI 2027, A0c). */}
          <span className="text-text-muted tabular-nums">· {t('parts.fits', { diameter: new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(hole) })}</span>
        </ToggleButton>
      </Tip>
      )}
      {open && !library ? (
        <div className={onClose ? '' : 'rounded-md border border-border bg-surface p-2'}>
          {failed === null ? (
            <Skeleton label={t('parts.loading')} rows={2} testId="part-loading" />
          ) : (
            <ErrorState compact text={t('parts.loadFailed')} detail={failed} onRetry={() => setFailed(null)} testId="part-load-failed" />
          )}
        </div>
      ) : null}
      {open && library && entry ? (
        <div className={onClose ? 'flex flex-col gap-3' : 'flex flex-col gap-2 rounded-md border border-border bg-surface p-2'} data-testid="part-form">
          <p className="text-xs text-text-muted tabular-nums">{t('parts.hole', { diameter: new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(hole) })}</p>
          <div className="grid grid-cols-3 gap-2">
            <Choice
              label={t('parts.family')}
              value={family}
              items={library.map((item) => ({ id: item.family, label: t(`parts.families.${item.family}`) }))}
              onChange={(id) => choose(id)}
              testId="part-family"
            />
            <Choice
              label={t('parts.size')}
              value={size ?? ''}
              items={entry.sizes.map((item) => ({ id: item.size, label: item.size }))}
              onChange={(id) => {
                setSize(id);
                setLength(suggestLength(library, family, id));
              }}
              testId="part-size"
            />
            {entry.lengths ? (
              <Choice
                label={t('parts.length')}
                value={length === null ? '' : String(length)}
                items={entry.lengths.map((item) => ({ id: String(item), label: `${String(item)} mm` }))}
                onChange={(id) => setLength(Number(id))}
                testId="part-length"
              />
            ) : null}
          </div>
          <p className="text-xs text-text-subtle">{t('parts.hint')}</p>
          <Button variant="primary" isDisabled={!size || busy} onPress={insert} data-testid="part-insert">
            {t('parts.insert')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
