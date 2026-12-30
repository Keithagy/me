// What a hand can do: point, press, scroll, swipe and type. It finds what is under it by
// where the things really are, and asks `site` (main.ts) for the rest.
import { KNOBS } from './things/television.ts';
import { ALBUM, TELEVISION, BRIEFCASE } from './things/index.ts';
import type { Site } from './main.ts';
import type { Rect } from './math.ts';

const { abs, cos, sin, hypot, sign, max, PI } = Math;

export function Hand(stage: HTMLElement, site: Site) {
  const { journey, afloat, holds } = site,
    album = holds[ALBUM],
    set = holds[TELEVISION];
  const front = () => journey.here >= 0,
    moving = () => !!journey.passage,
    held = () => holds[journey.here];
  // Scrolling and the arrows turn pages where there are any.
  const paged = () => !!held()?.paged,
    selecting = () => !!String(getSelection());
  const turn = (by: number) =>
    journey.closer ? (site.lean(null), true) : (held()?.step?.(by) ?? false);

  // ---- Pointing. The things themselves, as they lie at this moment, and nothing around
  // them. A finger is wider than a point, and may miss by its own width.
  function pick(x: number, y: number, slack = 2) {
    const { view, near, w, h } = journey,
      hit = (x: number, y: number) => afloat.hit(view.eye, view.out(x / w, y / h), near);
    for (const r of slack > 4 ? [0, slack / 2, slack] : [0, slack])
      for (let k = 0; k < (r ? 8 : 1); k++) {
        const i = hit(x + cos((k * PI) / 4) * r, y + sin((k * PI) / 4) * r);
        if (i >= 0) return i;
      }
    return -1;
  }
  // The two knobs of the television do what they look as if they do.
  function knob(x: number, y: number) {
    if (journey.here !== TELEVISION || moving()) return -1;
    const { view, w, h } = journey,
      b = afloat.bodies[TELEVISION],
      { scale } = afloat.faces[TELEVISION];
    return KNOBS.findIndex(([a, b_]) => {
      const q = view.on(b.put([a, b_, -0.2]));
      return hypot(q[0] * w - x, q[1] * h - y) < 0.034 * scale;
    });
  }
  // What takes you back to the water: the water, and the briefcase round what is in it.
  const away = (i: number) => i !== journey.here || journey.here === BRIEFCASE;
  let pointer: [number, number] | null = null,
    hot = -1;
  function hover() {
    if (!pointer) return;
    const [x, y] = pointer,
      i = moving() ? -1 : pick(x, y);
    hot = i === journey.here ? -1 : i;
    stage.style.cursor =
      knob(x, y) >= 0 || hot >= 0 || (front() && away(i) && !moving()) ? 'pointer' : '';
  }
  stage.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') pointer = [e.clientX, e.clientY];
  });
  stage.addEventListener('pointerleave', () => {
    pointer = null;
    hot = -1;
  });
  stage.addEventListener('click', (e) => {
    if (!site.ready || !(e.target instanceof Element) || e.target.closest('button')) return;
    const { clientX: x, clientY: y } = e,
      k = knob(x, y),
      i = pick(x, y, e.pointerType === 'mouse' ? 2 : 9);
    if (i === ALBUM && journey.here === i && !moving() && !album?.still) pressPage(x);
    else if (k === 0) set?.channel(1);
    else if (k === 1) set?.listen();
    else if (i >= 0 && i !== journey.here) site.visit(i);
    else if (front() && away(i)) site.leave();
  });

  // ---- The same four things for whoever is not pointing. Each is a button, and its
  // outline is drawn where the thing is.
  const buttons = site.names.map((name, i) => {
    const b = Object.assign(document.createElement('button'), { className: 'thing', type: 'button' });
    b.setAttribute('aria-label', name);
    b.addEventListener('click', () => site.visit(i, null, true));
    b.addEventListener('focus', () => {
      if (b.matches(':focus-visible')) hot = i;
    });
    b.addEventListener('blur', () => {
      if (hot === i) hot = -1;
    });
    stage.append(b);
    return b;
  });
  function outline(boxes: (Rect | false | null)[]) {
    buttons.forEach(({ style }, i) => {
      const box = boxes[i],
        { w, h } = journey;
      if (!box) return void (style.visibility = 'hidden');
      const l = max(0, box[0] * w),
        t = max(0, box[1] * h),
        r = Math.min(w, box[2] * w),
        b = Math.min(h, box[3] * h);
      style.visibility = r - l > 12 && b - t > 12 ? 'visible' : 'hidden';
      Object.assign(style, {
        left: l + 'px',
        top: t + 'px',
        width: max(0, r - l) + 'px',
        height: max(0, b - t) + 'px',
      });
    });
  }

  // ---- Pressing a page turns it, and pressing a picture brings it closer
  function pressPage(x: number) {
    if (!album) return;
    const { left, width } = album.el.getBoundingClientRect();
    album.step(x - left < width / 2 ? -1 : 1);
  }
  album?.el.addEventListener('click', (e) => {
    if (moving() || !(e.target instanceof Element) || e.target.closest('a') || selecting()) return;
    const picture = !journey.closer && e.target.closest('.hung img');
    if (journey.closer || picture) return site.lean(picture || null);
    pressPage(e.clientX);
  });
  holds[BRIEFCASE]?.el.addEventListener('click', (e) => {
    if (!moving() && e.target instanceof Element && !e.target.closest('a') && !selecting())
      holds[BRIEFCASE]?.step(1);
  });

  // ---- The wheel. One push turns one page. Everything else that can be scrolled scrolls
  // by itself. Scrolling brought you here, so scrolling back past the beginning of
  // anything takes you to the water again. It has to be meant: a push that starts there.
  // Where more is still to come before it, that is not the beginning.
  const beginning = (t: EventTarget | null) =>
    front() &&
    !paged() &&
    !(t instanceof Element && t.closest('.rail')) &&
    !held()?.before &&
    (held()?.scroller?.scrollTop ?? 1) <= 0;
  let pushed = 0,
    latest = 0,
    peak = 0,
    spent = false,
    pulled: number | null = null;
  addEventListener(
    'wheel',
    (e) => {
      if (site.reading || !front() || e.ctrlKey) return;
      const d = (abs(e.deltaY) > abs(e.deltaX) ? e.deltaY : e.deltaX) * (e.deltaMode ? 30 : 1),
        now = performance.now(),
        size = abs(d),
        quiet = now - latest;
      latest = now;
      if (!paged() || moving()) {
        if (moving() || !(e.target instanceof Element && e.target.closest('.held'))) e.preventDefault();
        if (quiet > 180) pulled = !moving() && beginning(e.target) ? 0 : null;
        if (pulled !== null && !moving()) {
          pulled = d > 0 ? null : pulled - d;
          if (pulled !== null && pulled > 170) {
            pulled = null;
            site.leave();
          }
        }
        return;
      }
      e.preventDefault();
      // A push ends when it goes quiet. One that is dying away has done its work, unless it
      // is pushed again.
      if (quiet > 150 || (size > peak * 1.6 + 6 && spent && size > 24)) {
        pushed = 0;
        spent = false;
        peak = 0;
      }
      peak = spent ? size : max(peak, size);
      if (spent || abs((pushed += d)) <= 38) return;
      spent = true;
      if (!turn(sign(pushed)) && pushed < 0) site.leave();
    },
    { passive: false },
  );

  // ---- A finger holds the page it is turning. Pulling down from the beginning of anything
  // puts it back.
  let touch: { x: number; y: number; t: number; taken: boolean; top: boolean } | null = null;
  addEventListener(
    'touchstart',
    (e) => {
      release(true);
      const [{ clientX: x, clientY: y }] = e.touches,
        on =
          !moving() &&
          !journey.closer &&
          e.touches.length === 1 &&
          e.target instanceof Element &&
          e.target.closest('.held');
      touch =
        on && held() && !(held() === album && !album?.still)
          ? { x, y, t: performance.now(), taken: false, top: beginning(e.target) }
          : null;
    },
    { passive: true },
  );
  // Only the album and letter need to stop a scroll. Elsewhere the browser can
  // move the page without waiting for the scene to finish drawing.
  for (const page of holds) {
    if (!page) continue;
    page.el.addEventListener(
      'touchmove',
      (e) => {
        if (!touch || e.touches.length > 1 || page !== held()) return;
        const dx = e.touches[0].clientX - touch.x,
          dy = e.touches[0].clientY - touch.y,
          upright = abs(dy) >= abs(dx),
          by = -sign(upright ? dy : dx);
        if (!page.paged) {
          if (touch.top && dy > 110 && abs(dx) < 70) {
            touch = null;
            site.leave();
          }
          return;
        }
        if (!touch.taken) {
          if (page !== album && e.cancelable) e.preventDefault();
          if (hypot(dx, dy) < (page === album ? 9 : 44)) return;
          touch.taken = page === album ? album.take(by, upright) : (page.step?.(by) ?? false);
          if (!touch.taken && by < 0) site.leave();
          if (!touch.taken || page !== album) {
            touch = null;
            return;
          }
        }
        if (e.cancelable) e.preventDefault();
        album?.drag(dx, dy);
      },
      { passive: !page.paged },
    );
  }
  function release(cancel: boolean) {
    if (touch?.taken) album?.drop(performance.now() - touch.t < 320, cancel);
    touch = null;
  }
  addEventListener('touchend', () => release(false), { passive: true });
  addEventListener('touchcancel', () => release(true), { passive: true });

  // ---- Keys
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    const { key, target } = e,
      on = ['ArrowRight', 'PageDown'].includes(key),
      back = ['ArrowLeft', 'PageUp'].includes(key);
    if (!(target instanceof Element)) return;
    if (site.reading) {
      if (key === 'Escape') history.back();
      return;
    }
    if (!front()) {
      if (e.repeat) return;
      if (e.code === 'Space' && !target.closest('button,a')) {
        e.preventDefault();
        site.pause();
      } else if (key === 'Escape' && !moving())
        scrollTo({ top: 0, behavior: site.calm() ? 'instant' : 'smooth' });
      return;
    }
    if (key === 'Escape') site.leave();
    else if (key === 'Enter' && target.matches('.hung img') && !moving())
      site.lean(journey.closer ? null : target);
    else if (
      paged() &&
      (on ||
        back ||
        key === 'ArrowDown' ||
        key === 'ArrowUp' ||
        (key === ' ' && !target.closest('a,button')))
    ) {
      if (!moving()) turn(back || key === 'ArrowUp' || e.shiftKey ? -1 : 1);
    } else if (held() === set && (key === 'ArrowRight' || key === 'ArrowLeft'))
      set?.channel(on ? 1 : -1);
    else return;
    e.preventDefault();
  });
  return {
    pick,
    hover,
    outline,
    buttons,
    get hot() {
      return hot;
    },
    drop() {
      hot = -1;
    },
  };
}
