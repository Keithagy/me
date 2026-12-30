// Content as awkward as it can be made, from a number, so that whatever breaks can be made
// again. `site` is all things that are allowed, and has to arrive whole: every word that is
// planted in it is given back in the order it should be read. `spoilt` is the same after
// an accident. `refused` is what has to be turned down, and what has to be said.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { run } from '../../build/media.ts';

export type Random = ReturnType<typeof random>;
type Say = { (what?: 'alt'): string; n: number; exact(word: string): void };

export function random(seed: number) {
  let a = seed >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Object.assign(r, {
    int: (n: number) => (r() * n) | 0,
    of: <T>(list: readonly T[]) => list[(r() * list.length) | 0],
    odds: (p: number) => r() < p,
  });
}
const F = '```';
const NASTY = [
  '&',
  '<',
  '>',
  '"',
  "'",
  '& < > "',
  '&amp;',
  '&lt;b&gt;',
  '&#x27;',
  '$&',
  '$1',
  '$`',
  "$'",
  '${x}',
  '{{ x }}',
  '<%= x %>',
  '%',
  '%20',
  '%zz',
  '\\\\',
  'a\\*b',
  '#',
  '|',
  '~',
  '^',
  '=',
  '+ 1',
  '- 1',
  '1. 2',
  'C:\\dir',
  '/etc',
  '//',
  'http:',
  'x:y',
  '@you',
  '::',
  '---',
  '***x***',
  '_x_',
  'a_b_c',
  '2*3*4',
  '`` ` ``',
  '…',
  '“q”',
  '—',
  'é',
  'é',
  '漢字',
  'かな',
  '한글',
  'المد',
  'שלום',
  '🌊',
  '👩‍🚀',
  '🇸🇬',
  '\u200b',
  '\u200d',
  '\u202eabc\u202c',
  '\u00a0',
  '\ufeffx',
  'Z̸̢̛a̷l̴g̵o̶',
  'x'.repeat(300),
  'undefined',
  'null',
  'NaN',
  '[object Object]',
  '__proto__',
  'constructor',
  '[ ]',
  '[x]',
  '(',
  ')',
  '[a]',
  '[a][b]',
  '! [a]',
  '</',
  '<3',
  'a<1',
  'a>b',
  '<!',
  '<-',
  '->',
  '&&',
  '||',
  '\\`',
  'carry("x")',
  'window',
];
const NAMES = [
  'plain',
  'With Capitals',
  'with  spaces',
  'with.dots.in.it',
  '01-numbered',
  '2. numbered',
  'été',
  '漢字',
  'кириллица',
  'emoji 🌊 name',
  "quote's",
  'a&b',
  'percent 100%',
  'hash #1',
  'question?',
  'plus+plus',
  'at@home',
  'semi;colon',
  'comma, comma',
  '(brackets)',
  '[square]',
  '{curly}',
  'trailing-',
  '-leading',
  'constructor',
  'toString',
  'a__proto__',
  'null',
  'undefined',
  'index',
  'con',
  'long ' + 'name '.repeat(30),
];

