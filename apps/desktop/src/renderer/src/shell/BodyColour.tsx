import { IconColorPicker, IconRestore, IconX } from '@tabler/icons-react';
import type { TFunction } from 'i18next';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton, ColorArea, ColorField, ColorSlider, ColorSwatch, ColorSwatchPicker, ColorSwatchPickerItem, ColorThumb, Dialog, DialogTrigger, Heading, Input, Popover, SliderTrack, parseColor, type Color } from 'react-aria-components';

import { partOf } from '../../../shared/partNotes';
import { platform } from '../platform';
import { trialAfter, useStudio } from '../state/store';
import { Button, IconButton, pressable } from '../ui/Button';
import { failureNotice } from '../ui/failure';
import { fieldLabelClass, inputClass } from '../ui/Field';
import { menuPopoverClass } from '../ui/Menu';
import { POPOVER_OFFSET } from '../ui/Overlay';
import { Tip } from '../ui/Tooltip';

/* eslint-disable no-restricted-syntax -- filament colours are data of the part, the same in light and dark */
/** Common filament colours, from white to black and round the colour circle. */
const PALETTE = [
  { id: 'white', fill: '#f4f3ef' },
  { id: 'silver', fill: '#b9bcc0' },
  { id: 'grey', fill: '#6e7278' },
  { id: 'black', fill: '#2b2e33' },
  { id: 'beige', fill: '#d4b483' },
  { id: 'brown', fill: '#7b4a2d' },
  { id: 'yellow', fill: '#f2c230' },
  { id: 'orange', fill: '#d9541e' },
  { id: 'red', fill: '#c9252d' },
  { id: 'pink', fill: '#e78fb0' },
  { id: 'purple', fill: '#7a4fa3' },
  { id: 'blue', fill: '#1f5fd1' },
  { id: 'lightBlue', fill: '#4aa3d8' },
  { id: 'teal', fill: '#1d7f7a' },
  { id: 'green', fill: '#3c9a4c' },
  { id: 'lime', fill: '#9bbf3b' },
] as const;
/** No swatch has it: what the picker stands on while the bodies have no colour, or different ones. */
const NONE = parseColor('#00000000');
/** Where an own colour starts for bodies without one. */
const START = '#d9541e';
/* eslint-enable no-restricted-syntax */

/** The palette's names by fill; any other colour goes by its hex value. */
export const colourNames = (t: TFunction) => new Map<string, string>(PALETTE.map((entry) => [entry.fill, t(`structure.colour.name.${entry.id}`)]));

const hexOf = (colour: Color) => colour.toString('hex').toLowerCase();

/** One row of swatches; the arrow keys move in it, Enter and Space take a colour. */
function Swatches({ label, fills, chosen, onPick, testId }: { label: string; fills: readonly { fill: string; name: string }[]; chosen: string | undefined; onPick: (fill: string) => void; testId: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className={fieldLabelClass} aria-hidden>
        {label}
      </span>
      <ColorSwatchPicker aria-label={label} value={chosen ? parseColor(chosen) : NONE} onChange={(colour) => onPick(hexOf(colour))} className="-mx-1 flex flex-wrap gap-1" data-testid={testId}>
        {fills.map(({ fill, name }) => (
          <ColorSwatchPickerItem
            key={fill}
            color={fill}
            className="size-control-sm cursor-default rounded-full p-hairline outline-none selected:inset-ring-2 selected:inset-ring-accent focus-visible:focus-ring"
            data-fill={fill}
          >
            <ColorSwatch colorName={name} className="size-full rounded-full border-2 border-surface-raised inset-ring inset-ring-border-strong" />
          </ColorSwatchPickerItem>
        ))}
      </ColorSwatchPicker>
    </div>
  );
}

