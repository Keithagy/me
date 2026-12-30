// The land, for a window of a given shape: how many cells there are, what the ground and
// the water are like in each, how marks are joined into larger ones, and the hills.
// None of it changes while the window does not.
import { sq, mix, unit, smooth, rng, noise, grain } from '../math.ts';
import { HORIZON, SUN } from './day.ts';

// The water goes on below the landing page's last row, for when you walk out over it.
export const MORE = 1.35;

// The colours of the sky and of the water from top to bottom, at dusk and at noon.
const COLOURS = [
  [
    [0, 32, 49, 78],
    [0.19, 86, 116, 148],
    [0.34, 153, 177, 186],
    [0.54, 236, 208, 186],
    [0.77, 255, 176, 127],
    [1, 223, 99, 83],
  ],
  [
    [0, 35, 86, 135],
    [0.34, 99, 159, 191],
    [0.72, 170, 207, 213],
    [1, 239, 225, 194],
  ],
  [
    [0, 224, 138, 105],
    [0.1, 217, 161, 139],
    [0.29, 144, 135, 140],
    [0.49, 71, 100, 120],
    [0.67, 29, 67, 88],
    [1, 8, 25, 36],
  ],
  [
    [0, 166, 192, 190],
    [0.3, 80, 151, 161],
    [0.67, 30, 101, 119],
    [1, 9, 42, 60],
  ],
];
function colourAt(stops: number[][], v: number) {
  let j = 1;
  while (stops[j][0] < v) j++;
  const a = stops[j - 1],
    b = stops[j];
  return [1, 2, 3].map((k) => mix(a[k], b[k], (v - a[0]) / (b[0] - a[0])));
}
function tones(rows: number) {
  const out = new Float32Array(16 * rows);
  for (let j = 0; j < rows; j++) {
    const y = (j + 0.5) / rows,
      at = [unit(y / HORIZON), unit((y - HORIZON) / (1 - HORIZON))];
    COLOURS.forEach((stops, k) => out.set(colourAt(stops, at[k >> 1]), 16 * j + 4 * k));
  }
  return out;
}

// Marks on the water are laid in irregular courses, which keeps the surface from crawling:
// single ones along the far bank, joined into wider ones toward you. For each cell: its
// place in its mark, how wide the mark is, and its sign (0 when it is a single cell and
// may choose) plus a number of its own between 0 and 1.
function courses(cols: number, rows: number, more: number) {
  const out = new Float32Array(cols * more * 4),
    random = rng(2824),
    first = Math.floor(HORIZON * rows) & ~1;
  for (let k = 0; k < out.length; k += 4) {
    out[k + 2] = 1;
    out[k + 3] = random() * 0.999;
  }
  for (let y = first; y + 1 < more; y += 2)
    for (let x = 0; x < cols;) {
      const depth = Math.max(0, (y - HORIZON * rows) / (rows * (1 - HORIZON))),
        large = x + 4 <= cols && random() < 0.8 * smooth(0.34, 0.97, depth);
      const w = large ? 4 : Math.min(cols - x, 1 + Math.floor(1.96 * smooth(0, 0.58, depth) + random()));
      const sign = 1 + (random() < 0.77 ? 0 : random() < 0.58 ? 2 : 3);
      if (w > 1)
        for (let j = 0; j < 2; j++)
          for (let i = 0; i < w; i++) {
            const k = ((y + j) * cols + x + i) * 4;
            out[k] = i;
            out[k + 1] = large ? j : 0;
            out[k + 2] = w;
            out[k + 3] += sign;
          }
      x += w;
    }
  return out;
}

export function survey(w: number, h: number) {
  const ratio = w / h,
    n = Math.round(Math.min(405, Math.max(155, w / 3.85)));
  const cols = Math.round(Math.max(1.06 * n, Math.min(1.18 * n, Math.sqrt(96000 * ratio)))),
    rows = Math.round(cols / ratio),
    more = Math.floor(rows * MORE);
  // Two grains, a fine noise, and how shallow the water is.
  const ground = new Float32Array(cols * more * 4);
  for (let j = 0, k = 0; j < more; j++)
    for (let i = 0; i < cols; i++, k += 4) {
      const x = (i + 0.5) / cols,
        y = (j + 0.5) / rows,
        v = (y - HORIZON) / (1 - HORIZON),
        slow = grain(x * 3 * ratio, 6 * y + 0.55 * noise(x * 3, y * 4));
      ground[k] = grain(x * 6 * ratio + 1.5, y * 45 + 3 * noise(x * 3, y * 4));
      ground[k + 1] = slow;
      ground[k + 2] = noise(x * 34 * ratio, 160 * y);
      if (v > -0.16)
        ground[k + 3] =
          0.84 *
          smooth(0.61, 0.72, grain(7 * x + v, 21 * v + 2.5 * slow) + 0.45 * sq(2 * x - 1) + 0.13 * v) *
          smooth(0, 0.43, Math.abs((x - SUN) * ratio)) *
          smooth(1.35, 1, v);
    }
  // Four ranges of hills, and then the bank, with nearer headlands at the sides.
  const hills = new Float32Array(cols * 8);
  for (let c = 0; c < cols; c++) {
    const x = c / cols,
      X = (c + 0.5) / cols,
      side = smooth(0.07, 0.58, Math.abs(x - SUN));
    for (let j = 0; j < 4; j++) {
      const hill =
        grain(x * 7 + 30 * j, 31 * j + 2) + 0.037 * noise(x * 83, 91 * j) + 0.02 * noise(x * 297, 7);
      hills[c * 4 + j] =
        HORIZON -
        (0.033 - 0.008 * j + side * 0.081 + sq(x) * x * 0.061) * (0.46 + hill * 1.18) * (1 - j * 0.11) +
        0.005 * j;
    }
    hills[4 * (c + cols)] =
      HORIZON -
      0.011 +
      0.026 * sq(2 * X - 1) +
      0.035 * (grain(9 * X, 2.1) - 0.5) +
      0.004 * (noise(63 * X, 14) - 0.5);
  }
  return {
    w,
    h,
    ratio,
    cols,
    rows,
    more,
    ground,
    hills,
    courses: courses(cols, rows, more),
    tones: tones(rows),
  };
}

export type Landscape = ReturnType<typeof survey>;
