import { movedModel, type PrintCheck, type PrintFinding, type ViewerModel } from '@partbuddy/geometry';

import type { ClearanceResult, Joint } from '../../../shared/contract';
import { restMoves } from '../../../shared/printPose';
import { jointPoses, posed, rotate, unposed, type JointMove } from '../viewer/jointPose';

type Vec3 = [number, number, number];
type Poses = ReadonlyMap<string, JointMove>;
type Box = { min: Vec3; max: Vec3 };

/** How each body moves from where the mirror shows it to where it prints (shared/printPose.ts); none that stays. */
export const printPoses = (joints: Joint[] | undefined): Poses => jointPoses(joints ?? [], restMoves(joints ?? []));

/** The moved model per mirrored one: check, plate and printability colours ask for the same. */
const moved = new WeakMap<ViewerModel, { key: string; model: ViewerModel }>();

/** The bodies as they print; one that stays is given back as it is. */
export function asPrinted<B extends { name: string; model: ViewerModel }>(bodies: readonly B[], poses: Poses): B[] {
  return bodies.map((body) => {
    const move = poses.get(body.name);
    if (!move) return body;
    const key = JSON.stringify(move);
    const kept = moved.get(body.model);
    const model = kept?.key === key ? kept.model : movedModel(body.model, move);
    moved.set(body.model, { key, model });
    return { ...body, model };
  });
}

/** What PartBuddy wrote down as it built (loads, pockets) lies where the mirror has the bodies: carried to where they print. */
export function builtAsPrinted(measured: Pick<ClearanceResult, 'loads' | 'inserts'>, poses: Poses): Pick<ClearanceResult, 'loads' | 'inserts'> {
  const way = (body: string, v: Vec3): Vec3 => rotate(poses.get(body)?.quaternion ?? [0, 0, 0, 1], v);
  return {
    loads: measured.loads?.map((load) => ({ ...load, at: posed(poses.get(load.body), load.at), axis: way(load.body, load.axis), ...(load.direction ? { direction: way(load.body, load.direction) } : {}) })),
    inserts: measured.inserts?.map((pocket) => ({ ...pocket, top: posed(poses.get(pocket.body), pocket.top), axis: way(pocket.body, pocket.axis) })),
  };
}

const around = (points: readonly Vec3[]): Box => ({
  min: [0, 1, 2].map((i) => Math.min(...points.map((point) => point[i] ?? 0))) as Vec3,
  max: [0, 1, 2].map((i) => Math.max(...points.map((point) => point[i] ?? 0))) as Vec3,
});

/** The box in the print pose, where its spot on the body shows in the view. */
function shownBox({ min, max }: Box, move: JointMove | undefined): Box {
  if (!move) return { min, max };
  return around([0, 1, 2, 3, 4, 5, 6, 7].map((corner) => unposed(move, [corner & 1 ? max[0] : min[0], corner & 2 ? max[1] : min[1], corner & 4 ? max[2] : min[2]])));
}

function shownFinding(finding: PrintFinding, poses: Poses): PrintFinding {
  if (!('box' in finding) || !finding.box) return finding;
  const { box } = finding;
  if (finding.places.length > 0) {
    // On several bodies: round the spots of all, wherever each body stands now.
    const boxes = [...new Set(finding.places.map((place) => poses.get(place.body)))].map((move) => shownBox(box, move));
    return { ...finding, box: around(boxes.flatMap(({ min, max }) => [min, max])) };
  }
  // Between two bodies: the spot on the one that stands still, else on the first.
  const names = finding.kind === 'screwBlocked' ? [finding.body] : finding.kind === 'overlap' || finding.kind === 'tight' || finding.kind === 'holesOffset' || finding.kind === 'blocked' ? finding.bodies : [];
  return names.some((name) => !poses.has(name)) ? finding : { ...finding, box: shownBox(box, poses.get(names[0] ?? '')) };
}

/** The check of the bodies as they print, its places where the view shows the bodies: else the camera goes beside them. */
export const asShown = (check: PrintCheck, poses: Poses): PrintCheck => (poses.size === 0 ? check : { ...check, findings: check.findings.map((finding) => shownFinding(finding, poses)) });
