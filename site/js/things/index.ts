// The four things in the water, in the order of the page's sections, and the two loose
// photographs beside the album.
import album, { LOOSE, LEAF, PAGE, DEEP } from './album.ts';
import laptop, { LEANS, HINGE, SIZE, TUBE, KEYS, PAD } from './laptop.ts';
import television, { PANE, VIEW } from './television.ts';
import briefcase, { CASE, SEAM } from './briefcase.ts';
import { PAINT, PART } from './mesh.ts';

export const THINGS = [album, laptop, television, briefcase] as const;
export const ALBUM = 0,
  LAPTOP = 1,
  TELEVISION = 2,
  BRIEFCASE = 3;
export { LOOSE };
// What the shaders need to know about them.
export const measures = {
  LEAF,
  PAGE,
  DEEP,
  LEANS,
  HINGE,
  SIZE,
  TUBE,
  KEYS,
  PAD,
  PANE,
  VIEW,
  CASE,
  SEAM,
  ...PART,
};
export const paints = Object.values(PAINT).map((p) => p || [1, 1, 1]);

export function fitted(size: Parameters<typeof album.fit>[0]) {
  return [
    { ...album, ...album.fit(size) },
    { ...laptop, ...laptop.fit(size) },
    { ...television, ...television.fit(size) },
    { ...briefcase, ...briefcase.fit(size) },
  ] as const;
}
