import { PivotControls } from '@react-three/drei';
import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Matrix4, Quaternion, Vector3 } from 'three';

import type { DesignAction } from '../../../shared/contract';
import { platform } from '../platform';
import { useStudio, type BodyModel } from '../state/store';
import { pullOf } from './movePull';

type Vec3 = [number, number, number];

/**
 * The move handle (plan step 3b): on a body picked as a whole in the structure tree, in the assembled view, PivotControls
 * (drei) at its middle. While pulled, the body follows through the animator (moveDrag); let go, the pull snaps and is
 * built in SolidCraft as one move. A body a joint moves keeps its place: its slider moves it (G1).
 */
export function MoveHandle({ bodies }: { bodies: BodyModel[] }) {
  const { t } = useTranslation();
  const picked = useStudio((s) => (s.treeSelection?.kind === 'body' ? s.treeSelection.name : null));
  const viewMode = useStudio((s) => s.viewMode);
  const exploded = useStudio((s) => s.explode !== null || s.playback !== null);
  const joints = useStudio((s) => (s.model.status === 'ready' ? s.model.structure.joints : undefined));
  const revision = useStudio((s) => (s.model.status === 'ready' ? s.model.revision : -1));
  const setDrag = useStudio((s) => s.setMoveDrag);
  const setNotice = useStudio((s) => s.setNotice);
  const body = bodies.find((entry) => entry.name === picked);
  const jointed = (joints ?? []).some((joint) => (joint.bodies ?? []).includes(picked ?? ''));
  const fine = useRef(false);
  useEffect(() => {
    const on = (event: KeyboardEvent) => {
      fine.current = event.altKey;
    };
    window.addEventListener('keydown', on);
    window.addEventListener('keyup', on);
    return () => {
      window.removeEventListener('keydown', on);
      window.removeEventListener('keyup', on);
    };
  }, []);
  // The middle of the body's box, where the handle sits and turns about.
  const middle = useMemo<Vec3 | null>(() => {
    const vertices = body?.model.vertices;
    if (!vertices || vertices.length < 3) return null;
    const [low, high] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
    for (let k = 0; k + 2 < vertices.length; k += 3)
      for (let i = 0; i < 3; i += 1) {
        low[i] = Math.min(low[i] ?? 0, vertices[k + i] ?? 0);
        high[i] = Math.max(high[i] ?? 0, vertices[k + i] ?? 0);
      }
    return [0, 1, 2].map((i) => ((low[i] ?? 0) + (high[i] ?? 0)) / 2) as Vec3;
  }, [body]);
  const start = useMemo(() => (middle ? new Matrix4().makeTranslation(...middle) : null), [middle]);
  const last = useRef<Matrix4 | null>(null);
  if (!body || !middle || !start || jointed || viewMode === 'plate' || exploded) return null;
  return (
    <group position={middle}>
    <PivotControls
      key={`${body.name}#${String(revision)}`}
      // The same size on screen at any zoom (pixels).
      scale={90}
      fixed
      depthTest={false}
      annotations
      onDragStart={() => {
        useStudio.setState({ handleDown: true });
      }}
      onDrag={(local) => {
        // How far the handle went from where it started: the body goes the same way about the same middle.
        // The handle sits at the middle in a group of its own: its matrix is the pull, a turn about that middle. With the
        // middle given as its `matrix` instead, drei 10.7.9 reported the start again on every drag (checked in the app).
        const delta = start.clone().multiply(local).multiply(start.clone().invert());
        last.current = delta;
        const [position, turn] = [new Vector3(), new Quaternion()];
        delta.decompose(position, turn, new Vector3());
        setDrag({ body: body.name, position: position.toArray(), quaternion: turn.toArray() });
      }}
      onDragEnd={() => {
        const delta = last.current;
        last.current = null;
        const pull = delta ? pullOf(delta, fine.current) : null;
        if (!pull) {
          setDrag(null);
          return;
        }
        const action: DesignAction = { action: 'move', body: body.name, points: [middle], ...pull };
        platform()
          .design.applyAction(action)
          .catch((error: unknown) => {
            setNotice({ tone: 'danger', text: t('actions.failed', { detail: (error as Error).message.slice(0, 200) }) });
          })
          .finally(() => {
            setDrag(null);
          });
      }}
    />
    </group>
  );
}
