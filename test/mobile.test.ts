import test from 'node:test';
import assert from 'node:assert/strict';
import { flockRows } from '../site/js/world/flock.ts';
import { website } from './help/browser.ts';

// site.open() holds the clock. Leave this one running so the workers actually
// exchange buffers with the renderer, including across a change of window.
void test('a phone keeps the flock and waves moving while scrolling and turning', async (t) => {
  const site = await website({ hosted: true });
  t.after(() => site.close());
  const page = await site.browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'no-preference',
  });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    window.Worker = class extends Worker {
      constructor(...args: ConstructorParameters<typeof Worker>) {
        super(...args);
        this.addEventListener('message', ({ data }: MessageEvent<Record<string, unknown>>) => {
          if (data.ink instanceof Float32Array && data.shadow && data.ink.some(Boolean))
            performance.mark('flock-' + data.ink.length);
          if (
            data.surface instanceof Float32Array &&
            data.bodies &&
            data.revision &&
            data.surface.some(Boolean)
          )
            performance.mark('waves');
        });
      }
    };
  });
  await page.goto(site.url);
  await page.waitForFunction(() => window.begun);
  const flock = async () => {
    const [w, h] = await page.evaluate(() => [
      estuary.gl.drawingBufferWidth,
      estuary.gl.drawingBufferHeight,
    ]);
    const count = (w / 6) * flockRows(h / 6) * 4;
    await page.waitForFunction((n) => performance.getEntriesByName('flock-' + n).length >= 2, count);
  };
  await flock();
  const client = await page.context().newCDPSession(page);
  for (const y of [680, 410, 130])
    await client.send('Input.dispatchTouchEvent', {
      type: y === 680 ? 'touchStart' : 'touchMove',
      touchPoints: [{ x: 195, y }],
    });
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForFunction(() => scrollY > 0);
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForFunction(() => {
    const { journey, afloat } = estuary.site;
    return (
      journey.at > 1 &&
      afloat.bodies[0].murk > 0.9 &&
      afloat.pond.h.some(Boolean) &&
      performance.getEntriesByName('waves').length >= 2
    );
  });
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForFunction(() => estuary.site.journey.w === 844);
  await flock();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => estuary.site.calm() && estuary.site.afloat.pond.flat);
  const flat = await page.evaluate(async () => {
    const { pond } = estuary.site.afloat;
    const before = pond.revision;
    for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
    return pond.flat && !pond.surface.some(Boolean) && pond.revision === before;
  });
  assert(flat, 'an older wave arrived after the water went still');
  assert.equal(await page.evaluate(() => estuary.gl.getError()), 0);
  assert.deepEqual(errors, []);
});

void test('the touch scene still animates when acceleration is unavailable', async (t) => {
  const site = await website();
  t.after(() => site.close());
  for (const missing of ['Worker', 'WebAssembly']) {
    const page = await site.browser.newPage({
      viewport: { width: 414, height: 896 },
      hasTouch: true,
      isMobile: true,
      reducedMotion: 'no-preference',
    });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(
      (name) => Object.defineProperty(window, name, { value: undefined }),
      missing,
    );
    await page.goto(site.url);
    await page.waitForFunction(() => window.begun);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForFunction(() => {
      const { journey, afloat } = estuary.site;
      return journey.at > 1 && afloat.bodies[0].murk > 0.5 && afloat.pond.h.some(Boolean);
    });
    assert.equal(await page.evaluate(() => estuary.gl.getError()), 0);
    assert.deepEqual(errors, []);
    await page.close();
  }
});
