import { IconCircles, IconDice5, IconHexagons, IconPolygon, IconSquare, IconTriangle } from '@tabler/icons-react';
import type { KeyboardEventHandler, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ToggleButton, ToggleButtonGroup } from 'react-aria-components';

import { OPENING_SHAPES, type OpeningShape } from '../../../shared/contract';
import { Button, pressable } from '../ui/Button';
import { SegmentedControl } from '../ui/Choice';
import { fieldLabelClass, TextField } from '../ui/Field';
import { OPENINGS_RIM } from './actionKinds';
import { LengthSlider, type FieldWord } from './LengthSlider';

/** What a pattern of openings takes besides its cell size, as typed: `web` null follows the cell size, `deep` null goes all the way through. */
export interface Openings {
  shape: OpeningShape;
  web: string | null;
  rim: string;
  deep: string | null;
  /** Whole cells only; else the cells are cut to an even rim. */
  whole: boolean;
  seed: number;
}
export const OPENINGS: Openings = { shape: 'hexagon', web: null, rim: String(OPENINGS_RIM), deep: null, whole: false, seed: 0 };

const glyph = 'size-5';
const SHAPES: Record<OpeningShape, ReactNode> = {
  hexagon: <IconHexagons className={glyph} aria-hidden />,
  voronoi: <IconPolygon className={glyph} aria-hidden />,
  square: <IconSquare className={glyph} aria-hidden />,
  triangle: <IconTriangle className={glyph} aria-hidden />,
  circle: <IconCircles className={glyph} aria-hidden />,
};
const shapeClass =
  'flex min-w-0 flex-col items-center gap-1 rounded-md border border-border bg-surface px-hairline py-2 text-xs text-text hover:bg-surface-hover pressed:bg-surface-pressed ' +
  `selected:border-accent selected:bg-surface-pressed selected:font-medium ${pressable}`;

/** The fields of a pattern of openings (FM-3): its shape, and each length on a slider with its field. */
export function OpeningsFields({ size, onSize, webText, openings, onChange, words, startDepth, decimal, isDisabled, disabledReason, onKeyDown }: { size: string; onSize: (size: string) => void; /** The wall between cells as shown: typed, or following the cell size. */ webText: string; openings: Openings; onChange: (openings: Openings) => void; words: { web: FieldWord; rim: FieldWord; depth: FieldWord }; /** The depth a recess starts with. */ startDepth: number; decimal: string; isDisabled: boolean; disabledReason: string | undefined; onKeyDown: KeyboardEventHandler<HTMLInputElement> }) {
  const { t } = useTranslation();
  const set = (next: Partial<Openings>) => onChange({ ...openings, ...next });
  const typed = (value: number) => String(value).replace('.', decimal);
  const off = { isDisabled, disabledReason };
  const length = (id: 'size' | 'web' | 'rim', label: string, text: string, change: (text: string) => void, track: readonly [number, number, number], word?: FieldWord) => (
    <LengthSlider label={label} text={text} onChange={change} typed={typed} track={track} {...(word ? { word } : {})} {...off} autoFocus={id === 'size'} onKeyDown={onKeyDown} testId={`action-${id}-slider`} inputTestId={`action-${id}`} errorTestId={`action-${id}-error`} />
  );
  return (
    <>
      <ToggleButtonGroup aria-label={t('hud.openings.shape')} selectionMode="single" disallowEmptySelection selectedKeys={[openings.shape]} onSelectionChange={([shape]) => set({ shape: shape as OpeningShape })} isDisabled={isDisabled} className="grid grid-cols-5 gap-1">
        {OPENING_SHAPES.map((shape) => (
          <ToggleButton key={shape} id={shape} className={shapeClass} data-testid={`action-shape-${shape}`}>
            {SHAPES[shape]}
            <span className="max-w-full truncate">{t(`hud.openings.shapes.${shape}`)}</span>
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      {length('size', t('hud.size.honeycomb'), size, onSize, [2, 30, 0.5])}
      {length('web', t('hud.openings.web'), webText, (web) => set({ web }), [0.8, 8, 0.1], words.web)}
      {length('rim', t('hud.openings.rim'), openings.rim, (rim) => set({ rim }), [1, 20, 0.5], words.rim)}
      <div className="flex flex-col gap-1">
        <span className={fieldLabelClass}>{t('hud.openings.depth')}</span>
        <div className="flex items-start gap-2">
          <SegmentedControl
            aria-label={t('hud.openings.depth')}
            value={openings.deep === null ? 'through' : 'deep'}
            options={[
              { id: 'through', label: t('hud.openings.through'), testId: 'action-through' },
              { id: 'deep', label: t('hud.openings.deep'), testId: 'action-deep' },
            ]}
            onChange={(id) => set({ deep: id === 'deep' ? typed(startDepth) : null })}
            {...off}
          />
          {openings.deep === null ? null : <TextField aria-label={`${t('hud.openings.depth')} (${t('units.mmShort')})`} value={openings.deep} onChange={(deep) => set({ deep })} {...words.depth} inputMode="decimal" unit={t('units.mmShort')} size="sm" onKeyDown={onKeyDown} {...off} className="min-w-0 flex-1" inputTestId="action-depth" errorTestId="action-depth-error" />}
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <span className={fieldLabelClass}>{t('hud.openings.edge')}</span>
        <SegmentedControl
          aria-label={t('hud.openings.edge')}
          value={openings.whole ? 'whole' : 'cut'}
          options={[
            { id: 'cut', label: t('hud.openings.cut'), testId: 'action-cut' },
            { id: 'whole', label: t('hud.openings.whole'), testId: 'action-whole' },
          ]}
          onChange={(id) => set({ whole: id === 'whole' })}
          className="self-start"
          {...off}
        />
      </div>
      {openings.shape === 'voronoi' ? (
        <Button size="sm" {...off} onPress={() => set({ seed: openings.seed + 1 })} className="self-start" data-testid="action-reroll">
          <IconDice5 className="size-icon-sm" aria-hidden />
          {t('hud.openings.reroll')}
        </Button>
      ) : null}
    </>
  );
}
