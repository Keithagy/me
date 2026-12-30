// An essay, laid out in pages. The browser flows it through columns, and every column is a
// page. What is left to do is what someone making a book would do: size the pictures, let
// the writing run on into the space before one, and see that a picture meant for both
// pages starts on the left.
import { make, px } from './page.ts';

export interface Layout {
  compact: boolean;
  columns: number;
  pw: number;
  margin: number;
  top: number;
  high: number;
  size: number;
}
type Word = [Node, number];

const { min, max, floor, round, log } = Math;
const DENSITY: Record<string, number> = { airy: 1.08, dense: 0.86 };

// Every word under a node, as [text node, where in it].
function wordsOf(node: Node) {
  const out: Word[] = [],
    walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  while (walk.nextNode())
    for (const m of (walk.currentNode.textContent ?? '').matchAll(/\S+/g))
      out.push([walk.currentNode, m.index]);
  return out;
}
const range = document.createRange();
const leftOf = ([node, at]: Word) => {
  range.setStart(node, at);
  range.setEnd(node, at + 1);
  return range.getBoundingClientRect().left;
};

// Pictures shown together fill the width of the page in rows, each as tall as its
// neighbours, in whichever arrangement makes them largest without favouring some.
function hang(images: HTMLImageElement[], width: number, height: number) {
  const shape = (i: HTMLImageElement) => +i.style.getPropertyValue('--shape'),
    space = max(6, width * 0.014),
    n = images.length;
  let best: { rows: HTMLImageElement[][]; size: number; tall: number[] } | undefined;
  for (let cuts = 0; cuts < 1 << min(n - 1, 12); cuts++) {
    const rows: HTMLImageElement[][] = [[]];
    images.forEach((image, i) => {
      rows.at(-1)!.push(image);
      if ((cuts >> i) & 1 && i < n - 1) rows.push([]);
    });
    const tall = rows.map((r) => (width - space * (r.length - 1)) / r.reduce((s, i) => s + shape(i), 0)),
      k = min(1, (height - space * (rows.length - 1)) / tall.reduce((a, b) => a + b));
    const size = rows.reduce((s, r, j) => s + r.length * log(tall[j] * k), 0);
    if (!best || size > best.size) best = { size, rows, tall: tall.map((t) => t * k) };
  }
  if (!best) throw Error('No layout for the images');
  const hung = make('div', 'hung');
  hung.style.gap = px(space);
  const { rows, tall } = best;
  rows.forEach((r, j) => {
    const line = make('div');
    line.style.gap = px(space);
    for (const i of r) {
      i.style.height = px(tall[j]);
      i.style.width = px(tall[j] * shape(i));
      line.append(i);
    }
    hung.append(line);
  });
  return hung;
}

export class Book {
  pages = 0;
  flow!: HTMLElement;
  private layout?: Layout;
  private get m() {
    if (!this.layout) throw Error('Book has not been laid out');
    return this.layout;
  }
  private html = '';
  readonly name;
  readonly article?: HTMLElement;
  readonly title?: string;
  constructor(about: { name: string; title?: string; article?: HTMLElement }) {
    this.name = about.name;
    if (about.article) this.article = about.article;
    if (about.title !== undefined) this.title = about.title;
  }
  bind(flow: HTMLElement) {
    this.flow = flow;
    this.html = flow.innerHTML;
    delete this.layout;
  }
  get box() {
    return this.flow.getBoundingClientRect();
  }
  // Which page something starts on, and where it ends.
  column(node: Element) {
    return floor((node.getBoundingClientRect().left - this.box.left + 1) / this.m.pw);
  }
  end(node: Element) {
    const r = [...node.getClientRects()].at(-1),
      b = this.box;
    return r && { column: floor((r.left - b.left + 1) / this.m.pw), bottom: r.bottom - b.top };
  }

