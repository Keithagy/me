// Throughput during every passage. Regular tests keep their own content and never
// depend on the machine's speed. This check is for two finished builds on one machine.
import { once } from 'node:events';
import { access } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import { serverFor, portOf } from '../build/server.ts';
import type { PageImage } from '../site/js/pages/page.ts';

const {
  values: { compare, phone, gpu, scroll = false, live = false },
  positionals,
} = parseArgs({
  allowPositionals: true,
  options: {
    compare: { type: 'string' },
    phone: { type: 'boolean' },
    gpu: { type: 'boolean' },
    scroll: { type: 'boolean' },
    live: { type: 'boolean' },
  },
});
if (positionals.length > 1)
  throw Error(
    'Usage: pnpm run bench:scene [dist] [--compare previous-dist] [--phone] [--gpu] [--scroll] [--live]',
  );
if (live && (!scroll || gpu || compare))
  throw Error('Use --live with --scroll on one build. GPU timer queries require a separate replay.');
const device = phone
  ? { viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2, isMobile: true }
  : { viewport: { width: 1280, height: 800 } };
const builds = [positionals[0] || 'dist', ...(compare ? [compare] : [])].map((dir) => path.resolve(dir));
for (const dir of builds) await access(path.join(dir, 'index.html'));

// An Euler tour. Each ordered pair occurs once, with no jumps between measurements.
const tour = [-1, 0, 1, 2, 3, -1, 1, 3, 0, 2, -1, 2, 0, 3, 1, -1, 3, 2, 1, 0, -1];
const names = ['Water', 'Album', 'Laptop', 'TV', 'Briefcase'];
const paths = tour.slice(1).map((to, i) => names[tour[i] + 1] + ' → ' + names[to + 1]);
if (new Set(paths).size !== 20 || tour.slice(1).some((to, i) => to === tour[i]))
  throw Error('Incomplete camera tour');
const routes = scroll ? ['Landing → Water', 'Water → Landing'] : paths;

// Runs in the browser. Readbacks bracket a whole passage, so queued GPU work
// finishes before we stop the clock. Setup and page printing precede the timer.
interface Row {
  ms: number;
  frames: number;
}
async function replay({ tour, timing, scroll }: { tour: number[]; timing: boolean; scroll: boolean }) {
  const {
      gl,
      site: { journey },
    } = estuary,
    pixel = new Uint8Array(4);
  const drain = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  const timer =
    timing &&
    (gl.getExtension('EXT_disjoint_timer_query_webgl2') as {
      TIME_ELAPSED_EXT: number;
      QUERY_COUNTER_BITS_EXT: number;
      GPU_DISJOINT_EXT: number;
    } | null);
  if (timing && (!timer || !gl.getQuery(timer.TIME_ELAPSED_EXT, timer.QUERY_COUNTER_BITS_EXT)))
    return null;
  const rows: Row[] = [],
    timings: number[][] = [];
  const end = journey.at,
    distance = document.documentElement.scrollHeight - innerHeight;
  if (scroll) {
    if (distance <= 0 || end <= 0) throw Error('Could not scroll to the water');
    scrollTo(0, 0);
    estuary.run(2);
    estuary.look();
  }
  for (const to of scroll ? [1, 0] : tour.slice(1)) {
    estuary.hour = 14;
    estuary.render();
    if (!scroll) estuary.go(to);
    // Change the actual scroll position for 1.5 seconds, then let the camera settle.
    const steps = 90,
      frames = scroll ? steps + 60 : Math.ceil(journey.passage!.long * 60) + 1,
      queries: WebGLQuery[] = [];
    if (timer) gl.getParameter(timer.GPU_DISJOINT_EXT);
    drain();
    const start = performance.now();
    for (let i = 0; i < frames; i++) {
      if (scroll && i < steps) scrollTo(0, distance * (to ? (i + 1) / steps : 1 - (i + 1) / steps));
      estuary.run(1 / 60);
      // Separate diagnostic replay. Prior commands can overlap a timer on Metal,
      // so drain before each sample. Odd stride visits every sky refresh cadence.
      const sample = timer && i % 5 === 0;
      if (sample) {
        drain();
        const query = gl.createQuery()!;
        queries.push(query);
        gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
      }
      estuary.render();
      if (sample) gl.endQuery(timer.TIME_ELAPSED_EXT);
    }
    drain();
    const ms = performance.now() - start;
    if (scroll) {
      if (Math.abs(journey.at - to * end) > 0.001) throw Error('Missed scroll destination ' + to);
    } else if (journey.passage || journey.here !== to || estuary.over !== to)
      throw Error('Missed destination ' + to);
    if (gl.isContextLost() || gl.getError()) throw Error('WebGL failure while travelling to ' + to);
    if (timer) {
      const deadline = performance.now() + 5000;
      do {
        await new Promise(requestAnimationFrame);
        if (performance.now() > deadline) throw Error('GPU timer results did not arrive');
      } while (!queries.every((q) => gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)));
      if (gl.getParameter(timer.GPU_DISJOINT_EXT))
        throw Error('GPU clock changed during capture. Retry the benchmark.');
      const samples = queries.map((q) => gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
      for (const q of queries) gl.deleteQuery(q);
      timings.push(samples);
    } else rows.push({ ms, frames });
  }
  return { rows, timings };
}