// One bit of writing. `say` plants a word that has to arrive.
function bits({
  r,
  say,
  links,
  pictures,
  kind,
}: {
  r: Random;
  say: Say;
  links: string[];
  pictures: string[];
  kind: string;
}) {
  const junk = () => r.of(NASTY),
    words = (n = 3) =>
      Array.from({ length: 1 + r.int(n) }, () => (r.odds(0.35) ? `${say()} ${junk()}` : say())).join(
        ' ',
      );
  // Words that can stand next to anything, where junk could mean something else.
  const calm = () => say(),
    alt = () =>
      `${say('alt')} ${r.of(['', '&', '"quoted"', '<i>', '<script>alert(1)</script>', 'a > b', 'é 漢', '$&', "it's", '*star*', '`code`', '[x]', '&lt;'])}`.trim();
  const pic = (size = '') => `![${alt()}](${r.of(pictures)}${size})`;
  const program =
    kind === 'code'
      ? [
          () => {
            const [how, text] = r.of([
              ['src/a.js "function one"', 'oneone'],
              ['src/a.js:1', 'firstline'],
              ['a.js:4-6', 'oneone'],
              ['deep/down/b.js', 'bbbb'],
              ['src/picture.js "const picture"', 'pictureword'],
            ]);
            say.exact(text);
            return `${F}js ${how}\n${F}`;
          },
          () => {
            say.exact('madeup');
            return `${F}js src/a.js\nconst madeup=1;\n${F}`;
          },
        ]
      : [];
  const drawn =
    kind === 'photo-essays'
      ? []
      : [
          () =>
            `${F}glsl picture\n// </script> <!-- ${junk().replace(/\n/g, '')} <script>\nfloat own(float x){return x<.5?0.:1.;}\nvec3 picture(vec2 p){for(int i=0;i<3;i++)p*=1.1;return vec3(own(p.x),near,loud);}\n${F}`,
        ];
  return [
    () => `${calm()} ${words(6)}`,
    () => `${calm()} ${words(6)}`,
    () => `${calm()} ${words(3)}  \n${calm()}\\\n${calm()}`,
    () => '#'.repeat(1 + r.int(6)) + ` ${calm()} ${r.of(['', '#', '##', ' &'])}`,
    () => `${calm()}\n${r.of(['===', '=', '---', '-'])}`,
    () => r.of(['---', '***', '_ _ _', '- - -']),
    () =>
      `*${calm()}* **${calm()}** ***${calm()}*** ~~${calm()}~~ _${calm()} **${calm()}**_ \`${calm()}\` a*${calm()}*b`,
    () =>
      Array.from({ length: 1 + r.int(4) }, () => `${r.of(['-', '*', '+'])} ${calm()} ${words(2)}`).join(
        '\n',
      ),
    () =>
      `- ${calm()}\n  - ${calm()}\n    1. ${calm()}\n       - ${calm()}\n\n         ${calm()}\n\n  ${calm()}\n- [x] ${calm()}`,
    () => `${1 + r.int(900)}. ${calm()}\n${1 + r.int(9)}. ${calm()}`,
    () => `> ${calm()}\n${calm()}\n> > ${calm()}\n>\n> - ${calm()}\n>\n> ${F}\n> ${calm()} <b>\n> ${F}`,
    () => {
      const n = 1 + r.int(7);
      return (
        `|${Array.from({ length: n }, () => ` ${r.odds(0.2) ? '' : calm()} |`).join('')}\n|${r.of(['---|', '--:|', ':-:|', ':--|']).repeat(n)}\n` +
        Array.from(
          { length: 1 + r.int(4) },
          () => `|${Array.from({ length: n }, () => ` ${calm()} \\| \`x\` |`).join('')}`,
        ).join('\n')
      );
    },
    () =>
      `${F}${r.of(['', 'js', 'html', 'md', 'sh how to start', '{.x}', '"'])}\n${calm()} ${r.of(['</article>', '<script>', '![x](my file.jpg)', '---\ntitle: x\n---', '# no', '&lt;', '\t\ttab', '$&', "'''"])}\n\n${calm()}\n${F}`,
    () => `~~~~\n${F}\n${calm()}\n${F}\n~~~~`,
    () => `    ${calm()} a < b\n      ${calm()}`,
    () =>
      `<kbd>${calm()}</kbd> H<sub>${calm()}</sub> <mark class="x" onclick="alert(1)" style="color:red">${calm()}</mark><br><SPAN lang="fr">${calm()}</SPAN><!-- hidden --> <a id="x" href="https://e.com/?a=1&b=2">${calm()}</a>`,
    () => `<!-- a remark\n\nover lines -->\n\n${calm()}`,
    () => `<!-- a remark --> **${calm()}**`,
    () =>
      `[${calm()}](#${r.of(links)}) [${calm()}](https://e.com/a_(b)?c="d"&e='f'#g) [${calm()}](mailto:a@b.c "t") <https://e.com> www.e.com [${calm()}][r${say.n}]\n\n[r${say.n}]: https://e.com/r`,
    () => pic() + `\n**${calm()}** ${words(3)}`,
    () => pic(' "full"'),
    () => pic(' "small"') + `\n${calm()}`,
    () => Array.from({ length: 2 + r.int(5) }, () => pic()).join('\n') + `\n${calm()}`,
    () => `${calm()} ${pic()} ${calm()}`,
    () => `- ${calm()} ${pic()}`,
    () => `> ${pic()}\n> ${calm()}`,
    () => `## ${pic()} ${calm()}`,
    () => `[${pic()}](https://e.com) ${calm()}`,
    () => `**${pic()}** ${calm()}`,
    () => `| ${pic()} |\n|---|\n| ${calm()} |`,
    ...program,
    ...program,
    ...drawn,
  ];
}

// The program that the pieces are about.
export const PROGRAM = {
  'src/a.js':
    "// firstline\nconst x=1;\n\n// Above it.\nfunction one(){\n  return 'oneone <b>&amp;';\n}\n",
  'src/deep/down/b.js': 'bbbb();\n',
  'src/picture.js': "const picture='pictureword';\n",
  'README.md': '# Program\n',
};

export async function media(dir: string) {
  await mkdir(dir, { recursive: true });
  const make = (w: number, h: number, ch: 3 | 4 = 3) =>
      sharp({
        create: { width: w, height: h, channels: ch, background: { r: 90, g: 120, b: 150, alpha: 0.5 } },
      }),
    at = (f: string) => path.join(dir, f);
  const all = [
    'plain.jpg',
    'with  spaces.jpg',
    'copy (1).jpg',
    '100% #1?.jpg',
    "it's & co.jpg",
    '漢字 é.jpg',
    'UPPER.JPG',
    'a.b.c.jpg',
  ];
  await Promise.all(
    all.map((f, i) =>
      make(20 + i * 9, 30)
        .jpeg()
        .toFile(at(f)),
    ),
  );
  await Promise.all([
    make(1, 1).png().toFile(at('dot.png')),
    make(900, 3).jpeg().toFile(at('long.jpg')),
    make(3, 900).jpeg().toFile(at('tall.jpg')),
    make(40, 40, 4).png().toFile(at('clear.png')),
    make(30, 20).webp().toFile(at('w.webp')),
    writeFile(
      at('v.svg'),
      '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><script>alert(1)</script><rect width="9" height="9"/></svg>',
    ),
  ]);
  await Promise.all([
    run(
      'ffmpeg',
      '-v',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'testsrc=size=64x48:rate=5:duration=1',
      '-pix_fmt',
      'yuv420p',
      at('f 1.mp4'),
    ),
    run('ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=duration=1', at('s (1).mp3')),
  ]);
  // As someone would write them: with a bracket or a % where markdown needs it.
  return [...all, 'dot.png', 'long.jpg', 'tall.jpg', 'clear.png', 'w.webp', 'v.svg'];
}

// Many pieces of work. `n` of them, and all that is planted in each.
export function site(seed: number, n: number, pictures: string[]) {
  const r = random(seed),
    kinds = ['photo-essays', 'code', 'audiovisual'],
    pieces: { i: number; kind: string; name: string; slug: string; aliases: string[] }[] = [];
  const slug = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .normalize('NFC')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-|-$/g, '');
  for (let i = 0; i < n; i++) {
    const kind = kinds[i % 3],
      name = `${r.of(NAMES)} ${i}`,
      called = slug(name.replace(/^\d{1,3}[-_. ]+/, ''));
    pieces.push({
      i,
      kind,
      name,
      slug: called,
      aliases: r.odds(0.4) ? [`Old ${r.of(NAMES).replace(/,/g, '')} ${i}`] : [],
    });
  }
  const links = pieces.flatMap((p) => [p.slug, encodeURI(p.slug), ...p.aliases.map(slug)]);
  return pieces.map((p) => {
    const said: string[] = [],
      alts: string[] = [];
    const say = (what?: 'alt') => {
      const word = `w${seed}x${p.i}x${say.n++}z`;
      (what === 'alt' ? alts : said).push(word);
      return word;
    };
    say.n = 0;
    say.exact = (word: string) => said.push(word);
    const all = bits({
        r,
        say,
        links,
        pictures: pictures.map((f) => '../../../media/' + f),
        kind: p.kind,
      }),
      blocks = [];
    if (p.kind === 'audiovisual' && r.odds(0.5))
      blocks.push(
        r.odds(0.5)
          ? `![${say('alt')}](../../../media/f 1.mp4)`
          : `![${say('alt')}](../../../media/s (1).mp3)`,
      );
    for (let k = 1 + r.int(p.i % 17 === 0 ? 90 : 14); k > 0; k--) blocks.push(r.of(all)());
    blocks.push(say());
    const title = `T${seed}x${p.i}z ${r.of(NASTY).replace(/[\n]/g, '')}`.trim();
    const front = [
      r.odds(0.9) &&
        `${r.of(['title', 'Title', ' title '])}: ${r.of(['', '"', "'"]).replace(/./, (q) => q)}${title}`,
      r.odds(0.8) && `date: ${1990 + r.int(60)}-0${1 + r.int(9)}-1${r.int(10)}`,
      r.odds(0.3) && `density: ${r.of(['airy', 'dense'])}`,
      r.odds(0.1) && 'date:',
      p.kind !== 'code' && r.odds(0.4) && `by: ${r.of(NASTY)}`,
      p.aliases.length && `aliases: ${p.aliases.join(', ')}`,
    ]
      .filter((l): l is string => !!l)
      .sort(() => r() - 0.5);
    // Only a kind that can have a program has one.
    if (p.kind === 'code') front.push('source: ../../../program', 'files: **/*.js');
    let text =
      (front.length ? `---\n${front.join('\n')}\n---\n` : '') +
      (r.odds(0.5) ? '\n' : '') +
      blocks.join('\n\n') +
      (r.odds(0.7) ? '\n' : '');
    if (r.odds(0.2)) text = text.replace(/\n/g, '\r\n');
    if (r.odds(0.1)) text = '\ufeff' + text;
    return {
      ...p,
      title: front.some((l) => /^ ?title/i.test(l)) ? `T${seed}x${p.i}z` : null,
      said,
      alts,
      text,
      file: `${p.kind}/${p.name}/index.md`,
    };
  });
}
export async function put(dir: string, files: Record<string, string | Buffer>) {
  for (const [name, text] of Object.entries(files)) {
    const file = path.join(dir, name);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, text);
  }
}

