// The reeds, and the fireflies among them. Every blade stands at its own place in the
// shallows, so they are passed like anything else that is near, and hidden by whatever
// stands in front of them. There are three kinds: those on the near bank, which are
// composed as a drawing on the landing page and then stood in the water where they were
// drawn; a low fringe round where you arrive; and a bed down each side of the channel.
import { TAU, clamp, rng } from '../math.ts';
import { FOCAL, HOME, camera } from './camera.ts';
import type { Camera } from './camera.ts';
import type { Viewport } from '../math.ts';

interface Blade {
  root: number[];
  bend: number[];
  tip: number[];
  sway: number;
  phase: number[];
  taper: number;
  side: number;
  shine: number;
  deep: number;
  tone: number;
  from: number;
  to: number;
  seed?: number;
  angle?: number;
  kind?: number;
}

const { min, atan2 } = Math;
const random = rng(1710),
  five = () => [random(), random(), random(), random(), random()];
const BANK = Array.from({ length: 372 }, five),
  FRINGE = Array.from({ length: 112 }, five),
  BED = Array.from({ length: 168 }, five);
// A few fireflies, each tied to a reed on the bank: which, how far up it, how often it
// lights, and when.
const GLINTS = [
  [123, 0.91, 6, 0.24],
  [160, 0.81, 5, 0.68],
  [200, 0.58, 7, 0.51],
  [235, 0.83, 6, 0.87],
  [270, 0.62, 5, 0.03],
  [289, 0.76, 7, 0.29],
  [322, 0.88, 5, 0.99],
  [353, 0.56, 6, 0.37],
  [357, 0.97, 7, 0.74],
];

// The numbers the shader is given for each blade: its root (x, y, z) and width; the bend of
// it and its tip; how far it sways, when, and how it tapers; which side the light is on,
// how much it catches, how far off it was drawn, and how much air is in front of it; its
// shade, where that begins and ends; and its seed head: how long, which way, and which kind.
export const REED = [4, 4, 4, 4, 4, 2],
  FLY = [3, 3, 2];
export const KINDS = 8; // of seed head

