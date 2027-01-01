import { Box3, BufferAttribute, BufferGeometry, DoubleSide, Matrix4, Quaternion, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

import type { ScanMesh } from './scan';
import { random } from './scanSurface';
import type { Vec3 } from './scanVec';

/**
 * Puts the scanned thing into a holder that only bears it: from roughly where it is meant to sit it sinks and tilts, as by
 * its own weight, until its middle can go no lower. Without friction, so what rests here rests all the better in the hand.
 */

export interface SeatWish {
  /** Of the scan as it lies: the way that points up, and the one that looks to the front (-Y), once it sits. */
  up: Vec3;
  front: Vec3;
  /** About where the middle of its box is then. */
  point: Vec3;
}
export interface Seat {
  /** From where the scan lies to where it sits. */
  motion: Matrix4;
  /** How far (mm, degrees) that is from what was wished for. */
  moved: number;
  turned: number;
  /** The least room (mm) between it and the body; a little below zero where they touch. */
  least: number;
}

type Mesh = Pick<ScanMesh, 'positions' | 'index'>;

/** The most grid points of the body's distance field: a wall thinner than two steps could slip between them. */
const NODES = 12_000_000;
/** The field reaches this far (mm) round the body. */
const AROUND = 8;
/** As deep (mm) a scan may reach into what it touches: its noise. */
const DEEP = 0.1;
/** Of the scan's corners, enough to find a place to start from; then as many of those near the body. */
const CORNERS = 1_500;
const STARTS = 300;
const TRIES = 1_500;
/** It is sought this share of its size, but at least so many mm, and this far turned (radians), from the wish. */
const SHARE = 0.12;
const LEAST_REACH = 10;
const TURN = 0.35;
/** What a millimetre away from the wish has to gain in height: where nothing holds it sideways, it stays as wished. */
const PULL = 0.05;
/** The same between places to start from and places to rest: a lower one beyond a wall is not the one wished for. */
const START_PULL = 0.5;
const REST_PULL = 0.15;

/** Signed distances to a closed body, below zero inside it. */
class Distances {
  private readonly tree: MeshBVH;
  private readonly faces: ArrayLike<number>;
  private readonly box: Box3;
  private readonly hit = { point: new Vector3(), distance: 0, faceIndex: 0 };
  private readonly abc = [new Vector3(), new Vector3(), new Vector3()] as const;
  // Off any grid the body is built on: a ray along one would run through edges.
  private readonly way = new Vector3(0.3141, 0.5926, 0.7413).normalize();

  constructor(private readonly body: Mesh) {
    const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(body.positions, 3)).setIndex(new BufferAttribute(body.index.slice(), 1));
    this.tree = new MeshBVH(geometry);
    this.faces = geometry.index?.array ?? body.index;
    this.box = this.tree.getBoundingBox(new Box3());
  }

  bounds(): Box3 {
    return this.box.clone();
  }

  /** `inside` where the side is known already. */
  at(point: Vector3, inside?: boolean): number {
    const { hit, body, faces } = this;
    this.tree.closestPointToPoint(point, hit);
    if (hit.distance === 0) return 0;
    if (inside !== undefined) return inside ? -hit.distance : hit.distance;
    if (!this.box.containsPoint(point)) return hit.distance;
    const [a, b, c] = this.abc;
    const corner = (k: number) => (faces[hit.faceIndex * 3 + k] ?? 0) * 3;
    a.fromArray(body.positions, corner(0));
    b.fromArray(body.positions, corner(1)).sub(a);
    c.fromArray(body.positions, corner(2)).sub(a);
    const facing = a.copy(point).sub(hit.point).dot(b.cross(c).normalize()) / hit.distance;
    // Straight above a face its normal says the side; past an edge two faces may disagree, and a ray counts the walls.
    const within = Math.abs(facing) > 0.99 ? facing < 0 : this.tree.raycast(new Ray(point, this.way), DoubleSide).length % 2 === 1;
    return within ? -hit.distance : hit.distance;
  }
}

