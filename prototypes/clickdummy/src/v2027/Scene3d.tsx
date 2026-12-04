import { parseTagged3mf, type FaceTable } from '@partbuddy/geometry';
import templateTables from '@partbuddy/geometry/fixtures/templates.faces.json?url';
import wallHolder from '@partbuddy/geometry/fixtures/templates-wallHolder-Wallholder.3mf?url';
import { useEffect, useMemo, useState } from 'react';
import { Box3, BufferGeometry, Float32BufferAttribute, Object3D, Vector3 } from 'three';

import { buildViewerModel } from '../viewer/model';
import { readColors } from '../viewport2027/colors';
import type { Body, Scene } from '../viewport2027/models';
import type { Mode } from '../viewport2027/params';
import { Viewport } from '../viewport2027/Viewport';

// CAD convention: Z is up (as in the app and the viewport prototype).
Object3D.DEFAULT_UP.set(0, 0, 1);

/** The "Akkuschrauber-Halter" is the wall holder template, one B-rep body with its face table. */
async function loadHolder(): Promise<Body> {
  const [bytes, tables] = await Promise.all([
    fetch(wallHolder).then((r) => r.arrayBuffer()),
    fetch(templateTables).then((r) => r.json() as Promise<Record<string, FaceTable | undefined>>),
  ]);
  const faces = tables['wallHolder/Wall holder'];
  if (!faces) throw new Error('face table wallHolder missing');
  const model = buildViewerModel(parseTagged3mf(new Uint8Array(bytes)), faces);
  // Turn the hook towards the camera (half a turn about Z); the edge lines turn with it.
  model.geometry.rotateZ(Math.PI);
  const e = model.edgeSegments;
  for (let i = 0; i < e.length; i += 3) {
    e[i] = -(e[i] ?? 0);
    e[i + 1] = -(e[i + 1] ?? 0);
  }
  model.geometry.computeBoundingBox();
  const box = model.geometry.boundingBox ?? new Box3();
  const centre = box.getCenter(new Vector3());
  return {
    name: 'holder',
    geometry: model.geometry,
    edges: model.edgeSegments,
    offset: new Vector3(-centre.x, -centre.y, -box.min.z),
    imported: false,
    model,
  };
}

let holder: Promise<Body> | null = null;

/**
 * The viewport prototype selects a face of a single body and the second body of several. For the
 * body selection an empty first body puts the holder in second place, so it is selected whole.
 */
function sceneFor(body: Body, selectBody: boolean): Scene {
  const box = (body.geometry.boundingBox ?? new Box3()).clone().translate(body.offset);
  // shortcut: the prototype's camera fit is tight for a panel-framed view; a larger box moves the camera back.
  box.expandByVector(box.getSize(new Vector3()).multiplyScalar(0.25));
  if (!selectBody) return { bodies: [body], box };
  const empty = new BufferGeometry();
  empty.setAttribute('position', new Float32BufferAttribute([], 3));
  empty.setAttribute('normal', new Float32BufferAttribute([], 3));
  const placeholder: Body = { name: 'none', geometry: empty, edges: new Float32Array(0), offset: new Vector3(), imported: true, model: null };
  return { bodies: [placeholder, body], box };
}

export function Scene3d({ mode, select, look }: { mode: Mode; select: 'none' | 'face' | 'body'; look: string }) {
  const [body, setBody] = useState<Body | null>(null);
  const [error, setError] = useState('');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the token colours change with `look` only
  const colors = useMemo(() => readColors(), [look]);
  useEffect(() => {
    holder ??= loadHolder();
    holder.then(setBody).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);
  const isBody = select === 'body';
  const scene = useMemo(() => (body ? sceneFor(body, isBody) : null), [body, isBody]);
  // Stable params: a new object would re-render the canvas and restart the shadow sum.
  const params = useMemo(() => ({ model: 'klein' as const, look: 'neu' as const, theme: 'hell' as const, mode, select: select !== 'none' }), [mode, select]);
  if (error) return <p className="absolute inset-0 m-auto h-fit text-center text-danger">{error}</p>;
  if (!scene) return null;
  return (
    // `look` (theme + contrast) remounts the canvas: the viewport reads its token colours once.
    <Viewport
      key={look}
      params={params}
      scene={scene}
      colors={colors}
    />
  );
}
