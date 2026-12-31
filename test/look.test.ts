// What can only be seen: that a page lies exactly over its print, and that nothing is
// written in the scene.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { website } from './help/browser.ts';
import type { PageImage } from '../site/js/pages/page.ts';
import type { Page } from 'playwright-core';
import type { Website } from './help/browser.ts';

let site: Website;
before(async () => {
  site = await website();
});
after(() => site.close());
const pixels = async (page: Page, clip: { x: number; y: number; width: number; height: number }) => {
  const { data, info } = await sharp(await page.screenshot({ clip }))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
};
const hide = (page: Page, css: string) => page.addStyleTag({ content: css }),
  HOURS = { dusk: 14, night: 110, noon: 238 };

void test('paper dries in faint patches even at the same height above the water', async (t) => {
  const s = await site.open();
  t.after(s.done);
  const { drying, soaked } = await s.page.evaluate(() => {
    const { gl, site } = estuary,
      photo = site.afloat.bodies[4],
      { drawingBufferWidth: w, drawingBufferHeight: h } = gl;
    // Lay a loose photograph level and compare the same strip of ink three times.
    photo.turn = [0, 0, 0];
    photo.y = 0.08 * photo.size;
    photo.line = photo.film = -photo.y;
    const [left, v] = site.journey.view.on(photo.put([-0.065, 0, 0])),
      [right] = site.journey.view.on(photo.put([0.065, 0, 0])),
      x = Math.ceil(left * w),
      y = Math.floor((1 - v) * h),
      width = Math.floor((right - left) * w);
    const row = (wet: number) => {
      photo.damp = photo.line + wet * photo.size;
      estuary.look();
      const pixels = new Uint8Array(width * 4);
      gl.readPixels(x, y, width, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return pixels.filter((_, i) => i % 4 === 0);
    };
    const dry = row(0);
    const loss = (wet: Uint8Array) => Array.from(dry, (red, i) => (red - wet[i]) / red);
    return { drying: loss(row(0.16)), soaked: Math.max(...loss(row(0.4))) };
  });
  assert(soaked > 0.05 && soaked < 0.14, `wet paper darkened by ${soaked}`);
  assert(Math.max(...drying) - Math.min(...drying) > 0.025, 'the whole strip dried at once');
  assert.deepEqual(s.errors, []);
});

void test('water slopes match the reference grid and cached passes follow the camera and water', async () => {
  const s = await site.open(),
    { page } = s;
  const result = await page.evaluate(() => {
    const {
      gl,
      site: {
        afloat: { pond },
      },
      render,
      run,
      go,
    } = estuary;
    const { nx, nz } = pond,
      draw = gl.drawArrays.bind(gl),
      pixels = new Float32Array(nx * nz * 4);
    let slopes = 0,
      measures = 0;
    // Inspect the renderer's actual half-float target before the next pass binds its own.
    gl.drawArrays = (...args) => {
      draw(...args);
      const [, , w, h] = gl.getParameter(gl.VIEWPORT) as Int32Array;
      if (h === 1) measures++;
      if (w === nx && h === nz) {
        slopes++;
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, pixels);
      }
    };
    render();
    render();
    const still = [slopes, measures];
    run(1 / 60);
    render();
    const water = [slopes, measures],
      reference = pond.pack();
    const bad = reference.findIndex(
      (v, i) => Math.abs(v - pixels[i]) > Math.max(6e-8, Math.abs(v) / 1024),
    );
    go(0);
    run(0.2);
    render();
    render();
    return { still, water, bad, moving: [slopes, measures], error: gl.getError() };
  });
  assert.deepEqual(result, { still: [0, 0], water: [1, 0], bad: -1, moving: [2, 1], error: 0 });
  assert.deepEqual(s.errors, []);
  await s.done();
});

