// Measure a finished site, including all landing-page requests, in fresh Chrome contexts.
// The same script can be run against an older dist with pnpm run bench -- path/to/dist.
import { once } from 'node:events';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { serverFor, portOf } from '../build/server.ts';
import type { PageImage } from '../site/js/pages/page.ts';

const dist = path.resolve(process.argv[2] || 'dist'),
  fileSize = async (file: string) => (await stat(file)).size;
const files = await readdir(dist, { recursive: true, withFileTypes: true });
const sizes = await Promise.all(
  files.filter((f) => f.isFile()).map((f) => fileSize(path.join(f.parentPath, f.name))),
);
console.log('Build (bytes)', {
  total: sizes.reduce((a, b) => a + b, 0),
  script: await fileSize(path.join(dist, 'site.js')),
});

const browser = await chromium.launch({ channel: 'chrome' }),
  server = serverFor(dist);
async function measure() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const client = await page.context().newCDPSession(page);
  await client.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 40,
    downloadThroughput: 250000,
    uploadThroughput: 250000,
  });
  await page.goto('http://127.0.0.1:' + portOf(server) + '/', { waitUntil: 'domcontentloaded' });
  const ready = await page.waitForFunction(
    () => {
      if (!window.begun) return;
      // Keep the same landing view even when background downloads take long enough
      // for the unattended camera to start moving.
      estuary.hold();
      return performance.now();
    },
    null,
    { timeout: 90000 },
  );
  // Let background requests finish even if the scene is already interactive.
  await page.waitForLoadState('networkidle', { timeout: 90000 });
  await client.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  const result = await page.evaluate(
    async (start) => {
      const { gl } = estuary;
      estuary.hour = 0;
      const resources = [
        ...performance.getEntriesByType('navigation'),
        ...performance.getEntriesByType('resource'),
      ].filter((e) => e.name.startsWith(location.origin));
      const bytes = resources.reduce(
        (sum, r) => sum + (r as PerformanceResourceTiming).encodedBodySize,
        0,
      );
      const pixel = new Uint8Array(4),
        finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      // Work per frame at a fixed simulation rate, including the GPU, independent of vsync.
      const batch = () => {
        finish();
        const t = performance.now();
        for (let j = 0; j < 60; j++) {
          estuary.run(1 / 60);
          estuary.render();
        }
        finish();
        if (gl.getError()) throw Error('WebGL error during benchmark');
        return +((performance.now() - t) / 60).toFixed(2);
      };
      batch();
      const landing = batch();
      scrollTo(0, document.documentElement.scrollHeight);
      estuary.run(5);
      estuary.look();
      // Finish loading and printing pages before timing steady-state rendering.
      await Promise.all(
        [...document.images].map((img: PageImage) => img.ready).filter((p) => p !== undefined),
      );
      await new Promise(requestAnimationFrame);
      estuary.look();
      batch();
      return { bytes, ready: Math.round(start!), landing, water: batch() };
    },
    await ready.jsonValue(),
  );
  await page.close();
  return result;
}

try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  console.log(
    'Cold load at 2 Mbps, 40 ms latency. Response body bytes, ms until interactive, ms per frame.',
  );
  const runs: Awaited<ReturnType<typeof measure>>[] = [];
  for (let i = 0; i < 3; i++) {
    const run = await measure();
    console.log(run);
    runs.push(run);
  }
  console.log(
    'Median',
    Object.fromEntries(
      (Object.keys(runs[0]) as (keyof (typeof runs)[number])[]).map((k) => [
        k,
        runs.map((r) => r[k]).sort((a, b) => a - b)[1],
      ]),
    ),
  );
} finally {
  await browser.close();
  server.close();
}
