import { IconColorPicker, IconRestore, IconX } from '@tabler/icons-react';
import type { TFunction } from 'i18next';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton, ColorArea, ColorField, ColorSlider, ColorSwatch, ColorSwatchPicker, ColorSwatchPickerItem, ColorThumb, Dialog, DialogTrigger, Heading, Input, ListBox, ListBoxItem, Popover, SliderTrack, parseColor, type Color } from 'react-aria-components';

import { FILAMENT_KINDS, namedKind, type FilamentKind } from '../../../shared/filamentLook';
import { filamentOf, partOf } from '../../../shared/partNotes';
import { platform } from '../platform';
import { trialAfter, useStudio } from '../state/store';
import { Button, IconButton, pressable } from '../ui/Button';
import { failureNotice } from '../ui/failure';
import { fieldLabelClass, inputClass } from '../ui/Field';
import { menuPopoverClass } from '../ui/Menu';
import { POPOVER_OFFSET } from '../ui/Overlay';
import { Tip } from '../ui/Tooltip';
import asa from './filaments/asa.webp';
import basic from './filaments/basic.webp';
import cf from './filaments/cf.webp';
import matt from './filaments/matt.webp';
import petg from './filaments/petg.webp';
import silk from './filaments/silk.webp';
import { NEW_PART } from './PartDetails';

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

/** Each surface as "As printed" draws it. */
const PICTURES: Record<FilamentKind, string> = { basic, matt, silk, petg, asa, cf };

/** What a body of the project is printed in: a colour, a filament or both. */
interface Used {
  colour: string | undefined;
  filament: string;
}
const keyOf = ({ colour, filament }: Used) => `${colour ?? ''}|${filament}`;

const optionClass = 'cursor-default border border-border outline-none hover:bg-surface-hover selected:border-accent selected:bg-accent-subtle selected:inset-ring selected:inset-ring-accent focus-visible:focus-ring';

/** The six surfaces as tiles; a tile of the kind the bodies already have keeps their own wording ("PETG black"). */
function Filaments({ kind, onPick }: { kind: FilamentKind | null; onPick: (filament: string) => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-1">
      <span className={fieldLabelClass} aria-hidden>
        {t('structure.filament.title')}
      </span>
      <ListBox
        aria-label={t('structure.filament.title')}
        layout="grid"
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={kind ? [kind] : []}
        onSelectionChange={(keys) => {
          const next = FILAMENT_KINDS.find((entry) => keys !== 'all' && keys.has(entry));
          if (next && next !== kind) onPick(t(`structure.filament.name.${next}`));
        }}
        className="grid grid-cols-3 gap-1 outline-none"
        data-testid="filament-kinds"
      >
        {FILAMENT_KINDS.map((id) => (
          <ListBoxItem key={id} id={id} textValue={t(`structure.filament.name.${id}`)} className={`flex flex-col overflow-hidden rounded-md ${optionClass}`} data-kind={id}>
            <img src={PICTURES[id]} alt="" className="w-full" />
            <span className="truncate px-hairline py-1 text-center text-sm">{t(`structure.filament.name.${id}`)}</span>
          </ListBoxItem>
        ))}
      </ListBox>
    </div>
  );
}

const hexOf = (colour: Color) => colour.toString('hex').toLowerCase();