void test('a page lies exactly over its print, in the same colours, at any hour', async () => {
  for (const [hash, i] of [
    ['#low-water', 0],
    ['#clock', 1],
    ['#letter', 3],
  ] as const) {
    const s = await site.open({ hash }),
      { page } = s;
    await s.run();
    await hide(page, 'body::after{display:none!important}');
    for (const [name, hour] of Object.entries(HOURS)) {
      const [x, y, width, height] = await page.evaluate(
        async ([i, hour]) => {
          estuary.hour = hour;
          estuary.run(0.1);
          await new Promise((r) => setTimeout(r, 350));
          estuary.site.holds[i]!.print?.();
          estuary.look();
          return estuary.site.afloat.faces[i].rect;
        },
        [i, hour],
      );
      const clip = { x: x + 12, y: y + 12, width: width - 24, height: height - 24 },
        over = await pixels(page, clip);
      // The print is only drawn while the page is not there.
      await page.evaluate((i) => {
        const { el } = estuary.site.holds[i]!;
        el.style.opacity = '0';
        const { bodies } = estuary.site.afloat,
          b = bodies[i];
        Object.defineProperty(b, 'covered', { configurable: true, get: () => false, set() {} });
        estuary.look();
      }, i);
      const under = await pixels(page, clip);
      await page.evaluate((i) => {
        estuary.site.holds[i]!.el.style.opacity = '';
        Reflect.deleteProperty(estuary.site.afloat.bodies[i], 'covered');
      }, i);
      const apart = (dx: number, dy: number) => {
        let sum = 0,
          n = 0;
        for (let y = 4; y < over.h - 4; y += 3)
          for (let x = 4; x < over.w - 4; x += 3) {
            n++;
            sum += Math.abs(
              over.data[(y * over.w + x) * 3 + 1] - under.data[((y + dy) * over.w + x + dx) * 3 + 1],
            );
          }
        return sum / n;
      };
      const here = apart(0, 0);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        assert(apart(dx, dy) > here, `${hash} at ${name} is out of place by ${dx}, ${dy}`);
      const mean = (d: Buffer) =>
          [0, 1, 2].map((c) => {
            let sum = 0;
            for (let k = c; k < d.length; k += 3) sum += d[k];
            return (sum / d.length) * 3;
          }),
        a = mean(over.data),
        b = mean(under.data);
      a.forEach((v, c) =>
        assert(
          Math.abs(v - b[c]) < 4,
          `${hash} at ${name}: ${a.map(Math.round).join()} over ${b.map(Math.round).join()}`,
        ),
      );
    }
    assert.deepEqual(s.errors, []);
    await s.done();
  }
});

for (const viewport of [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
])
  void test(`a photograph crosses the fold at ${viewport.width}px, including the first frame of a turn`, async () => {
    const s = await site.open({ hash: '#low-water', viewport }),
      { page } = s;
    await s.run();
    const clip = await page.evaluate(async () => {
      const album = estuary.site.holds[0]!,
        book = album.books[1],
        wide = book.flow.querySelector<HTMLElement>('.full')!;
      album.at = album.seek(1, Number(wide.dataset.i));
      estuary.hour = 238;
      estuary.look();
      const img = wide.querySelector<PageImage>('img')!;
      await img.ready;
      await new Promise(requestAnimationFrame);
      estuary.look();
      // The test photograph has a white disc in the middle, 60% of the way down.
      const r = img.getBoundingClientRect(),
        half = Math.floor(r.height * 0.08);
      return {
        x: Math.round(r.left + r.width / 2) - half,
        y: Math.round(r.top + r.height * 0.6) - 3,
        width: 2 * half,
        height: 6,
      };
    });
    assert(Math.abs(clip.x + clip.width / 2 - viewport.width / 2) < 2);
    const open = await pixels(page, clip);
    await page.keyboard.press('ArrowRight');
    await s.run(0);
    const lifted = await pixels(page, clip);
    for (const frame of [open, lifted])
      assert(Math.min(...frame.data) > 195, 'the binding cut into the photograph');
    assert.deepEqual(s.errors, []);
    await s.done();
  });