  // All the space between text columns belongs to the margins. A spread can use
  // the whole width between the two outer margins, including the fold.
  compose(m: Layout) {
    if (this.layout === m) return this;
    this.layout = m;
    const { flow } = this,
      { columns, pw, margin, top, high, size } = m,
      width = pw - 2 * margin,
      density = flow.dataset.density || '',
      between = 2 * margin;
    flow.innerHTML = this.html;
    flow.style.cssText = `font-size:${px(size * (DENSITY[density] || 1))};left:${px(margin)};top:${px(top)};height:${px(high)};width:${px(columns * pw - between)};columns:${columns};column-gap:${px(between)}`;
    if (flow.classList.contains('contents')) {
      this.pages = max(1, round((flow.scrollWidth + between) / pw));
      return this;
    }
    this.open(density);
    for (const f of flow.querySelectorAll('figure')) this.place(f, width, density);
    this.settle();
    this.pages = this.end(flow.lastElementChild!)!.column + 1;
    if (columns === 2 && this.pages % 2) this.pages++;
    // Folios at the outer corners, or centred under a single column.
    for (let n = 1; n < this.pages; n++) {
      const folio = make('span', 'folio', String(n + 1)),
        left = columns === 2 && n % 2 === 0;
      folio.style.left = px(n * pw + (columns === 1 ? width / 2 : left ? 0 : width));
      folio.style.top = px(high + margin * 0.32);
      if (left) folio.style.transform = 'none';
      flow.append(folio);
    }
    return this;
  }
  // An essay that opens on a picture, or a few words, gives them a page.
  open(density: string) {
    const { flow, m } = this,
      blocks = [...flow.children],
      first = blocks.findIndex((n) => n.localName === 'figure'),
      before = blocks.slice(0, first);
    const few = first > 0 && before.reduce((n, x) => n + (x.textContent?.length ?? 0), 0) < 560;
    if (density === 'dense' || (!few && density !== 'airy')) return;
    const opening = make('div', 'opening');
    // Set the first photograph under the title on a phone. A long introduction
    // or a group of photographs still has an opening to itself.
    if (
      m.columns === 1 &&
      few &&
      !blocks[first].matches('.full,.small') &&
      blocks[first].querySelectorAll('img').length === 1
    ) {
      opening.classList.add('frontispiece');
      opening.append(blocks[0], blocks[first]);
      flow.prepend(opening);
      return;
    }
    opening.append(...(few ? before : [blocks[0]]));
    flow.prepend(opening);
    if (few && opening.scrollHeight > m.high + 1) opening.after(...before.slice(1));
  }
  // Sizes the pictures of one figure to the room there is for them.
  place(f: HTMLElement, width: number, density: string) {
    const { columns, pw, high, size } = this.m,
      images = [...f.querySelectorAll<HTMLImageElement>(':scope>img')];
    if (!images.length) return;
    const full = f.classList.contains('full'),
      small = f.classList.contains('small'),
      within = small || (density === 'dense' && !full);
    const room = full && columns === 2 ? pw + width : width,
      note = f.querySelector('figcaption');
    f.classList.add(within ? 'within' : 'plate');
    if (full) f.style.width = px(room);
    // The caption is measured by itself. The pictures have what it leaves.
    for (const i of images) i.remove();
    const title = f.closest('.frontispiece')?.querySelector('header');
    const left =
      (within ? high * 0.62 : high) -
      (note ? note.offsetHeight + size * 1.2 : 0) -
      (title?.offsetHeight || 0);
    f.prepend(hang(images, small ? width * 0.62 : room, max(high * 0.25, left)));
  }
  // What is written stays in the order it was written in. But a page is not left with only
  // a line or two on it before a picture, and one meant for both pages starts on the left.
  settle() {
    const {
      flow,
      m: { columns, high, size },
    } = this;
    for (const f of flow.querySelectorAll('figure')) {
      const last = f.previousElementSibling,
        end = last?.localName === 'p' && this.end(last);
      if (end && end.column < this.column(f) && end.bottom < high * 0.3) {
        // A few lines can share a tall opening with the following picture if it
        // fits at its full size, with space to breathe above it.
        const left = high - end.bottom;
        if (
          columns === 1 &&
          f.matches('.plate:not(.full)') &&
          f.querySelector<HTMLElement>('.hung')!.offsetHeight +
            (f.querySelector('figcaption')?.offsetHeight || 0) +
            size * 3 <
            left
        ) {
          f.style.breakBefore = 'auto';
          f.style.height = px(left - 1);
        } else this.fill(f);
      }
      if (columns === 1 || !f.classList.contains('full')) continue;
      if (this.column(f) % 2) f.before(make('i', 'blank'));
      f.after(make('i', 'blank'));
    }
  }
  // The writing after a picture runs on to fill the page before it.
  fill(figure: HTMLElement) {
    const {
        flow,
        m: { pw, high },
      } = this,
      line = parseFloat(getComputedStyle(flow).lineHeight);
    for (let guard = 0; guard < 16; guard++) {
      const last = figure.previousElementSibling,
        next = figure.nextElementSibling;
      if (last?.localName !== 'p' || next?.localName !== 'p') return;
      const end = this.end(last)!;
      if (end.column !== this.column(figure) - 1 || high - end.bottom < line * 4) return;
      figure.before(next);
      if (this.end(next)!.column <= end.column) continue;
      const rest = this.cut(next, this.box.left + (end.column + 1) * pw - 1);
      if (rest) figure.after(rest);
      return;
    }
  }
  // Cuts a paragraph where its column ends.
  cut(p: Element, limit: number) {
    const words = wordsOf(p);
    let a = 0,
      b = words.length;
    while (a < b) {
      const m = (a + b) >> 1;
      if (leftOf(words[m]) >= limit) b = m;
      else a = m + 1;
    }
    if (!a || a >= words.length) return null;
    const rest = p.cloneNode(false) as Element;
    range.setStart(...words[a]);
    range.setEndAfter(p.lastChild!);
    rest.append(range.extractContents());
    rest.classList.add('rest');
    return rest;
  }

  // ---- A place is a block, and how far through its words, so 20.5 is the middle of the
  // twentieth. It means the same however the pages fall.
  said(i: number | string) {
    return [...this.flow.querySelectorAll(`[data-i="${i}"]`)].flatMap(wordsOf);
  }
  pageOf(word: Word) {
    return floor((leftOf(word) - this.box.left + 1) / this.m.pw);
  }
  placeAt(page: number) {
    const first = [...this.flow.querySelectorAll<HTMLElement>('[data-i]')].find(
      (n) => (this.end(n)?.column ?? -1) >= page,
    );
    if (!first) return 0;
    const words = this.said(first.dataset.i!),
      n = words.findIndex((w) => this.pageOf(w) >= page);
    return Number(first.dataset.i) + max(0, n) / (words.length + 1);
  }
  seek(place: number) {
    const i = floor(place),
      words = this.said(i),
      n = round((place - i) * (words.length + 1)),
      block = this.flow.querySelector(`[data-i="${i}"]`);
    return n ? this.pageOf(words[min(n, words.length - 1)]) : block ? this.column(block) : 0;
  }
}
