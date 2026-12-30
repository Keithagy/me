// Photo essays, in the album. Each opening has a left and a right page, even on a phone.
// A page being turned is part of the picture, so it has to be printed first (see `look`).
// Only the newest essay comes with the landing page.
// The others are sent for as you come near them, and no page is turned to one before it is
// here.
import { clamp, mix, smooth } from '../math.ts';
import { make, px, copy, load, distant, title, safe, Arrivals } from './page.ts';
import { Book } from './book.ts';
import { proof } from './proof.ts';
import type { Layout } from './book.ts';
import type { PageImage } from './page.ts';
import type { Host, Destination } from './page.ts';
import type { Printing } from '../draw/prints.ts';

type Position = [book: number, opening: number];

const { min, max, sign, round, ceil, floor, sqrt } = Math;
const PAPER = '#e2d3b4';
const same = (a: Position, b: Position) => a[0] === b[0] && a[1] === b[1],
  before = (a: Position, b: Position) => (a[0] === b[0] ? a[1] <= b[1] : a[0] < b[0]);

export function Album(section: HTMLElement, host: Host, prints: () => Printing) {
  const el = make('div', 'album'),
    books: Book[] = [],
    articles = [...section.querySelectorAll('article')],
    heading = section.querySelector('h2')!.textContent;
  el.tabIndex = -1;
  // On either side of the album lie the last and first photographs of the newest essay.
  const shots = articles[0].querySelectorAll<HTMLImageElement>('figure img');
  const loose = [shots.length > 1 && shots[shots.length - 1], shots[0]].map((img) => {
    if (!img) return;
    const photo = new Image() as PageImage;
    photo.dataset.src = img.getAttribute('src')!;
    if (img.dataset.print) photo.dataset.print = img.dataset.print;
    return photo;
  });
  if (articles.length > 1) {
    const contents = make(
      'div',
      'book contents' + (articles.length < 5 ? ' few' : ''),
      `<header><h3>${heading}</h3></header>` +
        articles
          .map((a) => {
            const { cover, shape, pictures: n } = a.dataset,
              facts = a.querySelector('header p')?.innerHTML || '';
            return `<a href="#${a.id}">${cover ? `<img data-src="${cover}" style="--shape:${shape}" alt="">` : ''}<b>${safe(title(a))}</b><span>${facts}${Number(n) > 1 ? (facts && ', ') + n + ' photographs' : ''}</span></a>`;
          })
          .join(''),
    );
    const b = new Book({ name: heading.toLowerCase().replace(/\W+/g, '-') });
    b.bind(contents);
    el.append(contents);
    books.push(b);
  }
  function bind(b: Book) {
    const flow = copy(b.article!);
    flow.className = 'book away';
    // So that a place in it can be found again however it is laid out.
    [...flow.children].forEach((n, i) => {
      if (n instanceof HTMLElement) n.dataset.i = String(i);
    });
    b.bind(flow);
    el.append(flow);
  }
  for (const article of articles)
    books.push(new Book({ name: article.id, title: title(article), article }));
  const arrivals = Arrivals(el, books, host, bind),
    { send } = arrivals;

  // Where it is open: [book, opening]. `mark` is the place that was asked for, which stays
  // what it was until a page is turned, however often the window changes.
  let at: Position = [articles.length > 1 ? 1 : 0, 0],
    mark: number | null = null,
    m: Layout,
    W = 0,
    H = 0;
  // The writing can run across the fold in one column. The two halves still need
  // separate prints, so that either leaf can lift away from the other.
  const composed = (k: number) => books[k].compose(m),
    openings = (k: number) => ceil(composed(k).pages / m.columns);
  const pagesAt = ([k, s]: Position): [Position, Position] => [
    [k, 2 * s],
    [k, 2 * s + 1],
  ];
  function beside([k, s]: Position, by: number): Position | null {
    s += by;
    if (s < 0) {
      if (!books[--k]) return null;
      s = books[k].flow ? openings(k) - 1 : 0;
    } else if (s >= openings(k)) {
      if (!books[++k]) return null;
      s = 0;
    }
    return [k, s];
  }
  function openAt([k, s]: Position) {
    mark = null;
    at = [k, min(s, openings(k) - 1)];
    arrange();
  }
  function arrange() {
    const [k, s] = at,
      b = books[k],
      n = s * m.columns;
    el.setAttribute(
      'aria-label',
      (b.title || b.name) + ', page ' + (n + 1) + (b.pages ? ' of ' + b.pages : ''),
    );
    // Only what can be seen can be come to by keyboard.
    const open = (node: Element) => {
      const c = b.column(node);
      return c >= n && c < n + m.columns ? 0 : -1;
    };
    for (const i of b.flow.querySelectorAll<HTMLImageElement>('.hung img')) {
      i.tabIndex = open(i);
      i.setAttribute('role', 'button');
    }
    for (const a of b.flow.querySelectorAll('a')) a.tabIndex = open(a);
    books.forEach((b, i) => {
      if (!b.flow) return;
      b.flow.classList.toggle('away', i !== k);
      b.flow.style.transform = i === k && s ? `translateX(${px(-n * m.pw)})` : '';
    });
  }
  const place = () => mark ?? books[at[0]].placeAt(at[1] * m.columns);
  const seek = (k: number, place: number): Position => [k, floor(composed(k).seek(place) / m.columns)];

  // ---- Prints of the pages
  // Those that lie open are printed at once, with whatever pictures there are, and again
  // when the rest have come. Those on either side wait for a free moment.
  const due = new Map<string, Position>(),
    waiting = new Set<string>(),
    key = (p: Position) => p.join();
  const there = (p: Position | null) => (p && p[1] < 2 * openings(p[0]) ? p : null);
  function spot([k, n]: Position) {
    const f = books[k].box,
      zoom = el.getBoundingClientRect().width / W || 1,
      left = f.left + ((n * W) / 2 - m.margin) * zoom,
      top = f.top - m.top * zoom;
    return { left, top, right: left + (W / 2) * zoom, bottom: top + H * zoom };
  }
  const pictures = (p: Position) => {
    const r = spot(p);
    return [...books[p[0]].flow.querySelectorAll<PageImage>('img')].filter((i) => {
      const q = i.getBoundingClientRect();
      return q.right > r.left && q.left < r.right;
    });
  };
  let approaching = false;
  // Whoever asks last is first in line, so the picture at the top is asked for last.
  const whole = (images: HTMLImageElement[], now = true) =>
    Promise.all(images.reverse().map((i) => (approaching ? load : distant)(i, now)));
  async function photo(img: HTMLImageElement | undefined, i: number) {
    if (!img) return;
    await (approaching ? load : distant)(img, true);
    if (img.naturalWidth) prints().photo(i, img);
  }
  function print(p: Position) {
    due.delete(key(p));
    prints().lay(key(p), max(0, ...pictures(p).map((i) => Number(i.dataset.lift) || 0)), (w, h) =>
      proof(books[p[0]].flow, spot(p), w, h, PAPER),
    );
  }
  function leaf(p: Position | null, now = false) {
    if (!p || !there(p)) return null;
    const k = key(p),
      ready = prints().leaf(k);
    if (!ready && !due.has(k) && !waiting.has(k)) {
      const layout = m,
        images = pictures(p);
      if (images.every((i) => i.complete && i.naturalWidth)) due.set(k, p);
      else {
        waiting.add(k);
        void whole(images, now).then(() => {
          if (m === layout) {
            waiting.delete(k);
            due.set(k, p);
          }
        });
      }
    }
    // A photograph can arrive while the paper is in the air. Replace its provisional
    // print as soon as it can be seen, even if there has been no idle frame yet.
    if (!now || (ready && !due.has(k))) return ready;
    print(p);
    return prints().leaf(k);
  }
  // Fetch originals on the first real step. A direct link may also change books
  // before that step, so refresh the opening spread before leaving it behind.
  function approach() {
    if (approaching) return;
    approaching = true;
    loose.forEach((img, i) => {
      if (img?.printed) void photo(img, i);
    });
    const layout = m;
    for (const p of pagesAt(at).filter(there)) {
      const images = pictures(p);
      if (images.some((i) => i.printed))
        void whole(images).then(() => {
          if (m === layout) print(p);
        });
    }
  }

  // ---- Turning a page
  // `turn` measures travel across the open book. Only a free page eases in and out.
  // A held one follows the finger directly, then carries its speed into the same curve.
  let from = at,
    to = at,
    turn = 1,
    more = 0,
    towards = 0,
    finger: { upright: boolean; last: number; speed: number } | null = null,
    flight: { start: number; time: number; rate: number; duration: number; slope: number } | null = null;
  const rest = () => {
    from = to = at;
    turn = 1;
    finger = flight = null;
    more = 0;
  };
  function swing(duration: number, speed = 0) {
    // A cubic with a level landing. Limit its starting slope so even a flick stops there.
    flight = {
      start: turn,
      time: 0,
      rate: 1,
      duration,
      slope: clamp(speed * duration, 0, 2 * (1 - turn)),
    };
  }
  function go(place: Position) {
    approach();
    if (same(place, at)) return;
    if (!host.facing() || host.calm()) {
      openAt(place);
      rest();
      host.moved();
      return;
    }
    host.hide();
    from = at;
    turn = 0;
    openAt(place);
    to = at;
    towards = before(from, to) ? 1 : -1;
    swing(m.compact ? 0.62 : 0.78);
    host.moved();
  }
  function landed() {
    const queued = host.facing() ? more : 0,
      by = sign(queued);
    rest();
    if (by && step(by)) more = queued - by;
    if (turn >= 1 && host.facing()) host.show();
  }
  function step(by: number) {
    if (turn < 1 && host.facing()) {
      if (!finger) more = clamp(more + by, -3, 3);
      return true;
    }
    const next = beside(at, by);
    if (next) arrivals.reach(next[0], () => go(beside(at, by) ?? next));
    return !!next;
  }

  return {
    el,
    paged: true,
    step,
    books,
    beside,
    seek,
    loose,
    send,
    stay: arrivals.stay,
    get at() {
      return at;
    },
    set at(to) {
      openAt(to);
      rest();
    },
    get turn() {
      return turn;
    },
    get held() {
      return !!finger;
    },
    get name() {
      return books[at[0]].name;
    },
    get place() {
      return place();
    },
    // An address is the name of a book, and history adds the place in it.
    find(name: string, place?: number) {
      const k = books.findIndex((b) => b.name === name);
      return k < 0 ? null : place === undefined ? { k } : { k, place };
    },
    go({ k, place }: Destination) {
      arrivals.reach(k, () => go(place && m ? seek(k, place) : [k, 0]));
    },
    size(w: number, h: number, narrow: boolean) {
      const was = m ? place() : null,
        compact = w < 600,
        portrait = compact && narrow,
        columns = portrait ? 1 : 2,
        pw = w / columns;
      const margin = portrait ? pw * 0.067 : max(12, pw * 0.075),
        size = portrait
          ? clamp(pw * 0.048, 16, 19)
          : compact
            ? clamp(pw * 0.08, 14, 15.5)
            : clamp(pw / 33, 15.5, 23);
      W = w;
      H = h;
      el.classList.toggle('compact', compact);
      el.classList.toggle('portrait', portrait);
      m = {
        compact,
        columns,
        pw,
        margin,
        top: margin * 0.95,
        high: h - margin * (compact ? 2.45 : 1.95),
        size,
      };
      openAt(was === null ? at : seek(at[0], was));
      mark = was;
      rest();
      due.clear();
      waiting.clear();
      const k = min(2, devicePixelRatio || 1, sqrt(2.6e6 / ((w / 2) * h)));
      prints().size(round((w / 2) * k), round(h * k));
    },
    tick(dt: number, still: boolean) {
      arrivals.tick(host.facing() && turn >= 1);
      if (turn >= 1 || (finger && !still)) return;
      if (still) {
        landed();
        return;
      }
      if (!flight) return;
      // Another press hurries the page already in the air without a jump in speed.
      flight.rate = mix(flight.rate, more ? 1.65 : 1, 1 - Math.exp(-dt * 18));
      const t = (flight.time += (dt * flight.rate) / flight.duration);
      if (t >= 1) {
        landed();
        return;
      }
      turn = mix(flight.start, 1, smooth(0, 1, t)) + flight.slope * t * (1 - t) ** 2;
    },
    // What the picture needs to know: which leaf is on the left, on the right, and on the two
    // sides of the one being turned, how flat the photographs on each are, and how far round
    // that one is. When there is time, one more page is printed.
    look(idle: boolean, walking: boolean) {
      if (walking || host.here()) approach();
      const turning = turn < 1 && !same(from, to),
        on = before(from, to),
        [a, b] = turning ? (on ? [from, to] : [to, from]) : [at, at],
        [left, under] = pagesAt(a),
        [over, right] = pagesAt(b);
      const leaves = [left, right, turning ? under : null, turning ? over : null].map((p) =>
        leaf(p, true),
      );
      if (approaching) arrivals.near(at[0], [1, -1, 2, -2]);
      // Start decoding the neighbours on the way in. Printing them can wait.
      if (approaching && !turning && (idle || (host.here() && !host.facing())))
        for (const by of [1, -1]) {
          const next = beside(at, by);
          if (next && books[next[0]].flow) for (const p of pagesAt(next)) leaf(p);
        }
      if (!turning && idle) {
        const [next] = due.values();
        if (next) print(next);
      }
      // A cancelled turn retraces the same curl all the way back.
      const bend = turning ? (on ? turn : 1 - turn) : 0,
        curl = towards * 4 * turn * (1 - turn);
      return {
        turning,
        open: leaves.map((l) => (l ? l.layer : -1)),
        flat_: leaves.map((l) => l?.lift || 0),
        bend,
        curl,
        crease: m.columns === 1 ? 0.25 : 1,
      };
    },
    // Ready to be seen: the pages that lie open, with all their pictures.
    fetchPhotos() {
      for (const img of loose) if (img) void distant(img);
    },
    prepare: () =>
      Promise.all([
        ...loose.map(photo),
        ...pagesAt(at)
          .filter(there)
          .map((p) => whole(pictures(p)).then(() => print(p))),
      ]),
    // ---- Under a finger
    get still() {
      return turn >= 1;
    },
    take(by: number, upright: boolean) {
      if (!step(by)) return false;
      if (turn < 1) finger = { upright, last: performance.now(), speed: 0 };
      return true;
    },
    drag(dx: number, dy: number) {
      if (!finger) return;
      const { upright, last, speed } = finger,
        now = performance.now(),
        was = turn,
        across = upright ? min(W, H) : W;
      turn = clamp(((upright ? -dy : -dx) * towards - 9) / max(1, across - 18), 0, 0.999);
      finger.speed = mix(speed, ((turn - was) * 1000) / max(16, now - last), 0.6);
      finger.last = now;
    },
    // Let go of early, it falls back.
    drop(quick: boolean, cancel: boolean) {
      if (!finger) return;
      let speed = performance.now() - finger.last > 90 ? 0 : finger.speed;
      finger = null;
      if (cancel || (turn < 0.22 && !(quick && turn > 0.02))) {
        [from, to] = [to, from];
        turn = 1 - turn;
        speed = -speed;
        openAt(to);
        host.moved();
      }
      if (turn >= 1) {
        landed();
        return;
      }
      const left = 1 - turn;
      swing(max(0.1, min(0.55 * sqrt(left), (2 * left) / max(speed, 0.01))), speed);
    },
  };
}
