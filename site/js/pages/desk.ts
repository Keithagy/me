// Programs, on the laptop: a list of them and of the files of the one that is open, and
// beside it what there is to say about it, or one of its files. The newest comes with the
// landing page, and the others when they are wanted.
import { Live } from '../draw/screen.ts';
import { make, safe, words, copy, load, title, Arrivals } from './page.ts';
import { listing } from './listing.ts';
import { proofOf } from './proof.ts';
import type { Host, Destination } from './page.ts';
import type { Printing } from '../draw/prints.ts';

const files = (n: string) => `<button class="tofiles">${n}</button>`;

export function Desk(section: HTMLElement, host: Host, prints: () => Printing) {
  const works = [...section.querySelectorAll('article')].map((a) => ({
    name: a.id,
    title: title(a),
    article: a,
    density: a.dataset.density || '',
    files: [] as { name: string; src: string; lines: number }[],
  }));
  const el = make('div', 'desk'),
    rail = make('nav', 'rail'),
    doc = make('div', 'doc'),
    were = new Map<string, number>();
  rail.setAttribute('aria-label', 'Programs and their files');
  doc.tabIndex = el.tabIndex = -1;
  el.append(rail, doc);
  // On a narrow window, or beside airy writing, the files come after it and all of it scrolls as one.
  const box = () => (getComputedStyle(doc).overflowY === 'visible' ? el : doc);
  const arrivals = Arrivals(el, works, host, (w) => {
    w.files = [...w.article.querySelectorAll<HTMLAnchorElement>('nav.files a')].map((f) => ({
      name: f.textContent,
      src: decodeURI(f.getAttribute('href')!),
      lines: Number(f.dataset.lines),
    }));
  });
  let work = works[0],
    file = '',
    lives: ReturnType<typeof Live>[] = [],
    asked = 0;
  const key = () => work.name + (file && '/' + file),
    here = (on: boolean) => (on ? ' aria-current="page"' : '');

  function shelf() {
    // Folders are named once, above the first file in them.
    const list = (w: (typeof works)[number]) =>
      '<ul>' +
      w.files
        .map((f, i) => {
          const parts = f.name.split('/'),
            leaf = parts.pop(),
            above = (w.files[i - 1]?.name || '').split('/').slice(0, -1),
            fresh = parts.findIndex((p, k) => p !== above[k]);
          return (
            (fresh < 0 ? [] : parts.slice(fresh))
              .map((p, k) => `<li class="folder" style="--deep:${fresh + k}">${safe(p)}/</li>`)
              .join('') +
            `<li style="--deep:${parts.length}"><a href="#${encodeURI(w.name + '/' + f.name)}"${here(f.name === file)}>${safe(leaf!)}</a><small>${f.lines}</small></li>`
          );
        })
        .join('') +
      '</ul>';
    rail.innerHTML =
      '<ul>' +
      works
        .map(
          (w) =>
            `<li><a href="#${w.name}"${here(w === work && !file)}>${safe(w.title)}</a>${w === work && w.files.length ? list(w) : ''}</li>`,
        )
        .join('') +
      '</ul>';
    const now = rail.querySelector<HTMLElement>('[aria-current]');
    if (!now) return;
    const y = now.offsetTop;
    if (y < rail.scrollTop || y > rail.scrollTop + rail.clientHeight - 40)
      rail.scrollTop = y - rail.clientHeight * 0.4;
  }
  function about() {
    const page = copy(work.article);
    page.className = 'writing ' + work.density;
    page.querySelector('nav.files')?.remove();
    for (const f of page.querySelectorAll('figure.excerpt')) {
      const pre = f.querySelector('pre')!,
        label = f.querySelector('figcaption'),
        name = label?.textContent || 'x.js',
        from = Number(pre.dataset.line) || 0;
      label
        ?.querySelector('a')
        ?.setAttribute('href', '#' + encodeURI(work.name + '/' + name) + ':' + from);
      pre.replaceWith(listing(pre.textContent, name, from));
    }
    if (work.density === 'dense') page.replaceChildren(...pairs([...page.children]));
    if (work.files.length)
      page.querySelector('header')!.insertAdjacentHTML('beforeend', files(work.files.length + ' files'));
    const next = works[works.indexOf(work) + 1];
    if (next) page.append(make('p', 'next', `<a href="#${next.name}">${safe(next.title)}</a>`));
    return page;
  }
  // Side by side: what is said, and the code or the picture it is about.
  function pairs(blocks: Element[]) {
    const out: Element[] = [];
    let pair: HTMLDivElement | null = null;
    for (const n of blocks) {
      if (/^(header|h[1-6]|hr)$/.test(n.localName)) {
        out.push(n);
        pair = null;
        continue;
      }
      const shown = n.localName === 'figure';
      if (!pair || (!shown && pair.lastElementChild!.firstChild && pair.firstElementChild!.firstChild))
        out.push((pair = make('div', 'pair', '<div></div><div></div>')));
      pair.children[+shown].append(n);
    }
    for (const p of out)
      if (p.className === 'pair' && !p.lastElementChild!.firstChild) p.classList.add('alone');
    return out;
  }
  function open(line?: number) {
    for (const l of lives) l.stop();
    lives = [];
    const turn = ++asked,
      back = were.get(key()) || 0;
    shelf();
    el.classList.toggle('alone', !file && work.density === 'airy');
    if (!file) {
      doc.replaceChildren(about());
      for (const img of doc.querySelectorAll('img')) void load(img).then(host.changed);
      for (const f of doc.querySelectorAll('figure.live')) {
        const live = Live(f.querySelector('script')!.textContent, work.title, host.changed);
        f.replaceChildren(live.el);
        lives.push(live);
      }
      box().scrollTop = back;
      host.changed();
      return;
    }
    doc.replaceChildren(
      make(
        'div',
        'file',
        `<p class="path"><a href="#${work.name}">${safe(work.title)}</a> / ${safe(file)} ${files('Files')}</p>`,
      ),
    );
    box().scrollTop = 0;
    const page = doc.firstElementChild!;
    words(work.files.find((f) => f.name === file)!.src).then(
      (text) => {
        if (turn !== asked) return;
        const list = listing(text, file);
        page.append(list);
        const at = line && list.line(line);
        if (at) {
          at.classList.add('here');
          at.scrollIntoView({ block: 'center' });
        } else box().scrollTop = back;
        host.changed();
      },
      () => {
        if (turn === asked) page.append(make('p', '', 'This file did not arrive.'));
      },
    );
  }
  el.addEventListener('click', (e) => {
    if (e.target instanceof Element && e.target.matches('.tofiles'))
      rail.scrollIntoView({ behavior: host.calm() ? 'instant' : 'smooth' });
  });
  let still: ReturnType<typeof setTimeout>;
  for (const n of [doc, rail, el])
    n.addEventListener(
      'scroll',
      () => {
        if (n === box()) were.set(key(), n.scrollTop);
        clearTimeout(still);
        still = setTimeout(host.changed, 160);
      },
      { passive: true },
    );
  return {
    el,
    send: arrivals.send,
    get scroller() {
      return box();
    },
    get name() {
      return key();
    },
    size(_w: number, _h: number, narrow: boolean) {
      el.classList.toggle('narrow', narrow);
      if (!doc.firstChild) open();
    },
    // A program, or one of its files, or a line of one: name/file:line.
    find(name: string) {
      const [, path, line] = name.match(/^(.*?)(?::(\d+))?$/)!,
        k = works.findIndex((w) => path === w.name || path.startsWith(w.name + '/'));
      return k < 0 ? null : { k, file: path.slice(works[k].name.length + 1), line: +line || 0 };
    },
    go({ k, file: wanted = '', line }: Destination) {
      arrivals.reach(k, (late) => {
        const to = works[k];
        // Old bookmarks to a program that has moved from JS to TS. A published
        // JavaScript file always wins, even if both editions are present.
        const there =
          to.files.find((f) => f.name === wanted)?.name ??
          (wanted.endsWith('.js')
            ? to.files.find((f) => f.name === wanted.slice(0, -3) + '.ts')?.name
            : undefined) ??
          '';
        if (to !== work || there !== file || (there && line)) {
          work = to;
          file = there;
          open(there ? line : undefined);
        }
        if (!late) return;
        host.moved();
        // It can come while the laptop is still being walked up to, and is seen on it then.
        if (!host.facing()) this.print();
      });
    },
    tick() {
      arrivals.tick(true);
      if (host.here()) arrivals.near(works.indexOf(work), [1, -1]);
    },
    live(on: boolean) {
      for (const l of lives) l.run(on);
    },
    print() {
      const sheet = proofOf(el);
      if (sheet) prints().sheet('screenPrint', sheet);
    },
  };
}
