// The website as someone uses it: pressing, scrolling, typing, swiping, going back.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { website } from './help/browser.ts';
import type { Visit, VisitOptions } from './help/browser.ts';
import type { Page } from 'playwright-core';
import type { Website } from './help/browser.ts';

const WATER = -1,
  ALBUM = 0,
  LAPTOP = 1,
  TELEVISION = 2,
  BRIEFCASE = 3;
let site: Website;
before(async () => {
  site = await website();
});
after(() => site.close());
// Every visit starts from nothing, and must end without an error.
const visit = (name: string, options: VisitOptions, f: (s: Visit, page: Page) => Promise<void>) =>
  void test(name, async () => {
    const s = await site.open(options);
    await f(s, s.page);
    assert.deepEqual(s.errors, []);
    await s.done();
  });
const album = (page: Page) => page.evaluate(() => estuary.site.holds[0]!.at.join()),
  letter = (page: Page) => page.evaluate(() => estuary.site.holds[3]!.at.join());
const wheel = async (page: Page, by: number) => {
  await page.mouse.wheel(0, by);
  await page.waitForTimeout(220);
}; // long enough for the next to be another push

visit(
  'each of the four opens when it is pressed, and pressing the water leaves it',
  {},
  async (s, page) => {
    for (const [i, name] of [
      [ALBUM, 'low-water'],
      [LAPTOP, 'clock'],
      [TELEVISION, 'lines'],
      [BRIEFCASE, 'letter'],
    ] as const) {
      await s.press(i);
      assert.deepEqual(await s.now(), { here: i, moving: false, over: i, name, hash: '#' + name });
      await page.mouse.click(8, 8);
      await page.waitForTimeout(80);
      await s.run();
      assert.deepEqual(await s.now(), { here: WATER, moving: false, over: WATER, name: '', hash: '' });
    }
  },
);
visit('whatever is in sight can be pressed, on the way to something else too', {}, async (s, page) => {
  await page.mouse.click(...(await s.spot(TELEVISION))!);
  await s.run(0.9);
  assert((await s.now()).moving);
  await s.press(LAPTOP);
  assert.equal((await s.now()).here, LAPTOP);
  await page.goBack();
  await s.run();
  assert.equal((await s.now()).here, WATER, 'and one step back is the water');
});
visit('going back, going forward and coming by a link', {}, async (s, page) => {
  await s.press(ALBUM);
  await wheel(page, 120);
  await s.run();
  const at = await album(page);
  assert.notEqual(at, '1,0');
  await page.reload();
  await s.ready();
  await s.run();
  assert.equal(await album(page), at, 'the same pages are open after reloading');
  await page.goBack();
  await s.run();
  assert.equal((await s.now()).here, WATER);
  await page.goForward();
  await s.run();
  assert.equal((await s.now()).here, ALBUM);
  await page.evaluate(() => {
    location.hash = '#clock/src/clock.js:4';
  });
  await s.run();
  assert.equal((await s.now()).name, 'clock/src/clock.js');
  assert.equal(await page.locator('.here code').textContent(), 'return hands;');
});
visit(
  'one push of the wheel turns one page, and scrolling back past the first leaves',
  { hash: '#low-water' },
  async (s, page) => {
    await s.run();
    await page.mouse.move(600, 400);
    for (const at of ['1,1', '1,2']) {
      await page.mouse.wheel(0, 60);
      await page.mouse.wheel(0, 40);
      await wheel(page, 20);
      await s.run();
      assert.equal(await album(page), at);
    }
    for (const at of ['1,1', '1,0', '0,0']) {
      await wheel(page, -120);
      await s.run();
      assert.equal(await album(page), at);
    }
    await wheel(page, -120);
    await s.run();
    assert.equal((await s.now()).here, WATER);
  },
);
visit(
  'opened from a folder, an essay that is not on the landing page still comes',
  { hash: '#third' },
  async (s, page) => {
    await s.run();
    assert.equal((await s.now()).name, 'third');
    assert(
      await page.evaluate(() => {
        const [k] = estuary.site.holds[0]!.at;
        return estuary.site.holds[0]!.books[k].pages > 1;
      }),
    );
  },
);
visit(
  'asked twice, the page hurries and the next one follows',
  { hash: '#low-water' },
  async (s, page) => {
    await s.run();
    await page.keyboard.press('ArrowRight');
    await s.run(0.2);
    await page.keyboard.press('ArrowRight');
    assert.equal((await s.now()).over, WATER, 'while it turns, only the picture is there');
    await s.run();
    assert.equal(await album(page), '1,2');
    assert.equal((await s.now()).over, ALBUM);
  },
);
visit(
  'another press on the moving page queues the next turn',
  { hash: '#low-water' },
  async (s, page) => {
    await s.run();
    const box = await page.locator('.album').boundingBox();
    assert(box);
    const { x, y, width } = box;
    const press = () => page.mouse.click(x + width - 28, y + 32);
    await press();
    await s.run(0.2);
    assert.equal((await s.now()).over, WATER);
    await press();
    await s.run();
    assert.equal(await album(page), '1,2');
    assert.equal((await s.now()).over, ALBUM);
  },
);
visit('a picture comes closer, and goes back', { hash: '#low-water' }, async (s, page) => {
  await s.run();
  const img = page.locator('.book:not(.away) .hung img').first(),
    was = await img.boundingBox();
  await img.click();
  await s.run();
  const now = await img.boundingBox();
  assert(now && was);
  assert(
    now.height > was.height && Math.max(now.width / 1280, now.height / 800) > 0.9,
    JSON.stringify(now),
  );
  await page.keyboard.press('Escape');
  await s.run();
  assert(Math.abs((await img.boundingBox())!.width - was.width) < 1);
});
visit(
  'the letter has another sheet, and begins at the beginning',
  { hash: '#letter' },
  async (s, page) => {
    await s.run();
    assert.equal(await letter(page), '0,0');
    await page.locator('.letter .more').click();
    await s.run(0.3);
    assert.equal((await s.now()).over, WATER);
    await s.run();
    assert.equal(await letter(page), '0,1');
    await page.keyboard.press('Escape');
    await s.run();
    assert.equal(await letter(page), '0,0');
  },
);
visit(
  'a program has files, and a quotation opens where it is from',
  { hash: '#clock' },
  async (s, page) => {
    await s.run();
    await page.locator('.held .excerpt a').click();
    await page.waitForSelector('.file .listing');
    assert.equal((await s.now()).hash, '#clock/src/clock.js');
    assert.equal(await page.locator('.listing [data-n]').count(), 405);
    await page.locator('.rail a', { hasText: /^Clock$/ }).click();
    await page.waitForSelector('.writing');
    assert.equal((await s.now()).name, 'clock');
  },
);
visit(
  'the knobs of the television do what they look as if they do',
  { hash: '#lines' },
  async (s, page) => {
    await s.run();
    const knob = (y: number) =>
      page.evaluate((y) => {
        const {
            journey: { view },
            afloat,
          } = estuary.site,
          q = view.on(afloat.bodies[2].put([0.224, y, -0.2]));
        return [q[0] * innerWidth, q[1] * innerHeight] as const;
      }, y);
    await page.mouse.click(...(await knob(0.318)));
    await page.waitForFunction(() => estuary.site.holds[2]!.name === 'tone');
    await s.run();
    assert.equal((await s.now()).name, 'tone');
    const heard = () => page.evaluate(() => !!estuary.site.holds[2]!.heard);
    await page.mouse.click(...(await knob(0.236)));
    assert(await heard());
    await page.mouse.click(...(await knob(0.236)));
    assert(!(await heard()));
  },
);
visit('everything can be done from the keyboard', {}, async (s, page) => {
  const names = [];
  for (let i = 0; i < 6 && names.length < 4; i++) {
    await page.keyboard.press('Tab');
    const name = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
    if (name) names.push(name);
  }
  assert.deepEqual(names, ['Photo essays', 'Code', 'Audiovisual art', 'About me']);
  await page.keyboard.press('Enter');
  await s.run();
  assert.equal((await s.now()).here, BRIEFCASE);
  assert(await page.evaluate(() => document.querySelector('.letter')!.contains(document.activeElement)));
  await page.keyboard.press('Escape');
  await s.run();
  assert.equal(
    await page.evaluate(() => document.activeElement?.getAttribute('aria-label')),
    'About me',
    'the focus goes back to where it was',
  );
});
visit(
  'changing the window keeps the place, even on the way',
  { hash: '#low-water' },
  async (s, page) => {
    await s.run();
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('ArrowRight');
      await s.run();
    }
    const at = await album(page);
    for (const [width, height] of [
      [390, 844],
      [1600, 900],
      [1280, 800],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(250);
      await s.run();
      const b = await page.locator('.album').boundingBox();
      assert(b && b.x >= 0 && b.y >= 0 && b.x + b.width <= width + 1 && b.y + b.height <= height + 1);
    }
    assert.equal(await album(page), at);
    await page.evaluate(() => {
      location.hash = '#clock';
    });
    await s.run(0.5);
    await page.setViewportSize({ width: 1000, height: 700 });
    await page.waitForTimeout(250);
    await s.run(0.1);
    assert.deepEqual(await s.now(), {
      here: LAPTOP,
      moving: false,
      over: LAPTOP,
      name: 'clock',
      hash: '#clock',
    });
  },
);
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
visit('a phone keeps the same scene when only the browser bars resize', PHONE, async (s, page) => {
  const size = () =>
    page.evaluate(() => {
      const {
        gl,
        site: {
          journey,
          afloat: { pond },
          holds,
        },
      } = estuary;
      return {
        view: [journey.w, journey.h],
        buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
        pond: [pond.nx, pond.nz],
        portrait: holds[0]!.el.classList.contains('portrait'),
      };
    });
  assert.deepEqual(await size(), {
    view: [390, 844],
    buffer: [1098, 2376],
    pond: [216, 236],
    portrait: true,
  });
  await page.evaluate((i) => {
    estuary.go(i);
    dispatchEvent(new Event('resize'));
  }, ALBUM);
  await page.waitForTimeout(160);
  assert((await s.now()).moving, 'a redundant rebuild would end the passage');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForFunction(() => estuary.site.journey.w === 844);
  assert.deepEqual(await size(), {
    view: [844, 390],
    buffer: [1548, 714],
    pond: [216, 236],
    portrait: false,
  });
  assert.equal((await s.now()).over, ALBUM);
});