/** The distances on a grid, quick to read between its points. */
/** `round`: what the thing can reach. Further than two steps from the surface a value is only the least the distance can be. */
function fieldOf(distances: Distances, round: Box3): (x: number, y: number, z: number) => number {
  const box = distances.bounds().expandByScalar(AROUND).intersect(round);
  if (box.isEmpty()) return () => AROUND;
  const size = box.getSize(new Vector3());
  const step = Math.max(0.8, Math.cbrt((size.x * size.y * size.z) / NODES));
  const [nx, ny, nz] = [Math.ceil(size.x / step) + 1, Math.ceil(size.y / step) + 1, Math.ceil(size.z / step) + 1];
  const { x: x0, y: y0, z: z0 } = box.min;
  const values = new Float32Array(nx * ny * nz);
  const point = new Vector3();
  for (let k = 0, n = 0; k < nz; k += 1)
    for (let j = 0; j < ny; j += 1)
      for (let i = 0; i < nx; i += 1, n += 1) {
        // No surface lies between this point and one beside it when that is further from it than they are apart.
        let beside = i > 0 ? (values[n - 1] ?? 0) : 0;
        for (const other of [j > 0 ? (values[n - nx] ?? 0) : 0, k > 0 ? (values[n - nx * ny] ?? 0) : 0]) if (Math.abs(other) > Math.abs(beside)) beside = other;
        const left = Math.abs(beside) - step;
        values[n] = left > step ? Math.sign(beside) * left : distances.at(point.set(x0 + i * step, y0 + j * step, z0 + k * step), left > 0 ? beside < 0 : undefined);
      }
  return (x, y, z) => {
    const [u, v, w] = [(x - x0) / step, (y - y0) / step, (z - z0) / step];
    const [i, j, k] = [Math.floor(u), Math.floor(v), Math.floor(w)];
    if (i < 0 || j < 0 || k < 0 || i >= nx - 1 || j >= ny - 1 || k >= nz - 1) return AROUND;
    const [fu, fv, fw] = [u - i, v - j, w - k];
    const n = (k * ny + j) * nx + i;
    const line = (at: number) => (values[at] ?? 0) * (1 - fu) + (values[at + 1] ?? 0) * fu;
    const face = (at: number) => line(at) * (1 - fv) + line(at + nx) * fv;
    return face(n) * (1 - fw) + face(n + nx * ny) * fw;
  };
}

/**
 * Tries that learn which ways lead on, a (1+1)-CMA-ES (Igel, Suttorp and Hansen, 2006): held by a lip and a back at once, a
 * thing sinks only as it slides and tilts in step, which tries of any one kind hardly ever hit.
 */
class Ways {
  private readonly n = 5;
  private readonly cov = Array.from({ length: this.n }, (_, i) => Array.from({ length: this.n }, (_, k) => Number(i === k)));
  private root = this.cov.map((row) => [...row]);
  private readonly path = Array.from({ length: this.n }, () => 0);
  private tried: number[] = [];
  private success = 2 / 11;

  constructor(
    private readonly random: () => number,
    public step: number,
  ) {}

  next(): number[] {
    const normal = this.path.map(() => Math.sqrt(-2 * Math.log(1 - this.random())) * Math.cos(2 * Math.PI * this.random()));
    this.tried = this.root.map((row) => row.reduce((sum, value, k) => sum + value * (normal[k] ?? 0), 0));
    return this.tried.map((value) => value * this.step);
  }

  learn(good: boolean): void {
    const { n, cov, path, tried } = this;
    const wanted = 2 / 11;
    const rate = wanted / (2 + wanted);
    this.success = (1 - rate) * this.success + rate * Number(good);
    this.step *= Math.exp((this.success - wanted) / (1 - wanted) / (1 + n / 2));
    if (!good) return;
    const [along, learnt] = [2 / (n + 2), 2 / (n * n + 6)];
    const steady = this.success < 0.44;
    path.forEach((value, i) => {
      path[i] = (1 - along) * value + (steady ? Math.sqrt(along * (2 - along)) * (tried[i] ?? 0) : 0);
    });
    cov.forEach((row, i) => { row.forEach((value, k) => (row[k] = (1 - learnt + (steady ? 0 : learnt * along * (2 - along))) * value + learnt * (path[i] ?? 0) * (path[k] ?? 0))); });
    // Its Cholesky root, which turns even tries into ones along the ways learnt.
    const root = cov.map((row) => row.map(() => 0));
    for (let i = 0; i < n; i += 1)
      for (let k = 0; k <= i; k += 1) {
        const rest = (cov[i]?.[k] ?? 0) - root[i]!.slice(0, k).reduce((sum, value, m) => sum + value * (root[k]?.[m] ?? 0), 0);
        root[i]![k] = i === k ? Math.sqrt(Math.max(rest, 1e-12)) : rest / (root[k]?.[k] ?? 1);
      }
    this.root = root;
  }
}

/** Where the middle of its surface lies: a scan is open, so it has no volume to weigh. */
function middleOf({ positions, index }: Mesh): Vector3 {
  const [a, b, c, sum] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  let area = 0;
  for (let t = 0; t < index.length; t += 3) {
    a.fromArray(positions, (index[t] ?? 0) * 3);
    b.fromArray(positions, (index[t + 1] ?? 0) * 3);
    c.fromArray(positions, (index[t + 2] ?? 0) * 3);
    const middle = a.clone().add(b).add(c).divideScalar(3);
    const size = b.sub(a).cross(c.sub(a)).length();
    sum.addScaledVector(middle, size);
    area += size;
  }
  return sum.divideScalar(area || 1);
}

