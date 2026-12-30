// The birds and the stars, as ink and light in each cell of the sky: how much ink, its
// slant, its wingbeat, and starlight. And the shadow the birds throw on the water.
import { TAU, sq, smooth, rng } from '../math.ts';
import type { Landscape } from './land.ts';
import type { Light } from './day.ts';

const { cos, sin, exp, floor } = Math;
const random = rng(314157),
  gaussian = () => {
    // The generator can return 0 but not 1. The logarithm needs it the other way.
    const radius = Math.sqrt(-2 * Math.log(1 - random()));
    return Math.min(3.8, Math.max(-3.8, radius * sin(TAU * random())));
  };
// Birds share the same clocks and just fifteen wing speeds. Store each bird's
// fixed phase as sine and cosine, so a rotation at each speed serves the whole flock.
const COUNT = 12800,
  STATIONS = 256,
  PARTS = 7,
  LOW = 26,
  HIGH = 40;
const field = () => new Float64Array(COUNT),
  station = new Uint16Array(COUNT),
  rate = new Uint8Array(COUNT);
const along = field(),
  up = field(),
  depth = field(),
  wander = field(),
  scale = field(),
  between = field(),
  starY = field();
const cosWander = field(),
  sinWander = field(),
  cosBeat = field(),
  sinBeat = field();
const cosSlant = field(),
  sinSlant = field(),
  cosFlap = field(),
  sinFlap = field();
// Portrait uses the first 7,800 birds. If the phone turns, carry on from
// the same random seed so the rest are exactly where they would have been.
let made = 0;
function prepare(count: number) {
  for (; made < count; made++) {
    const i = made;
    const u = random(),
      v = gaussian(),
      d = gaussian(),
      w = random() * TAU,
      beat = random() * TAU;
    const slant = u * 18 + w,
      flap = beat + u * 4;
    along[i] = u;
    up[i] = v;
    depth[i] = d;
    wander[i] = w;
    rate[i] = LOW + ((random() * (HIGH - LOW + 1)) | 0);
    scale[i] = 0.55 + random() * 0.6 + (i % 41 === 0 ? 1.15 : 0);
    // Its two stations, and how far it lies between them.
    const at = u * STATIONS,
      j = floor(at);
    station[i] = ((i % 4) * (STATIONS + 1) + j) * PARTS;
    between[i] = at - j;
    cosWander[i] = cos(w);
    sinWander[i] = sin(w);
    cosBeat[i] = cos(beat);
    sinBeat[i] = sin(beat);
    cosSlant[i] = cos(slant);
    sinSlant[i] = sin(slant);
    cosFlap[i] = cos(flap);
    sinFlap[i] = sin(flap);
    starY[i] = 0.31 + 0.3 * cosWander[i] + 0.09 * v;
  }
}

// Four overlapping streams follow the same front at different depths. The flow is worked
// out at 256 stations, and the birds between two of them are carried by both.
const stream = new Float32Array((STATIONS + 1) * 4 * PARTS);
const flow = (n: number, f: number) => (1 - f) * stream[n] + f * stream[n + PARTS];
function gather(t: number, slow: number, portrait: boolean) {
  const cx = 0.49 + 0.082 * sin(slow * 2 + 0.5),
    cy = 0.275 + 0.045 * sin(slow * 3 - 0.35),
    width = (portrait ? 0.81 : 0.685) + 0.08 * cos(2 * slow);
  const roll = 0.5 + 0.5 * sin(slow * 3 + 0.4),
    bank = 0.55 * cos(slow * 2 + 0.75),
    aspect = portrait ? 0.82 : 1;
  for (let j = 0; j <= STATIONS; j++) {
    const u = j / STATIONS,
      swell = sin(Math.PI * u);
    const bend = (5.4 + 1.2 * sin(slow)) * u - 2 * slow + 0.56 * sin(t) + 0.52,
      twist = 10 * u + 3 * slow + sin(t) + 1,
      curl = 0.67 + 0.33 * cos(2 * slow + 3 * u);
    const radius = 0.023 + 0.03 * swell + 0.064 * exp(-sq((u - 0.44 - 0.14 * cos(3 * slow)) / 0.29)),
      turn = 9 * u + 2 * slow - 1.1 * sin(t);
    for (let g = 0; g < 4; g++) {
      const n = (g * (STATIONS + 1) + j) * PARTS,
        layer = g - 1.5,
        phase = bend + layer * 0.13,
        fold = twist + layer * 0.4;
      const x = cx + (u - 0.5) * width + 0.052 * sin(phase) * curl + 0.043 * cos(turn) * roll;
      const y = 0.081 * cos(phase) + 0.05 * cos(fold) + 0.047 * sin(turn) * roll;
      stream[n] = x + 0.029 * sin(24 * y + t) + layer * 0.025 * swell;
      stream[n + 1] =
        cy +
        aspect *
          (y + bank * 0.47 * (x - cx) + 0.022 * sin(18 * x - 2 * t) + layer * 0.028 * cos(fold) * swell);
      stream[n + 2] = 0.035 + 0.014 * swell + 0.017 * cos(turn);
      stream[n + 3] = radius * 0.26 * cos(fold);
      stream[n + 4] = aspect * radius * (0.51 + 0.2 * sin(fold));
      stream[n + 5] = aspect * radius * (0.44 + 0.24 * cos(phase));
      stream[n + 6] = -0.51 * sin(phase) - 0.37 * sin(fold);
    }
  }
}