/** Any colour: a field of its shades, the hue below and its hex value. Shown on the part while it is dragged, kept on release. */
function OwnColour({ from, onTry, onKeep, onSettle }: { from: string | undefined; onTry: (fill: string) => void; onKeep: (fill: string) => void; /** A shade or hue let go of; the arrow keys do so at every press. */ onSettle: (fill: string) => void }) {
  const { t } = useTranslation();
  // In HSB, so the hue stays when the shade is black or grey.
  const [draft, setDraft] = useState(() => parseColor(from ?? START).toFormat('hsb'));
  // A palette colour, Reset or Undo moves the fields along; what is dragged here comes back as it is and keeps its hue.
  const [seen, setSeen] = useState(from);
  if (from !== seen) {
    setSeen(from);
    if ((from ?? START) !== hexOf(draft)) setDraft(parseColor(from ?? START).toFormat('hsb'));
  }
  const move = (colour: Color) => {
    setDraft(colour);
    onTry(hexOf(colour));
  };
  const settle = (colour: Color) => onSettle(hexOf(colour));
  const thumb = 'size-icon rounded-full border-2 border-on-accent shadow-1 outline-none focus-visible:focus-ring';
  return (
    <div className="flex flex-col gap-2" data-testid="colour-own">
      <ColorArea aria-label={t('structure.colour.shade')} colorSpace="hsb" xChannel="saturation" yChannel="brightness" value={draft} onChange={move} onChangeEnd={settle} className="h-step-preview w-full rounded-md">
        <ColorThumb className={thumb} />
      </ColorArea>
      <ColorSlider aria-label={t('structure.colour.hue')} colorSpace="hsb" channel="hue" value={draft} onChange={move} onChangeEnd={settle}>
        <SliderTrack className="h-icon w-full rounded-full">
          <ColorThumb className={`${thumb} top-1/2`} />
        </SliderTrack>
      </ColorSlider>
      <ColorField
        aria-label={t('structure.colour.hex')}
        value={draft}
        onChange={(colour) => {
          if (!colour) return;
          setDraft(colour.toFormat('hsb'));
          onKeep(hexOf(colour));
        }}
      >
        <Input className={inputClass('sm')} data-testid="colour-hex" />
      </ColorField>
    </div>
  );
}

/** The colour bodies show in: the one being tried, else their own in the design. */
export function useShownColours(): (body: { name: string; colour?: string | undefined }) => string | undefined {
  const trial = useStudio((s) => s.colourTrial);
  return (body) => (trial?.bodies.includes(body.name) ? (trial.colour ?? undefined) : body.colour);
}

/**
 * The colour dot at the end of a body's row: what the body shows in, and with a click where to change it. A change goes to
 * all of `bodies` in one undo step and shows at once, before SolidCraft has it.
 */
