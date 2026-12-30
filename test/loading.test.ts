// A hosted visit has no file: wrappers. Count what Chrome actually fetched, including
// requests that began during cloning or while the album was idle and out of sight.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { website } from './help/browser.ts';
import type { PageImage } from '../site/js/pages/page.ts';
import type { Page } from 'playwright-core';
import type { Website } from './help/browser.ts';

let site: Website;
before(async () => {
  site = await website({ hosted: true });
});
after(() => site.close());

void test('the landing view downloads only small prints, then the album opens at full resolution', async () => {
  const files = await readdir(path.join(site.dist, 'works'), { recursive: true });
  assert(!files.some((name) => name.endsWith('.js')));
  const s = await site.open({ at: 'landing' }),
    { page } = s;
  await s.run(1);
  await page.waitForLoadState('networkidle');
  const photos = await page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .map((r) => new URL(r.name).pathname)
      .filter((name) => /\.(jpg|webp)$/.test(name))
      .sort(),
  );
  assert.deepEqual(photos, [
    '/works/low-water/boats-at-dusk.jpg.print.jpg',
    '/works/low-water/wide.jpg.print.jpg',
  ]);
  await s.walk(1);
  await s.press(0);
  const img = page.locator('.book:not(.away) .hung img').first();
  const size = await img.evaluate(async (i) => {
    if (!(i instanceof HTMLImageElement)) throw Error('Expected a photograph');
    await i.decode();
    return [i.naturalWidth, i.naturalHeight];
  });
  assert.deepEqual(size, [900, 600]);
  assert.deepEqual(s.errors, []);
  await s.done();
});

void test('the hosted site can still display the original source and the plain page', async () => {
  const s = await site.open({ hash: '#clock/src/clock.js:4' }),
    { page } = s;
  await s.run();
  assert.equal(await page.locator('.here code').textContent(), 'return hands;');
  await page.locator('.skip').focus();
  await page.keyboard.press('Enter');
  await page.evaluate(() => scrollTo(0, 0));
  const still = page.locator('body>header img');
  await still.scrollIntoViewIfNeeded();
  assert(
    await still.evaluate(async (img) => {
      if (!(img instanceof HTMLImageElement)) throw Error('No image');
      await img.decode();
      return img.naturalWidth > 0;
    }),
  );
  assert.deepEqual(s.errors, []);
  await s.done();
});

void test('arriving at a different book first still upgrades the opening photograph', async () => {
  const s = await site.open({ hash: '#second', reducedMotion: 'reduce' }),
    { page } = s;
  await page.evaluate(() => {
    location.hash = '#low-water';
  });
  await page.waitForFunction(() => estuary.site.holds[0]!.name === 'low-water');
  const photo = page.locator('.book:not(.away) .hung img').first();
  assert.equal(
    await photo.evaluate(async (img) => {
      if (!(img instanceof HTMLImageElement)) throw Error('No image');
      await img.decode();
      return img.naturalWidth;
    }),
    900,
  );
  assert.deepEqual(s.errors, []);
  await s.done();
});

void test('a photograph that arrives during a turn replaces its print before landing', async () => {
  const s = await site.open({ hash: '#photo-essays' }),
    { page } = s;
  await s.run();
  const state = await page.evaluate(async () => {
    const {
      gl,
      site: {
        holds: [album],
      },
    } = estuary;
    if (!album) throw Error('Album missing');
    await album.send(2);
    album.go({ k: 2 });
    const first = album.look(false, true),
      photo = album.books[2].flow.querySelector<PageImage>('.hung img')!;
    const waiting = !photo.naturalWidth;
    await photo.ready;
    await new Promise(requestAnimationFrame);
    // Follow the layer under the turning sheet through the next draw.
    const written: number[] = [];
    gl.texSubImage3D = new Proxy(gl.texSubImage3D.bind(gl), {
      apply(target, self, args) {
        written.push(Number(args[4]));
        Reflect.apply(target, self, args);
      },
    });
    estuary.run(0.2);
    estuary.look();
    return {
      waiting,
      loaded: !!photo.naturalWidth,
      turning: !album.still,
      updated: written.includes(first.open[1]),
    };
  });
  assert.deepEqual(state, { waiting: true, loaded: true, turning: true, updated: true });
  assert.deepEqual(s.errors, []);
  await s.done();
});

