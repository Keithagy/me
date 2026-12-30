// In passing. The page opens on an estuary. Scrolling walks out through the reeds and
// looks down, and out of the near water come an album, a laptop, a television and a
// briefcase. Nothing is labelled. Light from the sun or the moon shows behind whatever can
// be opened.
//
// This file puts the parts together, and keeps the time.
import { mix, smooth, unit, apply, rng } from './math.ts';
import { bounds } from './world/camera.ts';
import { hour } from './world/day.ts';
import { survey } from './world/land.ts';
import { Flock } from './world/flock.ts';
import birds from './world/birds.as';
import waves from './world/waves.as';
import { parallel } from './draw/parallel.ts';
import { plant } from './world/reeds.ts';
import { THINGS, ALBUM, LAPTOP, TELEVISION, BRIEFCASE } from './things/index.ts';
import { TUBE } from './things/laptop.ts';
import { Scene, CELL } from './draw/scene.ts';
import { Prints } from './draw/prints.ts';
import { Album } from './pages/album.ts';
import { Desk } from './pages/desk.ts';
import { Television } from './pages/show.ts';
import { Letter } from './pages/letter.ts';
import { Afloat } from './afloat.ts';
import { Journey, LENGTH, TIP } from './journey.ts';
import { Address, named } from './address.ts';
import { Hand } from './hand.ts';
import type { Host, Page, Destination } from './pages/page.ts';
import type { Printing } from './draw/prints.ts';

const { min, max, round, sin, exp } = Math,
  root = document.documentElement,
  stage = document.querySelector('main')!,
  canvas = stage.querySelector('canvas')!;
const motion = matchMedia('(prefers-reduced-motion: reduce)'),
  calm = () => motion.matches;
// This many pixels at the edge of every page are left as they are drawn on its thing. What
// is written is laid over the rest.
const RIM = 5;

// ---- What there is ---------------------------------------------------------------------
// The page itself has all of it, written out to be read. Each thing takes what is its own
// from there, and lays it out.
// Refilled in setup after the initial GPU allocation and every context restoration.
let printing: Printing;
const sections = THINGS.map(({ section }) =>
  document.querySelector<HTMLElement>(`section[data-thing="${section}"]`),
);
function hold<T extends Page>(
  i: number,
  make: (section: HTMLElement, host: Host, prints: () => Printing) => T,
): (T & Page) | null {
  const section = sections[i];
  return (
    section &&
    make(
      section,
      {
        calm,
        here: () => journey.here === i,
        facing: () => journey.here === i && !journey.passage,
        hide: () => uncover(-1),
        show: () => {
          uncover(i);
          focus();
        },
        moved: () => {
          if (journey.here === i) address.set('replace');
        },
        changed: () => stale(i),
      },
      () => printing,
    )
  );
}
const holds = [
  hold(ALBUM, Album),
  hold(LAPTOP, Desk),
  hold(TELEVISION, Television),
  hold(BRIEFCASE, Letter),
] as const;
const names = sections.map((s) => s?.querySelector('h2')!.textContent || ''),
  set = holds[TELEVISION];
holds.forEach((h, i) => {
  if (h) {
    h.el.classList.add('held');
    h.el.inert = true;
    h.el.setAttribute('role', 'region');
    h.el.setAttribute('aria-label', names[i]);
    document.body.append(h.el);
  }
});
const album = holds[ALBUM];
// The same calculations are available in TypeScript when WebAssembly or
// its vector instructions aren't available.
function compile(bytes: Uint8Array<ArrayBuffer>) {
  try {
    return new WebAssembly.Module(bytes);
  } catch {
    return undefined;
  }
}
const birdModule = compile(birds),
  waterModule = compile(waves);
let background: ReturnType<typeof parallel>;
const afloat = new Afloat(holds.map(Boolean), album?.loose.map(Boolean) || [], waterModule),
  journey = new Journey(afloat),
  address = Address(journey, holds),
  flock = Flock(birdModule);
const site = {
  journey,
  afloat,
  holds,
  names,
  calm,
  visit,
  leave,
  lean,
  pause,
  ready: false,
  reading: false,
  narrow: false,
};
const hand = Hand(stage, site);
let gl: WebGL2RenderingContext,
  scene: ReturnType<typeof Scene>,
  land: ReturnType<typeof survey>,
  shot: ReturnType<typeof hour>,
  w = 0,
  h = 0,
  elapsed = 0,
  clock = 0,
  frames = 0,
  lit = [0, 0, 0, 0];

