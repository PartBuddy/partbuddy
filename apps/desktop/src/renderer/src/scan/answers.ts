import { standingOf } from '@partbuddy/geometry';
import { Box3 } from 'three';

import type { FormAsk, ScanAsk } from '../../../shared/scan';
import { useStudio } from '../state/store';
import { findPlaces } from '../assistant/measureLines';
import { attach, BUILT, mirrored, offerRestore } from './actions';
import { isLost, seatedIn, seatInto, settled, unseat } from './follow';
import { scanPicture } from './picture';
import { askScanWorker } from './worker';

const AXES = { x: 0, y: 1, z: 2 } as const;
/** What fits into a tool's answer. */
const FACES = 12;
const LOOPS = 12;
/** More than the panel lists: the assistant corrects them together instead of measuring again after each few. */
const PLACES = 12;

type FormOf = Extract<ScanAsk, { ask: 'freeform' }>['form'];
const formAsk = ({ axis, ...rest }: FormOf): FormAsk => ({ ...rest, axis: axis === undefined ? null : AXES[axis] });

/** Works out what the main process asks of a scan for the assistant (scanTool.ts): the triangles are only here. */
export async function answerScan(ask: ScanAsk): Promise<unknown> {
  if (ask.ask === 'settled') {
    await settled(ask.revision);
    return null;
  }
  if (ask.ask === 'places') return findPlaces(ask.wishes, ask.revision);
  const { scans } = useStudio.getState();
  if (ask.ask === 'sizes')
    return scans.flatMap((entry) => {
      const { id, geometry, triangles, putBack } = entry;
      const seated = seatedIn(entry);
      return geometry?.boundingBox ? [{ id, min: geometry.boundingBox.min.toArray(), max: geometry.boundingBox.max.toArray(), triangles, putBack, ...(seated === undefined ? {} : { seated }), ...(isLost(entry) ? { lost: true } : {}) }] : [];
    });
  if (ask.ask === 'standing') {
    const found = await Promise.all(ask.bodies.map(async (name) => ({ name, model: (await mirrored(name, ask.revision))?.model })));
    return standingOf(
      found.map(({ name, model }) => {
        const index = model?.geometry.index;
        if (!index) throw new Error(`The view did not show "${name}" in time; call again.`);
        if (model.openEdges > 0) throw new Error(`"${name}" is no closed solid, so it has no volume to weigh.`);
        return { positions: model.geometry.getAttribute('position').array, index: index.array };
      }),
    );
  }
  if (ask.ask === 'reach') {
    const most = ask.ways.map(() => -Infinity);
    for (const name of ask.bodies) {
      const points = (await mirrored(name, ask.revision))?.model.geometry.getAttribute('position');
      if (!points) throw new Error(`The view did not show "${name}" in time.`);
      ask.ways.forEach(([x, y, z], way) => {
        let far = most[way] ?? -Infinity;
        for (let i = 0; i < points.count; i += 1) far = Math.max(far, points.getX(i) * x + points.getY(i) * y + points.getZ(i) * z);
        most[way] = far;
      });
    }
    return most;
  }
  const { scan } = ask;
  if (scans.find((entry) => entry.id === scan)?.status !== 'ready') throw new Error('The scan is still being read, or could not be read; try again in a moment.');
  switch (ask.ask) {
    case 'faces': {
      if (!ask.point) return askScanWorker({ call: 'faces', scan, most: FACES });
      const face = await askScanWorker({ call: 'face', scan, point: ask.point });
      if (!face) return { faces: [], open: null, designed: false };
      const { surface, point, spread, hollow, round, putBack, designed } = face;
      return { faces: [{ surface, point, spread, hollow, round, putBack }], open: null, designed };
    }
    case 'section': {
      const { loops, ...rest } = await askScanWorker({ call: 'sketch', scan, axis: AXES[ask.axis], at: ask.at });
      return { loops: loops.slice(0, LOOPS), ...rest };
    }
    case 'picture': {
      const geometry = scans.find((entry) => entry.id === scan)?.geometry;
      if (!geometry) throw new Error('The scan is still being read; try again in a moment.');
      return scanPicture(geometry, ask.side);
    }
    case 'restore':
      return (await offerRestore(scan, ask.at)).map(({ source, join, geometry }) => {
        geometry.computeBoundingBox();
        const { min, max } = geometry.boundingBox ?? new Box3();
        return { source, share: join.share, min: min.toArray(), max: max.toArray() };
      });
    case 'deviation': {
      const body = await mirrored(ask.body, ask.revision);
      const index = body?.model.geometry.index;
      if (!body || !index) throw new Error('The view did not show the body in time; call again.');
      const deviation = await askScanWorker({ call: 'deviation', scan, positions: Float32Array.from(body.model.geometry.getAttribute('position').array), index: Uint32Array.from(index.array), most: PLACES, ...(ask.form ? { form: formAsk(ask.form) } : {}) });
      if (!deviation) return null;
      if (deviation.usual < BUILT) attach(scan, body);
      const { middle, usual, within, apart, worst } = deviation;
      return { middle, usual, within, apart, worst };
    }
    case 'freeform': {
      const found = await askScanWorker({ call: 'freeform', scan, ...formAsk(ask.form) });
      if (!found) return null;
      const { rings, length, from, to, ends, bridged, usual, worst, designed } = found;
      return { rings, length, from, to, ends, bridged, usual, worst: worst[0] ? { at: worst[0].at, off: worst[0].off } : null, designed };
    }
    case 'seat': {
      const seat = ask.into ? await seatInto(scan, ask.into) : await unseat(scan).then(() => ({ moved: 0, turned: 0, least: 0 }));
      const laid = useStudio.getState().scans.find((entry) => entry.id === scan);
      const box = laid?.geometry?.boundingBox;
      if (!seat || !box) return null;
      return { ...seat, min: box.min.toArray(), max: box.max.toArray() };
    }
    case 'hull': {
      const { near, filled, stl, step } = await askScanWorker({ call: 'hull', scan, clearance: ask.clearance, opening: ask.opening });
      return { stl, step, filled: areaOf(filled) / (areaOf(near) + areaOf(filled)) };
    }
    case 'room': {
      const body = await mirrored(ask.body, ask.revision);
      const index = body?.model.geometry.index;
      if (!body || !index) throw new Error('The view did not show the body in time.');
      const room = await askScanWorker({ call: 'room', scan, positions: Float32Array.from(body.model.geometry.getAttribute('position').array), index: Uint32Array.from(index.array), clearance: ask.clearance });
      if (room) attach(scan, body);
      return room && { least: room.least, low: room.low, tight: room.tight.length / 9 };
    }
  }
}

/** The area of triangles given by their corners. */
function areaOf(corners: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < corners.length; i += 9) {
    const at = (k: number) => corners[i + k] ?? 0;
    const [ux, uy, uz, vx, vy, vz] = [at(3) - at(0), at(4) - at(1), at(5) - at(2), at(6) - at(0), at(7) - at(1), at(8) - at(2)];
    sum += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
  }
  return sum;
}