// What is open, and whether there is anything on it.
const open = (page: Page) =>
  page.evaluate(() => {
    const a = estuary.site.holds[0]!,
      b = a.books[a.at[0]];
    return {
      name: b.name,
      opening: a.at[1],
      turn: a.turn,
      pages: b.pages,
      waiting: a.el.ariaBusy === 'true',
      shown: a.el.classList.contains('shown'),
    };
  });
// Keeps the writing of some essays back until it is let through.
async function hold(page: Page, ...names: string[]) {
  const { promise: gate, resolve: open } = Promise.withResolvers<void>(),
    asked: string[] = [];
  for (const name of names)
    await page.route(`**/${name}/`, async (route) => {
      asked.push(name);
      await gate;
      await route.continue();
    });
  return { asked, open };
}
void test('an essay is sent for when someone comes near, and not before', async () => {
  const s = await site.open({ at: 'landing' }),
    { page } = s,
    here = () =>
      page.evaluate(() => estuary.site.holds[0]!.books.filter((b) => b.flow).map((b) => b.name));
  await s.run(1);
  await page.waitForLoadState('networkidle');
  assert.deepEqual(await here(), ['photo-essays', 'low-water']);
  await s.walk(1);
  await page.waitForFunction(() => estuary.site.holds[0]!.books[2].flow);
  assert.deepEqual(s.errors, []);
  await s.done();
});
void test('no page is turned to an essay that is not here, and it turns by itself when it comes', async () => {
  const s = await site.open({ at: 'landing' }),
    { page } = s,
    gate = await hold(page, 'second', 'third');
  await s.walk(1);
  await s.press(0);
  await page.evaluate(() => {
    const a = estuary.site.holds[0]!;
    a.at = [1, 99];
  });
  const last = (await open(page)).opening;
  await page.keyboard.press('ArrowRight');
  await s.run(2);
  assert.deepEqual(gate.asked, ['second']);
  let now = await open(page);
  assert(
    now.name === 'low-water' && now.opening === last && now.turn === 1 && now.waiting && now.shown,
    JSON.stringify(now),
  );
  gate.open();
  await page.waitForFunction(() => estuary.site.holds[0]!.books[2].flow);
  await s.run(0.3);
  now = await open(page);
  assert(
    now.name === 'second' && now.turn < 1 && now.pages > 0 && !now.waiting,
    'it is turned, and not swapped: ' + JSON.stringify(now),
  );
  await s.run();
  assert.equal((await s.now()).hash, '#second');
  assert.deepEqual(s.errors, []);
  await s.done();
});
void test('turning back into an essay that was not here leads to its last page', async () => {
  const s = await site.open({ at: 'landing' }),
    { page } = s,
    gate = await hold(page, 'second');
  await page.evaluate(() => {
    location.hash = '#third';
  });
  await page.waitForFunction(() => estuary.site.holds[0]!.books[3].flow);
  await s.run();
  await s.run();
  assert.equal((await open(page)).name, 'third');
  await page.keyboard.press('ArrowLeft');
  await s.run(1);
  assert.equal((await open(page)).name, 'third');
  gate.open();
  await page.waitForFunction(() => estuary.site.holds[0]!.books[2].flow);
  await s.run();
  const now = await open(page);
  assert(now.name === 'second' && now.opening === Math.ceil(now.pages / 2) - 1, JSON.stringify(now));
  assert.deepEqual(s.errors, []);
  await s.done();
});
void test('whoever does something else meanwhile is not taken there after all', async () => {
  const s = await site.open({ hash: '#photo-essays' }),
    { page } = s,
    gate = await hold(page, 'third');
  await s.run();
  await page.locator('.contents a[href="#third"]').click();
  await s.run(1);
  assert((await open(page)).waiting);
  await page.keyboard.press('Escape');
  await s.run();
  assert.equal((await s.now()).here, -1);
  assert(!(await open(page)).waiting);
  gate.open();
  await s.run();
  assert.equal((await open(page)).name, 'photo-essays');
  assert.deepEqual(s.errors, []);
  await s.done();
});
void test('after a lost connection it tries again', async () => {
  const s = await site.open({ hash: '#photo-essays' }),
    { page } = s;
  await s.run();
  assert(
    !(await page.evaluate(() => estuary.site.holds[0]!.books[3].flow)),
    'it is too far off to have been sent for',
  );
  let cut = true;
  await page.route('**/third/', (route) => (cut ? route.abort() : route.continue()));
  await page.locator('.contents a[href="#third"]').click();
  await s.run(1);
  const now = await open(page);
  assert(now.name === 'photo-essays' && now.waiting && now.shown, JSON.stringify(now));
  cut = false;
  await page.waitForTimeout(2100);
  await s.run(0.1);
  await page.waitForFunction(() => estuary.site.holds[0]!.books[3].flow);
  await s.run();
  assert.equal((await open(page)).name, 'third');
  await s.done();
});
void test('an essay has an ordinary page, which leads to the water', async () => {
  const s = await site.open({ at: 'landing' }),
    { page } = s;
  const base = new URL(page.url()).origin;
  await page.goto(base + '/second/');
  assert(await page.getByRole('heading', { name: 'Second' }).isVisible());
  assert.equal(
    await page.locator('article img').evaluate(async (i) => {
      if (!(i instanceof HTMLImageElement)) throw Error('No image');
      i.loading = 'eager';
      await i.decode();
      return i.naturalWidth;
    }),
    800,
  );
  await page.getByRole('link', { name: 'Back to the water' }).click();
  await s.ready();
  await s.run();
  assert.deepEqual(
    { name: (await open(page)).name, path: new URL(page.url()).pathname },
    { name: 'second', path: '/' },
  );
  assert.deepEqual(s.errors, []);
  await s.done();
});