// ---- Going to things and coming back ------------------------------------------------------
let returning = -1,
  byKey = false;
function go(to: number) {
  const from = journey.here;
  if (from >= 0 && !journey.closer) holds[from]?.print?.();
  if (from !== to) {
    hand.drop();
    set?.hush();
  }
  uncover(-1);
  if (!calm()) return journey.go(to);
  // For whoever has asked for less motion nothing flies: one view gives way to the other.
  dissolve();
  journey.jump(to);
  arrive();
}
function dissolve() {
  frames = 0;
  render();
  const was = Object.assign(document.createElement('canvas'), {
    className: 'was',
    width: canvas.width,
    height: canvas.height,
  });
  was.getContext('2d')!.drawImage(canvas, 0, 0);
  document.querySelector('.was')?.remove();
  was.addEventListener('animationend', () => was.remove());
  document.body.append(was);
}
function arrive() {
  const { here } = journey;
  if (here !== BRIEFCASE) holds[BRIEFCASE]?.away();
  if (here >= 0) {
    if (holds[here]?.still !== false) uncover(here);
    focus();
  } else if (returning >= 0 && byKey) {
    const b = hand.buttons[returning];
    b.style.visibility = 'visible';
    b.focus({ preventScroll: true });
  }
  if (here < 0) returning = -1;
}
const focus = () => {
  const h = holds[journey.here];
  if (!h) return;
  (h.scroller || h.el).focus({ preventScroll: true });
};
// Lays a page exactly over its print, or takes the one there is away.
let over = -1,
  since = 0;
function uncover(i: number) {
  if (over >= 0 && over !== i) {
    const h = holds[over]!;
    h.el.classList.remove('shown');
    h.el.inert = true;
    h.live?.(false);
  }
  over = i;
  if (i < 0) return;
  const page = holds[i]!,
    { el } = page,
    { scale, rect } = journey.face(i),
    was = afloat.faces[i];
  if (i === ALBUM) el.classList.toggle('closer', !!journey.closer);
  el.style.transform = journey.closer
    ? `translate(${rect[0] - was.rect[0]}px,${rect[1] - was.rect[1]}px) scale(${scale / was.scale})`
    : '';
  since = performance.now();
  el.classList.add('shown');
  el.inert = false;
  page.live?.(true);
}
// Whatever changes on a page is printed again when there is a moment to spare, and at the
// latest when you turn away from it.
const old = new Set<number>();
let spare: ReturnType<typeof setTimeout>;
function stale(i: number) {
  old.add(i);
  clearTimeout(spare);
  spare = setTimeout(() => {
    if (site.ready && !journey.passage)
      for (const i of old) {
        old.delete(i);
        holds[i]?.print?.();
      }
  }, 60);
}
// Leans in to a picture, whose middle goes to the middle of the page, or back.
function lean(img: Element | null) {
  if (img) {
    album?.stay();
    const r = img.getBoundingClientRect(),
      {
        scale,
        rect: [x, y, wide, high],
      } = afloat.faces[ALBUM],
      room = site.narrow ? 0.995 : 0.93,
      k = min((w * room) / r.width, (h * room) / r.height);
    const cx = w / 2 - (r.left + r.width / 2 - x - wide / 2) * k,
      cy = h / 2 - (r.top + r.height / 2 - y - high / 2) * k;
    journey.closer = {
      scale: scale * k,
      rect: [cx - (wide * k) / 2, cy - (high * k) / 2, wide * k, high * k],
    };
  } else if (journey.closer) journey.closer = null;
  else return;
  uncover(-1);
  if (calm()) {
    dissolve();
    journey.jump(ALBUM);
    arrive();
  } else journey.go(ALBUM);
}
// Goes to a thing, and to a place in it.
function visit(i: number, place?: Destination | null, key = false) {
  const first = journey.here < 0;
  byKey = key;
  if (place != null) holds[i]?.go(place);
  if (!playing) pause();
  if (journey.here === i) return;
  journey.closer = null;
  // Pressed on the way out, before everything has come up: the walk is finished too.
  if (first) scrollTo(0, root.scrollHeight);
  go(i);
  // Only what was opened from the water can go back to it. Whoever came by a link is taken
  // there without leaving the page.
  if (first) address.set('push', { open: true });
  else address.set('replace');
}
function leave() {
  if (journey.here < 0) return;
  if (journey.closer) return lean(null);
  returning = journey.here;
  if (address.opened) history.back();
  else {
    go(-1);
    address.set('replace');
  }
}
// Goes where the address says.
function follow() {
  const { name, state } = address.now,
    [i, place] = address.find(name, state.page) || [-1];
  if (state.read) return read(true, document.getElementById(name.split(/[/:]/)[0]));
  if (site.reading) read(false);
  if (i < 0 || !place) {
    if (journey.here >= 0) {
      journey.closer = null;
      returning = journey.here;
      go(-1);
    }
    return;
  }
  byKey = false;
  holds[i]?.go(place);
  if (journey.here === i) return;
  journey.closer = null;
  if (journey.at < LENGTH) {
    journey.at = LENGTH;
    scrollTo(0, root.scrollHeight);
  }
  go(i);
}
addEventListener('popstate', () => {
  if (site.ready) follow();
});
addEventListener('click', (e) => {
  if (!(e.target instanceof Element)) return;
  const link = e.target.closest<HTMLAnchorElement>('a[href^="#"]');
  if (!link || !site.ready) return;
  const to = address.find(named(link.hash));
  if (link.classList.contains('read')) {
    e.preventDefault();
    address.set('push', { read: true });
    read(true, journey.here >= 0 && document.getElementById(holds[journey.here]!.name.split('/')[0]));
  } else if (!site.reading && to) {
    e.preventDefault();
    visit(...to);
    address.set('replace');
  }
});
// Puts the scene away, or brings it back. Without it this is an ordinary page, with
// everything written out in full.
const water = Object.assign(document.createElement('button'), {
  className: 'return',
  type: 'button',
  textContent: 'Back to the water',
});
water.addEventListener('click', () => history.back());
document.body.append(water);
function read(on: boolean, place?: HTMLElement | null | false) {
  site.reading = on;
  set?.hush();
  set?.rest();
  // Whoever is reading has the players to themselves, and the scene has them back after.
  for (const el of document.querySelectorAll<HTMLMediaElement>('audio,video')) {
    el.pause();
    el.muted = !on && el.localName === 'video';
  }
  root.className = on ? 'reading' : 'scene';
  if (on) {
    (place || document.body).scrollIntoView();
    water.focus({ preventScroll: true });
  } else {
    resize();
    scrollTo(0, journey.at > 0.5 ? root.scrollHeight : 0);
  }
  resume();
}

