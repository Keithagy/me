// The album opens flat. One surface runs from edge to edge, so a photograph can
// cross the fold. Its proportions follow the window it will be read in.
import { clamp, smooth } from '../math.ts';
import { Shape, block } from './mesh.ts';
import type { Hull, Buoyancy } from '../world/body.ts';
import type { Viewport, Vec3, Vec2 } from '../math.ts';

const { sin, cos, min, max, abs, PI } = Math;
export const LEAF = 0.5,
  DEEP = 0.385,
  PAGE = 0.04; // width, depth and height of a page
const BOARD = 0.545,
  HEAD = 0.211,
  STRIPS = 14;
// How high the pages stand, some way from the spine: like wings, until they are read. The
// shader has the same curve, and lets them stir a little (bend.glsl).
export const arch = (x: number, flat: number) => {
  const u = min(1, abs(x) / LEAF);
  return PAGE + (1 - flat) * (0.62 * u * (1 - u) ** 2 + 0.017 * smooth(0.5, 1, u));
};

function shape() {
  const s = new Shape(),
    z = DEEP / 2,
    X = [2 * LEAF, 0, 0],
    Z = [0, 0, DEEP];
  s.box('COVER', [0, -0.006, 0], [BOARD, 0.009, HEAD], 0.004);
  s.box('SPINE', [0, -0.004, 0], [0.018, 0.01, HEAD + 0.002], 0.003);
  s.plate('PAGES', [-LEAF, 1, -z], X, Z, [0, 1, 0], { nu: 4 * STRIPS, nv: 8 });
  for (const side of [-1, 1]) {
    s.plate('LEAVES', [-LEAF, 0, side * z], X, [0, 1, 0], [0, 0, side], { nu: 4 * STRIPS });
    s.plate('LEAVES', [side * LEAF, 0, -z], Z, [0, 1, 0], [side, 0, 0], { nu: 8 });
  }
  s.spare = s.index.length; // what comes after this is only there while a page is being turned
  s.plate('TURNING', [0, 0, -z], [LEAF, 0, 0], Z, [0, 1, 0], { nu: 48, nv: 10 });
  return s;
}

const lean = -0.56;
export default {
  shape,
  section: 0,
  // Where it is on the page once you have arrived and how wide, on a wide page and on a narrow one.
  at: [
    [0.262, 0.765, 0.4],
    [0.42, 0.665, 0.74],
  ],
  wide: 1.3,
  tall: 0.2,
  turn: [0, lean, 0.05] satisfies Vec3,
  rises: [0.24, 0.76] satisfies Vec2,
  // How it is made to fit a page, how high it rides, how deep it waits, and how it is read.
  fit({ w, h, narrow }: Pick<Viewport, 'w' | 'h' | 'narrow'>) {
    const portrait = narrow && w < 660;
    const side = max(14, w * (portrait ? 0.055 : narrow ? 0.045 : 0.028)),
      foot = max(14, h * 0.03),
      top = h * (narrow ? 0.14 : 0.09),
      W = w - 2 * side,
      H = h - top - foot,
      across = 2 * LEAF;
    const deep = clamp((H / W) * across, 0.36, portrait ? 1.52 : narrow ? 1.34 : 0.62),
      tall = deep / DEEP,
      scale = min(W / across, H / deep);
    // High enough for its near edge to be out of the water, and deep enough for its far edge to be under.
    const ride = (sin(-lean) * deep) / 2 - cos(lean) * PAGE + 0.02;
    return {
      deep,
      solids: (near: number) => strips(deep, near),
      ride,
      under: ride + sin(-lean) * HEAD * tall + 0.2,
      hull: [-BOARD, BOARD, -0.02, 0.1, -0.22 * tall, 0.22 * tall] satisfies Hull,
      float: {
        r: 0.45,
        top: 0.1,
        spring: 3.4,
        drag: 3.5,
        slabs: [[0, 0, BOARD, HEAD * tall, -0.015, 0.095]],
      } satisfies Buoyancy,
      face: {
        down: PI / 2 + lean,
        mark: [0, PAGE, 0] satisfies Vec3,
        size: [across, deep] satisfies Vec2,
        scale,
        middle: [
          w / 2,
          portrait ? h / 2 : narrow ? top + H / 2 : h - foot - (deep * scale) / 2,
        ] satisfies Vec2,
      },
    };
  },
};
// One strip for each pair of facets, down into the hollow at the fold.
const strips = (deep: number, near: number) => [
  block([0, -0.006, 0], [BOARD, 0.009, (HEAD * deep) / DEEP]),
  ...[-1, 1].flatMap((side) =>
    Array.from({ length: STRIPS }, (_, i) => {
      const wide = LEAF / (2 * STRIPS),
        x = side * wide * (2 * i + 1),
        high = arch(x, near) / 2;
      return block([x, high, 0], [wide, high, deep / 2]);
    }),
  ),
];

// Two photographs that have come out of it: how far across and away from it, yaw and roll.
export const LOOSE = [
  [0.78, 0.6, -0.3, 0.12],
  [0.8, 0.15, 0.3, -0.05],
].map(([x, z, yaw, roll], i) => ({
  x,
  z,
  size: 1.38,
  turn: [yaw, -0.09, roll * 0.6] satisfies Vec3,
  ride: 0.014,
  under: 0.3,
  rises: [0.24, 0.76] satisfies Vec2,
  hull: [-0.1, 0.1, -0.02, 0.02, -0.12, 0.12] satisfies Hull,
  layer: i,
  float: {
    r: 0.1,
    top: 0.003,
    spring: 5.0,
    drag: 4.2,
    slabs: [[0, 0, 0.092, 0.108, -0.003, 0.003]],
  } satisfies Buoyancy,
  shape() {
    const s = new Shape(),
      y = 0.0028;
    s.box('CARD', [0, 0, 0], [0.092, y, 0.108], 0.0012);
    s.top('PHOTO', [-0.076, -0.06], [0.076, 0.092], y + 0.0004);
    return s;
  },
  solids: () => [block([0, 0, 0], [0.092, 0.006, 0.108])],
}));
