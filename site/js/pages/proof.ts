type Box = Pick<DOMRect, 'top' | 'right' | 'bottom' | 'left'>;
// Takes a print of a piece of the page as it is laid out at this moment, so that the
// things in the water can carry the very pages you will read when you get there. It knows
// the little that those pages are made of: words, pictures, plain grounds and rules.
const sheet = document.createElement('canvas'),
  ctx = sheet.getContext('2d')!,
  range = document.createRange(),
  rises = new Map<string, number>();
let box: Box, fine: number; // the piece of the window that is wanted, and pixels of the print to one of the window's
// It has to be on the page to be given the page's own weight of type.
sheet.hidden = true;
document.body.append(sheet);

const clear = (v: string) => v === 'transparent' || /^rgba\(.*, 0\)$/.test(v),
  misses = (r: Box) =>
    r.right < box.left || r.left > box.right || r.bottom < box.top || r.top > box.bottom;
const fontOf = (s: CSSStyleDeclaration) =>
  [s.fontStyle, s.fontWeight, s.fontSize, s.fontFamily].join(' ');
// How far under the top of a word its line is. Browsers keep it to whole pixels.
function rise(font: string) {
  if (!rises.has(font)) {
    ctx.font = font;
    rises.set(font, Math.round(ctx.measureText('x').fontBoundingBoxAscent));
  }
  return rises.get(font)!;
}
function word(text: string, r: DOMRect, down: number, broad: number) {
  if (misses(r)) return;
  const y = box.top + Math.round((r.top + down - box.top) * fine) / fine;
  ctx.fillText(text, r.left, y);
  if (broad) {
    ctx.lineWidth = broad;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = ctx.fillStyle;
    ctx.strokeText(text, r.left, y);
  }
}
function words(node: Text, style: CSSStyleDeclaration) {
  const font = fontOf(style),
    size = parseFloat(style.fontSize),
    down = rise(font),
    broad = parseFloat(style.webkitTextStrokeWidth),
    { data } = node;
  const rects = (from: number, to: number) => {
    range.setStart(node, from);
    range.setEnd(node, to);
    return range.getClientRects();
  };
  ctx.font = font;
  ctx.fillStyle = style.color;
  for (const { 0: text, index } of data.matchAll(/\S+/g)) {
    const end = index + text.length,
      whole = rects(index, end);
    if (whole.length < 2) {
      if (whole[0]) word(text, whole[0], down, broad);
      continue;
    }
    // Broken over two lines, or written without spaces.
    let from = index,
      line = null;
    const put = (to: number) => {
      const [r] = rects(from, to);
      if (r) word(data.slice(from, to), r, down, broad);
    };
    for (let i = index; i < end; i++) {
      const top = rects(i, i + 1)[0]?.top;
      if (line !== null && Math.abs(top - line) > size * 0.5) {
        put(i);
        from = i;
      }
      line = top;
    }
    put(end);
  }
}
// The dash or the number of a line in a list, which stands beside it and is not in the page.
function bullet(el: Element, style: CSSStyleDeclaration) {
  const list = el.parentElement,
    first = document
      .createTreeWalker(el, 4, { acceptNode: (n) => (n.textContent?.trim() ? 1 : 3) })
      .nextNode(),
    said = style.listStyleType;
  if (!first || said === 'none') return;
  range.selectNodeContents(first);
  const [at] = range.getClientRects(),
    text =
      list instanceof HTMLOListElement
        ? list.start + [...list.children].indexOf(el) + '. '
        : said.replace(/^"|"$/g, '');
  if (!at || misses(at)) return;
  ctx.font = fontOf(style);
  ctx.fillStyle = getComputedStyle(el, '::marker').color;
  ctx.fillText(
    text,
    el.getBoundingClientRect().left - ctx.measureText(text).width,
    at.top + rise(ctx.font),
  );
}
function mark(el: Element, whole = false) {
  const style = getComputedStyle(el),
    r = el.getBoundingClientRect();
  // Columns run on to the side of the box they are in.
  if (
    style.display === 'none' ||
    (!whole && style.display !== 'contents' && misses(r) && el.scrollWidth <= el.clientWidth + 1)
  )
    return;
  const alpha = ctx.globalAlpha,
    held = /hidden|auto|clip|scroll/.test(style.overflowX + style.overflowY),
    fill = (colour: string, ...rect: [number, number, number, number]) => {
      ctx.fillStyle = colour;
      ctx.fillRect(...rect);
    };
  ctx.globalAlpha *= Number(style.opacity);
  const { backgroundColor: ground } = style,
    { left, top, right, bottom, width, height } = r,
    [a, b, c, d] = (['Top', 'Right', 'Bottom', 'Left'] as const).map((k) =>
      style[`border${k}Style`] === 'none' ? 0 : parseFloat(style[`border${k}Width`]),
    );
  const lined = style.textDecorationLine === 'underline',
    struck = style.textDecorationLine === 'line-through',
    inline = style.display === 'inline' && (lined || struck || !clear(ground)),
    rects = inline ? [...el.getClientRects()] : [r];
  if (!clear(ground)) for (const q of rects) fill(ground, q.left, q.top, q.width, q.height);
  if (a) fill(style.borderTopColor, left, top, width, a);
  if (b) fill(style.borderRightColor, right - b, top, b, height);
  if (c) fill(style.borderBottomColor, left, bottom - c, width, c);
  if (d) fill(style.borderLeftColor, left, top, d, height);
  if (inline && (lined || struck) && el.textContent?.trim())
    for (const q of rects)
      fill(
        style.color,
        q.left,
        q.top + rise(fontOf(style)) + parseFloat(style.fontSize) * (lined ? 0.2 : -0.24),
        q.width,
        1,
      );
  if (style.display === 'list-item') bullet(el, style);

  if (
    (el instanceof HTMLImageElement && el.complete && el.naturalWidth) ||
    (el instanceof HTMLCanvasElement && el.width) ||
    (el instanceof HTMLVideoElement && el.readyState > 1)
  ) {
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(el, left + d, top + a, width - b - d, height - a - c);
  }
  if (held) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, width, height);
    ctx.clip();
  }
  for (const node of el.childNodes)
    if (node instanceof Text) {
      if (node.data.trim()) words(node, style);
    } else if (node instanceof Element && !/^(script|style)$/.test(node.localName)) mark(node);
  if (held) ctx.restore();
  ctx.globalAlpha = alpha;
}
// What `el` looks like inside a rectangle of the window, on `ground`.
export function proof(el: Element, rect: Box, wide: number, high: number, ground: string) {
  box = rect;
  sheet.width = wide;
  sheet.height = high;
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, wide, high);
  ctx.textBaseline = 'alphabetic';
  const x = wide / (rect.right - rect.left),
    y = (fine = high / (rect.bottom - rect.top));
  ctx.setTransform(x, 0, 0, y, -rect.left * x, -rect.top * y);
  // An essay runs on to the side of its own box, page after page.
  mark(el, true);
  return sheet;
}
// All of an element, as large as it is on this screen.
export function proofOf(el: Element) {
  const r = el.getBoundingClientRect(),
    k = Math.min(2, devicePixelRatio || 1, 2048 / Math.max(r.width, r.height));
  return (
    r.width &&
    proof(el, r, Math.round(r.width * k), Math.round(r.height * k), getComputedStyle(el).backgroundColor)
  );
}