// First on an empty page, then with the site's own animation clock and workers.
// Readbacks or GPU timer queries between frames would disturb the cadence.
async function cadence(scene: boolean) {
  const next = () => new Promise<number>(requestAnimationFrame);
  const ticks: number[] = [],
    draws: number[] = [];
  const distance = document.documentElement.scrollHeight - innerHeight;
  let drew = false;
  if (scene) {
    if (distance <= 0) throw Error('Could not scroll to the water');
    estuary.hour = 10;
    // The final pass draws the reeds and sometimes fireflies. Count it once per frame.
    const { gl } = estuary,
      draw = gl.drawArraysInstanced.bind(gl);
    gl.drawArraysInstanced = (...args) => {
      draw(...args);
      drew = true;
    };
  }
  const lap = 4000,
    start = await next(),
    warm = scene ? lap : 0;
  let from = start,
    now = start,
    low = Infinity,
    high = 0;
  while (now - start < warm + (scene ? 3 * lap : 2000)) {
    if (scene) scrollTo(0, distance * (0.5 - 0.5 * Math.cos((2 * Math.PI * (now - start)) / lap)));
    drew = false;
    now = await next();
    if (now - start <= warm) {
      from = now;
      continue;
    }
    ticks.push(now);
    if (drew) draws.push(now);
    if (scene) {
      low = Math.min(low, estuary.site.journey.at);
      high = Math.max(high, estuary.site.journey.at);
    }
  }
  if (scene && (low > 0.15 || high < 0.95 || estuary.gl.isContextLost() || estuary.gl.getError()))
    throw Error('The scene did not complete the live scroll');
  return { from, elapsed: now - from, ticks, draws };
}

function intervals(
  sample: string,
  { from, elapsed }: Awaited<ReturnType<typeof cadence>>,
  times: number[],
) {
  if (!times.length) throw Error('No frames for ' + sample);
  const gaps = times.map((t, i) => t - (times[i - 1] ?? from)).sort((a, b) => a - b);
  const percentile = (p: number) => gaps[Math.ceil(p * gaps.length) - 1].toFixed(2);
  const late = (hz: number) => gaps.filter((ms) => ms > 1000 / hz + 0.5).length;
  return {
    sample,
    count: times.length,
    'per second': ((1000 * times.length) / elapsed).toFixed(1),
    'p50 ms': percentile(0.5),
    'p95 ms': percentile(0.95),
    'p99 ms': percentile(0.99),
    'late at 120 Hz': late(120),
    'late at 60 Hz': late(60),
  };
}