// ---- One moment of it --------------------------------------------------------------------
function render(live = false) {
  if (!land || gl.isContextLost()) return;
  const { view, near, here, passage, walked } = journey,
    { bodies, faces, things } = afloat,
    up = afloat.risen(walked);
  afloat.sink();
  shot = hour(elapsed, w / h, calm());
  // From out on the water the flock is a glimpse, and with the horizon out of view the sky
  // only needs an occasional look.
  if (frames % (view.out(0.5, 0)[1] < -0.01 ? 16 : walked > 0.95 ? 2 : 1) === 0) {
    if (live && background?.flying) scene.sky(shot, background.fly(shot));
    else {
      flock.fly(shot);
      scene.sky(shot, flock);
    }
  }
  // How near each is to where it would be read, by distance alone.
  faces.forEach(({ scale, mark }, i) => {
    const b = bodies[i],
      Z = near[i] > 0 ? view.on(b.put(mark))[2] : 0;
    b.close =
      Z < 0.03
        ? 0
        : smooth(0.44, 0.88, (view.focal * h * b.size) / scale / Z) * smooth(0.2, 0.9, near[i]);
    b.covered = over === i && i !== TELEVISION && !journey.closer && performance.now() - since > 300;
  });
  const idle =
    !passage &&
    !journey.closer &&
    frames % 4 === 0 &&
    journey.still &&
    (here === ALBUM || bodies.every((b) => Math.abs(b.vy) < 0.02));
  const {
    turning = false,
    open = [-1, -1, -1, -1],
    flat_ = [0, 0, 0, 0],
    bend = 0,
    curl = 0,
    crease = 1,
  } = (site.ready && album?.look(idle, journey.at > 0)) || {};
  bodies[ALBUM].turning = turning;
  const awake =
    set?.look({
      visible: walked > 0 || bodies[TELEVISION].murk,
      close: here === TELEVISION && (!passage || passage.t > passage.long * 0.5),
      near: bodies[TELEVISION].close,
      reading: near[TELEVISION],
      time: clock,
    }) || 0;
  // The two screens light what is in front of them.
  const lamps = ([LAPTOP, TELEVISION] as const).map((i) => {
    const { at, facing, power } = things[i].lamp,
      b = bodies[i];
    return { at: [...b.put(at), power * b.size ** 2 * up[i]], facing: apply(b.pose, facing) };
  });
  const {
      scale,
      rect: [, , , high],
    } = faces[LAPTOP],
    half = high / 2 / scale,
    warm = [255, 168, 92],
    pale = [250, 236, 205],
    cold = [118, 160, 205];
  // Paper is dimmer at night.
  for (const i of [ALBUM, BRIEFCASE])
    if (here === i) holds[i]!.el.style.filter = `brightness(${(1 - 0.3 * shot.night).toFixed(3)})`;
  scene.draw({
    cam: view,
    stood: journey.stood,
    shot,
    clock,
    pond: afloat.pond,
    bodies,
    width: w,
    height: h,
    rim: RIM,
    moving: journey.speed.map((v) => v / 75),
    open,
    flat_,
    leaf: [bend, near[ALBUM], things[ALBUM].deep, curl],
    crease,
    awake,
    desk: site.narrow ? [0, TUBE[1] - half, min(TUBE[0], w / 2 / scale), half] : [0, 0, ...TUBE],
    letter: [...things[BRIEFCASE].letter, holds[BRIEFCASE]?.round || 0],
    ajar: afloat.ajar(near),
    lights: lamps.map((l) => l.at),
    facing: lamps.map((l) => l.facing),
    // The light that comes round whatever can be opened, and more of it when you point there.
    behind: warm.map((v, i) => mix(mix(v, pale[i], shot.daylight), cold[i], shot.night)),
    halo: up.map(
      (v, i) =>
        v *
        v *
        (1 - smooth(0, 0.35, near[i])) *
        (0.42 + 0.1 * sin(clock * 0.7 - i * 1.3) + 0.6 * lit[i]),
    ),
  });
  hand.outline(
    names.map((_, i) => up[i] > 0.5 && i !== here && !passage && bounds(view, bodies[i].corners())),
  );
  frames++;
}
function resize() {
  const going = journey.passage;
  w = stage.clientWidth;
  h = stage.clientHeight;
  if (!w || !h) return;
  land = survey(w, h);
  const ratio = land.cols / land.rows,
    narrow = (site.narrow = ratio < 0.95),
    first = afloat.resize({ w, h, ratio, narrow }, TIP);
  canvas.width = land.cols * CELL;
  canvas.height = land.rows * CELL;
  background?.resize(land, afloat);
  flock.resize(land);
  scene.resize(land, plant(land, afloat.seat, afloat.free));
  journey.resize({ w, h, ratio });
  if (first) rest();
  // Type grows with a large window, though not as fast as the things do.
  root.style.setProperty('--rim', RIM + 'px');
  holds.forEach((o, i) => {
    if (!o) return;
    const [x, y, wide, high] = afloat.faces[i].rect;
    o.el.style.setProperty('--k', narrow ? '1' : max(1, min(1.6, h / 840)).toFixed(3));
    Object.assign(o.el.style, {
      left: x + 'px',
      top: y + 'px',
      width: wide + 'px',
      height: high + 'px',
      transform: '',
    });
    o.size(wide, high, narrow);
    o.print?.();
  });
  // Whoever was still on the way has arrived.
  if (going) arrive();
  else if (journey.here >= 0) uncover(journey.here);
  frames = 0;
  render();
}

