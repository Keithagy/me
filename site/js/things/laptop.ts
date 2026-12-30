// The laptop: programs.
import { add } from '../math.ts';
import { Shape, VERTEX, block } from './mesh.ts';
import type { Hull, Buoyancy } from '../world/body.ts';
import type { Viewport, Vec3, Vec2 } from '../math.ts';
import type { Material } from './mesh.ts';

const { sin, cos, min, max } = Math;
export const LEANS = 0.27; // how far back its screen leans
export const HINGE = [0, 0.026, 0.125],
  SIZE = [0.285, 0.195]; // where it folds, and half the size of the lid
export const TUBE = [0.262, 0.17]; // half the size of the screen
export const KEYS = [0.252, -0.03, 0.098],
  PAD = [0.085, -0.1885, 0.0465]; // half as wide, where, and half as deep
// A place on the screen, from its middle: across, and up along it.
export const onScreen = (a: number, b: number): Vec3 => [
  a,
  HINGE[1] + (b + SIZE[1]) * cos(LEANS) + 0.007 * sin(LEANS),
  HINGE[2] + (b + SIZE[1]) * sin(LEANS) - 0.007 * cos(LEANS),
];

function shape() {
  const s = new Shape(),
    c = cos(LEANS),
    n = sin(LEANS),
    y = 0.024;
  s.box('METAL', [0, 0.012, -0.07], [SIZE[0], 0.012, 0.192], 0.005, { open: 'y+' });
  s.top('DECK', [0.005 - SIZE[0], -0.257], [SIZE[0] - 0.005, 0.117], y); // the keys are drawn on it
  s.turned('METAL', [-0.262, 0.022, 0.12], [0.262, 0.022, 0.12], () => 0.017, 1, 10);
  // The lid is made lying in its own plane and then stood up.
  const from = s.data.length,
    z = 0.007,
    face = (part: Material, [u, v]: number[], z: number) =>
      s.plate(part, [-u, -v, z], [2 * u, 0, 0], [0, 2 * v, 0], [0, 0, 1]);
  s.box('METAL', [0, 0, 0], [...SIZE, z], 0.004, { open: 'z+' });
  face(
    'BEZEL',
    SIZE.map((v) => v - 0.004),
    z,
  );
  face('SCREEN', TUBE, z + 0.0006);
  const up = (v: number[]) => [v[0], v[1] * c + v[2] * n, v[1] * n - v[2] * c],
    stride = VERTEX.reduce((a, b) => a + b),
    d = s.data;
  for (let i = from; i < d.length; i += stride)
    for (let j = 0; j < 4; j++) {
      const v = d.slice(i + j * 3, i + j * 3 + 3);
      (j ? up(v) : add(HINGE, up([v[0], v[1] + SIZE[1], v[2]]))).forEach((x, k) => {
        d[i + j * 3 + k] = x;
      });
    }
  return s;
}

const lean = -0.09,
  lid = [0, HINGE[1] + SIZE[1] * cos(LEANS), HINGE[2] + SIZE[1] * sin(LEANS)];
export default {
  shape,
  section: 1,
  at: [
    [0.6, 0.47, 0.2],
    [0.715, 0.475, 0.46],
  ],
  wide: 0.6,
  tall: 0.415,
  turn: [0, lean, 0.035] satisfies Vec3,
  ride: 0.004,
  under: 0.46,
  rises: [0.18, 0.72] satisfies Vec2,
  hull: [-0.29, 0.29, -0.01, 0.42, -0.27, 0.25] satisfies Hull,
  float: {
    r: 0.26,
    top: 0.4,
    spring: 3.8,
    drag: 3.6,
    slabs: [
      [0, -0.07, 0.285, 0.192, 0, 0.024],
      [0, 0.178, 0.285, 0.055, 0.02, 0.4],
    ],
  } satisfies Buoyancy,
  fit({ w, h, narrow }: Pick<Viewport, 'w' | 'h' | 'narrow'>) {
    // On a narrow page the window shows only the middle of a wider screen, from its top.
    const [a, b] = TUBE,
      side = max(14, w * 0.028),
      top = h * (narrow ? 0.16 : 0.1),
      H = h * (narrow ? 1 : 0.9) - top;
    const scale = narrow
        ? max(H / (2 * b), w / (2 * a)) * 1.02
        : min(H / (2 * b), (w - 2 * side) / (2 * a)),
      size: Vec2 = narrow ? [w / scale, H / scale] : [2 * a, 2 * b];
    return {
      face: {
        down: LEANS + lean,
        mark: onScreen(0, narrow ? b - size[1] / 2 : 0),
        size,
        scale,
        middle: [w / 2, top + H / 2] satisfies Vec2,
      },
    };
  },
  solids: () => [block([0, 0.012, -0.07], [SIZE[0], 0.016, 0.192]), block(lid, [...SIZE, 0.01], LEANS)],
  // What is written on it is what it shines with.
  lamp: { at: onScreen(0, 0), facing: [0, sin(LEANS), -cos(LEANS)], power: 0.3 },
};
