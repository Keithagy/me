// Markdown, turned into the HTML of one piece of work. README.md says how to write it.
import { reason, type Work, type Source, type Complain, type Quote, type Memory } from './model.ts';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { Marked, Parser, Lexer, type Token, type Tokens, type MarkedToken } from 'marked';
import { mediaOf, print, cover } from './media.ts';
import { quote, moved } from './source.ts';
import type { Queries } from './last.ts';

export interface RenderContext {
  ask: Queries;
  media: Map<string, { kept: string; carried?: boolean }>;
  notes: string[];
}
// Our only Marked extension emits ordinary image tokens.
const isImage = (t: Token): t is Tokens.Image => t.type === 'image';

const marked = new Marked();
// What a picture shows, up to its file. It can have brackets of its own.
const SHOWS = String.raw`!\[((?:[^\[\]\\]|\\[^]|\[[^\[\]]*\])*)\]\(`,
  SPACED = RegExp(
    '^' + SHOWS + String.raw`[ \t]*((?:[^<>()\n"]|\([^()\n"]*\))+?\.\w+)(?:[ \t]+"([^"\n]*)")?[ \t]*\)`,
  ),
  SEEMS = RegExp(SHOWS);
// Markdown wants <brackets> round a file name with spaces in it. People do not.
marked.use({
  extensions: [
    {
      name: 'spaced',
      level: 'inline',
      start: (src) => src.indexOf('!['),
      tokenizer(src) {
        const [raw, text, href, title] = src.match(SPACED) || [];
        if (raw && /[\s()]/.test(href))
          return {
            type: 'image',
            raw,
            href,
            text,
            title: title ?? null,
            tokens: this.lexer.inlineTokens(text),
          };
        return undefined;
      },
    },
  ],
});
// What a picture shows, as it goes between quotes: the words alone, without any marks.
const plainly = (tokens: Token[]): Token[] =>
  tokens.map((t) =>
    t.type === 'html'
      ? { type: 'text', raw: t.raw, text: t.raw }
      : 'tokens' in t && t.tokens
        ? { ...t, tokens: plainly(t.tokens) }
        : t,
  );
const shows = (t: Tokens.Image) =>
  Parser.parseInline([{ ...t, href: '-', title: null, tokens: t.tokens && plainly(t.tokens) }]).match(
    / alt="([^"]*)"/,
  )![1];
export const escape = (s: unknown) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export const slugged = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '');

// A folder cannot have a name of more than 255 bytes, and there is more to come after it.
export const LONGEST = 180,
  short = (s: string) => {
    while (Buffer.byteLength(s) > LONGEST) s = s.slice(0, -1);
    return s.toWellFormed().replace(/[\uFFFD-]+$/, '');
  };

// Lines like `title: Low water` between two rules, and nothing else.
const PICTURE = /^glsl\s+picture(?:\s+(\d+))?\s*$/;
const FRONT = /^---[ \t]*\r?\n((?:[ \t]*(?:[\w-]+[ \t]*:.*)?\r?\n)*)---[ \t]*(?:\r?\n|$)/;
const NEARLY = /^---[ \t]*\r?\n\s*(title|date|density|aliases|by|source|files)[ \t]*:/i;
const isDate = (s: string) =>
  /^\d{4}-\d\d-\d\d$/.test(s) && +new Date(s) && new Date(s).toISOString().startsWith(s);
