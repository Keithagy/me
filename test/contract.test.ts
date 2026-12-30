// What was written once is still there, and still says and shows the same, whatever has
// become of the website since. test/contract holds a piece of writing for everything that
// can be written, and what each comes to. Add to it freely. What is there is a promise, and
// is never changed: if one of these fails, it is the website that has to give.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cp, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { bundle } from '../build/bundle.ts';
import sharp from 'sharp';
import { website, few } from './help/browser.ts';
import { outlines as readOutlines } from './help/outline.ts';
import { ROOT } from '../build/site.ts';
import { cache } from '../build/media.ts';
import type { Page } from 'playwright-core';
import type { Website } from './help/browser.ts';

const HERE = path.join(import.meta.dirname, 'contract');
let site: Website, plain: Page;
before(async () => {
  // Somewhere else each time, without git, as if it had been found in a drawer.
  site = await website({
    hosted: true,
    made: async (dir) => {
      cache.dir = path.join(dir, 'cache');
      await cp(HERE, dir, { recursive: true });
      return path.join(dir, 'content');
    },
  });
  plain = await (await site.browser.newContext()).newPage();
  await plain.goto(site.url + 'all/');
});
after(() => site.close());
const outlines = (page: Page) => page.evaluate(readOutlines);

void test('everything that can be written still says the same', async () => {
  const all = await outlines(plain),
    expected = path.join(HERE, 'expected'),
    fresh = [];
  for (const [name, now] of Object.entries(all)) {
    const was = await readFile(path.join(expected, name + '.txt'), 'utf8').catch(() => null);
    // Something new was added. What it comes to is kept from now on.
    if (was === null) {
      await writeFile(path.join(expected, name + '.txt'), now);
      fresh.push(name + '.txt');
    } else assert.equal(now, was, name);
  }
  assert.equal(
    fresh.join(', '),
    '',
    'These are new in test/contract/expected. Read them, and keep them if they are right.',
  );
  assert.deepEqual(
    Object.keys(all)
      .map((n) => n + '.txt')
      .sort(),
    (await readdir(expected)).filter((f) => f.endsWith('.txt')).sort(),
  );
});
void test('a piece is the same on its own page, and every picture, film and file is there', async () => {
  const all = await outlines(plain);
  for (const name of Object.keys(all)) {
    if (name === 'letter') continue;
    await plain.goto(site.url + name + '/');
    assert.equal((await outlines(plain))[name], all[name]);
    const missing = await plain.evaluate(async () => {
      const from = [
          ...document.querySelectorAll<HTMLElement>('article [src],article [poster],article .files a'),
        ].flatMap((e) =>
          [e.getAttribute('src') || e.getAttribute('href'), e.getAttribute('poster')].filter(Boolean),
        ),
        got = await Promise.all(
          from.map(async (f) => [f, (await fetch(new URL(f!, document.baseURI))).ok]),
        );
      return got.filter(([, ok]) => !ok).map(([f]) => f);
    });
    assert.deepEqual(missing, [], name);
  }
});
void test('what a program was is still shown when there is no program', async () => {
  assert.deepEqual(
    site.notes.filter((n) => /no folder|not there|not what/.test(n)),
    [
      'content/code/lost.md: There is no folder at ../../it-was-here-once. Its files are shown as they were when it was last built.',
    ],
  );
  assert.match(
    await readFile(path.join(site.dist, 'works/lost/source/src/gone.js.txt'), 'utf8'),
    /but not forgotten/,
  );
});
void test('every address there ever was leads to its piece, on the water and off it', async () => {
  await plain.goto(site.url + 'all/');
  const all = await outlines(plain),
    old = await plain.evaluate(() =>
      [...document.querySelectorAll('article')].flatMap((a) =>
        (a.dataset.aliases || '')
          .split(' ')
          .filter(Boolean)
          .map((o) => [o, a.id]),
      ),
    );
  assert(old.length > 4);
  for (const [name, to] of old) {
    await plain.goto(site.url + name + '/');
    await plain.waitForURL(to === 'letter' ? /#letter$/ : new RegExp(`/${to}/$`));
  }
  await few([...Object.keys(all).map((n) => [n, n]), ...old], async ([address, name]) => {
    const s = await site.open({ hash: '#' + address });
    await s.page.waitForFunction(
      (name) =>
        estuary.site.holds.some((h) => h?.name.split('/')[0] === name) &&
        !document.getElementById(name)!.dataset.from,
      name,
    );
    await s.run();
    assert.equal((await s.now()).name.split('/')[0], name, address);
    assert.equal((await outlines(s.page))[name], all[name], name + ' in the scene');
    assert.deepEqual(s.errors, [], address);
    await s.done();
  });
});

// ---- Pictures drawn in code
const GIVEN =
  'uniform float time,uniform float loud,uniform float near,uniform float px,uniform vec2 frame,uniform sampler2D feed,out vec4 color,const float TAU,sq,sat,ease,bell,tone,hash,hash,hash,uniform sampler2D grit,noise,box';
void test('a picture is given what it always was, and nothing else', async () => {
  const text = (await readFile(path.join(ROOT, 'site/js/draw/shaders/screen.glsl'), 'utf8')).replace(
    /\/\/.*/g,
    '',
  );
  // Top level only: what is declared, by name.
  let flat = '',
    deep = 0;
  for (const c of text) {
    if (c === '{') deep++;
    if (!deep) flat += c;
    if (c === '}') {
      deep--;
      flat += ';';
    }
  }
  const names = flat
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) =>
      /^(uniform|out|const)/.test(s) ? s.replace(/[=,].*/, '').trim() : s.match(/^\w+ (\w+)\(/)![1],
    );
  assert.equal(names.join(','), GIVEN);
});
void test('pictures drawn in code still look the same', async (t) => {
  const text = await bundle(path.join(ROOT, 'test/help/picture.ts'));
  const page = await (await site.browser.newContext()).newPage(),
    errors: string[] = [],
    W = 240,
    H = 160;
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: text });
  const fresh: string[] = [];
  for (const file of (await readdir(path.join(HERE, 'pictures'))).filter((f) => f.endsWith('.glsl')))
    await t.test(file, async () => {
      // Once close by, with some sound, and once from far off, with none.
      const [near, far] = await page.evaluate(
        async ([draw, name, w, h]) => {
          const { el, paint } = glPicture(draw, name),
            made = [];
          for (const [time, loud, near] of [
            [12.25, 0.6, 1],
            [3.5, 0, 0.1],
          ]) {
            if (paint(w, h, time, loud, near, 2 / h, w / h, 1) === false) return [];
            made.push(el.toDataURL());
          }
          return made;
        },
        [await readFile(path.join(HERE, 'pictures', file), 'utf8'), file, W, H] as const,
      );
      assert.deepEqual(errors.splice(0), []);
      assert(near && far);
      for (const [how, url] of Object.entries({ near, far })) {
        const made = Buffer.from(url.split(',')[1], 'base64'),
          kept = path.join(HERE, 'pictures', file.replace('.glsl', `.${how}.png`)),
          was = await readFile(kept).catch(() => null);
        if (!was) {
          await writeFile(kept, await sharp(made).png({ compressionLevel: 9 }).toBuffer());
          fresh.push(path.basename(kept));
          continue;
        }
        const [a, b] = await Promise.all(
          [made, was].map((f) => sharp(f).removeAlpha().raw().toBuffer()),
        );
        assert.equal(a.length, b.length);
        let far = 0;
        for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 6) far++;
        // Graphics cards round differently, and a pixel on an edge may fall to either side.
        assert(
          far < a.length * 0.004,
          `${file} ${how}: ${((far / a.length) * 100).toFixed(2)}% is not what it was`,
        );
      }
    });
  assert.equal(
    fresh.join(', '),
    '',
    'These are new in test/contract/pictures. Look at them, and keep them if they are right.',
  );
});

void test('a JavaScript listing and a TypeScript listing are both text, even with a type error', async () => {
  for (const file of ['tide.js', 'tide.ts']) {
    const input = await readFile(path.join(HERE, 'content/code/languages/source', file), 'utf8');
    const published = await readFile(
      path.join(site.dist, 'works/languages/source', file + '.txt'),
      'utf8',
    );
    assert.equal(published, input);
    const s = await site.open({ hash: '#languages/' + file + ':1' });
    try {
      await s.page.locator('.listing .here').waitFor({ state: 'attached' });
      assert.equal(await s.page.locator('.listing .here code').textContent(), input.trimEnd());
      assert.deepEqual(s.errors, []);
    } finally {
      await s.done();
    }
  }
});
