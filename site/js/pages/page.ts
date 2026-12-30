// What the four kinds of page have in common. Each file here makes one kind out of its
// section of the page, as ordinary HTML styled in style.css, and gives back:
//   el, scroller      what is laid over the thing, and the part of it that scrolls
//   name, find(name)  the address of what is open, and the place an address stands for
//   go(place)         opens it there
//   step(by)          one page on, or back, where there are pages. Says whether there was one.
//   size(w,h,narrow)  how large it is
//   tick(dt,still)    whatever moves by itself
//   print()           prints it onto its thing, where that is not done for each page
//   send(k)           sends for a piece of work that is not here yet
//   before            whether there is more before what can be scrolled to, still to come
// It is given a `host` to ask and tell:
//   here()            whether someone has come to it, or is on the way
//   facing()          whether they are standing in front of it, still
//   calm()            whether they have asked for less motion
//   hide(), show()    takes the page off its print, to move the print, and puts it back
//   moved()           what is open has changed
//   changed()         it looks different, and should be printed again
import { named } from '../address.ts';

export interface Destination {
  k: number;
  place?: number;
  file?: string;
  line?: number;
  piece?: number;
}
export interface Page {
  el: HTMLElement;
  name: string;
  place?: number;
  still?: boolean;
  paged?: boolean;
  before?: boolean;
  scroller?: HTMLElement;
  find(name: string, page?: number): Destination | null;
  go(target: Destination): void;
  size(width: number, height: number, narrow: boolean): void;
  tick(dt: number, still: boolean, time: number): void;
  send?(k: number): Promise<void> | null | undefined;
  live?(on: boolean): void;
  print?(): void;
  step?(by: number): boolean;
}
export interface Host {
  here(): boolean;
  facing(): boolean;
  calm(): boolean;
  hide(): void;
  show(): void;
  moved(): void;
  changed(this: void): void;
}
interface Arrival {
  name: string;
  article?: HTMLElement;
  bound?: boolean;
  coming?: Promise<void> | null;
  again?: number;
}
interface Wish {
  k: number;
  open: (late: boolean) => void;
}
export type PageImage = HTMLImageElement & { ready?: Promise<void>; printed?: Promise<void> };
declare global {
  interface Window {
    carry(src: string, data: string): void;
    begun?: boolean;
  }
}

export const make = <Tag extends keyof HTMLElementTagNameMap>(tag: Tag, name = '', html = '') =>
  Object.assign(document.createElement(tag), { className: name, innerHTML: html });
export const px = (v: number) => v.toFixed(2) + 'px';
export const safe = (s: string) =>
  s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
export const title = (article: HTMLElement) => article.querySelector('h3')?.textContent || article.id;

