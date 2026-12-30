// The one camera. Lengths are in units of the eye's height above the water: x is to
// the right, y is up, and z is away from us.
//
// It always faces the far bank, so wherever you go the horizon is the same horizon and
// every row of the water is level. And because the eye is 1 above the water, anything
// lower than that stays below the horizon from everywhere.
import { dot, xyz, type Vec3, type Vector, type Rect } from '../math.ts';

export const FOCAL = 1.2;
export const REST = Math.atan(0.18 / FOCAL); // how far down the horizon is on the page when you look straight ahead
export const HOME: Vec3 = [0, 1, -1.5]; // where the landing page is seen from

export function camera(eye: Vec3, pitch: number, ratio: number) {
  const a = REST - pitch,
    c = Math.cos(a),
    s = Math.sin(a),
    side: Vec3 = [1, 0, 0],
    ahead: Vec3 = [0, s, c],
    over: Vec3 = [0, c, -s];
  return {
    eye,
    pitch,
    side,
    ahead,
    over,
    focal: FOCAL,
    // From a point on the page (0 to 1 each way, from the top left) to a direction, and back
    // from a place to a point on the page and how far ahead it is.
    out(this: void, x: number, y: number) {
      const p = (x - 0.5) * ratio,
        q = 0.5 - y,
        n = Math.hypot(p, q, FOCAL);
      return xyz((i) => (side[i] * p + over[i] * q + ahead[i] * FOCAL) / n);
    },
    on(this: void, place: Vector): Vec3 {
      const r = place.map((v, i) => v - eye[i]),
        Z = dot(ahead, r);
      return [0.5 + (FOCAL * dot(side, r)) / (Z * ratio), 0.5 - (FOCAL * dot(over, r)) / Z, Z];
    },
  };
}

// The part of the page that a box can touch, given its eight corners. Whatever of it is
// behind us is cut off first. Nothing if all of it is.
export function bounds(cam: Camera, corners: Vector[]): Rect | null {
  const NEAR = 0.05,
    seen = corners.map(cam.on),
    x: number[] = [],
    y: number[] = [],
    reach = ([a, b]: Vector) => {
      x.push(a);
      y.push(b);
    };
  for (let k = 0; k < 8; k++) {
    if (seen[k][2] >= NEAR) reach(seen[k]);
    for (const j of [k ^ 1, k ^ 2, k ^ 4])
      if (seen[k][2] < NEAR && seen[j][2] > NEAR) {
        const t = (NEAR - seen[k][2]) / (seen[j][2] - seen[k][2]);
        reach(cam.on(corners[k].map((v, i) => v + (corners[j][i] - v) * t)));
      }
  }
  return x.length ? [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] : null;
}

export type Camera = ReturnType<typeof camera>;