const browser = await chromium.launch({ channel: 'chrome' });
let hardware: string;
async function measure(dir: string, timing = false) {
  const server = serverFor(dir);
  const page = await browser.newPage({ ...device, reducedMotion: 'no-preference' });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const empty = live ? await page.evaluate(cadence, false) : null;
    await page.goto('http://127.0.0.1:' + portOf(server) + '/');
    await page.waitForFunction(() => window.begun || !document.documentElement.className);
    const context = await page.evaluate(async (live) => {
      if (!window.begun) throw Error('The scene could not start. Check WebGL2 support.');
      const {
        gl,
        site: { holds },
      } = estuary;
      if (!holds.every(Boolean)) throw Error('The tour needs content in all four sections.');
      if (!live) {
        estuary.hold();
        scrollTo(0, document.documentElement.scrollHeight);
        estuary.run(5);
        estuary.look();
        await Promise.all(
          [...document.images, ...holds[0]!.loose]
            .map((img: PageImage | undefined) => img?.ready)
            .filter((p) => p !== undefined),
        );
      }
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      return [
        gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
        gl.drawingBufferWidth + '×' + gl.drawingBufferHeight,
        gl.getParameter(gl.SAMPLES) + '× MSAA',
      ].join(' · ');
    }, live);
    if (hardware && context !== hardware)
      throw Error('Different renderer or buffer size. Cannot compare ' + context + ' with ' + hardware);
    if (!hardware) {
      hardware = context;
      console.log('Chrome ' + browser.version() + ' · ' + hardware);
    }
    await page.waitForLoadState('networkidle');
    if (empty) {
      const run = await page.evaluate(cadence, true);
      if (errors.length) throw Error(errors.join('\n'));
      console.log('Three live round trips. Late intervals allow 0.5 ms of clock jitter.');
      console.table([
        intervals('Empty page RAF', empty, empty.ticks),
        intervals('Scene RAF', run, run.ticks),
        intervals('WebGL submissions', run, run.draws),
      ]);
      return null;
    }
    await page.evaluate(() => {
      for (let i = 0; i < 60; i++) {
        estuary.run(1 / 60);
        estuary.render();
      }
    });
    const result = await page.evaluate(replay, { tour, timing, scroll });
    if (errors.length) throw Error(errors.join('\n'));
    return result;
  } finally {
    await page.close();
    server.close();
  }
}

function median(values: number[]) {
  values.sort((a, b) => a - b);
  const mid = (values.length - 1) / 2;
  return (values[Math.floor(mid)] + values[Math.ceil(mid)]) / 2;
}
const total = (rows: Row[], key: keyof Row) => rows.reduce((n, row) => n + row[key], 0);
const trials: Row[][][] = builds.map(() => []),
  timers: number[][][] = [];
try {
  if (live) await measure(builds[0]);
  // Alternate which build goes first to limit warm-up and thermal effects.
  else
    for (const order of compare
      ? [
          [1, 0],
          [0, 1],
          [1, 0],
        ]
      : [[0]])
      for (const index of order) {
        console.log(index ? 'Baseline' : 'Candidate', 'tour', trials[index].length + 1);
        const result = await measure(builds[index]);
        if (!result) throw Error('Missing wall measurements');
        const { rows } = result;
        rows.push({ ms: total(rows, 'ms'), frames: total(rows, 'frames') });
        trials[index].push(rows);
      }
  if (gpu)
    for (const dir of builds) {
      console.log('GPU timer replay', dir);
      const samples = (await measure(dir, true))?.timings;
      if (!samples) {
        console.warn('GPU timers unavailable. Reporting wall throughput only.');
        timers.length = 0;
        break;
      }
      samples.push(samples.flat());
      timers.push(samples);
    }
} finally {
  await browser.close();
}

function report(route: string, i: number) {
  const frames = trials[0][0][i].frames;
  if (trials.some((runs) => runs.some((rows) => rows[i].frames !== frames)))
    throw Error('Different animation lengths for ' + route);
  const [now, old] = trials.map((runs) => median(runs.map((rows) => rows[i].ms / frames)));
  const row: Record<string, string | number> = { route, frames, 'ms/frame': now.toFixed(2) },
    all = i === routes.length,
    slower: string[] = [];
  const [relative, absolute] = all ? [0.12, 0.25] : [0.25, 0.5];
  const regressed = (a: number, b: number) => a > b * (1 + relative) && a - b > absolute;
  if (compare) {
    row.baseline = old.toFixed(2);
    row.change = ((now / old - 1) * 100).toFixed(1) + '%';
    if (regressed(now, old)) slower.push('frame');
  }
  if (timers.length) {
    const current = median(timers[0][i]);
    row['GPU ms'] = current.toFixed(2);
    if (compare) {
      const previous = median(timers[1][i]);
      row['previous GPU ms'] = previous.toFixed(2);
      // Individual paths have few timer samples. Gate only the full GPU replay.
      if (all && regressed(current, previous)) slower.push('GPU');
    }
  }
  if (slower.length) {
    row.slower = slower.join(', ');
    process.exitCode = 1;
  }
  return row;
}
if (!live) console.table([...routes, 'Whole tour'].map(report));
if (process.exitCode)
  console.error('Scene regression. Check the marked routes and repeat with other GPU workloads closed.');