export const SHADOW = [144, 64];
// The dome reads just the upper part of the page. A wing spans two rows.
export function flockRows(rows: number) {
  const high = Math.ceil(rows * 0.77);
  return Math.min(rows, high + (high & 1));
}
const fields = {
  along,
  up,
  depth,
  wander,
  scale,
  between,
  starY,
  cosWander,
  sinWander,
  cosBeat,
  sinBeat,
  cosSlant,
  sinSlant,
  cosFlap,
  sinFlap,
  station,
  rate,
};
type Birds = Record<keyof typeof fields | 'shadow', WebAssembly.Global<'i32'>> & {
  memory: WebAssembly.Memory;
  light(
    ink: number,
    cols: number,
    rows: number,
    count: number,
    stars: number,
    starDrift: number,
    s1: number,
    c1: number,
  ): void;
  fly(
    ink: number,
    cols: number,
    rows: number,
    count: number,
    t: number,
    banking: number,
    portrait: number,
    active: number,
    density: number,
    span: number,
    middle: number,
  ): void;
};

export function Flock(module?: WebAssembly.Module) {
  // Copy the fixed fields just once. The variable-size page follows them in memory.
  const fast =
    module && (new WebAssembly.Instance(module, { Math: { sin, cos, exp } }).exports as Birds);
  const start = fast?.memory.buffer.byteLength ?? 0;
  let copied = 0;
  let shadow = new Float32Array(SHADOW[0] * SHADOW[1]);
  const wingSin = new Float64Array(HIGH + 1),
    wingCos = new Float64Array(HIGH + 1);
  let cols: number, rows: number, ink: Float32Array<ArrayBuffer>, count: number, portrait: boolean;
  // Spread over the four nearest cells, so that a wing moves without snapping.
  // A star has no slant and adds only light.
  function put(k: number, w: number, much: number, slant?: number, flap = 0) {
    w *= much;
    if (slant === undefined) ink[k + 3] += w;
    else {
      ink[k] += w;
      ink[k + 1] += w * slant;
      ink[k + 2] += w * flap;
    }
  }
  function spread(x: number, y: number, much: number, slant?: number, flap = 0) {
    const gx = x * cols - 0.5,
      gy = y * rows - 0.5,
      ix = floor(gx),
      iy = floor(gy);
    if (ix < 0 || iy < 0 || ix >= cols - 1 || iy >= rows - 1) return false;
    const fx = smooth(0, 1, gx - ix),
      fy = smooth(0, 1, gy - iy),
      k = 4 * (iy * cols + ix),
      below = k + 4 * cols;
    put(k, (1 - fx) * (1 - fy), much, slant, flap);
    put(k + 4, fx * (1 - fy), much, slant, flap);
    put(below, (1 - fx) * fy, much, slant, flap);
    put(below + 4, fx * fy, much, slant, flap);
    return true;
  }
  return {
    get shadow() {
      return shadow;
    },
    get ink() {
      return ink;
    },
    resize(land: Pick<Landscape, 'cols' | 'rows' | 'ratio'>) {
      ({ cols, rows } = land);
      portrait = land.ratio <= 1;
      count = land.ratio < 1 ? 7800 : COUNT;
      prepare(count);
      const n = cols * rows * 4;
      if (fast) {
        if (copied < count) {
          const bytes = new Uint8Array(fast.memory.buffer);
          for (const name of Object.keys(fields) as (keyof typeof fields)[]) {
            const { buffer, byteOffset, byteLength } = fields[name].subarray(copied, count);
            bytes.set(new Uint8Array(buffer, byteOffset, byteLength), fast[name].value + byteOffset);
          }
          copied = count;
        }
        // Growing WebAssembly memory replaces the buffer, including the shadow's view.
        const more = start + n * Float32Array.BYTES_PER_ELEMENT - fast.memory.buffer.byteLength;
        if (more > 0) fast.memory.grow(Math.ceil(more / 65536));
        ink = new Float32Array(fast.memory.buffer, start, n);
        shadow = new Float32Array(fast.memory.buffer, fast.shadow.value, SHADOW[0] * SHADOW[1]);
      } else ink = new Float32Array(n);
    },
    fly({ roost, stars, starDrift, flight, banking }: Light) {
      const t = TAU * (flight % 3),
        s1 = sin(t),
        c1 = cos(t);
      ink.fill(0);
      shadow.fill(0);
      // The stars drift together, and each twinkles by itself.
      if (stars > 0 && fast) fast.light(start, cols, rows, count, stars, starDrift, s1, c1);
      else if (stars > 0)
        for (let i = 0; i < count; i += 5) {
          const shine = stars * (0.41 + 0.59 * sq(s1 * cosBeat[i] + c1 * sinBeat[i]));
          spread(
            along[i] * 1.2 - 0.1 + starDrift,
            starY[i] + 0.14 * starDrift * (along[i] - 0.5),
            shine,
          );
        }
      if (roost === 1) return;
      const active = sq(1 - roost),
        density = ((cols * rows) / count) * 0.157 * active,
        span = 0.49 - 0.23 * roost,
        middle = 0.395 + 0.155 * roost;
      if (fast)
        return fast.fly(start, cols, rows, count, t, banking, +portrait, active, density, span, middle);
      gather(t, banking, portrait);
      const s2 = sin(2 * t),
        c2 = cos(2 * t),
        s3 = sin(3 * t),
        c3 = cos(3 * t);
      for (let r = LOW; r <= HIGH; r++) {
        wingSin[r] = sin(r * t);
        wingCos[r] = cos(r * t);
      }
      for (let i = 0; i < count; i++) {
        const n = station[i],
          f = between[i];
        const run = c2 * cosWander[i] - s2 * sinWander[i],
          v = up[i] + 0.18 * run,
          z = depth[i] + 0.17 * (s3 * cosBeat[i] + c3 * sinBeat[i]);
        const x =
          0.307 +
          (flow(n, f) + v * flow(n + 2, f) + z * flow(n + 3, f) + 0.009 * run + 0.012 * depth[i] - 0.5) *
            span;
        const y =
          middle +
          (flow(n + 1, f) +
            v * flow(n + 4, f) +
            z * flow(n + 5, f) +
            0.008 * sin(wander[i] + 3 * t + v * 1.4) -
            0.28) *
            span;
        if (y > 0.66) continue;
        const flap = wingSin[rate[i]] * cosFlap[i] + wingCos[rate[i]] * sinFlap[i];
        const slant = flow(n + 6, f) + 0.28 * (s3 * cosSlant[i] + c3 * sinSlant[i]) + 0.19 * up[i];
        const much = density * scale[i] * (1.08 + 0.17 * depth[i]) * (0.89 - 0.22 * flap);
        if (!spread(x, y, much, slant, flap)) continue;
        const cx = (SHADOW[0] * x) | 0,
          cy = (92 * y) | 0;
        if (cx >= 0 && cx < SHADOW[0] && cy >= 0 && cy < SHADOW[1])
          shadow[cy * SHADOW[0] + cx] += 0.035 * active;
      }
    },
  };
}