export function BodyColour({ body, colour, bodies, used, chosen, isOpen, onOpenChange }: { body: string; colour: string | undefined; /** Coloured together: the picked bodies if this one is among them. */ bodies: string[]; /** The colours of the project's bodies. */ used: string[]; /** The colour all of `bodies` have: a marked swatch cannot be picked for the others. */ chosen: string | undefined; isOpen: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  const [own, setOwn] = useState(false);
  const label = t('structure.colour.of', { name: body });
  // On every copy of the parts, as SolidCraft colours them.
  const attempt = (next: string | null, until?: number) => {
    useStudio.setState(({ model }) => {
      const parts = new Set(bodies.map(partOf));
      return { colourTrial: { bodies: model.status === 'ready' ? model.structure.bodies.map((entry) => entry.name).filter((name) => parts.has(partOf(name))) : bodies, colour: next, ...(until === undefined ? {} : { until }) } };
    });
  };
  // What was sent last, until the design shows it: the mirror still has the colour before.
  const sent = useRef<{ bodies: string; colour: string | null; until: number } | null>(null);
  const waiting = useRef<{ timer: ReturnType<typeof setTimeout>; send: () => void } | null>(null);
  const keep = (next: string | null) => {
    clearTimeout(waiting.current?.timer);
    waiting.current = null;
    const { model, setNotice } = useStudio.getState();
    const now = model.status === 'ready' ? model.structure.bodies.filter((entry) => bodies.includes(entry.name)) : [];
    const pending = sent.current && model.status === 'ready' && sent.current.until > model.revision && sent.current.bodies === bodies.join('|') ? sent.current : null;
    // Nothing to change: no step that Undo would take back without a trace.
    if (pending ? pending.colour === next : now.every((entry) => (entry.colour ?? null) === next)) {
      if (pending) {
        attempt(next, pending.until);
        return;
      }
      useStudio.setState({ colourTrial: null });
      return;
    }
    attempt(next, Infinity);
    const latest = { bodies: bodies.join('|'), colour: next, until: Infinity };
    sent.current = latest;
    void platform()
      .design.colour({ bodies, colour: next })
      .then((revision) => {
        latest.until = revision;
        // Another choice since then waits for its own revision.
        if (sent.current !== latest) return;
        useStudio.setState(({ colourTrial, model: shown }) => (colourTrial?.until === Infinity ? { colourTrial: trialAfter({ ...colourTrial, until: revision }, shown, shown) } : {}));
      })
      .catch((error: unknown) => {
        sent.current = null;
        useStudio.setState({ colourTrial: null });
        setNotice(failureNotice(error, t));
      });
  };
  // One undo step for a run of arrow keys, not one for every press.
  const settle = (next: string) => {
    clearTimeout(waiting.current?.timer);
    const send = () => keep(next);
    waiting.current = { timer: setTimeout(send, 400), send };
  };
  const flush = () => waiting.current?.send();
  useEffect(
    () => () => {
      // The row goes with the panel: what was let go of is still kept.
      waiting.current?.send();
    },
    [],
  );
  const close = () => {
    flush();
    setOwn(false);
    onOpenChange(false);
  };
  const names = colourNames(t);
  return (
    <DialogTrigger
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (open) onOpenChange(true);
        else close();
      }}
    >
      <Tip label={label}>
        <AriaButton aria-label={label} excludeFromTabOrder className={`inline-flex size-control-sm shrink-0 items-center justify-center rounded-md hover:bg-surface-hover pressed:bg-surface-pressed expanded:bg-surface expanded:inset-ring-2 expanded:inset-ring-accent ${pressable}`} data-testid="structure-body-colour" data-colour={colour ?? ''}>
          <span className="size-icon-sm rounded-full border border-border-strong" style={{ background: colour ?? 'var(--cs-viewer-body)' }} />
        </AriaButton>
      </Tip>
      <Popover placement="right top" offset={POPOVER_OFFSET} className={menuPopoverClass}>
        <Dialog className="flex w-menu flex-col gap-3 overflow-y-auto p-2 outline-none" data-testid="body-colour">
          <div className="flex items-center justify-between gap-2">
            <Heading slot="title" className="truncate text-md font-semibold text-text">
              {bodies.length > 1 ? t('structure.colour.several', { count: bodies.length }) : body}
            </Heading>
            <IconButton size="sm" label={t('dialog.close')} onPress={() => close()} className="-mr-1" data-testid="body-colour-close">
              <IconX className="size-icon-sm" aria-hidden />
            </IconButton>
          </div>
          {used.length > 0 ? <Swatches label={t('structure.colour.inProject')} fills={used.map((fill) => ({ fill, name: names.get(fill) ?? fill }))} chosen={chosen} onPick={keep} testId="colour-used" /> : null}
          <Swatches label={t('structure.colour.title')} fills={PALETTE.map(({ id, fill }) => ({ fill, name: t(`structure.colour.name.${id}`) }))} chosen={chosen} onPick={keep} testId="colour-palette" />
          {own ? <OwnColour from={colour} onTry={attempt} onKeep={keep} onSettle={settle} /> : null}
          <div className="flex justify-between border-t border-border pt-2">
            <Button size="sm" variant="quiet" className="-ml-2" aria-expanded={own} onPress={() => setOwn(!own)} data-testid="colour-own-toggle">
              <IconColorPicker className="size-icon-sm" aria-hidden />
              {t('structure.colour.own')}
            </Button>
            <Button size="sm" variant="quiet" className="-mr-2" onPress={() => keep(null)} data-testid="colour-reset">
              <IconRestore className="size-icon-sm" aria-hidden />
              {t('structure.colour.reset')}
            </Button>
          </div>
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}