export function read(text: string, allowed: string[], complain: Complain) {
  const [whole = '', top = ''] = text.match(FRONT) || [],
    front: Record<string, string> = {},
    keys = ['title', 'date', 'density', 'aliases', ...allowed];
  if (!whole && NEARLY.test(text)) {
    const odd = text
      .split(/\r?\n/)
      .slice(1)
      .find((l) => l.trim() && !/^[ \t]*[\w-]+[ \t]*:/.test(l));
    complain(
      `What is at the top cannot be read. It is lines like title: Low water, between two lines of ---${odd && !/^---[ \t]*$/.test(odd) ? `, and “${odd.trim().slice(0, 40)}” is not` : ''}.`,
      odd || '---',
    );
  }
  for (const line of top.split(/\r?\n/)) {
    const [, name, value] = line.match(/^\s*([^:#]+?)\s*:\s*(.*?)\s*$/) || [],
      key = name?.toLowerCase();
    if (!key) continue;
    if (!keys.includes(key))
      complain(
        `“${name}” means nothing here. What can go at the top is ${keys.slice(0, -1).join(', ')} and ${keys.at(-1)}.`,
        line,
      );
    const said = value.replace(/^(['"])(.*)\1$/, '$2').trim();
    // What is left empty is left out.
    if (!said) continue;
    if (Object.hasOwn(front, key)) complain(`${name} is there twice.`, line);
    front[key] = said;
    if (key === 'date' && !isDate(said))
      complain(`“${said}” is not a date. Write it like 2026-12-29.`, line);
    if (key === 'density' && !['airy', 'dense'].includes(said))
      complain(`“${said}” is not a density. It can be airy or dense, or left out.`, line);
  }
  return {
    ...front,
    aliases: (front.aliases || '').split(',').map(slugged).filter(Boolean),
    body: text.slice(whole.length),
  };
}

// A few marks that markdown has no sign for can be written as HTML. All others would tie
// the writing to how a page is made, or break it.
const MARKS = new Set(
    'a abbr b bdi bdo br cite code del dfn em i ins kbd mark q rp rt ruby s samp small span strong sub sup time u var wbr'.split(
      ' ',
    ),
  ),
  ALONE = new Set('br wbr hr img input'.split(' ')),
  SAID = /^(href|title|lang|dir|datetime|cite)$/;
const TAG = /<!--[^]*?(?:-->|$)|<(\/?)([a-z][\w-]*)((?:[^<>"']|"[^"]*"|'[^']*')*)>|<[!?][^>]*>?/gi;
const written = (raw: string, complain: Complain, link: (href: string) => string) =>
  raw.replace(TAG, (tag: string, end: string, name: string = '', said: string = '') => {
    if (tag.startsWith('<!--')) return '';
    const is = name.toLowerCase();
    if (!MARKS.has(is)) {
      complain(
        /^(img|picture|video|audio)$/.test(is)
          ? `Write a picture, film or recording as ![what it shows](file), and not as <${is}>.`
          : `${name ? `<${is}>` : tag} cannot be used here. Markdown will do for most things, and small marks such as <kbd>, <sub> and <br> are fine.`,
        tag,
      );
      return '';
    }
    if (end) return `</${is}>`;
    const kept = [...said.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)]
      .filter(([, k]) => SAID.test(k.toLowerCase()))
      .map(([, k, a, b, c]) => [k.toLowerCase(), a ?? b ?? c]);
    return `<${is}${kept.map(([k, v]) => ` ${k}="${(k === 'href' ? link(v) : v).replace(/"/g, '&quot;')}"`).join('')}>`;
  });
// Every mark has to be closed where it was opened. What markdown makes always is.
function closed(html: string, text: string, complain: Complain) {
  const open: string[] = [],
    wrong = (name: string, end: string) =>
      complain(
        `<${end}${name}> is not ${end ? 'opened' : 'closed'} in the paragraph it is in. If it is not meant as a mark, write \\<${end}${name} instead.`,
        `<${end}${name}`,
      );
  for (const [, end, name] of html.matchAll(TAG)) {
    if (!name || ALONE.has(name)) continue;
    if (!end) open.push(name);
    else if (open.at(-1) === name) open.pop();
    // Of two that are crossed, the one that was written by hand is at fault.
    else
      return RegExp(`<${open.at(-1)}\\b`, 'i').test(text) ? wrong(open.at(-1)!, '') : wrong(name, '/');
  }
  if (open.length) wrong(open.at(-1)!, '');
}

// `work` is what `read` gave, with the file it came from, its `slug` and how to `complain`.
// `source` is its files, if it is a program. What it mentions is put in `out`: `media`, by
// the address it will have, and `notes` for whoever is writing. `out.ask` is where it asks for
// files, and what a name in a link leads to (last.ts). `record` is what was kept of its
// program (kept.ts). An essay in the `album` has its first picture made ready for the
// contents, as `work.cover`, and the one the album is `open` at has prints of its first and
// last.
export async function render(
  work: Work,
  source: Source[],
  out: RenderContext,
  {
    album = false,
    open = false,
    record = null,
  }: { album?: boolean; open?: boolean; record?: Memory | null } = {},
) {
  const html: string[] = [],
    complain = work.complain,
    note = (what: string) => out.notes.push(`${work.near}: ${what}`);
  let tokens: MarkedToken[];
  try {
    tokens = marked.lexer(work.body) as MarkedToken[];
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    complain('It is nested too deeply to be read.');
    return html;
  }
  // Where a link leads: to a piece of work, by the name it has now, or to a whole address.
  function link(href: string) {
    if (href.startsWith('#')) {
      let name = href.slice(1);
      try {
        name = decodeURI(name);
      } catch {}
      const [, first, rest] = name.match(/^([^/:]*)([^]*)$/)!,
        to = out.ask.name(first);
      if (to) return '#' + to + rest;
      note(`${href} leads nowhere, because there is no piece of that name.`);
    } else if (!href.trim())
      complain(
        'A link leads nowhere. Put an address in it, or the name of a piece, like this: [words](#low-water).',
        work.body.match(/\]\(\s*\)/)?.[0],
      );
    else if (/^\s*(javascript|vbscript|data):/i.test(href) || !/^([a-z][a-z\d+.-]*:|\/)/i.test(href))
      complain(
        `${href.trim().slice(0, 60)} is not something a link can lead to. It can be a whole address, starting with https://, or the name of a piece, like this: #low-water.`,
        href,
      );
    return href;
  }
  try {
    // HTML that stands by itself is a paragraph like any other, once its remarks are gone.
    const plain = (t: Token) => {
      const text = t.raw.replace(/<!--[^]*?(?:-->|$)/g, '').trim();
      return Object.assign(
        t,
        text
          ? { type: 'paragraph', text, tokens: Lexer.lexInline(text, marked.defaults) }
          : { type: 'space' },
      ) as MarkedToken;
    };
    // Dashes straight under a paragraph make it a heading. Nobody means that.
    tokens = tokens.flatMap((t) =>
      t.type === 'html'
        ? [plain(t)]
        : t.type === 'heading' && /\n-+\s*$/.test(t.raw)
          ? [
              { ...t, type: 'paragraph' },
              { type: 'hr', raw: '' },
            ]
          : [t],
    );
    // Pictures that stand by themselves are shown one by one, further on.
    const alone = new Set(
      tokens.flatMap((t) => (t.type === 'paragraph' ? t.tokens.filter(isImage) : [])),
    );
    await Promise.all(
      marked
        .walkTokens(tokens, async (token) => {
          const t = token as MarkedToken;
          if (t.type === 'image') {
            t.text = shows(t);
            t.tokens = [];
          }
          if (t.type === 'html' && t.block) plain(t);
          else if (t.type === 'html') t.text = t.raw = written(t.raw, complain, link);
          else if (t.type === 'checkbox')
            Object.assign(t, { type: 'text', text: t.checked ? '☑ ' : '☐ ' });
          else if (t.type === 'link') t.href = link(t.href);
          else if (t.type === 'text' && !t.tokens && SEEMS.test(t.raw))
            complain(
              'This looks like a picture, but cannot be read as one. Write it like this: ![what it shows](file.jpg)',
              t.raw.match(SEEMS)![0],
            );
          else if (t.type === 'image' && !alone.has(t)) {
            const { kind = 'picture' } = mediaOf(t.href) || {},
              made = kind === 'picture' && (await asset(t));
            // In the middle of a list or a table it is as it is, with no size or caption.
            if (made)
              Object.assign(t, {
                type: 'html',
                text: `<img src="${made.src}" width="${made.width}" height="${made.height}" alt="${t.text}" loading="lazy">`,
              });
            else if (kind !== 'picture')
              complain(
                `${t.href} is in the middle of something. Put it in a paragraph of its own.`,
                t.href,
              );
          }
        })
        .filter((task) => task !== undefined),
    );
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    complain('It is nested too deeply to be read.');
    return html;
  }
  const photos = album
    ? tokens.flatMap((t) => (t.type === 'paragraph' ? t.tokens.filter(isImage) : []))
    : [];
  // Finds, prepares and names a file that is mentioned.
  async function asset({ href }: { href: string }) {
    let plain = href;
    try {
      plain = decodeURI(href);
    } catch {}
    const wanted = path.resolve(path.dirname(work.file), plain),
      dir = path.dirname(wanted),
      name = path.basename(wanted),
      wrong = (what: string) => {
        complain(`${plain} ${what}`, plain);
      };
    if (/^[a-z]+:\/\//i.test(href))
      return wrong('is somewhere else. Save it next to this page and use its name.');
    // Asked of the folder, because a Mac does not mind the wrong capitals and most hosts do.
    out.ask.file(dir);
    const beside = await readdir(dir).catch(() => []),
      same = (n: string) => n.normalize('NFC'),
      found = [path.basename(href), name]
        .map((wish) => beside.find((n) => same(n) === same(wish)))
        .find(Boolean);
    if (!found) {
      const meant = beside.find((n) => same(n).toLowerCase() === same(name).toLowerCase()),
        others = beside.filter(mediaOf);
      complain(
        `There is no ${plain}. ${meant ? `There is ${meant}.` : others.length ? `Next to it there are ${others.join(', ')}.` : ''}`.trim(),
        plain,
      );
      return;
    }
    const media = mediaOf(name);
    if (!media) return wrong('is not a kind of file this can show. Save it as a JPEG, PNG, MP4 or MP3.');
    out.ask.file(path.join(dir, found));
    try {
      const { base, ending, also = {}, ...about } = await media.make(path.join(dir, found)),
        kept = base + ending;
      if (!ending) throw Error('Missing media format');
      let src = `works/${work.slug}/${short(slugged(path.parse(name).name)) || 'file'}`;
      while ((out.media.get(src + ending)?.kept || kept) !== kept) src += '-';
      const put = (tail: string, carried = true) => {
        out.media.set(src + tail, { kept: base + tail, carried });
        return src + tail;
      };
      const paths: Record<string, string> = {};
      for (const [what, tail] of Object.entries(also)) paths[what] = put(tail);
      return {
        kind: media.kind,
        ...about,
        src: put(ending, media.kind !== 'sound'),
        poster: paths.poster,
        glimpse: paths.glimpse,
      };
    } catch (error) {
      wrong(
        error instanceof Error &&
          'code' in error &&
          error.code === 'ENOENT' &&
          'path' in error &&
          String(error.path).startsWith('ff')
          ? 'needs ffmpeg, which is not installed. On a Mac: brew install ffmpeg'
          : `could not be read: ${reason(error)}`,
      );
    }
  }
  // One picture, film or recording, ready to be put in a page.
  async function shown(token: Tokens.Image) {
    const { href, text, title } = token;
    const made = await asset({ href });
    if (!made) return '';
    const { kind, src, width = 0, height = 0 } = made,
      size = `src="${src}" width="${width}" height="${height}" style="--shape:${+(width / height).toFixed(4)}"`;
    if (kind === 'sound')
      return `<audio src="${src}" controls preload="none" aria-label="${text}" data-loudness="${made.loudness}"></audio>`;
    if (!text)
      out.notes.push(
        `${work.near}: say what ${href} shows, between its square brackets, for people who cannot see it.`,
      );
    if (kind === 'film')
      return `<video ${size} poster="${made.poster}" data-glimpse="${made.glimpse}" controls playsinline loop loading="lazy" preload="none" aria-label="${text}"${made.silent ? ' data-silent' : ''}></video>`;
    if (title && !['full', 'small'].includes(title))
      complain(`“${title}” is not a size. A picture can be "full" or "small".`, title);
    let small = '';
    if (token === photos[0]) {
      const { base, ending } = await cover(out.media.get(src)!.kept),
        name = src + (ending || '');
      if (ending) out.media.set(name, { kept: base + ending, carried: true });
      work.cover = { src: name, shape: +(width / height).toFixed(4) };
    }
    if (open && (token === photos[0] || token === photos.at(-1))) {
      const { base, ending } = await print(out.media.get(src)!.kept);
      if (ending) {
        // Two different formats can share a stem, such as coast.jpg and coast.png.
        const name = src + ending;
        out.media.set(name, { kept: base + ending });
        small = ` data-print="${name}"`;
      }
    }
    return `<img ${size} alt="${text}" loading="lazy"${small}${made.lift ? ` data-lift="${made.lift}"` : ''}>`;
  }
  // A block of code: a program quoted from its own source, or whatever is written there.
  // If that is not there any more it is shown as it was.
  const quotes = (work.quotes = new Map<string, Quote>());
  function excerpt({ lang = '', text }: Tokens.Code) {
    const [, , name, words, from, to] =
        lang.match(/^(\S*)(?:\s+([^\s:"]+))?(?:\s+"(.+)"|:(\d+)(?:-(\d+))?)?\s*$/) || [],
      file = !name ? undefined : source.find((f) => f.name === name || f.name.endsWith('/' + name));
    const key = lang.trim().replace(/^\S+\s+/, ''),
      was = name && work.source ? record?.quotes.get(key) : undefined,
      own = text.trim();
    let why: string | false = !file && `There is no ${name} among the files of this program.`,
      said: { line: number; text: string } | null | undefined = own ? { text, line: +from || 1 } : null;
    if (!name || !work.source) said = { text, line: +from || 1 };
    else if (file && !own) {
      said = quote(file, { words, from, to }, (what) => {
        why = what;
      });
      // Quoted by number, it may have moved, or be something else by now.
      if (said && from && was && was.text !== said.text) {
        const there = moved(file, was.text);
        if (there) said = there;
        else
          note(
            `Lines ${from}${to ? '-' + to : ''} of ${name} are not what they were. See if that is still what is meant.`,
          );
      }
    }
    if (name && work.source) {
      if (why && !was) {
        complain(why, words || name);
        return '';
      }
      if (why) {
        note(`${why}${own ? '' : ' What it said when it was last there is shown.'}`);
        said = own ? said : was;
      }
      if (!said) return '';
      quotes.set(key, { name: file?.name || was?.name || name, ...said });
    }
    if (!said) return '';
    const label = file
      ? `<a href="${file.href}" data-file="${escape(file.name)}" data-line="${said.line}">${escape(file.name)}</a>`
      : name
        ? escape(was?.name || name)
        : '';
    return `<figure class="excerpt">${label && `<figcaption>${label}</figcaption>`}<pre data-line="${name && work.source ? said.line : ''}"><code>${escape(said.text.replace(/^\n+|\s+$/g, ''))}</code></pre></figure>`;
  }
  const inline = (tokens: Token[]) => Parser.parseInline(tokens);
  async function figure(images: Tokens.Image[], caption: Token[]) {
    const made = (await Promise.all(images.map(shown))).join(''),
      size = images.map((t) => t.title).find(Boolean);
    if (made)
      html.push(
        `<figure${size ? ` class="${escape(size)}"` : ''}>${made}${caption.length ? `<figcaption>${inline(caption)}</figcaption>` : ''}</figure>`,
      );
  }
  // Pictures side by side in one paragraph are shown together, and the words right under
  // them are their caption.
  async function pictures(token: Tokens.Paragraph) {
    let images: Tokens.Image[] = [],
      caption: Token[] = [],
      before: Token[] = [];
    const blank = (parts: Token[]) => !parts.some((t) => t.raw.trim());
    const keep = async () => {
      if (images.length) await figure(images, caption);
      else if (!blank(before)) html.push(Parser.parse([{ ...token, tokens: before }]));
      images = [];
      caption = [];
      before = [];
    };
    for (const part of token.tokens) {
      if (isImage(part)) {
        if (!images.length || !blank(caption)) await keep();
        caption = [];
        images.push(part);
      } else if (!images.length) before.push(part);
      else if (caption.length || part.raw.trim())
        caption.push(
          part.type === 'text' && !caption.length
            ? { ...part, text: String(part.text).trimStart() }
            : part,
        );
    }
    await keep();
  }
  let checked = 0;
  for (const token of tokens) {
    const { type } = token;
    if (type === 'space' || type === 'def') continue;
    if (type === 'hr') html.push('<hr>');
    else if (type === 'heading') {
      const h = 'h' + Math.min(6, Math.max(4, token.depth + 2));
      html.push(`<${h}>${inline(token.tokens)}</${h}>`);
    } else if (type === 'code' && token.lang && PICTURE.test(token.lang)) {
      const [, kind = 1] = token.lang.match(PICTURE)!;
      if (+kind !== 1) complain(`There is no picture of kind ${kind}. Write glsl picture.`, token.lang);
      // Nothing in it may look like the end of a script to a browser. A space changes nothing.
      html.push(
        `<figure class="live"><script type="x-shader/x-fragment">\n${token.text.replace(/<(?=!--|\/?script)/gi, '< ')}\n</script></figure>`,
      );
      checked = html.length;
    } else if (type === 'code') html.push(excerpt(token));
    else if (type === 'paragraph' && token.tokens.some((t) => t.type === 'image')) await pictures(token);
    else {
      const said = Parser.parse([token]);
      if (said.trim()) html.push(said);
    }
    for (; checked < html.length; checked++) closed(html[checked], work.body, complain);
  }
  if (tokens.every((t) => t.type === 'space' || t.type === 'def'))
    complain('There is nothing in it yet.');
  return html;
}

// The television shows one thing at a time. Each film, drawing or picture is a piece, a
// recording goes with whatever it is beside, and what is written after it is about it.
export function pieces(html: string[]) {
  type Piece = { shown: string[]; notes: string[]; sound?: boolean; seen?: boolean };
  const all: Piece[] = [];
  let one: Piece | undefined;
  for (const block of html) {
    const kind = /^<figure[^>]*><audio/.test(block)
      ? 'sound'
      : /^<figure( class="(live|full|small)")?>/.test(block)
        ? 'seen'
        : null;
    if (!one || (kind && one[kind])) all.push((one = { shown: [], notes: [] }));
    if (kind) one[kind] = true;
    one[kind ? 'shown' : 'notes'].push(block);
  }
  return all.map(
    (p) =>
      `<div class="piece">${p.shown.join('\n')}${p.notes.length ? `<div class="notes">${p.notes.join('\n')}</div>` : ''}</div>`,
  );
}
