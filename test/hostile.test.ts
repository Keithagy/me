// Whatever anyone writes either arrives whole or is turned down with a reason, and nothing
// that happens round a piece of writing can break it. The writing is made up from a number
// (test/help/hostile.ts). For many more than usual: HOSTILE=1-200 node --test test/hostile.test.ts
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtemp,
  rm,
  readdir,
  readFile,
  writeFile,
  rename,
  mkdir,
  cp,
  symlink,
  chmod,
} from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { build } from '../build/site.ts';
import { serverFor, portOf } from '../build/server.ts';
import { cache, run } from '../build/media.ts';
import { few } from './help/browser.ts';
import { random, media, site, put, spoilt, refused, PROGRAM } from './help/hostile.ts';
import type { Browser, Page } from 'playwright-core';

type Piece = Omit<ReturnType<typeof site>[number], 'said'> & { said: string[] | null };

const [from, to = from] = (process.env.HOSTILE || '1-3').split('-').map(Number),
  seeds = Array.from({ length: to - from + 1 }, (_, i) => from + i);
let root: string,
  pictures: string[],
  browser: Browser,
  page: Page,
  server: ReturnType<typeof serverFor>,
  url: string;
before(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'hostile-'));
  cache.dir = path.join(root, 'cache');
  [pictures, browser] = await Promise.all([
    media(path.join(root, 'media')),
    chromium.launch({ channel: 'chrome' }),
    put(path.join(root, 'program'), PROGRAM),
  ]);
  page = await browser.newPage();
  server = serverFor(root).listen(0, '127.0.0.1');
  await once(server, 'listening');
  url = `http://127.0.0.1:${portOf(server)}/`;
});
after(async () => {
  await browser?.close();
  server?.close();
  await rm(root, { recursive: true, force: true });
});

// One website after another in the same place, so that nothing is prepared twice.
const content = () => path.join(root, 'content'),
  dist = () => path.join(root, 'dist'),
  make = (portable = false) => build({ content: content(), dist: dist(), portable });
