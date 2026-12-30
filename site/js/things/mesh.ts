// Surfaces. A thing is made of patches: rectangles, bent if need be, that know how long and
// how wide they are and which way they run. That is what lets the shader draw a line along
// each edge and catch the light just inside it. Where two patches meet there is a narrow
// one along the corner, so that no edge is ever quite sharp.
//
// Lengths are the thing's own: x to the right, y up, z away from us, the waterline near 0.
import { TAU, add, cross, normal } from '../math.ts';
import type { Vector } from '../math.ts';

export type Material = keyof typeof PAINT;
type Girth = (at: number) => number;
type Bend = (point: number[]) => number[];
interface Vertex {
  l: Vector;
  m: Vector;
  T: Vector;
  B: Vector;
}
export type Solid = ReturnType<typeof block>;

const { sin, cos, hypot, min, max, abs, PI } = Math;

// What there is, by material, and its one flat colour. Those without one carry a picture.
export const PAINT = {
  COVER: [0.335, 0.205, 0.255],
  LEAVES: [0.8, 0.74, 0.63],
  SPINE: [0.245, 0.15, 0.19],
  PAGES: null,
  TURNING: null,
  CARD: [0.86, 0.83, 0.79],
  PHOTO: null,
  METAL: [0.52, 0.54, 0.61],
  DECK: [0.52, 0.54, 0.61],
  BEZEL: [0.13, 0.14, 0.18],
  SCREEN: null,
  CABINET: [0.5, 0.315, 0.215],
  PANEL: [0.3, 0.235, 0.22],
  SLATS: [0.66, 0.52, 0.38],
  TRIM: [0.62, 0.56, 0.5],
  DIAL: [0.8, 0.72, 0.58],
  ANTENNA: [0.46, 0.46, 0.52],
  GLASS: null,
  LEATHER: [0.56, 0.345, 0.215],
  LID: [0.56, 0.345, 0.215],
  LINING: [0.5, 0.42, 0.36],
  LIDLINING: [0.5, 0.42, 0.36],
  BRASS: [0.84, 0.65, 0.37],
  LATCH: [0.84, 0.65, 0.37],
  DARK: [0.29, 0.165, 0.125],
  PAPER: [0.86, 0.81, 0.7],
  LETTER: null,
  NEXT: null,
};
export const PART = Object.fromEntries(Object.keys(PAINT).map((name, i) => [name, i]));
// How a patch is rounded: not at all; all the way round, so that only its ends are edges;
// or from one side to the other, with no edges.
export const FLAT = 0,
  HOOP = 1,
  ROUND = 2;
// A vertex: place, normal, along the patch, across it, where it is on it, how large the
// patch is, which material, and how it is rounded.
export const VERTEX = [3, 3, 3, 3, 4, 2];