// ---- Time --------------------------------------------------------------------------------
const wanted = () => unit(scrollY / max(1, root.scrollHeight - innerHeight)) * LENGTH;
let frame = 0,
  previous = 0,
  playing = true,
  byHand = false;
function rest() {
  afloat.still(journey.walked, journey.near, journey.view.eye);
  background?.rest(afloat);
}
function step(dt: number, live = false) {
  const still = calm();
  elapsed += dt;
  clock += dt * (still ? 0.25 : 1);
  journey.walk(dt, wanted(), still);
  for (const o of holds) o?.tick?.(dt, still, clock);
  if (frames % 3 === 0) hand.hover();
  lit = lit.map((v, i) => v + (+(hand.hot === i) - v) * (1 - exp(-dt * 9)));
  if (journey.look(dt)) arrive();
  const {
    walked,
    near,
    view: { eye },
    here,
    passage,
  } = journey;
  if (still) {
    afloat.still(walked, near, eye);
    return;
  }
  const move = { walked, near, eye, clock, tide: shot.tide, walking: here < 0 && !passage };
  if (live && background) background.live(afloat, dt, move);
  else afloat.live(dt, move);
}
function pace(ms: number) {
  if (!playing || document.hidden) return;
  frame = requestAnimationFrame(pace);
  if (!previous) {
    previous = performance.now();
    return;
  }
  if (ms <= previous) return;
  step(min(0.1, (ms - previous) / 1000), true);
  previous = ms;
  render(true);
}
function resume() {
  previous = 0;
  cancelAnimationFrame(frame);
  if (site.ready && playing && !byHand && !site.reading && !document.hidden)
    frame = requestAnimationFrame(pace);
}
function pause() {
  playing = !playing;
  resume();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    set?.hush();
    set?.rest();
  }
  resume();
});
// While paused, scrolling still moves the view.
function jump(to: number) {
  journey.at = to;
  journey.look(0);
  rest();
  render();
}
addEventListener(
  'scroll',
  () => {
    if (site.ready && !playing && !site.reading && journey.here < 0) jump(wanted());
  },
  { passive: true },
);
let settled: ReturnType<typeof setTimeout>;
addEventListener('resize', () => {
  clearTimeout(settled);
  settled = setTimeout(() => {
    // The browser bars can move without changing our 100lvh stage.
    if (site.ready && !site.reading && (stage.clientWidth !== w || stage.clientHeight !== h)) resize();
  }, 90);
});

