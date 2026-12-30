// The television: whatever moves or makes a sound.
import { TAU, smooth } from '../math.ts';
import { Shape, HOOP, block, rod } from './mesh.ts';
import type { Hull, Buoyancy } from '../world/body.ts';
import type { Viewport, Vec3, Vec2 } from '../math.ts';

const { sin, cos, min, PI } = Math;
export const PANE = [-0.072, 0.205, -0.18],
  VIEW = [0.196, 0.15]; // the middle of the glass, and half its size
export const KNOBS = [
  [0.224, 0.318],
  [0.224, 0.236],
]; // the next piece, and sound
const MID = 0.185; // how high the middle of the cabinet is
// The cabinet narrows toward the back: how far it has done so.
const back = (z: number) => smooth(-0.04, 0.18, z);
const EARS = [
  [-0.235, 0.56, 0.05],
  [0.205, 0.575, 0.04],
];

function shape() {
  const s = new Shape(),
    z = PANE[2],
    rim = 0.018,
    taper = ([x, y, z]: number[]) => {
      const k = back(z);
      return [x * (1 - 0.17 * k), MID + (y - MID) * (1 - 0.19 * k) - 0.02 * k, z];
    };
  s.box('CABINET', [0, MID, 0], [0.312, 0.225, 0.18], 0.016, { open: 'z-', bend: taper });
  // Its front, piece by piece, as a joiner would.
  const [x0, x1] = [PANE[0] - VIEW[0] - rim, PANE[0] + VIEW[0] + rim],
    [y0, y1] = [PANE[1] - VIEW[1] - rim, PANE[1] + VIEW[1] + rim],
    [l, r, b, t] = [-0.296, 0.296, MID - 0.209, MID + 0.209];
  s.front('CABINET', [l, y1], [r, t], z);
  s.front('CABINET', [l, b], [r, y0], z);
  s.front('CABINET', [l, y0], [x0, y1], z);
  s.front('CABINET', [x1, y0], [x1 + 0.016, y1], z);
  s.front('PANEL', [x1 + 0.016, 0.18], [r, y1], z);
  s.plate('SLATS', [x1 + 0.016, y0, z], [r - x1 - 0.016, 0, 0], [0, 0.18 - y0, 0], [0, 0, -1]);
  s.front('CABINET', [x0 - 0.012, y0 - 0.012], [x1 + 0.012, y1 + 0.012], z + 0.003);
  // The glass, and the trim round it.
  s.front(
    'GLASS',
    [PANE[0] - VIEW[0], PANE[1] - VIEW[1]],
    [PANE[0] + VIEW[0], PANE[1] + VIEW[1]],
    z - 0.0005,
  );
  s.frame('TRIM', PANE, VIEW, 0.034, z - 0.001, rim, 280);
  for (const [x, y] of KNOBS) {
    s.turned('DIAL', [x, y, z], [x, y, z - 0.024], () => 0.027, 1, 24);
    s.disc('DIAL', [x, y, z - 0.024], 0.027);
  }
  s.sheet(['DIAL', HOOP], 14, 6, TAU * 0.042, 0.056, (u, v) => {
    const w = TAU * u,
      a = (v * PI) / 2,
      m = [cos(w) * cos(a), sin(a), sin(w) * cos(a)];
    return {
      l: [m[0] * 0.042, 0.404 + m[1] * 0.032, 0.02 + m[2] * 0.042],
      m,
      T: [-sin(w), 0, cos(w)],
      B: [-cos(w) * sin(a), cos(a), -sin(w) * sin(a)],
    };
  });
  for (const p of EARS) s.rod('ANTENNA', [0, 0.425, 0.02], p, 0.0046);
  return s;
}

const lean = 0.03;
export default {
  shape,
  section: 2,
  at: [
    [0.3, 0.448, 0.16],
    [0.27, 0.372, 0.32],
  ],
  wide: 0.64,
  tall: 0.6,
  turn: [0, lean, -0.05] satisfies Vec3,
  ride: -0.035,
  under: 0.8,
  rises: [0.04, 0.52] satisfies Vec2,
  hull: [-0.32, 0.32, -0.05, 0.58, -0.21, 0.19] satisfies Hull,
  float: {
    r: 0.24,
    top: 0.41,
    spring: 2.7,
    drag: 3.0,
    slabs: [[0, 0, 0.312, 0.18, -0.04, 0.41]],
  } satisfies Buoyancy,
  fit({ w, h, narrow }: Pick<Viewport, 'w' | 'h' | 'narrow'>) {
    const [a, b] = VIEW,
      scale = min((h * (narrow ? 0.42 : 0.6)) / (2 * b), (w * (narrow ? 0.9 : 0.5)) / (2 * a));
    return {
      face: {
        down: lean,
        mark: [PANE[0], PANE[1], PANE[2] - 0.001] satisfies Vec3,
        size: [2 * a, 2 * b] satisfies Vec2,
        scale,
        middle: [w * (narrow ? 0.5 : 0.455), h * 0.5] satisfies Vec2,
      },
    };
  },
  solids: () => [
    ...[
      [-0.11, 0.07],
      [0.015, 0.055],
      [0.125, 0.055],
    ].map(([z, deep]) => {
      const k = back(z);
      return block([0, MID - 0.02 * k, z], [0.312 * (1 - 0.17 * k), 0.225 * (1 - 0.19 * k), deep]);
    }),
    ...EARS.map((p) => rod([0, 0.425, 0.02], p, 0.016)),
  ],
  lamp: { at: [PANE[0], PANE[1], PANE[2] - 0.01], facing: [0, 0, -1], power: 0.16 },
};
