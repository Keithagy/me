// Opens the test website the way someone would, from its folder. The clock is held, so
// that nothing depends on how busy the computer is: time passes when a test says so.
import { portOf } from '../../build/server.ts';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { build } from '../../build/site.ts';
import { serverFor } from '../../build/server.ts';
import { content } from './content.ts';
import type { BrowserContextOptions } from 'playwright-core';

export type VisitOptions = BrowserContextOptions & { hash?: string; at?: string; plain?: boolean };
export type Website = Awaited<ReturnType<typeof website>>;
export type Visit = Awaited<ReturnType<Website['open']>>;

// Every page wants the graphics card, so only a few are open at a time.
export async function few<T>(list: T[], each: (item: T, i: number) => Promise<void>, lanes = 3) {
  const left = [...list.entries()];
  await Promise.all(
    Array.from({ length: lanes }, async () => {
      for (;;) {
        const next = left.shift();
        if (!next) return;
        await each(next[1], next[0]);
      }
    }),
  );
}
// `made` puts the writing in a folder and says where. What is said as it is built is in `notes`.
export async function website({
  hosted = false,
  made = (dir) => content(path.join(dir, 'content')),
}: { hosted?: boolean; made?: (dir: string) => Promise<string> } = {}) {
  const dir = await mkdtemp(path.join(tmpdir(), 'in-passing-')),
    dist = path.join(dir, 'dist');
  const notes = await build({ content: await made(dir), dist, portable: !hosted });
  let url = 'file://' + dist + '/index.html',
    server: ReturnType<typeof serverFor> | undefined;
  if (hosted) {
    server = serverFor(dist).listen(0, '127.0.0.1');
    await once(server, 'listening');
    url = 'http://127.0.0.1:' + portOf(server) + '/';
  }
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
  return {
    dir,
    dist,
    url,
    notes,
    browser,
    close: async () => {
      await browser.close();
      server?.close();
      await rm(dir, { recursive: true });
    },
    async open({ hash = '', at = 'water', plain = false, ...options }: VisitOptions = {}) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...options }),
        page = await context.newPage(),
        errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
      if (plain)
        await page.addInitScript(() => {
          const canvas = HTMLCanvasElement.prototype;
          canvas.getContext = new Proxy(Reflect.get(canvas, 'getContext'), {
            apply(target, self, args): unknown {
              return args[0] === 'webgl2' ? null : Reflect.apply(target, self, args);
            },
          });
        });
      await page.goto(url + hash);
      const ready = () =>
        page.waitForFunction(() => window.begun || !document.documentElement.className);
      const self = {
        page,
        errors,
        // So many seconds go by. One long enough for any passage, and any page to turn.
        run: (seconds = 3.4) =>
          page.evaluate(async (s) => {
            await new Promise(requestAnimationFrame);
            estuary.run(s);
            estuary.look();
          }, seconds),
        async ready() {
          await ready();
          if (!plain) {
            await page.evaluate(() => estuary.hold());
            await self.run(0.1);
          }
        },
        async walk(share: number) {
          await page.evaluate(
            (s) => scrollTo(0, s * (document.documentElement.scrollHeight - innerHeight)),
            share,
          );
          await self.run(5);
        },
        // Where everything is: which thing is open, under what address, and whether its page is there.
        now: () =>
          page.evaluate(() => {
            const {
              journey: { here, passage },
              holds,
            } = estuary.site;
            return {
              here,
              moving: !!passage,
              over: estuary.over,
              name: holds[here]?.name || '',
              hash: decodeURI(location.hash),
            };
          }),
        // Somewhere on a thing where a mouse can press it.
        spot: (i: number) =>
          page.evaluate((i) => {
            for (let y = 6; y < innerHeight; y += 6)
              for (let x = 6; x < innerWidth; x += 6)
                if (
                  [
                    [0, 0],
                    [9, 3],
                    [-9, 5],
                  ].every(([a, b]) => estuary.hand.pick(x + a, y + b, 0) === i) &&
                  document.elementFromPoint(x, y)?.localName === 'main'
                )
                  return [x, y] as const;
            return null;
          }, i),
        async press(i: number) {
          const p = await self.spot(i);
          if (!p) throw Error('There is nowhere to press ' + i);
          await page.mouse.click(...p);
          await self.run();
        },
        done: () => context.close(),
      };
      await self.ready();
      if (at === 'water' && !hash && !plain) await self.walk(1);
      return self;
    },
  };
}
