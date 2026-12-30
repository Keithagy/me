// The water round where you come to a stop: heights on a grid. Two forces level it:
// weight, which carries long waves, and the skin of the water, which carries short ones
// faster, so that a disturbance goes out as a train of fine rings.
import { clamp, noise } from '../math.ts';
import type { Body, Buoyancy } from './body.ts';

export type Displacement = Pick<Body, 'at' | 'near' | 'size' | 'vy' | 'y' | 'pose' | 'turn' | 'spin'> & {
  float: Pick<Buoyancy, 'slabs'>;
};

const { min, max, abs, floor, hypot, exp, sin, cos } = Math;
export const STEP = 1 / 60;
const NX = 216,
  NZ = 236; // even width: neighbouring columns are solved in pairs
const empty = () => ({ i0: NX, i1: 0, j0: NZ, j1: 0 });

type WaveStep = (
  height: number,
  velocity: number,
  bend: number,
  keep: number,
  columns: number,
  rows: number,
) => void;

export class Pond {
  nx = NX;
  nz = NZ;
  cell = 0.032;
  x0 = -3.45;
  z0 = -0.75;
  time = 0;
  revision = 0;
  flat = true;
  readonly surface;
  readonly h;
  readonly v;
  readonly bend;
  full;
  was;
  readonly calm;
  readonly under;
  readonly left;
  readonly right;
  occupied;
  readonly keep;
  fresh;
  readonly waves: WaveStep | undefined;
  private readonly across = new Float64Array(NX);
  private readonly along = new Float64Array(NX);
  private rim: number[];
  constructor(module?: WebAssembly.Module) {
    const n = this.nx * this.nz,
      sheet = () => new Float32Array(n);
    // The renderer and both solvers use the same storage. Reserve the five
    // fields the fast loop needs together, beyond the module's own data.
    const fast =
      module &&
      (new WebAssembly.Instance(module).exports as WebAssembly.Exports & {
        memory: WebAssembly.Memory;
        waves: WaveStep;
      });
    const offset = fast?.memory.buffer.byteLength ?? 0;
    fast?.memory.grow(Math.ceil((5 * n * 4) / 65536));
    const field = (i: number, length = 1) =>
      fast
        ? new Float32Array(fast.memory.buffer, offset + i * n * 4, n * length)
        : new Float32Array(n * length);
    this.waves = fast?.waves;
    // The two fields the renderer reads live together, ready for one upload with no copy.
    this.surface = field(0, 2);
    this.h = this.surface.subarray(0, n);
    this.v = field(2); // how high it stands, and how fast that changes
    this.bend = field(3); // how much higher its neighbours are
    this.full = sheet();
    this.was = sheet(); // how much of each column a thing takes up, now and just before
    this.calm = this.surface.subarray(n);
    this.under = new Uint8Array(n); // glassiness and contact with a body
    this.left = new Uint16Array(NZ).fill(NX);
    this.right = new Uint16Array(NZ); // extent of glassy water on each row
    this.occupied = empty(); // bounds of all the bodies touching the water
    this.rim = []; // scratch space for the outline of one body
    // Waves die out before they reach the end of the grid.
    this.keep = field(4);
    for (let j = 0; j < this.nz; j++)
      for (let i = 0; i < this.nx; i++) {
        const edge = min(i, j, this.nx - 1 - i, this.nz - 1 - j, 20);
        this.keep[j * this.nx + i] = 0.9935 * (1 - 0.12 * (1 - edge / 20) ** 2);
      }
    this.fresh = true;
  }
  clear() {
    for (const sheet of [this.h, this.v, this.was, this.calm]) sheet.fill(0);
    this.left.fill(NX);
    this.right.fill(0);
    this.occupied = empty();
    if (!this.flat) this.revision++;
    this.fresh = this.flat = true;
  }
  at(x: number, z: number) {
    const { nx, nz, h } = this,
      u = (x - this.x0) / this.cell - 0.5,
      w = (z - this.z0) / this.cell - 0.5;
    if (u < 0 || w < 0 || u >= nx - 1 || w >= nz - 1) return 0;
    const i = floor(u),
      j = floor(w),
      f = u - i,
      g = w - j,
      k = j * nx + i;
    return (h[k] * (1 - f) + h[k + 1] * f) * (1 - g) + (h[k + nx] * (1 - f) + h[k + nx + 1] * f) * g;
  }
  // The cells within `reach` of a place, as [first column, last, first row, last].
  span(x: number, z: number, reach: number, depth = reach) {
    const { cell, x0, z0, nx, nz } = this,
      a = (v: number) => floor(v / cell);
    return [
      max(2, a(x - reach - x0)),
      min(nx - 3, a(x + reach - x0) + 1),
      max(2, a(z - depth - z0)),
      min(nz - 3, a(z + depth - z0) + 1),
    ];
  }
  // Something small touches the surface: a drop, or a leg.
  press(x: number, z: number, r: number, amount: number) {
    if (!amount) return;
    this.flat = false;
    const { nx, cell, v } = this,
      [i0, i1, j0, j1] = this.span(x, z, r * 1.7);
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const dx = this.x0 + (i + 0.5) * cell - x,
          dz = this.z0 + (j + 0.5) * cell - z,
          d = (dx * dx + dz * dz) / (r * r);
        if (d < 2.9) v[j * nx + i] += amount * (1 - 1.7 * d) * exp(-1.7 * d);
      }
  }
  // What a body does to the water, column by column, in its own shape.
  hold(body: Displacement) {
    this.flat = false;
    const { nx, cell, x0, z0, h, v, full, calm, under, time: t, left, right, occupied } = this,
      { size, vy, y } = body,
      [x, , z] = body.at,
      m = body.pose[1],
      [yaw, lean_, roll_] = [body.turn[0], body.spin[1], body.spin[2]];
    const c = cos(yaw),
      s = sin(yaw),
      soft = (0.9 * cell) / size,
      rim = this.rim,
      ripple = 0.008 * size ** 0.1;
    const { across, along } = this;
    let end = 0,
      all = 0,
      skin = 0,
      lifted = 0;
    for (const [cx, cz, hx, hz, low, high] of body.float.slabs) {
      // The slab's outline seen from above, plus the four cells where the water falls back.
      const wide = (abs(c) * hx + abs(s) * hz) * size,
        deep = (abs(s) * hx + abs(c) * hz) * size;
      const [i0, i1, j0, j1] = this.span(
        x + (cx * c + cz * s) * size,
        z + (-cx * s + cz * c) * size,
        wide + cell * 4,
        deep + cell * 4,
      );
      occupied.i0 = min(occupied.i0, i0);
      occupied.i1 = max(occupied.i1, i1);
      occupied.j0 = min(occupied.j0, j0);
      occupied.j1 = max(occupied.j1, j1);
      // One turn of the column coordinates serves every row. Keep the
      // products at full precision so the outline stays exactly where it was.
      for (let i = i0; i <= i1; i++) {
        const dx = (x0 + (i + 0.5) * cell - x) / size;
        across[i] = dx * c;
        along[i] = dx * s;
      }
      const base = m[1] * low * size,
        lid = m[1] * high * size;
      for (let j = j0; j <= j1; j++) {
        const dz = (z0 + (j + 0.5) * cell - z) / size,
          side = dz * s,
          ahead = dz * c;
        for (let i = i0, n = j * nx + i; i <= i1; i++, n++) {
          const px = across[i] - side,
            pz = along[i] + ahead;
          const ex = (hx - abs(px - cx)) / soft,
            ez = (hz - abs(pz - cz)) / soft;
          if (ex <= -1 || ez <= -1) {
            // Just outside its edge, where the water it moves goes, or comes from.
            if (ex <= -4 / 0.9 || ez <= -4 / 0.9) continue;
            const far = (ex >= 0 ? -ez : ez >= 0 ? -ex : hypot(ex, ez)) * 0.9;
            if (far < 4) {
              const weight = 1 - far / 4;
              rim[end++] = n;
              rim[end++] = weight;
              all += weight;
            }
            continue;
          }
          const share = min(1, (ex + 1) * 0.5) * min(1, (ez + 1) * 0.5),
            level = h[n],
            middle = y + (m[0] * px + m[2] * pz) * size;
          const top = middle + lid,
            foot = middle + base,
            up = vy + (roll_ * px - lean_ * pz) * size,
            gap = level - top;
          full[n] += share * max(0, min(top, level) - foot);
          if (gap < 0.05 && foot < level + 0.02) {
            under[n] = 1;
            skin += share;
          }
          if (up <= 0) continue;
          if (gap < 0 && foot < level) {
            // Water clings to a side that slides up through it and lets go, here and there along
            // the edge and not all at once. Each time, a piece of a ring leaves.
            const edge = share * (1 - share) * 4;
            if (edge > 0.05) {
              const u = (px + pz * 1.7) * 5.5 + x * 3,
                loose = clamp((noise(u + t * 0.35, z * 2 + t * 0.22) - 0.42) * 4, 0, 1),
                when = noise(u * 0.6 + 40, t * 0.5 + z);
              v[n] +=
                ripple *
                min(0.42, up) *
                edge *
                loose *
                min(1, -gap / (0.1 * size)) *
                sin((t * (11 + 5 * when)) / size + u * 1.3);
            }
          }
          if (gap > -0.02 && gap < 0.6) {
            // Coming up from below, it lifts the water over it before it breaks it, and that
            // water spreads out as smooth as glass.
            const lift = (0.0008 * up * share * (gap > 0 ? exp(-gap / 0.085) : 1)) / size;
            v[n] += lift;
            lifted += lift;
            calm[n] = max(calm[n], min(1, up * 3.4) * (gap > 0 ? exp(-gap / 0.17) : 1) * share);
            if (calm[n] > 0.002) {
              left[j] = min(left[j], i);
              right[j] = max(right[j], i);
            }
          }
        }
      }
    }
    // Going through the surface, either way, it draws the water after it and lets it go, along
    // its whole outline and in slow surges. Each surge goes out as a ring. What it has
    // lifted comes back down round it, so that there is never more water than there was.
    const speed = min(0.45, abs(vy)),
      through = min(1, skin / 40);
    if (!lifted && speed * through < 0.004) return;
    const surge = 0.0125 * speed * through * sin((t * 11.5) / size ** 0.4 + x * 5),
      back = lifted / (all || 1);
    for (let k = 0; k < end; k += 2) {
      const n = rim[k];
      v[n] -= back * rim[k + 1];
      if (!under[n])
        h[n] +=
          surge * rim[k + 1] * (0.45 + 1.1 * noise((n % nx) * 0.11 + t * 0.3, floor(n / nx) * 0.11));
    }
  }
  step(bodies: readonly Displacement[]) {
    const { h, v, bend, keep, full, was, under } = this,
      nx = NX,
      nz = NZ,
      WEIGHT = 0.092,
      SKIN = 0.03;
    this.flat = false;
    this.revision++;
    const before = this.occupied,
      now = (this.occupied = empty());
    full.fill(0);
    under.fill(0);
    this.time += STEP;
    for (const b of bodies) if (b.near) this.hold(b);
    // Water closes in where a thing has left it and moves aside where one comes down. What
    // is hidden under a thing cannot heave about.
    if (this.fresh) {
      was.set(full);
      this.fresh = false;
    }
    // Outside both outlines, now and a step ago, no column can have been displaced.
    const i0 = min(before.i0, now.i0),
      i1 = max(before.i1, now.i1),
      j1 = max(before.j1, now.j1);
    for (let j = min(before.j0, now.j0); j <= j1; j++)
      for (let i = i0, n = j * nx + i; i <= i1; i++, n++) {
        const d = full[n] - was[n];
        if (d) {
          h[n] += clamp(d, -0.02, 0.02) * 0.1;
          was[n] = full[n];
        }
        if (under[n]) v[n] *= 0.93;
      }
    if (this.waves) {
      this.waves(h.byteOffset, v.byteOffset, bend.byteOffset, keep.byteOffset, nx, nz);
      this.spread();
      return;
    }
    // Two neighbours share their readings. Count the level on the same pass, in
    // row order, including the four edges where the water does not bend.
    let level = 0;
    for (let n = 0; n < nx; n++) level += h[n];
    for (let j = 1; j < nz - 1; j++) {
      level += h[j * nx];
      for (let n = j * nx + 1, end = n + nx - 2; n < end; n += 2) {
        const a = h[n],
          b = h[n + 1];
        level += a;
        level += b;
        bend[n] = h[n - 1] + b + h[n - nx] + h[n + nx] - 4 * a;
        bend[n + 1] = a + h[n + 2] + h[n + 1 - nx] + h[n + 1 + nx] - 4 * b;
      }
      level += h[(j + 1) * nx - 1];
    }
    for (let n = (nz - 1) * nx; n < h.length; n++) level += h[n];
    for (let j = 2; j < nz - 2; j++)
      for (let n = j * nx + 2, end = n + nx - 4; n < end; n += 2) {
        const a = bend[n],
          b = bend[n + 1];
        v[n] += WEIGHT * a - SKIN * (bend[n - 1] + b + bend[n - nx] + bend[n + nx] - 4 * a);
        v[n + 1] += WEIGHT * b - SKIN * (a + bend[n + 2] + bend[n + 1 - nx] + bend[n + 1 + nx] - 4 * b);
      }
    // The estuary is large. Nothing done here changes its level.
    level *= 0.06 / h.length;
    for (let n = 0; n < h.length; n++) {
      const speed = Math.fround(v[n] * keep[n]);
      v[n] = speed;
      h[n] = max(-0.09, min(0.09, (h[n] + speed - level) * 0.9988));
    }
    this.spread();
  }
  // Glassy water spreads only to its neighbours. The row above is already up to
  // date, the one below is still as it was. If the right edge grows, follow it.
  spread() {
    const { left, right, calm } = this,
      nx = NX;
    for (let j = 1; j < NZ - 1; j++) {
      if (!right[j] && !right[j - 1] && !right[j + 1]) continue;
      const start = max(1, min(left[j] - 1, left[j - 1], left[j + 1]));
      let end = min(nx - 2, max(right[j] + 1, right[j - 1], right[j + 1]));
      let first = nx,
        last = 0,
        west = calm[j * nx + start - 1];
      for (let i = start, n = j * nx + i; i <= end; i++, n++) {
        const here = calm[n],
          east = calm[n + 1],
          north = calm[n - nx],
          south = calm[n + nx];
        if (here <= 0.002 && west <= 0.002 && east <= 0.002 && north <= 0.002 && south <= 0.002) {
          west = here;
          continue;
        }
        calm[n] = (here * 0.84 + (west + east + north + south) * 0.04) * 0.9935;
        west = calm[n]; // The next column reads the rounded value.
        if (west > 0.002) {
          if (!last) first = i;
          last = i;
          if (i === end && i < nx - 2) end++;
        }
      }
      left[j] = first;
      right[j] = last;
    }
  }
  // Reference for tests and the console. The scene does this on the card in slopes.glsl.
  pack() {
    const { nx, nz, h, cell, calm } = this,
      s = 0.5 / cell,
      out = new Float32Array(h.length * 4);
    for (let j = 1; j < nz - 1; j++)
      for (let i = 1, n = j * nx + 1; i < nx - 1; i++, n++) {
        const k = n * 4;
        out[k] = h[n];
        out[k + 1] = (h[n + 1] - h[n - 1]) * s;
        out[k + 2] = (h[n + nx] - h[n - nx]) * s;
        out[k + 3] = calm[n];
      }
    return out;
  }
}