export class Shape {
  spare?: number;
  data: number[] = [];
  index: number[] = [];
  count = 0;
  // A patch W long and H wide, from a function of (0 to 1 along, 0 to 1 across).
  sheet(
    [part, kind = FLAT]: [Material, number?],
    nu: number,
    nv: number,
    W: number,
    H: number,
    f: (s: number, t: number) => Vertex,
  ) {
    const base = this.count;
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const s = i / nu,
          t = j / nv,
          { l, m, T, B } = f(s, t);
        this.data.push(...l, ...m, ...T, ...B, s * W, t * H, W, H, PART[part], kind);
        this.count++;
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = base + j * (nu + 1) + i,
          b = a + nu + 1;
        this.index.push(a, a + 1, b, a + 1, b + 1, b);
      }
  }
  // A flat one, from a corner along two of its sides.
  plate(
    part: Material,
    o: Vector,
    U: Vector,
    V: Vector,
    m: Vector,
    { nu = 1, nv = 1, bend = (p) => p }: { nu?: number; nv?: number; bend?: Bend } = {},
  ) {
    const T = normal(U),
      B = normal(V);
    this.sheet([part], nu, nv, hypot(...U), hypot(...V), (s, t) => ({
      l: bend(add(add(o, U, s), V, t)),
      m,
      T,
      B,
    }));
  }
  // One that faces us, or up, from one corner to the other. It runs along its longer side.
  front(part: Material, [x0, y0]: Vector, [x1, y1]: Vector, z: number) {
    const w = x1 - x0,
      h = y1 - y0;
    if (w >= h) this.plate(part, [x0, y0, z], [w, 0, 0], [0, h, 0], [0, 0, -1]);
    else this.plate(part, [x0, y0, z], [0, h, 0], [w, 0, 0], [0, 0, -1]);
  }
  top(part: Material, [x0, z0]: Vector, [x1, z1]: Vector, y: number) {
    const w = x1 - x0,
      d = z1 - z0;
    if (w >= d) this.plate(part, [x0, y, z0], [w, 0, 0], [0, 0, d], [0, 1, 0]);
    else this.plate(part, [x0, y, z0], [0, 0, d], [w, 0, 0], [0, 1, 0]);
  }
  // A block: its middle, half its size, and how much is taken off its corners. `open` names
  // the sides that are left for something else, such as 'z-'.
  box(
    part: Material,
    c: Vector,
    h: Vector,
    r: number,
    { open = '', bend = (p) => p }: { open?: string; bend?: Bend } = {},
  ) {
    const at = (...v: [number, number][]) =>
      v.reduce((p, [k, i]) => p.map((q, j) => (j === i ? q + k : q)), [0, 0, 0]);
    for (let a = 0; a < 3; a++)
      for (const s of [-1, 1]) {
        if (open.includes('xyz'[a] + (s < 0 ? '-' : '+'))) continue;
        const [U, V] = [0, 1, 2].filter((i) => i !== a).sort((i, j) => h[j] - h[i]),
          u = h[U] - r,
          v = h[V] - r;
        this.plate(
          part,
          add(c, at([s * h[a], a], [-u, U], [-v, V])),
          at([2 * u, U]),
          at([2 * v, V]),
          at([s, a]),
          { nu: U === 2 ? 10 : 1, nv: V === 2 ? 10 : 1, bend },
        );
      }
    // A strip along each edge.
    for (const [a, b, d] of [
      [0, 1, 2],
      [0, 2, 1],
      [1, 2, 0],
    ])
      for (const s of [-1, 1])
        for (const t of [-1, 1]) {
          const L = h[d] - r,
            from = at([s * h[a], a], [t * (h[b] - r), b], [-L, d]),
            to = at([s * (h[a] - r), a], [t * h[b], b], [-L, d]),
            o = add(c, from),
            U = at([2 * L, d]),
            V = add(to, from, -1),
            T = normal(U),
            B = normal(V),
            m = normal(at([s, a], [t, b]));
          this.sheet([part, ROUND], d === 2 ? 10 : 1, 1, 2 * L, hypot(...V), (p, q) => ({
            l: bend(add(add(o, U, p), V, q)),
            m,
            T,
            B,
          }));
        }
    // And a small face closes each corner.
    for (const s of [-1, 1])
      for (const t of [-1, 1])
        for (const u of [-1, 1]) {
          const [A, B, C] = [0, 1, 2].map((i) =>
              bend(
                add(
                  c,
                  [s, t, u].map((k, j) => k * (h[j] - (j === i ? 0 : r))),
                ),
              ),
            ),
            m = normal([s, t, u]),
            T = normal(add(B, A, -1));
          this.sheet([part], 1, 1, r * 1.41, r * 1.22, (p, q) => ({
            l: add(
              add(add(A, B, p), A, -p).map((v) => v * (1 - q)),
              C,
              q,
            ),
            m,
            T,
            B: cross(m, T),
          }));
        }
  }
  // Anything turned on a lathe between two places. `girth` is how thick it is, from 0 to 1 along it.
  turned(part: Material, a: Vector, b: Vector, girth: Girth, nu: number, nv: number) {
    const along = add(b, a, -1),
      L = hypot(...along),
      T = normal(along),
      P = normal(cross(T, abs(T[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])),
      Q = cross(P, T);
    this.sheet([part, HOOP], nu, nv, L, TAU * girth(0.5), (s, t) => {
      const w = TAU * t,
        r = girth(s),
        slope = (girth(min(1, s + 0.01)) - girth(max(0, s - 0.01))) / (0.02 * L),
        out = add(
          P.map((v) => v * cos(w)),
          Q,
          sin(w),
        );
      return {
        l: add(add(a, along, s), out, r),
        m: normal(add(out, T, -slope)),
        T,
        B: add(
          P.map((v) => -v * sin(w)),
          Q,
          cos(w),
        ),
      };
    });
  }
  // A thin rod always turns its one side to you. It has no normal, and is given one as it is drawn.
  rod(part: Material, a: Vector, b: Vector, r: number) {
    const along = add(b, a, -1);
    this.sheet([part, ROUND], 1, 1, hypot(...along), 2 * r, (s) => ({
      l: add(a, along, s),
      m: [0, 0, 0],
      T: normal(along),
      B: [r, 0, 0],
    }));
  }
  // A disc in rings, a little domed.
  disc(part: Material, [x, y, z]: Vector, r: number) {
    this.sheet([part], 48, 1, TAU * r, r, (s, t) => {
      const w = TAU * s;
      return {
        l: [x + cos(w) * r * (t + 0.001), y + sin(w) * r * (t + 0.001), z],
        m: normal([cos(w) * 0.6 * t, sin(w) * 0.6 * t, -1]),
        T: [-sin(w), cos(w), 0],
        B: [cos(w), sin(w), 0],
      };
    });
  }
  // A band of some width round a rectangle with round corners, facing us.
  frame(
    part: Material,
    [cx, cy]: Vector,
    [hx, hy]: Vector,
    r: number,
    z: number,
    wide: number,
    n: number,
  ) {
    const a = hx - r,
      b = hy - r,
      arc = (PI / 2) * r,
      runs = [2 * b, arc, 2 * a, arc, 2 * b, arc, 2 * a, arc],
      all = runs.reduce((p, q) => p + q);
    const from = [
      [hx, -b],
      [a, b],
      [a, hy],
      [-a, b],
      [-hx, b],
      [-a, -b],
      [-a, -hy],
      [a, -b],
    ];
    this.sheet([part, ROUND], n, 1, all, wide, (s, t) => {
      let d = s * all,
        i = 0;
      while (i < 7 && d > runs[i]) {
        d -= runs[i];
        i++;
      }
      const bent = i % 2,
        w = ((i >> 1) * PI) / 2 + (bent ? d / r : 0),
        B = [cos(w), sin(w), 0],
        T = [-sin(w), cos(w), 0],
        k = bent ? [r * B[0], r * B[1]] : [T[0] * d, T[1] * d];
      return {
        l: add([cx + from[i][0] + k[0], cy + from[i][1] + k[1], z], B, t * wide),
        m: [0, 0, -1],
        T,
        B,
      };
    });
  }
}

