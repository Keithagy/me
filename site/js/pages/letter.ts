// About whoever made it all: a letter, on an ordinary sheet of paper in the briefcase. It is
// as large as there is room for, down to a size that depends on how much is wanted at
// once. What is left over goes on another sheet, and so does whatever follows a rule. The
// sheet on top goes round to the back to show the next, and comes back to cover it.
import { make, px, copy, load } from './page.ts';
import { proofOf } from './proof.ts';
import type { Host, Destination } from './page.ts';
import type { Printing } from '../draw/prints.ts';

const { min, max, floor, ceil } = Math,
  glide = (x: number) => x * x * x * (x * (6 * x - 15) + 10),
  SLIDE = 1.25;
const LEAST: Record<string, number> = { airy: 23, dense: 15.5, '': 18 },
  LEAST_NARROW: Record<string, number> = { airy: 20, dense: 15.5, '': 17 };

export function Letter(section: HTMLElement, host: Host, prints: () => Printing) {
  const el = make('div', 'letter'),
    more = make('button', 'more', '\u2192');
  el.tabIndex = -1;
  more.hidden = true;
  more.setAttribute('aria-label', 'More');
  const parts = [...section.querySelectorAll('article')].map((article) => {
    const page = copy(article),
      part = make('div', 'part'),
      flow = make('div', 'flow'),
      first = page.firstElementChild;
    if (first && /^H\d$/.test(first.tagName)) first.className = 'name';
    let ruled = false,
      rules = 0;
    for (const n of Array.from(page.children)) {
      if (n.localName === 'hr') {
        ruled = true;
        continue;
      }
      if (ruled) {
        n.classList.add('after');
        rules++;
        ruled = false;
      }
      flow.append(n);
    }
    part.append(flow);
    el.append(part);
    for (const img of flow.querySelectorAll('img')) void load(img).then(host.changed);
    return {
      name: article.id,
      density: article.dataset.density || '',
      part,
      flow,
      rules,
      stride: 0,
      pages: 0,
      sinks: 0,
    };
  });
  el.append(more);

  let W = 0,
    room = 0,
    pad = 0,
    k = 1,
    slim = false,
    at = [0, 0];
  function compose(p: (typeof parts)[number]) {
    const { part, flow } = p,
      gap = 2 * pad + 4; // what comes next is off the sheet
    Object.assign(part.style, { display: 'block', top: px(pad), width: px(W), height: px(room) });
    // In a very low window it may be smaller still, before it is broken up.
    const least = min((slim ? LEAST_NARROW : LEAST)[p.density], max(13.5, room / 14 / k));
    let size = slim ? 19 : 21,
      foot = 0;
    for (;;) {
      size = max(size, least);
      Object.assign(flow.style, {
        width: px(W),
        height: px(room - foot),
        fontSize: px(size * k),
        columnWidth: px(W),
        columnGap: px(gap),
        transform: '',
      });
      p.stride = W + gap;
      p.pages = max(1, ceil((flow.scrollWidth + gap) / p.stride - 0.02));
      if (size > least && p.pages > p.rules + 1) {
        size -= 1.5;
        continue;
      }
      // Where there is more to come, there is a line left for saying so.
      if (foot || (p.pages < 2 && parts.length < 2)) break;
      foot = 26 * k;
    }
    // A short one does not begin at the very top.
    const used =
      max(...[...flow.children].flatMap((n) => [...n.getClientRects()]).map((r) => r.bottom)) -
      part.getBoundingClientRect().top;
    p.sinks = p.pages < 2 ? max(0, (room - used) * 0.12) : 0;
  }
  function arrange() {
    parts.forEach(({ part, flow, stride, sinks }, i) => {
      const on = i === at[0],
        over = -at[1] * stride;
      part.style.display = on ? 'block' : 'none';
      if (!on) return;
      part.style.top = px(pad + sinks);
      const { left, top } = part.getBoundingClientRect(),
        here = (n: Element) =>
          [...n.getClientRects()].filter((r) => r.left > left - 2 && r.left < left + W);
      flow.style.transform = at[1] ? `translateX(${px(over)})` : '';
      // Only what is on this sheet can be come to by keyboard.
      for (const a of flow.querySelectorAll('a')) a.tabIndex = here(a).length ? 0 : -1;
      if (!at[1]) return;
      // A sheet with little on it has it in the middle.
      const said = [...flow.children].flatMap(here),
        above = min(...said.map((r) => r.top)),
        high = max(...said.map((r) => r.bottom)) - above;
      flow.style.transform = `translate(${px(over)},${px(max(0, (room - high) * 0.36) - above + top)})`;
    });
    more.hidden = !beside(1);
  }
  function beside(by: number) {
    let [i, n] = at;
    n += by;
    if (n < 0) {
      if (!parts[--i]) return null;
      n = parts[i].pages - 1;
    } else if (n >= parts[i].pages) {
      if (!parts[++i]) return null;
      n = 0;
    }
    return [i, n];
  }
  const print = (name = 'letterPrint') => {
    const sheet = proofOf(el);
    if (sheet) prints().sheet(name, sheet);
  };

  // ---- One sheet over another. `time` is how long it has been on its way, `by` which way.
  let moving = false,
    time = 0,
    by = 1;
  function put(to: number[]) {
    moving = false;
    at = to;
    arrange();
    print();
  }
  function go(to: number[]) {
    if (to[0] === at[0] && to[1] === at[1]) return;
    if (!host.facing() || host.calm()) {
      put(to);
      host.moved();
      return;
    }
    by = to[0] - at[0] || to[1] - at[1];
    // Going on, the one we have is on top. Going back, the one we want is.
    print(by < 0 ? 'nextPrint' : 'letterPrint');
    host.hide();
    at = to;
    arrange();
    print(by < 0 ? 'letterPrint' : 'nextPrint');
    moving = true;
    time = 0;
    host.moved();
  }
  return {
    el,
    paged: true,
    get at() {
      return at;
    },
    get name() {
      return parts[at[0]].name;
    },
    find(name: string) {
      const i = parts.findIndex((p) => p.name === name);
      return i < 0 ? null : { k: i };
    },
    go({ k }: Destination) {
      go([k, 0]);
    },
    step(by: number) {
      const to = !moving && beside(by);
      if (to) go(to);
      return !!to || moving;
    },
    size(w: number, h: number, narrow: boolean) {
      pad = w * (narrow ? 0.085 : 0.1);
      W = floor(w - 2 * pad);
      room = h - 2 * pad;
      slim = narrow;
      k = +getComputedStyle(el).getPropertyValue('--k') || 1;
      el.style.setProperty('--pad', px(pad));
      moving = false;
      for (const p of parts) compose(p);
      at = [at[0], min(at[1], parts[at[0]].pages - 1)];
      arrange();
    },
    tick(dt: number) {
      if (!moving) return;
      time += dt;
      if (time < SLIDE) return;
      put(at);
      if (host.facing()) host.show();
    },
    get still() {
      return !moving;
    },
    // How far round to the back the top sheet is.
    get round() {
      const e = moving ? glide(min(1, time / SLIDE)) : 0;
      return moving && by < 0 ? 1 - e : e;
    },
    // Whoever comes to it next finds the beginning.
    away() {
      if (at[0] || at[1] || moving) put([0, 0]);
    },
    print,
  };
}