const write = async (pieces: Piece[]) => {
  await rm(content(), { recursive: true, force: true });
  await rm(dist(), { recursive: true, force: true });
  await put(content(), Object.fromEntries(pieces.map((p) => [p.file, p.text])));
};
async function every(dir: string) {
  const all = (await readdir(dir, { recursive: true, withFileTypes: true }))
    .filter((f) => f.isFile())
    .map((f) => path.relative(dir, path.join(f.parentPath, f.name)))
    .sort();
  return new Map(
    await Promise.all(
      all.map(
        async (f) =>
          [
            f,
            createHash('sha1')
              .update(await readFile(path.join(dir, f)))
              .digest('hex'),
          ] as const,
      ),
    ),
  );
}
// All that is wrong with a website, as a browser reads it.
async function wrong(pieces: Piece[], notes: string[] = []) {
  const files = [...(await every(dist())).keys()].map((f) => f.normalize('NFC'));
  await page.goto(url + 'dist/all/');
  return page.evaluate(
    async ({ pieces, files, dead }) => {
      const bad: string[] = [],
        there = new Set(files),
        read = async (at: string) =>
          new DOMParser().parseFromString(await (await fetch('/dist/' + at)).text(), 'text/html');
      const all = await read('all/'),
        articles = [...all.querySelectorAll('article')],
        ids = articles.map((a) => a.id);
      if (articles.length !== pieces.length)
        bad.push(`${articles.length} articles for ${pieces.length} pieces`);
      if (new Set(ids).size !== ids.length) bad.push('two of one name');
      for (const a of articles)
        if (a.parentElement!.localName !== 'section')
          bad.push(a.id + ' is inside ' + a.parentElement!.localName);
      for (const s of all.querySelectorAll('section'))
        if ([...s.children].some((c) => !/^(h2|article)$/.test(c.localName)))
          bad.push('something has come out of its piece: ' + s.outerHTML.slice(0, 200));
      const names = new Set([
        ...ids,
        ...articles.flatMap((a) => (a.dataset.aliases || '').split(' ')),
        'photo-essays',
        'code',
        'audiovisual',
        'about',
      ]);
      const place = (doc: Document, at: string, name: string) => {
        const to = decodeURIComponent(
          new URL(
            name,
            new URL(doc.querySelector('base')?.getAttribute('href') || '.', 'http://x/' + at),
          ).pathname,
        )
          .slice(1)
          .normalize('NFC');
        return to === '' || to.endsWith('/') ? to + 'index.html' : to;
      };
      for (const p of pieces) {
        const say = (what: string) => bad.push(`${p.file}: ${what}`),
          one = all.getElementById(p.slug),
          own = await read(p.slug + '/'),
          same = own.getElementById(p.slug);
        if (!one || !same) {
          say('has no article');
          continue;
        }
        if (one.outerHTML !== same.outerHTML) say('is not the same on its own page');
        for (const e of same.querySelectorAll('*')) {
          const tag = e.localName;
          if (
            /^(iframe|object|embed|style|link|meta|base|form|svg)$/.test(tag) ||
            (tag === 'script' && e.getAttribute('type') !== 'x-shader/x-fragment')
          )
            say(`has a <${tag}>`);
          for (const { name, value } of e.attributes) {
            if (name.startsWith('on') || /^\s*javascript:/i.test(value)) say(`has ${name}="${value}"`);
            if (
              /^(src|poster|data-(glimpse|print|cover))$/.test(name) &&
              !there.has(place(own, p.slug + '/', value))
            )
              say(`has no ${name} ${value}`);
          }
          if (tag === 'a') {
            const to = e.getAttribute('href');
            if (e.closest('.files') || e.hasAttribute('data-file')) {
              if (!there.has(place(own, p.slug + '/', to!))) say('has no file ' + to);
            } else if (to !== null && !/^([a-z][a-z\d+.-]*:|\/|#)/i.test(to))
              say('leads nowhere: ' + to);
          }
          if (
            tag === 'img' &&
            !(Number(e.getAttribute('width')) > 0 && Number(e.getAttribute('height')) > 0)
          )
            say('has a picture of no size');
        }
        if (!p.said) continue;
        // Every word that was planted, in the order it was planted. On the television words
        // go under what they are about, and what a recording is beside comes before them.
        const copy = same.cloneNode(true) as HTMLElement;
        for (const e of copy.querySelectorAll('script,.files')) e.remove();
        const text = copy.textContent,
          alts = [...copy.querySelectorAll('[alt],[aria-label]')]
            .map((e) => e.getAttribute('alt') || e.ariaLabel)
            .join('\n');
        let at = 0;
        for (const w of p.said) {
          const i = text.indexOf(w, p.kind === 'audiovisual' ? 0 : at);
          if (i < 0) {
            say(`${w} is ${text.includes(w) ? 'out of order' : 'lost'}`);
            break;
          }
          at = i + w.length;
        }
        for (const w of p.alts)
          if (!alts.includes(w)) {
            say(`${w}, what a picture shows, is lost`);
            break;
          }
        if (p.title && !same.querySelector('h3')!.textContent.includes(p.title))
          say('its title is lost');
      }
      for (const a of all.querySelectorAll('article a[href^="#"]')) {
        let to = a.getAttribute('href')!.slice(1);
        try {
          to = decodeURI(to);
        } catch {}
        if (!names.has(to.split(/[/:]/)[0]) && !dead.some((d) => d.replaceAll('&amp;', '&') === to))
          bad.push('a link leads nowhere: ' + to);
      }
      return bad.slice(0, 12);
    },
    {
      pieces: pieces.map(({ file, slug, said, alts, title, kind }) => ({
        file,
        slug,
        said,
        alts,
        title,
        kind,
      })),
      files,
      dead: notes
        .map((n) => n.match(/: #(.*) leads nowhere/)?.[1])
        .filter((n) => n !== undefined)
        .flatMap((n) => {
          const seen = encodeURI(n.toWellFormed()).replaceAll('%25', '%');
          try {
            return [n, decodeURI(n), decodeURI(seen)];
          } catch {
            return [n, seen];
          }
        }),
    },
  );
}

void test('awkward writing arrives whole', async (t) => {
  for (const seed of seeds)
    await t.test('from ' + seed, async () => {
      const pieces = site(seed, 60, pictures);
      await write(pieces);
      const notes = await make();
      assert.deepEqual(await wrong(pieces), []);
      for (const note of notes) assert.match(note, /files? of source go|goes with it|say what/);
      if (seed !== from) return;
      // The same writing makes the same website, to the letter, wherever it was before.
      const once = await every(dist());
      await rename(content(), content() + '-was');
      await put(content(), Object.fromEntries([...pieces].reverse().map((p) => [p.file, p.text])));
      await rm(content() + '-was', { recursive: true });
      await make();
      assert.deepEqual(await every(dist()), once);
    });
});

void test('awkward writing can be read on the water', async () => {
  const seed = from + 1000,
    all = site(seed, 60, pictures);
  await write(all);
  await make();
  // The longest of each kind, and a few by the names they had before.
  const some = [0, 1, 2].flatMap((k) =>
      all
        .filter((_, i) => i % 3 === k)
        .sort((a, b) => b.text.length - a.text.length)
        .slice(0, 4),
    ),
    errors: string[] = [];
  await few(some, async (p, i) => {
    const context = await browser.newContext({ viewport: { width: i % 3 ? 1280 : 390, height: 800 } }),
      s = await context.newPage();
    s.on('pageerror', (e) => errors.push(p.file + ': ' + e.stack));
    await s.goto(url + 'dist/#' + encodeURI(p.slug));
    await s.waitForFunction(() => window.begun);
    await s
      .waitForFunction(
        (slug) => {
          const a = document.getElementById(slug);
          return a && !a.dataset.from && estuary.site.holds.some((h) => h?.name.split('/')[0] === slug);
        },
        p.slug,
        { timeout: 9000 },
      )
      .catch(async () => {
        errors.push(
          `${p.file} (${p.slug}) never opened: ${await s.evaluate((slug) => JSON.stringify([location.hash, document.getElementById(slug)?.outerHTML.slice(0, 200), estuary.site.holds.map((h) => h?.name)]), p.slug)}`,
        );
      });
    await s.evaluate(() => {
      estuary.hold();
      estuary.run(5);
      estuary.look();
    });
    // What is laid out to be read, and not only what was fetched.
    const { text, wide } = await s.evaluate(() => {
      const held = [...document.querySelectorAll('.held')].find(
        (e) => getComputedStyle(e).visibility === 'visible',
      )!;
      const r = held.getBoundingClientRect(),
        out = [...held.querySelectorAll('.doc *,.notes *')].filter((e) => {
          const q = e.getBoundingClientRect();
          return q.width && q.right > r.right + 2 && !e.closest('pre,table,.listing');
        });
      for (const t of held.querySelectorAll('.book:not(.away) table,.doc table')) {
        const room = t.closest('.book')
          ? parseFloat(getComputedStyle(t.closest('.book')!).columnWidth)
          : t.closest('.doc')!.clientWidth;
        if (t.getClientRects().length === 1 && t.getBoundingClientRect().width > room + 3) out.push(t);
      }
      return { text: held.textContent, wide: out.slice(0, 3).map((e) => e.outerHTML.slice(0, 160)) };
    });
    for (const w of p.said)
      if (!text.includes(w)) {
        errors.push(`${p.file}: ${w} is not on the page`);
        break;
      }
    if (wide.length) errors.push(`${p.file}: runs off the page: ${wide.join('\n')}`);
    await context.close();
  });
  assert.deepEqual(errors, []);
});

void test('what cannot be used is turned down, with the reason and the line, and nothing is touched', async () => {
  const here = path.join(content(), 'code/a'),
    kept = path.join(content(), 'code/fine.md');
  await rm(content(), { recursive: true, force: true });
  await rm(dist(), { recursive: true, force: true });
  await mkdir(here, { recursive: true });
  await cp(path.join(root, 'media/plain.jpg'), path.join(here, 'plain.jpg'));
  await Promise.all([
    writeFile(kept, 'Fine.\n'),
    writeFile(path.join(here, 'notes.txt'), 'x'),
    writeFile(path.join(here, 'empty.jpg'), ''),
    writeFile(path.join(here, 'words.jpg'), 'not a picture'),
  ]);
  const file = path.join(here, 'index.md');
  await writeFile(file, 'Before.\n');
  await make();
  const was = await every(dist());
  for (const [text, says, line] of refused) {
    await writeFile(file, text);
    const start = performance.now(),
      error = await make().then(
        () => null,
        (e: Error & { expected?: boolean }) => e,
      ),
      label = JSON.stringify(String(text).slice(0, 60));
    assert(error?.expected, `${label} was not turned down: ${error?.stack}`);
    assert.match(error.message, says, label);
    assert.equal(
      error.message.split('\n    ').length,
      2,
      `${label} is said once, and not: ${error.message}`,
    );
    if (line)
      assert(
        error.message.startsWith(`content/code/a/index.md:${line}\n`),
        `${label} is on line ${line}, and not: ${error.message}`,
      );
    assert(performance.now() - start < 2500, label + ' took too long');
  }
  assert.deepEqual(await every(dist()), was);
});

// What someone's computer can do to a folder. Each is [what is there, what comes of it]: a
// name if it is made, and otherwise what is said.
const W = 'Words.\n',
  disk: [Record<string, string>, string | RegExp, RegExp?][] = [
    [{ 'code/Note.MD': W }, 'note'],
    [{ 'code/a/INDEX.MD': W, 'code/a/other.md': W }, 'a'],
    [{ 'code/one.two.md': W }, 'one-two'],
    [{ 'code/a.md/index.md': W }, 'a-md'],
    [{ 'code/one.two/index.md': W }, 'one-two'],
    [{ 'code/2024.md': W }, '2024'],
    [{ 'code/03 a.md': W }, 'a'],
    [{ 'code/b.md': W, 'code/_a.md': W, 'code/.c.md': W }, 'b'],
    [{ 'code/a.md': '\ufeff---\r\ntitle: X\r\n---\r\n# Words' }, 'a'],
    [{ 'code/a.md': '---\rtitle: X\r---\rWords\r' }, 'a'],
    [{ 'code/a.md': '\ufeff```\n<script>\n```' }, 'a'],
    [{ 'code/a.md': 'a\0b' }, 'a'],
    [{ 'code/a.md': W, 'code/b.markdown': W }, 'a', /b\.markdown is left out/],
    [
      { 'code/a.md': W, 'games/chess/index.md': W },
      'a',
      /content\/games is left out, because it is in none of/,
    ],
    [{ 'code/a.md': W, 'loose.md': W }, 'a', /loose\.md is left out/],
    [{ 'code/a/x.md': W, 'code/a/y.md': W }, /needs a file called index\.md/],
    [{ 'code/a/b/index.md': W }, /needs a file called index\.md/],
    [{ 'code/!!!.md': W }, /needs a letter or a number/],
    [{ 'code/🌊.md': W }, /needs a letter or a number/],
    [{ 'code/é.md': W, 'code/e.md': W }, /has the same name as/],
    [{ 'code/a.md': W, 'photo-essays/A.md': W }, /has the same name as/],
    [{ 'code/works.md': W }, /part of the website/],
    [{ 'code/About.md': W }, /part of the website/],
    [{ ['code/' + 'long '.repeat(45) + '.md']: W }, /too long a name/],
    [{ 'code/a.md': '---\ntitle: X\ntitle: Y\n---\nWords' }, /title is there twice/],
    [{ 'games/a.md': W }, /nothing in it to make a website of.*games is left out/],
    [{}, /nothing in it to make a website of/],
    [{ 'code/a.md': '*a **b '.repeat(8000) }, 'a'],
    [{ 'code/a.md': '['.repeat(20000) }, 'a'],
    [{ 'code/a.md': '<b'.repeat(20000) }, 'a'],
    [{ 'code/a.md': '!['.repeat(20000) }, 'a'],
    [{ 'code/a.md': 'x'.repeat(1e6) }, 'a'],
    [{ 'code/a.md': 'Some *words*.\n\n'.repeat(20000) }, 'a'],
  ];
void test('nothing about a folder goes by without a word', async () => {
  const tried = async (comes: string | RegExp, label: string, says?: RegExp) => {
    const start = performance.now(),
      made = await make().then(
        (notes) => ({ notes, error: undefined }),
        (error: Error & { expected?: boolean }) => ({ error, notes: [] }),
      );
    if (comes instanceof RegExp) {
      assert(made.error?.expected, `${label} was not turned down: ${made.error?.stack}`);
      assert.match(made.error.message, comes, label);
    } else {
      assert(!made.error, made.error?.stack);
      assert.deepEqual(
        (await readdir(dist(), { withFileTypes: true }))
          .filter((f) => f.isDirectory() && !['fonts', 'works', 'all'].includes(f.name))
          .map((f) => f.name),
        [comes],
        label,
      );
      if (says)
        assert(
          made.notes.some((n) => says.test(n)),
          label + ' goes without a word',
        );
      else assert.deepEqual(made.notes, [], label);
    }
    assert(performance.now() - start < 4000, label + ' took too long');
  };
  const fresh = async (files: Record<string, string>) => {
    await rm(content(), { recursive: true, force: true });
    await rm(dist(), { recursive: true, force: true });
    await mkdir(content());
    await put(content(), files);
  };
  for (const [files, comes, says] of disk) {
    await fresh(files);
    await tried(comes, JSON.stringify(files).slice(0, 80), says);
  }
  // Links are followed, and one that leads nowhere is not passed over.
  await fresh({ 'code/b.md': W });
  await put(root, { 'else/index.md': W });
  await symlink(path.join(root, 'else'), path.join(content(), 'code/a'));
  await rm(path.join(content(), 'code/b.md'));
  await tried('a', 'a folder that is a link');
  await rm(path.join(root, 'else'), { recursive: true });
  await tried(/link to something that is not there/, 'a link that leads nowhere');
  // A page that was there the last time is missed, until it says what it was called.
  await fresh({ 'code/old.md': W });
  await make();
  await rm(path.join(content(), 'code/old.md'));
  await put(content(), { 'code/new.md': W });
  await tried('new', 'another name', /There is no old any more.*aliases: old/);
  await make();
  await put(content(), { 'code/new.md': '---\naliases: old\n---\n' + W });
  assert.deepEqual(await make(), []);
  assert.match(await readFile(path.join(dist(), 'old/index.html'), 'utf8'), /url=\.\.\/new\//);
  await fresh({ 'code/a.md': W });
  await chmod(path.join(content(), 'code/a.md'), 0);
  await tried(/could not be read/, 'a file that is locked');
});

void test('writing that was damaged is turned down, or makes a sound page', async (t) => {
  for (const seed of seeds)
    await t.test('from ' + seed, async () => {
      const r = random(seed + 5e5),
        pieces = site(seed + 2000, 60, pictures).map((p) => ({
          ...p,
          said: null,
          text: spoilt(p.text, r),
        }));
      await write(pieces);
      let left = pieces,
        notes: string[] = [];
      const again = (): Promise<(Error & { expected?: boolean }) | null> =>
          make().then(
            (n) => {
              notes = n;
              return null;
            },
            (e: Error & { expected?: boolean }) => e,
          ),
        error = await again();
      if (error) {
        assert(error.expected, error.stack);
        // Every complaint is about a piece, and says something.
        const about = error.message
          .split('\n')
          .filter((l) => !l.startsWith('    '))
          .map((l) => l.replace(/^content\/|(:\d+)?$/g, ''));
        for (const l of error.message.split('\n').filter((l) => l.startsWith('    ')))
          assert(l.trim().length > 10, l);
        left = pieces.filter((p) => !about.includes(p.file));
        assert(
          left.length < pieces.length && left.length > 10,
          `${left.length} of ${pieces.length} are left`,
        );
        await write(left);
        // Without those, links to them are only worth a note.
        const second = await again();
        assert.equal(second, null, second?.stack);
      }
      assert.deepEqual(await wrong(left, notes), []);
    });
});

void test('whatever becomes of a program, what was written about it stays', async (t) => {
  for (const seed of seeds)
    await t.test('from ' + seed, async () => {
      const r = random(seed + 9e5),
        program = path.join(root, 'churn'),
        lines = (n: number) => Array.from({ length: n }, (_, i) => `const l${r.int(1e6)}=${i};`),
        name = () => r.of(['a.js', 'b.js', 'deep/c.js', 'deep/d.js']);
      const files: Record<string, string[]> = {
        'a.js': ['// Of a.', 'function one(){', '  return 1;', '}', ...lines(9)],
        'b.js': ['class Two{', '  go(){}', '}', ...lines(5)],
        'deep/c.js': lines(12),
        'keys.txt': ['nothing'],
      };
      const save = async () => {
        await rm(program, { recursive: true, force: true });
        await put(
          program,
          Object.fromEntries(Object.entries(files).map(([f, l]) => [f, l.join('\n') + '\n'])),
        );
        if (git) await run('git', '-C', program, 'init', '-q');
      };
      const git = r.odds(0.5),
        asked = ['a.js "function one"', 'a.js:5-7', 'b.js', 'c.js:3', 'b.js "class Two"'],
        F = '```';
      await rm(content(), { recursive: true, force: true });
      await rm(dist(), { recursive: true, force: true });
      await put(content(), {
        'code/clock.md': `---\nsource: ../../churn\nfiles: **\n---\nFirst words.\n\n${asked.map((q) => `${F}js ${q}\n${F}`).join('\n\n')}\n\nLast words.\n`,
      });
      await save();
      await make();
      const shown = async () => {
          await page.goto(url + 'dist/clock/');
          return page.evaluate(() =>
            [...document.querySelectorAll<HTMLElement>('.excerpt pre')].map((p) => p.textContent),
          );
        },
        first = await shown();
      assert.equal(first.length, asked.length);
      let gone = false;
      for (let step = 0; step < 14; step++) {
        const f = name(),
          has = files[f];
        r.of([
          () => {
            files[f] = has ? has.toSpliced(r.int(has.length + 1), 0, ...lines(1 + r.int(3))) : lines(6);
          },
          () => {
            if (has?.length > 1) files[f] = has.toSpliced(r.int(has.length), 1 + r.int(4));
          },
          () => {
            delete files[f];
          },
          () => {
            if (has) {
              delete files[f];
              files['moved-' + f.replace('/', '-')] = has;
            }
          },
          () => {
            if (has) files[f] = has.map((l) => (r.odds(0.3) ? l.replace('const', 'let') : l));
          },
          () => {
            gone = !gone;
          },
          () => {
            files[f] = [];
          },
        ])();
        await save();
        if (gone) await rm(program, { recursive: true, force: true });
        const notes = await make(),
          now = await shown();
        assert.equal(now.length, asked.length);
        for (const [i, text] of now.entries())
          assert(text.trim(), `${asked[i]} is empty after ${step} changes`);
        if (gone) {
          assert(notes.some((n) => /no folder/.test(n)));
          assert(now[0].includes('function one'));
        }
        assert(!notes.some((n) => /undefined|null/.test(n)), notes.join('\n'));
        // Built again with nothing changed, nothing is.
        if (step % 5 === 0) {
          const was = await every(dist());
          await make();
          assert.deepEqual(await every(dist()), was);
        }
      }
      // A key that finds its way in is neither published nor kept.
      if (gone) await save();
      await put(program, { 'found.txt': '-----BEGIN RSA PRIVATE KEY-----\nabcdef\n' });
      const was = await every(dist()),
        error = await make().then(
          () => null,
          (e: Error & { expected?: boolean }) => e,
        );
      assert(error?.expected);
      assert.match(error.message, /password or a key/);
      assert.deepEqual(await every(dist()), was);
      for (const f of await readdir(content(), { recursive: true }))
        if (f.endsWith('.json'))
          assert(!(await readFile(path.join(content(), f), 'utf8')).includes('PRIVATE KEY'));
    });
});