// ---- The laptop
const desk = (page: Page) =>
  page.evaluate(() => {
    const d = estuary.site.holds[1]!;
    return {
      name: d.name,
      waiting: d.el.ariaBusy === 'true',
      shown: d.el.classList.contains('shown'),
      title: document.querySelector('.desk h3')?.textContent || '',
    };
  });
void test('the laptop stays at what is open until the program that was asked for is here', async () => {
  const s = await site.open({ at: 'landing' }),
    { page } = s,
    gate = await hold(page, 'ledger');
  await s.walk(1);
  await s.press(1);
  await page.locator('.rail a', { hasText: /^Ledger$/ }).click();
  await s.run(1);
  assert.deepEqual(await desk(page), { name: 'clock', waiting: true, shown: true, title: 'Clock' });
  assert.deepEqual(gate.asked, ['ledger']);
  gate.open();
  await arrived(page, 'ledger');
  await s.run(0.1);
  assert.deepEqual(await desk(page), { name: 'ledger', waiting: false, shown: true, title: 'Ledger' });
  assert.equal((await s.now()).hash, '#ledger');
  await page.locator('.rail li li a', { hasText: 'ledger.js' }).click();
  await page.waitForSelector('.file .listing');
  assert.equal((await s.now()).hash, '#ledger/src/ledger.js');
  assert.deepEqual(s.errors, []);
  await s.done();
});
void test('a link to a line of a program that is not here leads there, even if it comes on the way', async () => {
  const s = await site.open(),
    { page } = s,
    gate = await hold(page, 'ledger');
  await page.evaluate(() => {
    location.hash = '#ledger/src/ledger.js:2';
  });
  await s.run(0.4);
  assert((await s.now()).moving && (await desk(page)).waiting);
  gate.open();
  await arrived(page, 'ledger');
  await s.run(0.1);
  assert((await s.now()).moving);
  assert.equal((await desk(page)).name, 'ledger/src/ledger.js');
  await s.run();
  await page.waitForSelector('.here');
  assert.equal(await page.locator('.here code').textContent(), 'export const count=1;');
  assert.deepEqual(s.errors, []);
  await s.done();
});

// ---- The television
const arrived = (page: Page, name: string) =>
  page
    .waitForFunction((name) => !document.getElementById(name)!.dataset.from, name)
    .then(() => page.waitForTimeout(30));
const set = (page: Page) =>
  page.evaluate(() => {
    const t = estuary.site.holds[2]!;
    return { name: t.name, reel: t.reel.map((s) => s.name).join(), waiting: t.el.ariaBusy === 'true' };
  });
const words = (page: Page) =>
  page.evaluate(
    () =>
      estuary.site.holds[2]!.reel.find((s) => s.name === 'drift')!
        .screen.querySelector('.notes p:nth-of-type(6)')!
        .getBoundingClientRect().top,
  );
