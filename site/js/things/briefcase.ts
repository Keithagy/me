// The briefcase: a letter about whoever made all this. It lies on its back with the handle
// toward us, and opens away from us. Inside is what one carries: paper, and something to
// write with.
import { Shape, block } from './mesh.ts';
import type { Hull, Buoyancy } from '../world/body.ts';
import type { Viewport, Vec3, Vec2 } from '../math.ts';
import type { Material } from './mesh.ts';

const { sin, cos, min, max, abs, PI } = Math;
export const CASE = [0.365, 0.24, 0.092],
  SEAM = 0.016; // half its width, half its depth, the top of its lid, and where it opens
const FOOT = -0.085,
  TRAY = -0.034,
  PAPER = -0.012; // its underside, its floor, and the height of the letter

function shape() {
  const s = new Shape(),
    [W, D, top] = CASE,
    r = 0.016,
    a = W - r,
    b = D - r;
  // Half of the case: a shell, and the lining inside it.
  const half = (
    leather: Material,
    lining: Material,
    y0: number,
    y1: number,
    floor: number,
    open: string,
  ) => {
    const upward = open === 'y+',
      lip = upward ? y1 : y0,
      lo = min(lip, floor),
      hi = max(lip, floor);
    s.box(leather, [0, (y0 + y1) / 2, 0], [W, (y1 - y0) / 2, D], r, { open });
    s.plate(lining, [-a, floor, -b], [2 * a, 0, 0], [0, 0, 2 * b], [0, upward ? 1 : -1, 0]);
    for (const e of [-1, 1]) {
      s.plate(lining, [-a, lo, e * b], [2 * a, 0, 0], [0, hi - lo, 0], [0, 0, -e]);
      s.plate(lining, [e * a, lo, -b], [0, 0, 2 * b], [0, hi - lo, 0], [-e, 0, 0]);
    }
  };
  half('LEATHER', 'LINING', FOOT, SEAM - 0.0003, TRAY, 'y+');
  half('LID', 'LIDLINING', SEAM + 0.0003, top, top - 0.014, 'y-');
  s.plate(
    'LIDLINING',
    [-a + 0.03, top - 0.019, 0.012],
    [2 * a - 0.06, 0, 0],
    [0, 0, b - 0.03],
    [0, -1, 0],
  ); // a pocket in the lid
  for (const e of [-1, 1]) {
    // The latches are half on the lid. The hinges are at the back.
    s.box('BRASS', [e * 0.205, SEAM - 0.02, -D - 0.005], [0.03, 0.014, 0.006], 0.002);
    s.box('LATCH', [e * 0.205, SEAM + 0.008, -D - 0.007], [0.018, 0.02, 0.006], 0.002);
    s.turned(
      'BRASS',
      [e * 0.21 - 0.035, SEAM, D - 0.003],
      [e * 0.21 + 0.035, SEAM, D - 0.003],
      () => 0.0185,
      1,
      12,
    );
    s.box('BRASS', [e * 0.094, SEAM - 0.02, -D - 0.006], [0.015, 0.013, 0.008], 0.002);
  }
  s.turned('LEATHER', [0.012 - W, SEAM, D - 0.003], [W - 0.012, SEAM, D - 0.003], () => 0.0165, 1, 12);
  const handle = (u: number) => {
    const w = PI * u,
      k = sin(w) ** 0.6;
    return [-0.094 * cos(w), SEAM - 0.02 - 0.004 * k, -D - 0.01 - 0.07 * k];
  };
  for (let i = 0; i < 14; i++)
    s.turned('DARK', handle(i / 14), handle((i + 1) / 14), () => 0.0135, 1, 10);
  // Loose paper under the letter, a few envelopes, and a pen.
  const loose = (x: number, z: number, w: number, d: number, y: number, t: number) => {
    const c = cos(t),
      n = sin(t),
      U = [w * c, 0, w * n],
      V = [-d * n, 0, d * c];
    s.plate('PAPER', [x - (U[0] + V[0]) / 2, PAPER + y, z - (U[2] + V[2]) / 2], U, V, [0, 1, 0]);
  };
  loose(-0.02, 0.006, 0.3, 0.395, -0.006, 0.035);
  loose(0.016, -0.004, 0.3, 0.395, -0.0045, -0.028);
  loose(0.262, 0.04, 0.235, 0.118, -0.012, 1.5);
  loose(0.258, 0.028, 0.235, 0.118, -0.008, 1.63);
  loose(0.264, 0.034, 0.235, 0.118, -0.004, 1.555);
  s.turned(
    'DARK',
    [-0.262, -0.012, -0.13],
    [-0.236, -0.012, 0.075],
    (u) => 0.0072 - 0.0012 * abs(u - 0.5),
    1,
    10,
  );
  s.turned(
    'BRASS',
    [-0.2625, -0.012, -0.134],
    [-0.2655, -0.012, -0.158],
    (u) => 0.0058 * (1 - u * 0.82),
    1,
    10,
  );
  s.turned('BRASS', [-0.2445, -0.0045, 0.01], [-0.237, -0.0045, 0.07], () => 0.0018, 1, 6);
  // Two sheets of the letter, as squares, to be stretched. The one on top goes to the back.
  for (const part of ['NEXT', 'LETTER'] as const)
    s.sheet([part], 24, 1, 1, 1, (u, v) => ({
      l: [u - 0.5, PAPER - (part === 'NEXT' ? 0.0012 : 0), v - 0.5],
      m: [0, 1, 0],
      T: [1, 0, 0],
      B: [0, 0, 1],
    }));
  return s;
}
const lidAt = (t: number) => {
  const h = (CASE[2] - SEAM) / 2,
    c = cos(t),
    n = sin(t);
  return block([0, SEAM + h * c + CASE[1] * n, CASE[1] + h * n - CASE[1] * c], [CASE[0], h, CASE[1]], t);
};

const lean = -0.1;
export default {
  shape,
  section: 3,
  cased: true,
  at: [
    [0.835, 0.66, 0.205],
    [0.72, 0.845, 0.44],
  ],
  wide: 0.73,
  tall: 0.2,
  turn: [0, lean, -0.03] satisfies Vec3,
  ride: 0.05,
  under: 0.42,
  rises: [0.12, 0.64] satisfies Vec2,
  hull: [-0.365, 0.365, -0.085, 0.1, -0.33, 0.24] satisfies Hull,
  float: {
    r: 0.24,
    top: 0.1,
    spring: 3.3,
    drag: 3.5,
    slabs: [[0, 0, 0.365, 0.24, -0.085, 0.092]],
  } satisfies Buoyancy,
  fit({ w, h, narrow }: Pick<Viewport, 'w' | 'h' | 'narrow'>) {
    // An ordinary upright sheet.
    const H = h * (narrow ? 0.74 : 0.76),
      W = min(w * (narrow ? 0.88 : 0.6), H / 1.28),
      k = H / W,
      across = min(0.315, 0.405 / k),
      letter: Vec2 = [across, across * k];
    return {
      letter,
      face: {
        down: PI / 2 + lean,
        mark: [0, PAPER, 0] satisfies Vec3,
        size: letter,
        scale: W / across,
        middle: [w / 2, h * (narrow ? 0.55 : 0.565)] satisfies Vec2,
      },
    };
  },
  solids: (_near: number, ajar: number) => [
    block([0, (SEAM + FOOT) / 2, 0], [CASE[0], (SEAM - FOOT) / 2, CASE[1]]),
    block([0, -0.006, -CASE[1] - 0.04], [0.11, 0.018, 0.045]),
    lidAt(ajar),
  ],
};
