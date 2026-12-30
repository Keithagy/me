// Sound and image, on the television. One long roll: a screen of picture, then what there
// is to say about it, coming up over the picture like the end of a film, then the next
// piece. The picture itself is behind the roll, on the glass. The newest comes with the
// landing page and the others as they are wanted, and only what is here is on the roll.
import { VIEW } from '../things/television.ts';
import { trembling } from '../draw/screen.ts';
import { make, safe, source, copy, load, title, Arrivals } from './page.ts';
import type { Host, Destination } from './page.ts';
import type { Printing } from '../draw/prints.ts';

type Film = HTMLVideoElement & { frames: number; missing?: boolean; refused?: boolean };
interface Work {
  name: string;
  article: HTMLElement;
  shows: Show[];
}
interface Show {
  work: Work;
  name: string;
  title: string;
  screen: HTMLElement;
  photo: string | null;
  film: HTMLVideoElement | null;
  sound: HTMLAudioElement | null;
  draw: string;
  loudness: Uint8Array | null;
  ask?: string;
  button?: HTMLButtonElement;
  read?: boolean;
  still?: HTMLImageElement;
  glimpse?: Film;
  whole?: Film;
}

const { min, max, abs, exp, sin } = Math,
  CHANGE = 0.7,
  REST = 180;

// ---- Films, and the stills that stand in for them
const films = new Set<Film>();
function film(src: string, element = document.createElement('video')) {
  const video: Film = Object.assign(element, {
    muted: true,
    loop: true,
    playsInline: true,
    frames: 0,
    loading: 'eager',
  });
  source(src).then(
    (from) => {
      video.preload = 'auto';
      video.src = from;
    },
    () => {
      video.missing = true;
    },
  );
  // It counts its frames, so that each is only drawn once.
  const count = () => {
    video.frames++;
    video.requestVideoFrameCallback?.(count);
  };
  if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(count);
  else video.addEventListener('timeupdate', count);
  films.add(video);
  return video;
}
function still(src: string) {
  const image = new Image();
  void source(src)
    .then((from) => {
      image.src = from;
    })
    .catch(() => {});
  return image;
}