// `seat` is the camera where you arrive, and `free(x,z)` whether nothing else is there.
export function plant(
  { w, h, ratio }: Pick<Viewport, 'w' | 'h' | 'ratio'>,
  seat: Camera,
  free: (x: number, z: number, narrow?: boolean) => boolean,
) {
  const home = camera(HOME, 0, ratio),
    L = min(h, w * 1.1),
    narrow = ratio < 0.95,
    all: number[][] = [],
    flies: number[][] = [];
  // From a point on the landing page to the place it would be, this far off.
  const lift = (x: number, y: number, far: number) => {
    const d = home.out(x / w, y / h),
      k = far / d[2];
    return [d[0] * k, 1 + d[1] * k, HOME[2] + far];
  };
  // How much a pixel of the landing page is, there.
  const pixel = (place: number[]) => home.on(place)[2] / (FOCAL * h);
  function blade({
    root,
    bend,
    tip,
    sway,
    phase,
    taper,
    side,
    shine,
    deep,
    tone,
    from,
    to,
    seed = 0,
    angle = 0,
    kind = 0,
  }: Blade) {
    const far = home.on(bend)[2],
      haze = 0.8 * (1 - deep / 11) ** 1.25;
    all.push([
      ...root,
      0.0038 * L * pixel(bend),
      bend[0],
      bend[1],
      tip[0],
      tip[1],
      sway,
      ...phase,
      taper,
      side,
      shine,
      far,
      haze,
      tone,
      from,
      to,
      seed,
      angle,
      kind,
    ]);
  }

  BANK.forEach(([a, b, c, d, e], i) => {
    const side = i % 3 ? 1 : -1,
      far = 2.25 - i / (BANK.length - 1),
      deep = min(11, Math.floor((i * 12) / BANK.length));
    const x = w * (side === 1 ? 1 - 0.37 * a : 0.2 * a),
      y = h * (1.03 + 0.03 * d),
      height = L * (side === 1 ? 0.285 : 0.245) * (0.27 + 0.85 * b) * (1 - a * 0.88),
      reach = height * (0.54 + e * 0.8),
      dx = (-0.27 * side + e * 0.97 - 0.41) * reach;
    const tip = lift(x + dx, y - height, far),
      k = pixel(tip),
      seeded = c < 0.21 && height > 40;
    blade({
      root: lift(x, y, far),
      bend: lift(x + dx * 0.21, y - height * 0.78, far),
      tip,
      sway: 0.034 * reach * k,
      phase: [(7 * x) / w, 0.62 * d - (16 * x) / w],
      taper: c,
      side,
      shine: 0.55 + 0.45 * e,
      deep,
      tone: d < 0.24 ? 1.2 : a < 0.5 ? 1 : 0.82,
      from: lift(w / 2, h * 0.7, far)[1],
      to: lift(w / 2, h, far)[1],
      seed: seeded ? 0.26 * height * k : 0,
      angle: atan2(dx * 0.62, height * 0.4),
      kind: i % KINDS,
    });
    const fly = GLINTS.find((g) => g[0] === i);
    if (!fly) return;
    const [, s, rate, when] = fly;
    flies.push([
      ...lift(x + dx * s * (0.42 + 0.58 * s), y - height * s * (1.56 - 0.56 * s), far),
      L * k * 0.013,
      i % TAU,
      home.on(tip)[2],
      rate,
      when,
    ]);
  });

  FRINGE.forEach(([a, tall, c, , lean], i) => {
    const side = i % 2 ? 1 : -1,
      out = a * a,
      z = 1.34 - (0.4 * i) / FRINGE.length,
      d = seat.out(side > 0 ? 1.05 - 0.21 * out : 0.21 * out - 0.05, 0.9),
      x = (d[0] * z) / d[2];
    if (!free(x, z)) return;
    const H = (1 - (z - HOME[2]) * 0.262) * (0.35 + 0.65 * tall) * (1 - 0.55 * out),
      push = (-side * 0.1 + (lean - 0.5) * 0.16) * H * 2;
    blade({
      root: [x, 0, z],
      bend: [x + push * 0.21, H * 0.78, z],
      tip: [x + push, H, z],
      sway: 0.024 * H,
      phase: [5 * out * side, -9 * lean],
      taper: c,
      side,
      shine: 0.55 + 0.45 * lean,
      deep: 9,
      tone: 1,
      from: H,
      to: 0,
    });
  });

  // They are tallest at the edge of the view, and never as tall as the eye. On a narrow page
  // there is only room for a few, and none in front of anything.
  BED.forEach(([a, tall, c, d, lean], i) => {
    if (narrow && i % 6 > 1) return;
    const side = i % 2 ? 1 : -1,
      out = a ** 1.7,
      z = 4.3 - 2.55 * (i / BED.length) ** 0.8,
      x = (side * (0.55 - (z < 2.9 ? 0.055 : 0.115) * out) * ratio * z) / FOCAL;
    if (!free(x, z, narrow)) return;
    const seeded = d < 0.4,
      H = min(seeded ? 0.8 : 0.93, (0.4 + 0.56 * tall) * (1 - 0.42 * out)),
      push = (-side * 0.13 + (lean - 0.5) * 0.24) * H;
    blade({
      root: [x, 0, z],
      bend: [x + push * 0.24, H * 0.74, z],
      tip: [x + push, H, z],
      sway: 0.016 * H,
      phase: [3 * x + z, -9 * lean],
      taper: c,
      side,
      shine: 0.7 + 0.4 * lean,
      deep: clamp(Math.floor(3 + (8 * (4.3 - z)) / 2.6), 0, 11),
      tone: 1,
      from: 0.8,
      to: 0,
      seed: seeded ? 0.17 * H : 0,
      angle: atan2(push * 0.76, H * 0.26) - side * 0.22,
      kind: i % KINDS,
    });
  });

  // Those furthest away are drawn first.
  all.sort((a, b) => b[2] - a[2]);
  return {
    blades: new Float32Array(all.flat()),
    count: all.length,
    flies: new Float32Array(flies.flat()),
    lights: flies.length,
    stroke: L,
  };
}

// The seed heads: a stalk and its seeds in one colour, and the edge of each that the light
// catches in another. A strip of kinds, each a third as wide as it is tall.
export function seedHeads(size = 320) {
  const wide = Math.round(size / 3),
    canvas = Object.assign(document.createElement('canvas'), { width: wide * KINDS, height: size }),
    ctx = canvas.getContext('2d')!,
    n = size / 1.4;
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (let kind = 0; kind < KINDS; kind++) {
    ctx.setTransform(n, 0, 0, n, (kind + 0.5) * wide, size - 0.12 * n);
    const body = new Path2D(),
      stalk = new Path2D(),
      edge = new Path2D();
    stalk.moveTo(0, 0.1);
    stalk.lineTo(0, -1);
    for (let j = 0; j < 33; j++) {
      const v = j / 33,
        drift = Math.sin(v * 423 + kind * 61.7),
        side = j % 2 ? 1 : -1,
        reach = side * (0.09 + 0.054 * drift) * (1 - v * v),
        y = -(v + 0.11 + 0.081 * Math.cos(j * 58));
      stalk.moveTo(0, -v);
      stalk.quadraticCurveTo(0.35 * reach, y + 0.069, reach, y);
      body.moveTo(reach, y);
      body.ellipse(reach, y, 0.021, 0.055, side * 0.38, 0, TAU);
      if (side === 1) {
        edge.moveTo(reach + 0.006, y + 0.02);
        edge.lineTo(reach + 0.034, y - 0.05);
      }
    }
    ctx.fillStyle = ctx.strokeStyle = '#f00';
    ctx.lineWidth = 0.013;
    ctx.fill(body);
    ctx.stroke(stalk);
    ctx.strokeStyle = '#0f0';
    ctx.lineWidth = 0.015;
    ctx.stroke(edge);
  }
  return canvas;
}