void test('the television stays where it is until the next piece is here', async () => {
  const s = await site.open({ at: 'landing' }),
    { page } = s,
    gate = await hold(page, 'tone');
  await s.walk(1);
  await s.press(2);
  await page.keyboard.press('ArrowRight');
  await s.run(1);
  assert.deepEqual(await set(page), { name: 'lines', reel: 'lines', waiting: true });
  gate.open();
  await arrived(page, 'tone');
  await s.run(0.1);
  await page.waitForFunction(() => estuary.site.holds[2]!.name === 'tone');
  await s.run();
  assert.equal((await s.now()).hash, '#tone');
  assert(!(await set(page)).waiting);
  assert.deepEqual(s.errors, []);
  await s.done();
});
void test('what comes above the words someone is reading does not move them, and waits until they are still', async () => {
  const s = await site.open({ at: 'landing' }),
    { page } = s,
    gate = await hold(page, 'swell');
  await page.evaluate(() => {
    location.hash = '#drift';
  });
  await arrived(page, 'drift');
  await s.run();
  await s.run();
  assert.deepEqual(await set(page), { name: 'drift', reel: 'drift', waiting: false });
  // Not every browser holds the place by itself, so here none does.
  await page.addStyleTag({ content: '.roll{overflow-anchor:none!important}' });
  await page.evaluate(() => {
    document.querySelector('.roll')!.scrollTop += 700.5;
  });
  await page.waitForTimeout(60);
  gate.open();
  await arrived(page, 'swell');
  // Still moving: nothing is put in.
  await page.evaluate(async () => {
    const r = document.querySelector('.roll')!;
    for (let i = 0; i < 8; i++) {
      r.scrollTop += 6;
      await new Promise(requestAnimationFrame);
      estuary.run(1 / 60);
    }
  });
  assert.equal((await set(page)).reel, 'drift');
  await page.waitForTimeout(60);
  const was = await words(page),
    from = await page.evaluate(() => document.querySelector('.roll')!.scrollTop);
  await page.waitForTimeout(240);
  await s.run(0.1);
  assert.match((await set(page)).reel, /swell,swell\/2,drift$/);
  for (const wait of [0, 60, 300]) {
    await page.waitForTimeout(wait);
    assert(Math.abs((await words(page)) - was) < 0.6, `moved by ${(await words(page)) - was}`);
  }
  assert((await page.evaluate(() => document.querySelector('.roll')!.scrollTop)) > from + 900);
  assert.equal((await s.now()).hash, '#drift');
  assert.deepEqual(s.errors, []);
  await s.done();
});
void test('the top of the roll is not the beginning while there is more to come before it', async () => {
  const s = await site.open({ at: 'landing' }),
    { page } = s,
    gate = await hold(page, 'swell');
  await page.evaluate(() => {
    location.hash = '#drift';
  });
  await arrived(page, 'drift');
  await s.run();
  await s.run();
  const push = async () => {
    await page.mouse.move(600, 400);
    for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -90);
    await page.waitForTimeout(260);
    await s.run();
  };
  await push();
  assert.equal((await s.now()).here, 2);
  await page.keyboard.press('ArrowLeft');
  await s.run(0.1);
  assert((await set(page)).waiting);
  gate.open();
  await arrived(page, 'swell');
  await s.run(0.1);
  await page.waitForFunction(() => estuary.site.holds[2]!.name === 'swell/2');
  assert.deepEqual(s.errors, []);
  await s.done();
});
void test('after the last piece comes the first again, however far off it is', async () => {
  // Those in between are kept back before anyone goes there, or they may have come already.
  const s = await site.open({ at: 'landing' }),
    { page } = s;
  await hold(page, 'swell', 'tone');
  await page.evaluate(() => {
    location.hash = '#drift';
  });
  await arrived(page, 'drift');
  await s.run();
  await s.run();
  assert.equal((await set(page)).name, 'drift');
  await page.keyboard.press('ArrowRight');
  await s.run();
  assert.equal((await s.now()).hash, '#lines');
  assert.deepEqual(s.errors, []);
  await s.done();
});

void test('a bookmark to a renamed JavaScript file still opens the requested line', async () => {
  const s = await site.open({ hash: '#ledger/src/balance.js:2' });
  try {
    await s.page.locator('.listing .here').waitFor({ state: 'attached' });
    assert.equal(
      await s.page.locator('.listing .here code').textContent(),
      'export const balance: number = 42;',
    );
    assert.deepEqual(s.errors, []);
  } finally {
    await s.done();
  }
});