export function Television(section: HTMLElement, host: Host, prints: () => Printing) {
  const el = make('div', 'set'),
    roll = make('div', 'roll'),
    works: Work[] = [...section.querySelectorAll('article')].map((article) => ({
      name: article.id,
      article,
      shows: [],
    }));
  roll.tabIndex = 0;
  el.append(roll);
  // Lays out the pieces of one article, in their order but not to be seen yet: see `wind`.
  function bind(work: Work) {
    const { article } = work,
      after = works.slice(works.indexOf(work) + 1).find((w) => w.shows.length)?.shows[0].screen || null,
      pieces = [...article.querySelectorAll('.piece')],
      facts = article.querySelector('header p');
    work.shows = pieces.map((piece, i) => {
      const photo = piece.querySelector<HTMLImageElement>('figure>img'),
        film = piece.querySelector<HTMLVideoElement>('figure>video'),
        sound = piece.querySelector<HTMLAudioElement>('figure>audio'),
        draw = piece.querySelector<HTMLScriptElement>('figure>script'),
        size = photo || film,
        said = piece.querySelector('figcaption'),
        notes = piece.querySelector('.notes');
      const screen = make('section'),
        words = make(
          'div',
          'caption',
          `<b>${safe(title(article))}${pieces.length > 1 ? ' ' + (i + 1) : ''}</b>` +
            [facts, said]
              .filter((n) => n !== null)
              .map((n) => ` <span>${n.innerHTML}</span>`)
              .join(''),
        );
      screen.append(make('div', 'screen'));
      screen.firstElementChild!.append(words);
      if (notes) {
        const n = copy(notes);
        n.className = 'notes ' + (article.dataset.density || '');
        screen.append(n);
      }
      screen.hidden = true;
      roll.insertBefore(screen, after);
      const show: Show = {
        work,
        name: article.id + (i ? '/' + (i + 1) : ''),
        title: title(article),
        screen,
        photo: photo?.getAttribute('src') ?? null,
        film,
        sound,
        draw: draw?.textContent || (sound && !size ? trembling : ''),
        loudness: sound && Uint8Array.from(atob(sound.dataset.loudness!), (c) => c.charCodeAt(0)),
      };
      // Nothing is heard until someone asks. A silent film needs asking only where nothing
      // moves unasked.
      const silent = !sound && film && 'silent' in film.dataset;
      if (sound || (film && (!silent || host.calm()))) {
        show.ask = silent ? 'Play' : 'Listen';
        show.button = Object.assign(make('button', 'listen'), { type: 'button', textContent: show.ask });
        show.button.addEventListener('click', () => listen(show));
        words.append(' ', show.button);
        sound?.addEventListener('ended', hush);
      }
      return show;
    });
    fresh = true;
  }
  // ---- The roll. On it is the piece that is on, and all there are on either side of it
  // without a gap, so it ends where the next has not come yet. What comes above moves
  // everything down, and the roll with it, so that nothing is seen to move. That can only be
  // done when it is at rest.
  let reel: Show[] = [],
    fresh = false,
    moved = -1e4,
    touched = false;
  const arrivals = Arrivals(el, works, host, bind);
  roll.addEventListener(
    'scroll',
    () => {
      moved = performance.now();
    },
    { passive: true },
  );
  for (const [on, is] of [
    ['touchstart', true],
    ['touchend', false],
    ['touchcancel', false],
  ] as const)
    roll.addEventListener(
      on,
      (e) => {
        touched = is || e.touches.length > 0;
        moved = performance.now();
      },
      { passive: true },
    );
  function wind(show: Show, rested: boolean) {
    const k = works.indexOf(show.work),
      first = works.indexOf(reel[0]?.work),
      kept = reel.includes(show);
    let a = k,
      b = k;
    while (arrivals.here(a - 1)) a--;
    while (arrivals.here(b + 1)) b++;
    fresh = false;
    if (kept && a < first && !rested) {
      a = first;
      fresh = true;
    }
    const now = works.slice(a, b + 1).flatMap((w) => w.shows),
      top = () => show.screen.getBoundingClientRect().top,
      was = kept ? top() : 0;
    // Some browsers would hold the place themselves as well.
    roll.style.overflowAnchor = 'none';
    for (const s of reel) if (!now.includes(s)) s.screen.hidden = true;
    for (const s of now) s.screen.hidden = false;
    reel = now;
    if (kept) {
      const by = top() - was;
      if (by) roll.scrollTop += by;
    }
    roll.style.overflowAnchor = '';
  }
  // Which piece the roll has come to, and how far its notes have come up over it.
  function now(): [Show, number] {
    const y = roll.scrollTop,
      h = roll.clientHeight || 1,
      show = reel.findLast((s) => s.screen.offsetTop <= y + h * 0.5) || reel[0];
    return [show, min(1, max(0, (y - show.screen.offsetTop) / (h * 0.6)))];
  }
  function go(show: Show, smooth: boolean) {
    if (!reel.includes(show)) wind(now()[0], true);
    // One that is further off than what is here is changed to.
    const near = reel.includes(show);
    if (!near) wind(show, true);
    roll.scrollTo({ top: show.screen.offsetTop, behavior: smooth && near ? 'smooth' : 'instant' });
  }

  // ---- What is on. Between two pieces it goes dark.
  wind(works[0].shows[0], true);
  let from = reel[0],
    to = from,
    turn = 1,
    heard: Show | null = null,
    loud = 0;
  const on = () => (turn < 0.5 ? from : to);
  function hush() {
    if (!heard) return;
    if (heard.sound) heard.sound.pause();
    else heard.film!.muted = true;
    heard.button!.textContent = heard.ask ?? '';
    heard = null;
  }
  function listen(show = on()) {
    if (!show?.button) return;
    const was = heard;
    hush();
    if (was === show) return;
    heard = show;
    show.button.textContent = 'Stop';
    if (!show.sound) show.whole ??= film(show.film!.getAttribute('src')!, show.film!);
    const player = show.sound || show.film!;
    player.currentTime = 0;
    player.muted = false;
    player.play().catch(() => {
      if (heard === show && player.paused) hush();
    });
  }
  // What there is to show of a piece. The whole of a film may be large, so until someone
  // comes close there is only a glimpse of it, a few seconds over and over.
  function feed(show: Show, close: boolean) {
    if (!show.read) {
      show.read = true;
      for (const img of show.screen.querySelectorAll<HTMLImageElement>('.notes img')) void load(img);
    }
    if (show.photo) return (show.still ??= still(show.photo));
    if (!show.film) return;
    show.glimpse ??= film(show.film.dataset.glimpse!);
    show.still ??= still(show.film.getAttribute('poster')!);
    if (close) show.whole ??= film(show.film!.getAttribute('src')!, show.film!);
    const best = close && show.whole && !show.whole.missing ? show.whole : show.glimpse;
    return best.frames > 1 ? best : show.still;
  }
  // Only what is on it moves, and only while there is someone to see it.
  function run(seen: (HTMLImageElement | HTMLVideoElement | undefined)[]) {
    for (const video of films) {
      if (!seen.includes(video) || document.hidden || (host.calm() && heard?.film !== video))
        video.pause();
      else if (video.paused && !video.refused)
        video.play().catch((error: unknown) => {
          video.refused = error instanceof Error && error.name === 'NotAllowedError';
        });
    }
  }
  return {
    el,
    works,
    scroller: roll,
    hush,
    listen,
    send: arrivals.send,
    get reel() {
      return reel;
    },
    // Whether there is more before it than can be scrolled to yet.
    get before() {
      return reel[0].work !== works[0];
    },
    rest() {
      run([]);
    },
    get now() {
      return now();
    },
    get heard() {
      return heard;
    },
    get name() {
      return now()[0].name;
    },
    find(name: string) {
      const [work, piece = 1] = name.split('/'),
        k = works.findIndex((w) => w.name === work);
      return k < 0 || (arrivals.here(k) && !works[k].shows[Number(piece) - 1])
        ? null
        : { k, piece: Number(piece) - 1 };
    },
    go({ k, piece = 0 }: Destination) {
      arrivals.reach(k, () => {
        const { shows } = works[k];
        go(shows[piece] || shows[0], host.facing() && !host.calm());
      });
    },
    // The next one, and after the last the first again.
    channel(by: number) {
      const [show] = now(),
        next = reel[reel.indexOf(show) + by],
        k = works.indexOf(show.work) + by;
      if (next) go(next, !host.calm());
      else if (works[k]) arrivals.reach(k, () => go(works[k].shows.at(by > 0 ? 0 : -1)!, !host.calm()));
      else if (by > 0) go(works[0].shows[0], !host.calm());
    },
    size(_w: number, h: number) {
      el.style.setProperty('--tall', h + 'px');
    },
    tick(dt: number, still: boolean, time: number) {
      arrivals.tick(true);
      if (host.here()) arrivals.near(works.indexOf(now()[0].work), [1, -1, 2, -2]);
      if (fresh) wind(now()[0], !touched && performance.now() - moved > REST);
      const show = host.here() ? now()[0] : to;
      if (turn >= 1 && show !== to) {
        from = to;
        to = show;
        turn = 0;
        hush();
        if (host.here()) host.moved();
      }
      turn = min(1, turn + dt / (still ? 0.01 : CHANGE));
      if (turn >= 1) from = to;
      // The picture breathes a little on its own, and follows the recording when it plays.
      const { sound, loudness } = heard || {},
        goal =
          sound && loudness
            ? (loudness[min(loudness.length - 1, (sound.currentTime * 30) | 0)] || 0) / 255
            : 0.2 + 0.08 * sin(time * 0.7) * sin(time * 0.23);
      loud += (goal - loud) * (1 - exp(-dt * (sound ? 16 : 2)));
    },
    // Puts it on the glass, and says how bright that is: dimmer under its notes. `close` is
    // whether the whole of it is wanted, `near` how much of the view it fills, and
    // `reading` how far someone is settled in front of it.
    look({
      visible,
      close,
      near,
      reading,
      time,
    }: {
      visible: boolean | number;
      close: boolean;
      near: number;
      reading: number;
      time: number;
    }) {
      if (!visible) {
        if (films.size) run([]);
        return 0;
      }
      const show = on();
      const seen = feed(show, close);
      // What comes next has a still ready, so that changing channel does not wait for it.
      if (host.facing())
        for (const by of [-1, 1]) {
          const next = reel[reel.indexOf(to) + by];
          if (next) feed(next, false);
        }
      run([seen, close ? show.whole : show.glimpse]);
      prints().show(
        { name: show.title, draw: show.draw, feed: seen ?? null },
        { shape: VIEW[0] / VIEW[1], near, time, loud },
      );
      return (from === to ? 1 : abs(1 - 2 * turn)) * (1 - 0.74 * (host.here() ? now()[1] : 0) * reading);
    },
  };
}