// What an accident does to a text.
export function spoilt(text: string, r: Random) {
  for (let k = 1 + r.int(6); k > 0; k--) {
    const a = r.int(text.length + 1),
      b = Math.min(text.length, a + r.int(60)),
      part = text.slice(a, b);
    text = r.of([
      () => text.slice(0, a) + text.slice(b),
      () => text.slice(0, b) + part.repeat(1 + r.int(5)) + text.slice(b),
      () =>
        text.slice(0, a) +
        r.of([
          ...NASTY,
          '\n',
          '\n\n',
          F,
          '---',
          '<div>',
          '</p>',
          '<b>',
          '![',
          '](',
          '[',
          '`',
          '*',
          '\0',
          '<!--',
          '-->',
          '|',
          '\t',
          '> ',
        ]) +
        text.slice(a),
      () => text.slice(0, a) + Array.from(part).reverse().join('') + text.slice(b),
      () => text.slice(0, a),
    ])();
  }
  return text;
}

// [what is written, what has to be said, on which line]
export const refused: [string | Buffer, RegExp, number | null][] = [
  ['One\n\n</article>\n\nTwo', /<article> cannot be used/, 3],
  ['One\n\n<div>x</div>', /<div> cannot be used/, 3],
  ['a <script>alert(1)</script>', /<script> cannot/, 1],
  ['<style>*{}</style>', /<style> cannot/, 1],
  ['<iframe src="https://x.y"></iframe>', /<iframe> cannot/, 1],
  ['x\n\n<img src="a.jpg">', /Write a picture.*not as <img>/, 3],
  ['<video src="a.mp4"></video>', /not as <video>/, 1],
  ['a <b>c', /<b> is not closed/, 1],
  ['a </b> c', /<\/b> is not opened/, 1],
  ['if a<b and c>d', /<b> is not closed.*write \\<b/, 1],
  ['<sub>*a</sub>*', /closed|opened/, 1],
  ['<b>one\n\ntwo', /closed/, 1],
  ['- <i>one\n- two</i>', /closed/, 1],
  ['<form>x</form>', /<form> cannot/, 1],
  ['<svg onload=alert(1)>', /<svg> cannot/, 1],
  ['<x-y>a</x-y>', /<x-y> cannot/, 1],
  ['<!DOCTYPE html>', /cannot be used/, 1],
  ['<?php echo 1 ?>', /cannot be used/, 1],
  ['<html>x</html>', /<html> cannot/, 1],
  ['a\n\n[cv](cv.pdf)', /cv\.pdf is not something a link/, 3],
  ['[a](javascript:alert(1))', /javascript/, 1],
  ['[a]( )', /leads nowhere/, 1],
  ['[a](../b/index.md)', /not something a link/, 1],
  ['<a href="x.html">a</a>', /x\.html is not something/, 1],
  ['![a](none.jpg)', /There is no none\.jpg/, 1],
  ['a\n\n![a](PLAIN.jpg)', /There is plain\.jpg/, 3],
  ['![a](https://x.y/z.jpg)', /is somewhere else/, 1],
  ['![a](plain.jpg "huge")', /not a size/, 1],
  ['![a](notes.txt)', /not a kind of file/, 1],
  ['![a](empty.jpg)', /could not be read/, 1],
  ['![a](words.jpg)', /could not be read/, 1],
  ['![a](plain.jpg', /looks like a picture/, 1],
  ['![a](my picture.jpg "full" x)', /looks like a picture/, 1],
  ['![a](' + 'a '.repeat(30000), /looks like a picture/, 1],
  ['>'.repeat(5000) + ' a', /nested too deeply/, null],
  ['---\ntitle: A\nwords\n---\nx', /top cannot be read.*“words” is not/, 3],
  ['---\ntitle: A\n\nx', /top cannot be read/, null],
  ['---\ntitle: A\ncolour: red\n---\nx', /“colour” means nothing/, 3],
  ['---\ndate: 2026-02-30\n---\nx', /not a date/, 2],
  ['---\ndensity: thick\n---\nx', /not a density/, 2],
  ['---\ntitle: A\n---\n', /nothing in it yet/, null],
  ['', /nothing in it yet/, null],
  ['<!-- only this -->', /nothing in it yet/, null],
  ['---\naliases: works\n---\nx', /cannot also be called works/, 2],
  ['---\naliases: photo essays\n---\nx', /cannot also be called/, 2],
  [`${F}glsl picture 2\nvec3 picture(vec2 p){return vec3(0.);}\n${F}`, /no picture of kind 2/, 1],
  [`---\naliases: other, ${'very '.repeat(60)}long\n---\nx`, /aliases that is too long/, 2],
  [Buffer.from([0x63, 0x61, 0x66, 0xe9]), /not saved as UTF-8/, null],
  [Buffer.from('\ufeffabc', 'utf16le'), /not saved as UTF-8/, null],
];