// ---- Setting off ---------------------------------------------------------------------------
motion.addEventListener('change', () => {
  if (site.ready) rest();
});
async function setup() {
  const context = canvas.getContext('webgl2', {
    alpha: false,
    depth: true,
    antialias: true,
    stencil: false,
    powerPreference: 'low-power',
  });
  if (!context?.getExtension('EXT_color_buffer_float')) throw Error('This cannot be drawn on here');
  // Whoever comes by a link to a piece of work has that sent for first.
  gl = context;
  const target = address.find(address.now.name),
    asked = target && holds[target[0]]?.send?.(target[1].k);
  // Fetch the prints while the fonts arrive and the graphics card prepares the scene.
  album?.fetchPhotos();
  if (matchMedia('(pointer: coarse)').matches) background ??= parallel(birdModule, waterModule);
  await markFont;
  scene = Scene(gl);
  printing = Prints(scene.g);
  await fonts;
  resize();
  await album?.prepare();
  // If it is slow, its thing opens at the newest, and goes on from there when it comes.
  if (asked) await Promise.race([asked, new Promise((done) => setTimeout(done, 3000))]);
}
// The grain of the paper everything is printed on.
function paper(size = 192) {
  const page = Object.assign(document.createElement('canvas'), { width: size, height: size }),
    ctx = page.getContext('2d')!,
    pixels = ctx.createImageData(size, size),
    random = rng(2027);
  new Uint32Array(pixels.data.buffer).forEach((_, i, out) => {
    out[i] = 0xff000000 + 0x10101 * round(random() * 255);
  });
  ctx.putImageData(pixels, 0, 0);
  document.body.style.setProperty('--grain', 'url(' + page.toDataURL() + ')');
}
paper();
// For looking inside from the console, and for the tests: everything there is, and a way to
// take the clock into your own hands.
const controls = {
  site,
  hand,
  go,
  render,
  resize,
  address,
  get gl() {
    return gl;
  },
  get over() {
    return over;
  },
  get playing() {
    return playing;
  },
  get hour() {
    return elapsed;
  },
  set hour(seconds: number) {
    elapsed = clock = seconds;
  },
  // From here on nothing moves but by `run`: so many seconds, without looking.
  hold() {
    byHand = true;
    resume();
  },
  run(this: void, seconds: number) {
    for (let i = round(seconds * 60); i > 0; i--) step(1 / 60);
  },
  look() {
    frames = 0;
    render();
  },
};
declare global {
  var estuary: typeof controls;
}
window.estuary = controls;
export type Site = typeof site;
// The marks only need Plex. The other faces are needed when we lay out the pages.
const markFont = document.fonts.load('500 16px Plex').catch(() => {});
const fonts = Promise.all(
  ['italic 500 40px Reed', '400 18px Text', 'italic 400 18px Text'].map((f) => document.fonts.load(f)),
).catch(() => {});
setup()
  .then(() => {
    // If the graphics card drops everything, start again from nothing.
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => setup().then(resume));
    // resize already drew the landing view. Only replace it if the browser restored a scroll.
    site.ready = window.begun = true;
    if (wanted()) jump(wanted());
    if (location.hash || history.state) follow();
    resume();
  })
  .catch((error) => {
    // This browser cannot run it. The page underneath is all there.
    if (site.ready) throw error;
    console.warn('Showing the page without the scene.', error);
    root.className = '';
  });