/** One row of swatches; the arrow keys move in it, Enter and Space take a colour. */
function Swatches({ label, fills, chosen, onPick, testId }: { label: string; fills: readonly { fill: string; name: string }[]; chosen: string | undefined; onPick: (fill: string) => void; testId: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className={fieldLabelClass} aria-hidden>
        {label}
      </span>
      <ColorSwatchPicker aria-label={label} value={chosen ? parseColor(chosen) : NONE} onChange={(colour) => onPick(hexOf(colour))} className="-mx-1 flex flex-wrap justify-between gap-1" data-testid={testId}>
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

/** What the project's bodies are printed in, to take both at once: the next part in the same spool. */
function InProject({ used, chosen, nameOf, onPick }: { used: Used[]; chosen: string | null; nameOf: (colour: string) => string; onPick: (use: Used) => void }) {
  const { t } = useTranslation();
  const uses = [...new Map(used.map((use) => [keyOf(use), use])).values()];
  return (
    <div className="flex flex-col gap-1">
      <span className={fieldLabelClass} aria-hidden>
        {t('structure.colour.inProject')}
      </span>
      <ListBox
        aria-label={t('structure.colour.inProject')}
        layout="grid"
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={chosen === null ? [] : [chosen]}
        onSelectionChange={(keys) => {
          const use = uses.find((entry) => keys !== 'all' && keys.has(keyOf(entry)));
          if (use) onPick(use);
        }}
        className="flex flex-wrap gap-1 outline-none"
        data-testid="colour-used"
      >
        {uses.map((use) => {
          const colour = use.colour ? nameOf(use.colour) : null;
          return (
            <ListBoxItem key={keyOf(use)} id={keyOf(use)} textValue={[use.filament, colour].filter(Boolean).join(', ')} aria-label={[use.filament, colour].filter(Boolean).join(', ')} className={`flex h-control-sm max-w-full items-center gap-1 rounded-full px-1 text-sm ${optionClass}`}>
              <span className="size-icon-sm shrink-0 rounded-full border border-border-strong" style={{ background: use.colour ?? 'var(--cs-viewer-body)' }} />
              {use.filament ? <span className="truncate pr-1">{use.filament}</span> : null}
            </ListBoxItem>
          );
        })}
      </ListBox>
    </div>
  );
}

/** By part, the filament sent last and not answered yet: the parts list may still bring the one before. */
const asked = new Map<string, { filament: string }>();
/** The filament a body has once all that was sent is kept. */
const filled = (parts: Parameters<typeof filamentOf>[0], name: string) => asked.get(partOf(name))?.filament ?? filamentOf(parts, name);

/** The colour bodies show in: the one being tried, else their own in the design. */
export function useShownColours(): (body: { name: string; colour?: string | undefined }) => string | undefined {
  const trial = useStudio((s) => s.colourTrial);
  return (body) => (trial?.bodies.includes(body.name) ? (trial.colour ?? undefined) : body.colour);
}

/**
 * The colour dot at the end of a body's row: what the body shows in, and with a click where to change it. A change goes to
 * all of `bodies` in one undo step, colour and filament together, and shows at once, before SolidCraft has it.
 */
export function BodyColour({ body, colour, bodies, used, now, printed, isOpen, onOpenChange }: { body: string; colour: string | undefined; /** Coloured together: the picked bodies if this one is among them. */ bodies: string[]; /** What the project's bodies are printed in. */ used: Used[]; /** What each of `bodies` is printed in now. */ now: Used[]; /** The printed bodies, for the parts list. */ printed: string[]; isOpen: boolean; onOpenChange: (open: boolean) => void }) {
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
  // `next`: the colour, null for none, undefined to leave it; `filament`: for `names`, '' for none.
  const keep = (next: string | null | undefined, filament?: string, names = bodies) => {
    clearTimeout(waiting.current?.timer);
    waiting.current = null;
    const { model, parts, setNotice } = useStudio.getState();
    const refill = filament === undefined ? [] : names.filter((name) => filled(parts, name) !== filament);
    let colour = next;
    if (next !== undefined) {
      const mirrored = model.status === 'ready' ? model.structure.bodies.filter((entry) => bodies.includes(entry.name)) : [];
      const pending = sent.current && model.status === 'ready' && sent.current.until > model.revision && sent.current.bodies === bodies.join('|') ? sent.current : null;
      if (pending ? pending.colour === next : mirrored.every((entry) => (entry.colour ?? null) === next)) {
        if (pending) attempt(next, pending.until);
        else useStudio.setState({ colourTrial: null });
        colour = undefined;
      }
    }
    // Nothing to change: no step that Undo would take back without a trace.
    if (colour === undefined && refill.length === 0) return;
    const asking = filament === undefined ? null : { filament };
    const refilled = new Set(refill.map(partOf));
    if (asking) {
      for (const part of refilled) asked.set(part, asking);
      // On every copy of the parts, as the list keeps them.
      const entries = new Set([...Object.keys(parts).filter((name) => refilled.has(partOf(name))), ...refilled, ...refill]);
      useStudio.setState({ parts: { ...parts, ...Object.fromEntries([...entries].map((name) => [name, { ...(parts[name] ?? NEW_PART), ...asking }])) } });
    }
    const answered = () => {
      for (const part of refilled) if (asked.get(part) === asking) asked.delete(part);
    };
    const latest = colour === undefined ? null : { bodies: bodies.join('|'), colour, until: Infinity };
    if (latest) {
      attempt(latest.colour, Infinity);
      sent.current = latest;
    }
    void platform()
      .design.colour({ bodies: colour === undefined ? refill : bodies, ...(colour === undefined ? {} : { colour }), ...(filament !== undefined && refill.length > 0 ? { filament: { text: filament, printed } } : {}) })
      .then((revision) => {
        answered();
        if (!latest) return;
        latest.until = revision;
        // Another choice since then waits for its own revision.
        if (sent.current !== latest) return;
        useStudio.setState(({ colourTrial, model: shown }) => (colourTrial?.until === Infinity ? { colourTrial: trialAfter({ ...colourTrial, until: revision }, shown, shown) } : {}));
      })
      .catch((error: unknown) => {
        answered();
        // A newer colour on its way stays.
        if (latest && sent.current === latest) {
          sent.current = null;
          useStudio.setState({ colourTrial: null });
        }
        setNotice(failureNotice(error, t));
        // What was not kept does not stay on screen: the list as it is on disk.
        if (refill.length > 0)
          void platform()
            .project.parts()
            .then((state) => {
              useStudio.setState({ parts: state.parts });
            })
            .catch(() => undefined);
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
  // Bodies that are of the kind already keep their own wording ("PETG black").
  const pickKind = (filament: string) => {
    flush();
    const { parts } = useStudio.getState();
    keep(undefined, filament, bodies.filter((name) => namedKind(filled(parts, name)) !== namedKind(filament)));
  };
  const close = () => {
    flush();
    setOwn(false);
    onOpenChange(false);
  };
  const names = colourNames(t);
  // Marked as chosen only what all the bodies have: a marked option cannot be picked for the others.
  const shared = <T,>(values: T[]): T | undefined => (new Set(values).size === 1 ? values[0] : undefined);
  const chosen = shared(now.map((entry) => entry.colour));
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
          <Filaments kind={shared(now.map((entry) => namedKind(entry.filament))) ?? null} onPick={pickKind} />
          {used.length > 0 ? (
            <InProject
              used={used}
              chosen={shared(now.map(keyOf)) ?? null}
              nameOf={(fill) => names.get(fill) ?? fill}
              onPick={(use) => keep(use.colour ?? null, use.filament)}
            />
          ) : null}
          <Swatches label={t('structure.colour.title')} fills={PALETTE.map(({ id, fill }) => ({ fill, name: t(`structure.colour.name.${id}`) }))} chosen={chosen} onPick={keep} testId="colour-palette" />
          {own ? <OwnColour from={colour} onTry={attempt} onKeep={keep} onSettle={settle} /> : null}
          <div className="flex justify-between border-t border-border pt-2">
            <Button size="sm" variant="quiet" className="-ml-2" aria-expanded={own} onPress={() => setOwn(!own)} data-testid="colour-own-toggle">
              <IconColorPicker className="size-icon-sm" aria-hidden />
              {t('structure.colour.own')}
            </Button>
            <Button
              size="sm"
              variant="quiet"
              className="-mr-2"
              onPress={() => keep(null, '')}
              data-testid="colour-reset"
            >
              <IconRestore className="size-icon-sm" aria-hidden />
              {t('structure.colour.reset')}
            </Button>
          </div>
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}
