// Compare the finished renderers against exactly the same writing, photos, fonts
// and program listings. Two same-origin frames keep the full readbacks in Chrome.
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import { serverFor, portOf } from '../build/server.ts';
import type { PageImage } from '../site/js/pages/page.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { phone: { type: 'boolean' }, sweep: { type: 'boolean' } },
});
if (positionals.length !== 1)
  throw Error('Usage: node test/compare-scene.ts previous-dist [--phone] [--sweep]');
const before = path.resolve(positionals[0]);
const scripts = await Promise.all(
  [before, 'dist'].map((dir) => readFile(path.join(dir, 'site.js'), 'utf8')),
);
const layouts = [
  [390, 844, 3],
  [414, 896, 2],
  [844, 390, 3],
  [1280, 800, 1],
];
if (values.sweep) layouts.push([320, 568, 2], [896, 414, 2], [820, 1180, 2], [1180, 820, 2]);

// The scene has its own manual clock. The small program on the laptop also
// reads its frame timestamp, and live films would advance independently.
function freeze() {
  const frame = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (fn) => frame(() => fn(14000));
  performance.now = () => 14000;
  HTMLMediaElement.prototype.play = () => Promise.resolve();
}

// Runs in Chrome. Compare all four channels of every pixel, before compositing.
async function compare(sweep: boolean) {
  const views = [frames[0], frames[1]] as (typeof window)[];
  for (const win of views) {
    if (!win.begun) throw Error(win.name + ' could not draw the scene');
    await win.document.fonts.ready;
  }
  const source = views[0].estuary.gl;
  const { drawingBufferWidth: w, drawingBufferHeight: h } = source;
  const buffers = views.map(({ estuary: e }) => {
    if (e.hour || e.site.journey.at || !e.site.holds[0])
      throw Error('Expected the initial view with an album');
    const { gl } = e;
    if (
      gl.drawingBufferWidth !== w ||
      gl.drawingBufferHeight !== h ||
      gl.getParameter(gl.SAMPLES) !== source.getParameter(source.SAMPLES)
    )
      throw Error('Drawing buffer size or multisampling changed');
    e.hour = 14;
    for (const page of e.site.holds) page?.print?.();
    return new Uint8Array(w * h * 4);
  });
  const rows: { view: string; changed: number; peak: number; where: string }[] = [];
  function check(view: string) {
    views.forEach(({ estuary: e }, i) => {
      const { gl } = e;
      e.look();
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buffers[i]);
      if (gl.isContextLost() || gl.getError() || !buffers[i].some((v, k) => k % 4 !== 3 && v > 0))
        throw Error('Failed WebGL readback at ' + view);
    });
    const [a, b] = buffers;
    let changed = 0,
      peak = 0,
      x = 0,
      y = 0;
    for (let i = 0; i < a.length; i += 4) {
      const delta = Math.max(
        Math.abs(a[i] - b[i]),
        Math.abs(a[i + 1] - b[i + 1]),
        Math.abs(a[i + 2] - b[i + 2]),
        Math.abs(a[i + 3] - b[i + 3]),
      );
      if (!delta) continue;
      changed++;
      if (delta > peak) {
        peak = delta;
        x = (i / 4) % w;
        y = h - 1 - Math.floor(i / 4 / w);
      }
    }
    rows.push({ view, changed, peak, where: changed ? [x, y].join(',') : '' });
  }
  async function walk(back: boolean) {
    for (let i = 1; i <= 90; i++) {
      const fraction = (back ? 90 - i : i) / 90;
      for (const win of views) {
        win.scrollTo(0, (win.document.documentElement.scrollHeight - win.innerHeight) * fraction);
        win.estuary.run(1 / 60);
        win.estuary.render();
      }
      // The first step fetches the originals for the album.
      if (!back && i === 1)
        for (const win of views) {
          const images: (PageImage | undefined)[] = [
            ...win.document.images,
            ...win.estuary.site.holds[0]!.loose,
          ];
          await Promise.all(images.map((img) => img?.ready).filter((p) => p !== undefined));
        }
      if (sweep ? i % 3 === 0 : [15, 30, 36, 45, 60, 75, 90].includes(i))
        check((back ? 'Return ' : 'Walk ') + i + '/90');
    }
    for (const win of views) {
      win.estuary.run(2);
      const at = win.estuary.site.journey.at;
      if (back ? at > 0.01 : at < 1) throw Error(win.name + ' did not finish the walk');
    }
  }
  check('Landing');
  await walk(false);
  check('Water at dusk');
  for (const win of views) win.estuary.hour = 110;
  check('Water at night');
  for (const win of views) {
    win.estuary.hour = 238;
    win.estuary.go(0);
    win.estuary.run(1);
  }
  check('Approaching album');
  for (const win of views) {
    win.estuary.run(3);
    if (win.estuary.over !== 0) throw Error(win.name + ' never reached the album');
  }
  check('Album at noon');
  if (sweep) {
    for (const win of views) {
      win.estuary.go(-1);
      win.estuary.run(3);
      win.estuary.hour = 110;
    }
    check('After the album at night');
    await walk(true);
    check('Landing at night');
  }
  return { w, h, rows };
}

const browser = await chromium.launch({ channel: 'chrome' }),
  server = serverFor(before);
try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  for (const [width, height, deviceScaleFactor] of layouts.slice(0, values.phone ? 1 : layouts.length)) {
    const touch = deviceScaleFactor > 1;
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor,
      hasTouch: touch,
      isMobile: touch,
      reducedMotion: 'no-preference',
    });
    const errors: string[] = [];
    const served = new Set<string>();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(freeze);
    await page.route('**/pair', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body:
          '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">' +
          '<style>iframe{position:absolute;inset:0;border:0;width:100%;height:100%}</style>' +
          '<iframe name="before" src="/"></iframe><iframe name="after" src="/"></iframe>',
      }),
    );
    await page.route('**/site.js', (route) => {
      const name = route.request().frame().name();
      if (name !== 'before' && name !== 'after') throw Error('Unexpected frame ' + name);
      served.add(name);
      return route.fulfill({
        contentType: 'application/javascript',
        body: scripts[+(name === 'after')] + '\n;estuary.hold();',
      });
    });
    await page.goto('http://127.0.0.1:' + portOf(server) + '/pair', { waitUntil: 'load' });
    if (served.size !== 2) throw Error('Both scripts must load in separate frames');
    await page.waitForFunction(() =>
      [frames[0], frames[1]].every(
        (win) => (win as typeof window).begun || !win.document.documentElement.className,
      ),
    );
    const { w, h, rows } = await page.evaluate(compare, values.sweep ?? false);
    if (errors.length) throw Error(errors.join('\n'));
    console.log(width + '×' + height + ' · ' + rows.length + ' frames · ' + w + '×' + h + ' RGBA');
    const failed = rows.filter((row) => row.changed);
    if (failed.length) {
      console.table(failed);
      process.exitCode = 1;
    }
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