// ---- Where something is, for a hand to find it. Blocks and rods stand in for the real
// surfaces and are never far from them. Each says how far along a line of sight it is.
// Each part also says how far it can reach from the thing's middle in any direction.
export function block(c: Vector, h: Vector, lean = 0) {
  const k = cos(lean),
    n = sin(lean),
    flat = (x: number, y: number, z: number) => [x, y * k + z * n, z * k - y * n];
  function hit(o: Vector, d: Vector) {
    const p = flat(o[0] - c[0], o[1] - c[1], o[2] - c[2]),
      q = lean ? flat(d[0], d[1], d[2]) : d;
    let near = 0,
      far = Infinity;
    for (let i = 0; i < 3; i++) {
      if (abs(q[i]) < 1e-9) {
        if (abs(p[i]) > h[i]) return Infinity;
        continue;
      }
      const a = (-h[i] - p[i]) / q[i],
        b = (h[i] - p[i]) / q[i];
      near = max(near, min(a, b));
      far = min(far, max(a, b));
      if (near >= far) return Infinity;
    }
    return near;
  }
  hit.radius = hypot(...flat(c[0], c[1], c[2]).map((v, i) => abs(v) + h[i]));
  return hit;
}
export function rod(a: Vector, b: Vector, r: number) {
  const u = add(b, a, -1),
    by = (p: Vector, q: Vector) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2],
    C = by(u, u);
  function hit(o: Vector, d: Vector) {
    const w = add(o, a, -1),
      A = by(d, d),
      B = by(d, u),
      D = by(d, w),
      E = by(u, w);
    const s = max(0, min(1, (A * E - B * D) / max(1e-9, A * C - B * B))),
      t = (s * B - D) / A;
    return t > 0 && hypot(...add(add(w, d, t), u, -s)) < r ? t - r : Infinity;
  }
  hit.radius = max(hypot(...a), hypot(...b)) + 2 * r; // within r of the rod, then r towards the eye
  return hit;
}