void test('nothing is written in the scene, and nothing stands over it', async () => {
  const s = await site.open(),
    { page } = s;
  for (const share of [0, 0.5, 1]) {
    await s.walk(share);
    assert.deepEqual(
      await page.evaluate(() => {
        const seen = new Set<string>();
        for (let y = 10; y < innerHeight; y += 20)
          for (let x = 10; x < innerWidth; x += 20) seen.add(document.elementFromPoint(x, y)!.localName);
        return [document.querySelector('main')!.innerText.trim(), [...seen].join()];
      }),
      ['', 'main'],
    );
  }
  await s.done();
});

// The words that everything here follows are for whoever makes it, and not to be read.
void test('some words appear nowhere', async () => {
  const files = (await readdir(site.dist, { recursive: true })).filter((f) =>
      /\.(html|js|css|txt|svg)$/.test(f),
    ),
    said = RegExp(['impermanent', 'formless', 'impersonal'].join('[\\s,]*'), 'i');
  assert(files.length > 5);
  for (const f of files) assert(!said.test(await readFile(path.join(site.dist, f), 'utf8')), f);
});

void test('with less motion asked for, one view gives way to the other and leaves nothing behind', async () => {
  const s = await site.open({ reducedMotion: 'reduce' }),
    { page } = s;
  await page.mouse.click(...(await s.spot(1))!);
  await page.waitForTimeout(60);
  assert.deepEqual(await s.now(), { here: 1, moving: false, over: 1, name: 'clock', hash: '#clock' });
  assert.equal(await page.locator('.was').count(), 1);
  await page.waitForTimeout(1000);
  assert.equal(await page.locator('.was').count(), 0);
  await s.done();
});

void test('the visible water rectangle prints the same pixels as the whole sheet', async () => {
  const s = await site.open({ viewport: { width: 390, height: 844 }, at: 'landing' });
  const result = await s.page.evaluate(() => {
    const { gl } = estuary;
    const viewport = gl.viewport.bind(gl),
      bind = gl.bindFramebuffer.bind(gl);
    const texture = gl.bindTexture.bind(gl);
    let whole = false,
      first = true,
      crops = 0,
      bindings = 0;
    // Every offscreen pass first sets the full viewport. Ignore the subsequent
    // crop for the control draw, but keep the very same camera and wave field.
    gl.bindFramebuffer = (...args) => {
      first = true;
      bind(...args);
    };
    gl.viewport = (...args) => {
      if (!first) {
        // Poison the unused texels so a stale sample cannot pass by chance.
        gl.clearBufferfv(gl.COLOR, 0, [60000, 0, 60000, 1]);
        gl.clearBufferfv(gl.COLOR, 1, [1, 1, 1, 1]);
      }
      if (first || !whole) viewport(...args);
      if (!first) crops++;
      first = false;
    };
    gl.bindTexture = (...args) => {
      bindings++;
      texture(...args);
    };
    const w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight;
    const normal = new Uint8Array(4 * w * h),
      full = new Uint8Array(4 * w * h);
    const read = (pixels: Uint8Array) => gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    for (const share of [0, 0.27, 0.61, 1, 0.4]) {
      scrollTo(0, share * (document.documentElement.scrollHeight - innerHeight));
      estuary.run(0.85);
      // Several renders in one animation frame share the same multisample
      // buffer. Start each from the same background.
      const paint = (uncropped: boolean) => {
        whole = uncropped;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        estuary.look();
      };
      paint(false);
      read(normal);
      bindings = 0;
      paint(true);
      read(full);
      const different = full.findIndex((c, i) => c !== normal[i]);
      if (different >= 0) return { share, different };
      if (bindings) return { bindings };
    }
    return { cropped: crops > 0, error: gl.getError() };
  });
  assert.deepEqual(result, { cropped: true, error: 0 });
  assert.deepEqual(s.errors, []);
  await s.done();
});
