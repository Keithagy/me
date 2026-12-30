// What is on the things: prints of the pages that will lie over them (proof.ts), the loose
// photographs, and whatever is on the television.
import { picture, shown, undrawn } from './screen.ts';
import type { Graphics, Program, Target } from './gpu.ts';

type Feed = (HTMLImageElement | HTMLVideoElement) & { frames?: number };
export type Printing = ReturnType<typeof Prints>;

const LEAVES = 8,
  CARD = 384;
export function Prints({ gl, texture, write, shrink, program, target, cover }: Graphics) {
  texture('leaves', { w: 4, h: 4, layers: LEAVES });
  texture('photos', { w: CARD, h: CARD, layers: 2, mip: true });
  for (const name of ['screenPrint', 'letterPrint', 'nextPrint'])
    texture(name, { w: 1, h: 1, mip: true });
  texture('feed', { w: 1, h: 1, mip: true });
  texture('film', { format: 'RGBA16F', w: 4, h: 4, mip: true });

  // ---- The album. The pages that lie open, and those on either side, each have a layer.
  // `lift` is how flat the pictures on one are.
  const pool = Array.from({ length: LEAVES }, (_, layer) => ({ layer, key: '', used: 0, lift: 0 }));
  let turn = 0,
    wide = 0,
    high = 0;
  // Another window, or another album, starts again.
  function size(w: number, h: number) {
    if (w !== wide || h !== high)
      texture('leaves', { w: (wide = w), h: (high = h), layers: LEAVES, mip: true });
    for (const l of pool) l.key = '';
  }
  function leaf(key: string) {
    const l = pool.find((l) => l.key === key);
    if (l) l.used = ++turn;
    return l;
  }
  // Whatever has gone unasked for longest gives up its place.
  function lay(key: string, lift: number, make: (w: number, h: number) => HTMLCanvasElement) {
    const l = leaf(key) || pool.reduce((a, b) => (a.used <= b.used ? a : b));
    Object.assign(l, { key, lift, used: ++turn });
    write('leaves', make(wide, high), l.layer);
  }
  // ---- A whole sheet, and an instant photograph: the middle of one, square
  const sheet = (name: string, canvas: HTMLCanvasElement) => write(name, canvas);
  const easel = Object.assign(document.createElement('canvas'), { width: CARD, height: CARD });
  function photo(n: number, img: HTMLImageElement) {
    const w = img.naturalWidth,
      h = img.naturalHeight,
      s = Math.min(w, h);
    easel.getContext('2d')!.drawImage(img, (w - s) / 2, (h - s) / 2, s, s, 0, 0, CARD, CARD);
    write('photos', easel, n);
  }
  // ---- The television
  const programs = new Map<string, Program | null>(),
    glass: { size: string; feed?: Feed | null; target?: Target; key?: string | null } = { size: '' };
  function compiled(draw: string, name: string) {
    if (!programs.has(draw)) {
      let made = null;
      // One that does not work leaves its screen dark, and nothing else.
      try {
        made = program(picture(draw)).check();
      } catch (error) {
        undrawn(name, error);
      }
      programs.set(draw, made);
    }
    return programs.get(draw);
  }
  // `shape` is the width of the glass over its height. From far off a small picture will do.
  function show(
    { name, draw = '', feed }: { name: string; draw?: string; feed?: Feed | null },
    { shape, near, time, loud }: { shape: number; near: number; time: number; loud: number },
  ) {
    const high = near > 0 ? 1024 : 512,
      wide = Math.round((high * shape) / 4) * 4,
      size = [wide, high].join();
    const is = !feed
        ? 0
        : feed instanceof HTMLVideoElement
          ? feed.videoWidth / feed.videoHeight
          : feed.naturalWidth / feed.naturalHeight,
      dark = feed ? !(is > 0) || (feed instanceof HTMLVideoElement && feed.readyState < 2) : !draw;
    if (glass.size !== size) {
      glass.target?.drop();
      texture('film', { format: 'RGBA16F', w: wide, h: high });
      Object.assign(glass, { size, target: target(['film']), key: null });
    }
    // A film that is only looking for its place keeps what it last showed.
    if (feed && dark && glass.feed === feed) return;
    glass.feed = feed ?? null;
    // A photograph is drawn once, and a film once for each of its frames.
    const key = dark ? 'dark' : feed && [feed.src.slice(-80), feed.frames, shape].join();
    if (key && key === glass.key) return;
    glass.key = key ?? null;
    const p = !dark && compiled(feed ? shown : draw, name);
    if (p && feed) write('feed', feed);
    glass.target!.draw(() => {
      if (!p) {
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        return;
      }
      p.use({
        time,
        loud,
        near,
        px: 2 / high,
        frame: [shape, 1],
        cover: feed ? [Math.min(1, is / shape), Math.min(1, shape / is)] : [1, 1],
      });
      cover();
    });
    shrink('film');
  }
  return { size, leaf, lay, sheet, photo, show };
}
