// `pnpm run build` makes the website once, in dist. `pnpm run dev` serves it, and makes what
// has changed again on every save.
import { report, message, type BuildReport } from './model.ts';
import { watch } from 'node:fs';
import path from 'node:path';
import { serverFor } from './server.ts';
import { build, CONTENT, SITE, DIST } from './site.ts';
import { wants } from './source.ts';
import type { ServerResponse } from 'node:http';
import type { FSWatcher } from 'node:fs';

const some = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
let said = new Set<string>();
// What is said is only said again if it was not said the last time. Gives what was done.
async function attempt() {
  const start = performance.now(),
    did = report();
  try {
    const notes = await build({ portable: !process.argv.includes('--web') }, did),
      took = ((performance.now() - start) / 1000).toFixed(2),
      { made, pieces, wrote, gone } = did;
    for (const note of notes) if (!said.has(note)) console.log('note  ' + note);
    said = new Set(notes);
    console.log(
      wrote.length || gone.length
        ? `Built dist in ${took} s: ${made.length} of ${some(pieces, 'piece')}, ${some(wrote.length, 'file')}${gone.length ? `, and ${gone.length} taken away` : ''}`
        : `Nothing to build, after ${took} s: dist is what it should be`,
    );
    return did;
  } catch (error) {
    console.error(
      'Not built. dist is as it was.\n\n' +
        (error instanceof Error && !('expected' in error)
          ? (error.stack ?? error.message)
          : message(error)
        )
          .split('\n')
          .map((l) => '  ' + l)
          .join('\n') +
        '\n',
    );
    return undefined;
  }
}

async function serve(port: number) {
  // One build at a time, and whatever was saved last is what is seen.
  const open = new Set<ServerResponse>(),
    programs = new Map<string, { watcher: FSWatcher; wanted: ReturnType<typeof wants>[] }>();
  let soon: NodeJS.Timeout | undefined,
    busy = false,
    again = false;
  const changed = () => {
    clearTimeout(soon);
    soon = setTimeout(rebuild, 40);
  };
  async function rebuild() {
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    let news = false;
    do {
      again = false;
      const did = await attempt();
      if (did) {
        follow(did.programs);
        news ||= did.wrote.length + did.gone.length > 0;
      }
    } while (again);
    busy = false;
    if (news) for (const page of open) page.write('data: changed\n\n');
  }
  // The programs that are written about can be anywhere.
  function follow(now: BuildReport['programs']) {
    const files = new Map<string, ReturnType<typeof wants>[]>();
    for (const { root, files: of } of now) files.set(root, [...(files.get(root) || []), wants(of)]);
    for (const [root, { watcher }] of programs)
      if (!files.has(root)) {
        watcher.close();
        programs.delete(root);
      }
    for (const [root, wanted] of files) {
      if (!path.relative(CONTENT, root).startsWith('..')) continue;
      if (programs.has(root)) programs.get(root)!.wanted = wanted;
      else
        try {
          const one: { wanted: typeof wanted; watcher: FSWatcher } = {
            wanted,
            watcher: watch(root, { recursive: true }, (_, name) => {
              if (
                !name ||
                /(^|\/)\.gitignore$/.test(name) ||
                one.wanted.some((w) => w(name.split(path.sep).join('/')))
              )
                changed();
            }),
          };
          one.watcher.on('error', () => {
            one.watcher.close();
            programs.delete(root);
          });
          programs.set(root, one);
        } catch {}
    }
  }
  for (const dir of [CONTENT, SITE])
    watch(dir, { recursive: true }, (_, name) => {
      if (!name?.endsWith('.kept.json')) changed();
    });
  await rebuild();

  const server = serverFor(DIST, open);
  server.on('listening', () =>
    console.log(`Open http://localhost:${port}. Save something to see it change.`),
  );
  server.on('error', (error) => {
    if (!('code' in error) || error.code !== 'EADDRINUSE') throw error;
    server.listen(++port, '127.0.0.1');
  });
  server.listen(port, '127.0.0.1');
}
if (process.argv.includes('--watch')) await serve(4000);
else process.exitCode = (await attempt()) ? 0 : 1;
