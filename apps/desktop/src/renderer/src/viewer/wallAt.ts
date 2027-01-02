import { platform } from '../platform';
import { useStudio, type BodyModel, type Measurement, type Pick } from '../state/store';
import { wallBehind } from './actionKinds';
import type { Vec3 } from './measure';

/**
 * The wall under a picked point as a finished measure: at once from the mesh shown, marked ≈, then SolidCraft's exact value
 * in its place. A mesh body, or a SolidCraft before 0.79, keeps the first. False where no wall is.
 */
export function measureWall(bodies: readonly BodyModel[], pick: Pick | null): boolean {
  const body = pick?.kind === 'face' ? bodies[pick.body] : undefined;
  if (pick?.kind !== 'face' || !body) return false;
  const { point, normal } = pick;
  const value = wallBehind(body, point, normal);
  if (value === null) return false;
  const size = Math.hypot(...normal);
  const far: Vec3 = [point[0] - (normal[0] / size) * value, point[1] - (normal[1] / size) * value, point[2] - (normal[2] / size) * value];
  const first: Measurement = { kind: 'wall', points: [{ kind: 'face', point }, { kind: 'face', point: far }], wall: { value, exact: false } };
  useStudio.setState(({ measurements }) => ({ measurements: [...measurements, first] }));
  platform()
    .design.wallAt(body.name, point)
    .then((wall) => {
      if (!wall) return;
      const exact: Measurement = { kind: 'wall', points: [{ kind: 'face', point }, { kind: 'face', point: wall.to }], wall: { value: wall.thickness, exact: true } };
      // Removed or outdated meanwhile, it does not come back.
      useStudio.setState(({ measurements }) => ({ measurements: measurements.map((entry) => (entry === first ? exact : entry)) }));
    })
    .catch(() => undefined);
  return true;
}
