import { placeHolds, placeOn, type PlaceMiss } from '@partbuddy/geometry';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { BufferGeometry } from 'three';
import { create } from 'zustand';

import type { MeasurePlaceOn, PlaceWishOf } from '../../../shared/measurePlace';
import { settled } from '../scan/follow';
import { useStudio } from '../state/store';
import { wrongSize, type MeasureQuestion, type Round } from './round';
import { useAssistant } from './store';

/** What is typed into the measuring sheets, shared by the card in the chat and the dimension lines on the model. */
interface MeasureSheet {
  /** By round, then question and measure; a round is the same object as long as its card is shown. */
  sizes: ReadonlyMap<Round, string[][]>;
  setSize: (round: Round, question: number, measure: number, text: string) => void;
  /** The measure whose field has the focus, here or there: its line stands out. */
  active: string | null;
  setActive: (key: string | null) => void;
  /** The measure the card asks the view to turn to. */
  shown: { key: string; serial: number } | null;
  show: (key: string) => void;
}

export const useMeasureSheet = create<MeasureSheet>()((set) => ({
  sizes: new Map(),
  setSize: (round, question, measure, text) => {
    set(({ sizes }) => {
      const now = round.questions.map((_, i) => [...(sizes.get(round)?.[i] ?? [])]);
      const sheet = now[question];
      if (sheet) for (let n = 0; n <= measure; n += 1) sheet[n] = n === measure ? text : (sheet[n] ?? '');
      return { sizes: new Map(sizes).set(round, now) };
    });
  },
  active: null,
  setActive: (active) => {
    set({ active });
  },
  shown: null,
  show: (key) => {
    set(({ shown }) => ({ active: key, shown: { key, serial: (shown?.serial ?? 0) + 1 } }));
  },
}));

/** A measure by its place in the round, as `active` names it. */
export const measureKey = (question: number, measure: number) => `${String(question)}.${String(measure)}`;

const WHY: Record<PlaceMiss['miss'], (off: string) => string> = {
  from: (off) => `"from" is ${off} off its surface`,
  to: (off) => `"to" is ${off} off its surface`,
  short: () => 'there is nothing to measure between the two places',
  laid: () => 'it was moved or turned since it came in, and this names another size as it lies now than as it lay before; give from and to as it lies now',
  unsure: () => 'two walls are about as near to one of the places, so it is not clear which is meant',
};

/** Where the sizes of a sheet are on the bodies and scans in the view (the main process asks, questions.ts). */
export async function findPlaces(wishes: PlaceWishOf[], revision: number): Promise<(MeasurePlaceOn | { miss: string })[]> {
  // A body just made or renamed, and a scan that goes along with a moved one, as they are now.
  await settled(revision);
  return wishes.map((wish) => {
      const { scans, model } = useStudio.getState();
      const bodies = model.status === 'ready' ? model.bodies.map((body) => body.name) : [];
      const named = scans.filter((scan) => scan.id === wish.of || scan.name === wish.of);
      const isBody = bodies.includes(wish.of);
      if (named.length + Number(isBody) !== 1) {
        const all = [...scans.map((scan) => scan.name), ...bodies].map((name) => JSON.stringify(name)).join(', ').slice(0, 600);
        return { miss: named.length + Number(isBody) > 1 ? `more than one thing is called ${JSON.stringify(wish.of)}` : `nothing in the view is called ${JSON.stringify(wish.of)}; there is ${all || 'nothing'}` };
      }
      const [scan] = named;
      const geometry = scan ? scan.geometry : model.status === 'ready' ? model.bodies.find((body) => body.name === wish.of)?.model.geometry : undefined;
      if (!geometry) return { miss: 'the view does not show it yet' };
      const found = placeOn(geometry, wish, scan?.pose);
      if ('miss' in found) return { miss: WHY[found.miss](found.off === null ? 'too far' : `${found.off.toFixed(1)} mm`) };
      return { on: scan?.id ?? wish.of, ...(scan ? { scan: true as const } : {}), ...found, ...('axis' in wish ? { axis: wish.axis } : {}) };
  });
}

/** One size of the open sheet as its dimension line on the model. */
export interface MeasureLine {
  key: string;
  round: Round;
  question: number;
  measure: number;
  /** Counted over the sheet's lines; the card shows the same number. */
  number: number;
  asked: MeasureQuestion['measures'][number];
  place: MeasurePlaceOn;
  geometry: BufferGeometry;
  /** The size there on the scan or body itself, in mm. */
  own: number;
}

const held = new WeakMap<BufferGeometry, WeakMap<MeasurePlaceOn, boolean>>();
/** A place is looked up once for each state of a body or scan; the card and the view both ask. */
function holds(geometry: BufferGeometry, place: MeasurePlaceOn): boolean {
  const places = held.get(geometry) ?? new WeakMap<MeasurePlaceOn, boolean>();
  held.set(geometry, places);
  const known = places.get(place) ?? placeHolds(geometry, place, place.axis);
  places.set(place, known);
  return known;
}

const NONE: MeasureLine[] = [];

/** The dimension lines of the sheet the user has not answered yet: only those whose place is in the view as it was found. */
export function useMeasureLines(): MeasureLine[] {
  const round = useAssistant((s) => {
    const open = s.items.findLast((item) => item.kind === 'question');
    return open?.kind === 'question' && !open.answered && open.question.kind === 'ask' ? open.question : null;
  });
  const model = useStudio((s) => s.model);
  const viewHidden = useStudio((s) => s.viewHidden);
  const scans = useStudio((s) => s.scans);
  const scanHidden = useStudio((s) => s.scanHidden);
  // The exploded view, the plate, the playback and turned joints show the bodies elsewhere (Viewer.tsx).
  const moved = useStudio((s) => s.explode !== null || s.viewMode === 'plate' || s.playback !== null || s.jointPreview !== null);
  return useMemo(() => {
    if (!round || moved) return NONE;
    const bodies = model.status === 'ready' ? model.bodies : [];
    const lines: MeasureLine[] = [];
    round.questions.forEach((entry, question) => {
      if (!('measures' in entry)) return;
      entry.measures.forEach((asked, measure) => {
        const { place } = asked;
        if (!place) return;
        const scan = place.scan ? scans.find(({ id }) => id === place.on && !scanHidden.includes(id)) : undefined;
        // Laid beside or on another one to be merged, the view shows it elsewhere.
        const geometry = place.scan ? (scan?.placed || scan?.aside ? null : scan?.geometry) : viewHidden.includes(place.on) ? null : bodies.find(({ name }) => name === place.on)?.model.geometry;
        if (!geometry || !holds(geometry, place)) return;
        const own = Math.abs(place.to.reduce((sum, value, k) => sum + (value - (place.from[k] ?? 0)) * (place.along[k] ?? 0), 0));
        lines.push({ key: measureKey(question, measure), round, question, measure, number: lines.length + 1, asked, place, geometry, own });
      });
    });
    return lines;
  }, [round, moved, model, viewHidden, scans, scanHidden]);
}

/** The size there on the scan or body itself, told once one's own is in: before, it would only be copied. */
export function useOwnSize(): (line: MeasureLine | undefined, text: string) => string | null {
  const { t, i18n } = useTranslation();
  return (line, text) => {
    if (!line || line.asked.unit !== 'mm' || !text.trim() || wrongSize(text)) return null;
    return t(line.place.scan ? 'assistant.question.onScan' : 'assistant.question.onModel', { value: new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(line.own) });
  };
}