// WebGL may not read a file next to a page that was opened from a folder, so there each one
// arrives inside a script instead, which hands it over by calling `carry`.
const waiting = new Map<string, { here: Promise<string>; done: (value: string) => void }>();
window.carry = (src, data) => waiting.get(src)?.done(data);
export function source(src: string) {
  if (location.protocol !== 'file:') return Promise.resolve(src);
  if (!waiting.has(src)) {
    const script = Object.assign(document.createElement('script'), { src: src + '.js' });
    let receive!: (data: string) => void;
    const here = new Promise<string>((resolve, reject) => {
      receive = resolve;
      script.onerror = () => reject(Error('Could not read ' + src));
    }).finally(() => {
      waiting.delete(src);
      script.remove();
    });
    waiting.set(src, { here, done: receive });
    document.head.append(script);
  }
  return waiting.get(src)!.here;
}
// Something written, from a file of its own. One that takes too long has failed.
export async function words(src: string) {
  if (location.protocol === 'file:') return source(src);
  const r = await fetch(src, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw Error(src + ' ' + r.status);
  return (await r.text()).replace(/\n$/, '');
}
// The landing page only names most pieces of work. The rest of one is on its own page, and
// is put where it was left out.
async function complete(article: HTMLElement) {
  const page = new DOMParser()
    .parseFromString(await words(article.dataset.from!), 'text/html')
    .querySelector('article');
  if (page?.id !== article.id) throw Error(article.id + ' is not on its page');
  article.replaceChildren(...page.childNodes);
  delete article.dataset.from;
}
// Sends for pieces of work as someone comes near them. Nothing is ever opened before it is
// here: until then whatever is open stays as it is, and whatever else is asked for comes
// first. Each of `works` has a name and an article, and `bind` lays one out once it is here.
export function Arrivals<T extends Arrival>(
  el: HTMLElement,
  works: T[],
  host: Host,
  bind: (work: T) => void,
) {
  let wish: Wish | null = null;
  const want = (w: Wish | null) => {
    wish = w;
    if (w) el.setAttribute('aria-busy', 'true');
    else el.removeAttribute('aria-busy');
  };
  const here = (w: T) => !w.article || !!w.bound;
  for (const w of works)
    if (w.article && !w.article.dataset.from) {
      bind(w);
      w.bound = true;
    }
  // Sends for one, unless it is here or on its way. After a failure it waits a little.
  function send(k: number | undefined) {
    if (k === undefined) return;
    const w = works[k];
    if (!w || here(w) || w.coming || performance.now() < (w.again ?? 0)) return w?.coming;
    return (w.coming = complete(w.article!)
      .then(() => {
        bind(w);
        w.bound = true;
      })
      .catch(() => {
        w.again = performance.now() + 2000;
      })
      .finally(() => {
        w.coming = null;
      }));
  }
  // Pointing at a link to one is reason enough.
  for (const on of ['pointerover', 'pointerdown', 'focusin'])
    el.addEventListener(
      on,
      (e) => {
        if (!(e.target instanceof Element)) return;
        const link = e.target.closest<HTMLAnchorElement>('a[href^="#"]');
        if (link) void send(works.findIndex((w) => w.name === named(link.hash).split(/[/:]/)[0]));
      },
      { passive: true },
    );
  return {
    send,
    here: (k: number) => !!works[k] && here(works[k]),
    // Does something with one, as soon as it is here. `open` is told whether that was late.
    reach(k: number, open: (late: boolean) => void) {
      want(null);
      if (here(works[k])) open(false);
      else {
        want({ k, open });
        void send(k);
      }
    },
    stay(this: void) {
      want(null);
    },
    // Those near the one that is open are sent for one at a time, the nearest first.
    near(k: number, ways: number[]) {
      void send(ways.map((by) => k + by).find((k) => works[k] && !here(works[k])));
    },
    // `free` is whether this is a moment for what was asked for.
    tick(free: boolean) {
      if (!wish) return;
      const { k, open } = wish;
      if (!host.here()) want(null);
      else if (!here(works[k])) void send(k);
      else if (free) {
        want(null);
        open(true);
      }
    },
  };
}
// Cloning in the live document can start every download before we even remove src.
// A template's document stays inert while we prepare the copy.
const inert = document.createElement('template').content.ownerDocument;
export function copy<T extends Element>(el: T) {
  const c = inert.importNode(el, true);
  c.removeAttribute('id');
  for (const n of c.querySelectorAll('[id]')) n.removeAttribute('id');
  for (const n of c.querySelectorAll('img')) {
    n.dataset.src = n.getAttribute('src')!;
    n.removeAttribute('src');
    n.removeAttribute('loading');
  }
  return document.adoptNode(c);
}
// Pictures come a few at a time, so that nothing written has to wait behind them. One that
// is wanted `now` goes to the front.
const line: { img: PageImage; done: () => void }[] = [];
let coming = 0;
function next() {
  while (coming < 3 && line.length) {
    const { img, done } = line.shift()!;
    coming++;
    void source(img.dataset.src!)
      .then((src) => {
        img.src = src;
        return img.decode();
      })
      .catch(() => {})
      .then(() => {
        coming--;
        done();
        next();
      });
  }
}
export function load(img: PageImage, now?: boolean) {
  img.ready ??= new Promise<void>((done) => {
    line.push({ img, done });
  });
  const i = now ? line.findIndex((l) => l.img === img) : -1;
  if (i > 0) line.unshift(...line.splice(i, 1));
  next();
  return img.ready;
}
// From across the water a print suffices. The full-size picture stays available for
// reading and for opening from a folder, where it already has a carrying script.
export function distant(img: PageImage, now?: boolean) {
  if (img.ready || !img.dataset.print || location.protocol === 'file:') return load(img, now);
  if (!img.printed) {
    img.src = img.dataset.print;
    img.printed = img.decode().catch(() => load(img, now));
  }
  return img.printed;
}