/** Null where it comes to rest nowhere near the wish, or beside the body instead of in it. */
export function seatScan(scan: Mesh, body: Mesh, { up, front, point }: SeatWish): Seat | null {
  const z = new Vector3(...up).normalize();
  const y = new Vector3(...front).negate();
  y.addScaledVector(z, -y.dot(z));
  if (y.length() < 0.1 * Math.hypot(...front) || z.length() === 0) throw new Error('up and front must be two different ways');
  y.normalize();
  const turn = new Matrix4().makeBasis(y.clone().cross(z), y, z).invert();

  const used = [...new Set(scan.index)];
  const box = new Box3();
  const corner = new Vector3();
  for (const v of used) box.expandByPoint(corner.fromArray(scan.positions, v * 3));
  const size = box.getSize(new Vector3()).length();
  const reach = Math.max(LEAST_REACH, size * SHARE);
  // As wished for, from the middle it turns round.
  const middle = middleOf(scan);
  const wished = new Vector3(...point).add(middle.clone().sub(box.getCenter(new Vector3())).applyMatrix4(turn));
  const arms = new Float32Array(used.length * 3);
  used.forEach((v, i) => corner.fromArray(scan.positions, v * 3).sub(middle).applyMatrix4(turn).toArray(arms, i * 3));
  const next = random(11);
  const thinned = (corners: Float32Array) => {
    const count = corners.length / 3;
    if (count <= CORNERS) return corners;
    const some = new Float32Array(CORNERS * 3);
    for (let i = 0; i < CORNERS; i += 1) {
      const from = Math.floor(((i + next()) / CORNERS) * count) * 3;
      some.set(corners.subarray(from, from + 3), i * 3);
    }
    return some;
  };

  const distances = new Distances(body);
  const ground = distances.bounds().min.z;
  let low = Infinity;
  for (let i = 2; i < arms.length; i += 3) low = Math.min(low, arms[i] ?? 0);
  // The table under the body, which a thing may touch too.
  let floor = ground;
  const far = Math.sqrt(arms.reduce((most, value, i) => (i % 3 === 0 ? Math.max(most, value ** 2 + (arms[i + 1] ?? 0) ** 2 + (arms[i + 2] ?? 0) ** 2) : most), 0)) + reach;
  const field = fieldOf(distances, new Box3(wished.clone().subScalar(far), wished.clone().addScalar(far)));

  const spin = new Quaternion();
  const axis = new Vector3();
  const turnedBy = (q: number[]) => {
    axis.set(q[3] ?? 0, q[4] ?? 0, q[5] ?? 0);
    const angle = axis.length();
    return new Matrix4().makeRotationFromQuaternion(spin.setFromAxisAngle(angle > 0 ? axis.divideScalar(angle) : axis.set(0, 0, 1), angle));
  };
  /** The corners tried, and where they lie for `q`: mm from the wish, and turned. */
  let some = thinned(arms);
  let placed = new Float32Array(some.length);
  const place = (q: number[]) => {
    const [a, b, c, , d, e, f, , g, h, i] = turnedBy(q).elements;
    const [ox, oy, oz] = [wished.x + (q[0] ?? 0), wished.y + (q[1] ?? 0), wished.z + (q[2] ?? 0)];
    for (let n = 0; n < some.length; n += 3) {
      const [px, py, pz] = [some[n] ?? 0, some[n + 1] ?? 0, some[n + 2] ?? 0];
      placed[n] = a * px + d * py + g * pz + ox;
      placed[n + 1] = b * px + e * py + h * pz + oy;
      placed[n + 2] = c * px + f * py + i * pz + oz;
    }
  };
  /** Whether they have room there, `lift` mm higher. */
  const free = (lift: number) => {
    for (let n = 0; n < placed.length; n += 3) {
      const height = (placed[n + 2] ?? 0) + lift;
      if (height < floor - DEEP || field(placed[n] ?? 0, placed[n + 1] ?? 0, height) < -DEEP) return false;
    }
    return true;
  };
  /** Lets it down from `q`, or up to `rise` mm above, until it touches; null where there is no room or no end within reach. */
  const drop = (q: number[], rise: number): number[] | null => {
    place(q);
    let lift = 0;
    while (!free(lift)) {
      lift += 1;
      if (lift > rise) return null;
    }
    let step = 1;
    while (step > 0.02) {
      if (free(lift - step)) lift -= step;
      else step /= 2;
      if ((q[2] ?? 0) + lift < -reach) return null;
    }
    return [q[0] ?? 0, q[1] ?? 0, (q[2] ?? 0) + lift, q[3] ?? 0, q[4] ?? 0, q[5] ?? 0];
  };
  const arm = size / 4;
  const away = (q: number[]) => Math.hypot(q[0] ?? 0, q[1] ?? 0);
  const angle = (q: number[]) => Math.hypot(q[3] ?? 0, q[4] ?? 0, q[5] ?? 0);
  // Each way on its own: a wish off to the front must not let it slip to the side. Round at nothing, or every try that turns a little would cost.
  const off = (mm: number) => (mm * mm) / (Math.abs(mm) + 1);
  const cost = (q: number[], pull = PULL) => q.reduce((sum, value, i) => sum + (i === 2 ? value : pull * off(i < 2 ? value : value * arm)), 0);
  const within = (q: number[]) => away(q) < reach && angle(q) < TURN;
  const by = (mm: number) => (next() * 2 - 1) * mm;
  const wish = [0, 0, 0, 0, 0, 0];
  const settle = (): Seat | null => {
    some = thinned(arms);
    placed = new Float32Array(some.length);
    const starts = Array.from({ length: STARTS }, (_, i) => drop(wish.map((_, k) => (i === 0 || k === 2 ? 0 : by((k < 2 ? reach : TURN) / 1.5))), reach)).filter((q) => q !== null);
    let best: number[] | null = null;
    for (const start of starts.sort((a, b) => cost(a, START_PULL) - cost(b, START_PULL)).slice(0, 8)) {
      let now = start;
      const ways = new Ways(next, reach / 8);
      for (let i = 0; i < TRIES && ways.step > 0.01; i += 1) {
        if (i % (TRIES / 3) === 0) {
          some = arms;
          placed = new Float32Array(some.length);
          place(now);
          const near: number[] = [];
          for (let n = 0; n < placed.length; n += 3) if ((placed[n + 2] ?? 0) < floor + AROUND || field(placed[n] ?? 0, placed[n + 1] ?? 0, placed[n + 2] ?? 0) < AROUND) near.push(arms[n] ?? 0, arms[n + 1] ?? 0, arms[n + 2] ?? 0);
          some = thinned(Float32Array.from(near));
          placed = new Float32Array(some.length);
          // Felt by other corners it may lie a little deeper or higher.
          now = drop(now, reach) ?? now;
        }
        const [x = 0, y = 0, rx = 0, ry = 0, rz = 0] = ways.next();
        const to = drop([(now[0] ?? 0) + x, (now[1] ?? 0) + y, now[2] ?? 0, (now[3] ?? 0) + rx / arm, (now[4] ?? 0) + ry / arm, (now[5] ?? 0) + rz / arm], Math.max(1, 3 * ways.step));
        const lower = to !== null && within(to) && cost(to) < cost(now);
        ways.learn(lower);
        if (lower) now = to;
      }
      // At the end of what it may move it was still on its way.
      if (away(now) > reach * 0.95 || angle(now) > TURN * 0.95) continue;
      if (!best || cost(now, REST_PULL) < cost(best, REST_PULL)) best = now;
    }
    if (!best) return null;

    // The grid rounds edges and some corners stand for all: the last bit up by the true distances of every corner near.
    const turned = turnedBy(best);
    const least = (lift: number) => {
      let room = Infinity;
      for (let n = 0; n < arms.length; n += 3) {
        corner.fromArray(arms, n).applyMatrix4(turned).add(wished);
        corner.set(corner.x + (best[0] ?? 0), corner.y + (best[1] ?? 0), corner.z + (best[2] ?? 0) + lift);
        if (field(corner.x, corner.y, corner.z) < 2) room = Math.min(room, distances.at(corner));
      }
      return room;
    };
    let lift = 0;
    let room = least(lift);
    for (let i = 0; i < 20 && room < -2 * DEEP; i += 1) {
      lift += Math.max(0.05, -room - DEEP);
      room = least(lift);
    }
    if (room > 1 || room < -1) return null;
    const to = new Vector3(best[0], best[1], (best[2] ?? 0) + lift);
    const motion = new Matrix4().makeTranslation(wished.clone().add(to)).multiply(turned).multiply(turn).multiply(new Matrix4().makeTranslation(middle.clone().negate()));
    return { motion, moved: to.length(), turned: (angle(best) * 180) / Math.PI, least: room };
  };
  // What finds no rest with the table there, and reaches down to it, hangs from the body.
  const seat = settle();
  if (seat || wished.z + low > ground + reach) return seat;
  floor = -Infinity;
  return settle();
}