visit(
  'only pages that turn can hold up a finger scroll',
  { ...PHONE, at: 'landing' },
  async (s, page) => {
    const client = await page.context().newCDPSession(page);
    // A swipe still scrolls with a blocking listener, so check who can cancel it too.
    const blocking = (getEventListeners: (el: EventTarget) => { touchmove?: { passive: boolean }[] }) =>
      [window, document, ...document.elementsFromPoint(195, 500), ...document.querySelectorAll('.held')]
        .filter((el) => getEventListeners(el).touchmove?.some((listener) => !listener.passive))
        .map((el) => estuary.site.holds.findIndex((page) => page?.el === el));
    const { result } = await client.send('Runtime.evaluate', {
      includeCommandLineAPI: true,
      returnByValue: true,
      expression: `(${blocking.toString()})(getEventListeners)`,
    });
    assert.deepEqual(result.value, [ALBUM, BRIEFCASE]);
    const swipe = async (dy: number) => {
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: 195, y: 500 }],
      });
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: 195, y: 500 + dy }],
      });
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    await swipe(-140);
    await page.waitForFunction(() => scrollY > 0);
    await s.walk(1);
    await s.press(BRIEFCASE);
    await swipe(-140);
    await s.run();
    assert.equal(await letter(page), '0,1');
  },
);
visit(
  'portrait type and photo groups use the whole opening with both leaves in view',
  { ...PHONE, hash: '#low-water' },
  async (s, page) => {
    await s.run();
    const result = await page.evaluate(() => {
      const {
        holds: [album],
        afloat,
        journey,
      } = estuary.site;
      if (!album) throw Error('Album missing');
      const b = album.books[1];
      const [x, y, w, h] = afloat.faces[0].rect,
        fold = journey.view.on(afloat.bodies[0].put([0, 0.04, 0]))[0] * innerWidth;
      const first = b.flow.querySelector('.hung img')!.getBoundingClientRect();
      const text = b.flow.querySelector('p[data-i]')!.getClientRects()[0];
      const group = [...b.flow.querySelectorAll('figure')].find(
        (f) => f.querySelectorAll('img').length > 1,
      )!;
      album.at = album.seek(1, Number(group.dataset.i));
      const photos = [...group.querySelectorAll('img')],
        rects = photos.map((i) => i.getBoundingClientRect()),
        [firstTall, secondTall, wide] = rects;
      return {
        centred:
          Math.abs(fold - innerWidth / 2) < 1 &&
          x > 0 &&
          x + w < innerWidth &&
          first.left < fold &&
          first.right > fold,
        measure: text.width > w * 0.75 && parseFloat(getComputedStyle(b.flow).fontSize) >= 16,
        visible:
          rects.every((r) => r.left >= x && r.right <= x + w && r.top >= y && r.bottom <= y + h) &&
          photos.every((i) => i.tabIndex === 0),
        paired: firstTall.right < secondTall.left && Math.abs(firstTall.top - secondTall.top) < 1,
        across:
          wide.top > firstTall.bottom && wide.width > w * 0.7 && wide.left < fold && wide.right > fold,
      };
    });
    assert.deepEqual(result, {
      centred: true,
      measure: true,
      visible: true,
      paired: true,
      across: true,
    });
  },
);
visit(
  'on a phone a page follows the finger, and falls back if let go early',
  { ...PHONE, hash: '#low-water' },
  async (s, page) => {
    await s.run();
    const client = await page.context().newCDPSession(page),
      finger = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) =>
        client.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
        }),
      turn = () => page.evaluate(() => estuary.site.holds[0]!.turn);
    const swipe = async (by: number, slowly: boolean) => {
      await finger('touchStart', 340, 500);
      for (let i = 1; i <= 5; i++) {
        await finger('touchMove', 340 + (by * i) / 5, 500);
        await page.waitForTimeout(slowly ? 80 : 15);
      }
    };
    await swipe(-60, true);
    const held = await turn();
    assert(held > 0.05 && held < 0.22, 'held at ' + held);
    await finger('touchEnd');
    await s.run();
    assert.equal(await album(page), '1,0');
    await swipe(-200, true);
    assert((await turn()) > 0.4);
    await finger('touchEnd');
    await s.run();
    assert.equal(await album(page), '1,1');
    await page.touchscreen.tap(195, 30);
    await page.waitForTimeout(80);
    await s.run();
    assert.equal((await s.now()).here, WATER);
    for (const i of [LAPTOP, TELEVISION, BRIEFCASE, ALBUM])
      assert(await s.spot(i), 'nothing hides ' + i);
  },
);
visit(
  'cancelling a swipe retraces the same sheet from the point of release',
  { ...PHONE, hash: '#low-water' },
  async (s, page) => {
    await s.run();
    const client = await page.context().newCDPSession(page);
    const shape = () =>
      page.evaluate(() => {
        const a = estuary.site.holds[0]!,
          { bend, curl, open } = a.look(false, true);
        return { bend, curl, open };
      });
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: 340, y: 500 }],
    });
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: 160, y: 500 }],
    });
    const held = await shape();
    assert(held.bend > 0.45 && held.bend < 0.55 && held.curl > 0.9);
    assert(
      held.open.every((layer) => layer >= 0) && new Set(held.open).size === 4,
      'both sides of the turning page carry a print',
    );
    await client.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    const released = await shape();
    assert.deepEqual(released.open, held.open);
    assert(Math.abs(released.bend - held.bend) + Math.abs(released.curl - held.curl) < 1e-6);
    await s.run(0.12);
    assert((await shape()).bend < held.bend);
    await s.run();
    assert.equal(await album(page), '1,0');
    assert.equal((await s.now()).over, ALBUM);
  },
);
visit('everything can be read as a page', {}, async (_s, page) => {
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await page.locator('.skip').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.documentElement.className), 'reading');
  for (const text of ['Low water', 'Clock', 'Tone', 'A Name'])
    assert(await page.getByRole('heading', { name: text }).isVisible(), text);
  await page.getByRole('button', { name: 'Back to the water' }).click();
  await page.waitForFunction(() => document.documentElement.className === 'scene');
});
visit('where it cannot be drawn there is an ordinary page', { plain: true }, async (_s, page) => {
  assert(await page.getByRole('heading', { name: 'Low water' }).isVisible());
  assert(!(await page.locator('main').isVisible()));
});
visit(
  'if the graphics card drops everything it starts again',
  { hash: '#low-water' },
  async (s, page) => {
    await s.run();
    await page.evaluate(async () => {
      const lost = estuary.gl.getExtension('WEBGL_lose_context')!;
      lost.loseContext();
      await new Promise((r) => setTimeout(r, 200));
      lost.restoreContext();
      await new Promise((r) => setTimeout(r, 1500));
    });
    s.errors.length = 0;
    await page.keyboard.press('ArrowRight');
    await s.run();
    assert.equal(await album(page), '1,1');
    assert.equal(await page.evaluate(() => estuary.gl.getError()), 0);
  },
);
