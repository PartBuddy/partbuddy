import { PivotControls } from '@react-three/drei';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Input, Label, NumberField, ToggleButton, ToggleButtonGroup } from 'react-aria-components';
import { useTranslation } from 'react-i18next';
import { Matrix4, Quaternion, Vector3 } from 'three';

import type { DesignAction } from '../../../shared/contract';
import { platform } from '../platform';
import { useStudio, type BodyModel } from '../state/store';
import { Button } from '../ui/Button';
import { chipToggleClass } from '../ui/Choice';
import { fieldLabelClass, inputClass } from '../ui/Field';
import { dockClass, useDockPassThrough } from './DimensionHud';
import { pullOf } from './movePull';

type Vec3 = [number, number, number];

/**
 * The body the handle moves and its middle: one picked as a whole in the structure tree, in the assembled view, that no
 * joint moves (G1: its slider moves it). Null otherwise.
 */
function useMoveTarget(bodies: BodyModel[]): { body: BodyModel; middle: Vec3; revision: number } | null {
  const picked = useStudio((s) => (s.treeSelection?.kind === 'body' ? s.treeSelection.name : null));
  const viewMode = useStudio((s) => s.viewMode);
  const exploded = useStudio((s) => s.explode !== null || s.playback !== null);
  const joints = useStudio((s) => (s.model.status === 'ready' ? s.model.structure.joints : undefined));
  const revision = useStudio((s) => (s.model.status === 'ready' ? s.model.revision : -1));
  const body = bodies.find((entry) => entry.name === picked);
  const jointed = (joints ?? []).some((joint) => (joint.bodies ?? []).includes(picked ?? ''));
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
  if (!body || !middle || jointed || viewMode === 'plate' || exploded) return null;
  return { body, middle, revision };
}

/**
 * The move handle (plan step 3b): on a body picked as a whole in the structure tree, in the assembled view, PivotControls
 * (drei) at its middle. While pulled, the body follows through the animator (moveDrag); let go, the pull snaps and is
 * built in SolidCraft as one move. A body a joint moves keeps its place: its slider moves it (G1).
 */
export function MoveHandle({ bodies }: { bodies: BodyModel[] }) {
  const { t } = useTranslation();
  const target = useMoveTarget(bodies);
  const setDrag = useStudio((s) => s.setMoveDrag);
  const setNotice = useStudio((s) => s.setNotice);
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
  const middle = target?.middle;
  const start = useMemo(() => (middle ? new Matrix4().makeTranslation(...middle) : null), [middle]);
  const last = useRef<Matrix4 | null>(null);
  if (!target || !middle || !start) return null;
  const { body, revision } = target;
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

const AXES = ['x', 'y', 'z'] as const;
const UNIT: Record<(typeof AXES)[number], Vec3> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

/**
 * The handle's move typed in (plan step 3b): how far along X, Y and Z, and a turn about the body's middle, built in
 * SolidCraft as one move (it turns first, then moves). In the dock's place while the body is picked in the tree.
 */
export function MoveFields({ bodies }: { bodies: BodyModel[] }) {
  const target = useMoveTarget(bodies);
  // A face or edge picked in the view has the dock there instead.
  const picked = useStudio((s) => s.selection !== null);
  if (picked) return null;
  // A move done (a new revision) or another body starts the fields at nought again.
  return target ? <MoveCard key={`${target.body.name}#${String(target.revision)}`} body={target.body.name} middle={target.middle} /> : null;
}

function MoveCard({ body, middle }: { body: string; middle: Vec3 }) {
  const { t } = useTranslation();
  const setNotice = useStudio((s) => s.setNotice);
  const [shift, setShift] = useState<Vec3>([0, 0, 0]);
  const [angle, setAngle] = useState(0);
  const [axis, setAxis] = useState<(typeof AXES)[number]>('z');
  const [pending, setPending] = useState(false);
  const passThrough = useDockPassThrough();
  const turned = angle !== 0;
  const idle = shift.every((value) => value === 0) && !turned;
  const apply = () => {
    if (idle || pending) return;
    const action: DesignAction = { action: 'move', body, points: [middle], translate: shift, ...(turned ? { axis: UNIT[axis], angle } : {}) };
    setPending(true);
    platform()
      .design.applyAction(action)
      .catch((error: unknown) => {
        setNotice({ tone: 'danger', text: t('actions.failed', { detail: (error as Error).message.slice(0, 200) }) });
      })
      .finally(() => {
        setPending(false);
      });
  };
  const number = (label: string, value: number, onChange: (value: number) => void, testId: string, limit?: number) => (
    <NumberField
      key={testId}
      value={value}
      onChange={(next) => {
        onChange(Number.isFinite(next) ? next : 0);
      }}
      formatOptions={{ maximumFractionDigits: 3 }}
      {...(limit ? { minValue: -limit, maxValue: limit } : {})}
      isDisabled={pending}
      className="flex min-w-0 flex-1 flex-col gap-1"
      data-testid={testId}
    >
      <Label className={fieldLabelClass}>{label}</Label>
      <Input
        className={`${inputClass('sm')} text-right tabular-nums`}
        onKeyDown={(event) => {
          if (event.key === 'Enter') apply();
        }}
      />
    </NumberField>
  );
  return (
    <div role="region" aria-label={t('hud.move.title', { name: body })} className={dockClass} style={passThrough} data-testid="move-fields" data-view-overlay>
      <div className="flex flex-col">
        <span className="truncate text-sm font-medium text-text">{t('hud.move.title', { name: body })}</span>
        <span className="text-xs text-text-subtle">{t('hud.move.hint')}</span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {AXES.map((name, i) =>
          number(
            t('hud.move.axis', { axis: name.toUpperCase() }),
            shift[i] ?? 0,
            (value) => {
              setShift((old) => old.map((entry, k) => (k === i ? value : entry)) as Vec3);
            },
            `move-${name}`,
          ),
        )}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        {number(t('hud.move.turn'), angle, setAngle, 'move-angle', 360)}
        <ToggleButtonGroup
          aria-label={t('hud.move.turnAxis')}
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[axis]}
          onSelectionChange={(keys) => {
            const [next] = [...keys] as (typeof AXES)[number][];
            if (next) setAxis(next);
          }}
          isDisabled={pending || !turned}
          className="flex gap-1"
        >
          {AXES.map((name) => (
            <ToggleButton key={name} id={name} className={chipToggleClass} data-testid={`move-axis-${name}`}>
              {name.toUpperCase()}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </div>
      <Button variant="primary" size="sm" isDisabled={idle} disabledReason={t('reasons.nothingToMove')} isPending={pending} onPress={apply} data-testid="move-apply">
        {t('hud.move.apply')}
      </Button>
    </div>
  );
}
