export type Vector = readonly number[];
export type Vec2 = [x: number, y: number];
export type Matrix = readonly [Vec3, Vec3, Vec3];
export type Vec3 = [x: number, y: number, z: number];
export type Rect = [x: number, y: number, width: number, height: number];
export interface Viewport {
  w: number;
  h: number;
  ratio: number;
  narrow: boolean;
}
// Small tools, and the one grain of noise that everything here is made from.
export const TAU = Math.PI * 2;
export const sq = (x: number) => x * x;
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
export const unit = (x: number) => clamp(x, 0, 1);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
  const x = unit((v - a) / (b - a));
  return x * x * (3 - 2 * x);
};

// The same numbers every time, so that the place is the same place.
export const rng = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
export const samples = new Float32Array(65536);
for (let i = 0, random = rng(748186); i < samples.length; i++) samples[i] = random();
export function noise(x: number, y: number) {
  const i = Math.floor(x),
    j = Math.floor(y),
    a = i & 255,
    b = (i + 1) & 255,
    c = (j & 255) * 256,
    d = ((j + 1) & 255) * 256;
  const f = x - i,
    g = y - j,
    u = f * f * (3 - 2 * f),
    v = g * g * (3 - 2 * g);
  return mix(mix(samples[c + a], samples[c + b], u), mix(samples[d + a], samples[d + b], u), v);
}
export const grain = (x: number, y: number) =>
  0.52 * noise(x, y) +
  0.27 * noise(x * 2.1 + 9.1, y * 2.1) +
  0.14 * noise(x * 4.4, y * 4.4) +
  0.07 * noise(x * 9.3 + 22, y * 9.3);

// Places and directions are [x, y, z], and a way of turning is three rows of a matrix.
export const xyz = (component: (i: 0 | 1 | 2) => number): Vec3 => [
  component(0),
  component(1),
  component(2),
];
export const add = (a: Vector, b: Vector, k = 1) => xyz((i) => a[i] + b[i] * k);
export const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vector, b: Vector): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const normal = (a: Vector) => {
  const n = Math.hypot(...a) || 1;
  return xyz((i) => a[i] / n);
};
export const apply = (m: Matrix, v: Vector) => xyz((i) => dot(m[i], v));
export const across = (m: Matrix, v: Vector) =>
  xyz((k) => m[0][k] * v[0] + m[1][k] * v[1] + m[2][k] * v[2]);

// A smooth path through key frames [x, y], level at both ends.
export function path(keys: [number, number][]) {
  const slope = keys.map(([x, y], i) => {
    if (!i || i === keys.length - 1) return 0;
    const a = (y - keys[i - 1][1]) / (x - keys[i - 1][0]),
      b = (keys[i + 1][1] - y) / (keys[i + 1][0] - x);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (x: number) => {
    let i = 1;
    while (i < keys.length - 1 && x > keys[i][0]) i++;
    const [a, p] = keys[i - 1],
      [b, q] = keys[i],
      t = unit((x - a) / (b - a)),
      s = 1 - t;
    return (
      s * s * (1 + 2 * t) * p +
      t * t * (3 - 2 * t) * q +
      (b - a) * s * t * (s * slope[i - 1] - t * slope[i])
    );
  };
}
