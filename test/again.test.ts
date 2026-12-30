// Only what has changed is made again, and what comes of it is the same, to the letter, as if
// everything had been. What happens is made up from a number. For many more than usual:
// HOSTILE=1-50 node --test test/again.test.ts
import { report } from '../build/model.ts';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtemp,
  rm,
  readdir,
  readFile,
  writeFile,
  rename,
  mkdir,
  cp,
  stat,
  utimes,
  symlink,
} from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { build, ROOT } from '../build/site.ts';
import { cache, run } from '../build/media.ts';
import { content } from './help/content.ts';
import { random } from './help/hostile.ts';

const [from, to = from] = (process.env.HOSTILE || '1-3').split('-').map(Number),
  seeds = Array.from({ length: to - from + 1 }, (_, i) => from + i);
let root: string, start: string;
before(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'again-'));
  start = path.join(root, 'start');
  await content(path.join(start, 'content'));
  await build({ content: path.join(start, 'content'), dist: path.join(root, 'first') });
  // Everything is ready to be used, wherever it is copied to.
  await rm(path.join(root, 'first'), { recursive: true });
});
after(() => rm(root, { recursive: true, force: true }));

const there = (file: string) =>
  stat(file).then(
    () => true,
    () => false,
  );
async function every(dir: string) {
  const all = (await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []))
    .filter((f) => !f.isDirectory())
    .map((f) => path.relative(dir, path.join(f.parentPath, f.name)))
    .sort();
  return new Map(
    await Promise.all(
      all.map(async (f) => {
        const { ino, mtimeMs } = await stat(path.join(dir, f));
        return [
          f,
          {
            is: createHash('sha1')
              .update(await readFile(path.join(dir, f)))
              .digest('hex'),
            like: ino + ' ' + mtimeMs,
          },
        ] as const;
      }),
    ),
  );
}
const is = (files: Awaited<ReturnType<typeof every>>) => [...files].map(([f, { is }]) => f + ' ' + is);
// A place to change things in, with what it takes to build it as it is, and all over again.
async function place(name: string) {
  const dir = path.join(root, name),
    at = (...p: string[]) => path.join(dir, ...p),
    stores = [path.join(root, name + '-cache'), path.join(root, name + '-other')];
  await cp(start, dir, { recursive: true });
  for (const store of stores) await cp(path.join(start, 'cache'), store, { recursive: true });
  const make = async (where: string, store: string, portable = true) => {
    const did = report();
    cache.dir = store;
    return build(
      { content: path.join(where, 'content'), dist: path.join(where, 'dist'), portable },
      did,
    ).then(
      (notes) => ({ notes, did, error: undefined }),
      (error: Error & { expected?: boolean }) => {
        assert(error.expected, error.stack);
        return { error: error.message, did, notes: [] };
      },
    );
  };
  return {
    dir,
    at,
    store: stores[0],
    make: (portable?: boolean) => make(dir, stores[0], portable),
    // The same writing, in a place where nothing was ever made.
    async anew(this: void, portable?: boolean) {
      const other = path.join(root, name + '-anew', path.basename(dir));
      await rm(path.dirname(other), { recursive: true, force: true });
      await cp(dir, other, { recursive: true, filter: (f) => f !== at('dist') });
      for (const f of await readdir(stores[1]))
        if (f.startsWith('made-')) await rm(path.join(stores[1], f));
      return { dir: other, make: () => make(other, stores[1], portable) };
    },
  };
}
const words = async (file: string, change: (text: string) => string) =>
  writeFile(file, change(await readFile(file, 'utf8')));

void test('a word changes one piece, and only the pages it is on', async () => {
  const { at, make } = await place('word');
  await make();
  const was = await every(at('dist')),
    none = await make();
  assert.deepEqual([none.did.made, none.did.wrote, none.did.gone], [[], [], []]);
  await words(at('content/photo-essays/third/index.md'), (t) => t + '\nOne more.\n');
  const { did } = await make(),
    now = await every(at('dist')),
    pages = ['all/index.html', 'third/index.html', 'third/index.html.js'];
  assert.deepEqual([did.made, did.wrote.sort(), did.gone], [['third'], pages, []]);
  // What is on the landing page did not change, and so that was not written either.
  for (const [f, { like }] of now) assert.equal(like !== was.get(f)!.like, pages.includes(f), f);
  // Saved again as it was, there is nothing to write.
  await words(at('content/photo-essays/third/index.md'), (t) => t);
  assert.deepEqual((await make()).did.wrote, []);
});
void test('a picture is made ready once, whatever it is called and wherever it goes', async () => {
  const { at, make, store } = await place('moved');
  await make();
  const ready = async () => (await readdir(store)).filter((f) => !f.startsWith('made-')).length,
    was = await ready();
  await rename(at('content/photo-essays/third'), at('content/photo-essays/last'));
  await rename(at('content/photo-essays/last/one.jpg'), at('content/photo-essays/last/only.jpg'));
  await words(at('content/photo-essays/last/index.md'), (t) => t.replace('one.jpg', 'only.jpg'));
  const { did, notes } = await make();
  assert.deepEqual(did.made, ['last']);
  assert(notes.some((n) => /There is no third any more/.test(n)));
  assert((await there(at('dist/works/last/only.jpg'))) && !(await there(at('dist/works/third'))));
  assert.equal(await ready(), was);
});
void test('what nothing uses is kept for a month', async () => {
  const { at, make, store } = await place('old'),
    file = at('content/photo-essays/third/one.jpg');
  await writeFile(path.join(store, 'mine.txt'), 'x');
  await make();
  const was = (await readdir(store)).filter((f) => !f.startsWith('made-')),
    age = async (days: number) => {
      const t = Date.now() / 1000 - days * 86400;
      for (const f of await readdir(store)) await utimes(path.join(store, f), t, t);
    };
  await age(90);
  await sharp({ create: { width: 900, height: 700, channels: 3, background: '#456' } })
    .jpeg()
    .toFile(file);
  await make();
  // It was in use until now, so the month begins.
  for (const f of was) assert(await there(path.join(store, f)), f);
  await age(90);
  await words(at('content/photo-essays/second/index.md'), (t) => t.replace(/!\[.*\n/, 'Words.\n'));
  await make();
  const left = await readdir(store);
  assert(left.includes('mine.txt'));
  assert(left.length < was.length + 4, 'what was not used for so long is gone');
  assert.deepEqual((await make()).did.wrote, []);
});
void test('one long line does not hold everything up', async () => {
  const { at, make } = await place('long');
  await writeFile(at('content/program/src/packed.txt'), '0123456789abcdef'.repeat(2e4));
  const start = performance.now();
  assert(!(await make()).error);
  assert(performance.now() - start < 9000);
});

// Everything that can happen between one build and the next.
function happenings({
  r,
  at,
  git,
}: {
  r: ReturnType<typeof random>;
  at: (...p: string[]) => string;
  git: (dir: string) => Promise<Buffer>;
}): Record<string, (store: string) => Promise<void>> {
  const pieces = async () =>
    (
      await Promise.all(
        ['photo-essays', 'code', 'audiovisual'].map(async (k) =>
          (await readdir(at('content', k)))
            .filter((f) => !f.startsWith('.'))
            .map((f) => `content/${k}/${f}`),
        ),
      )
    ).flat();
  const any = async () => r.of(await pieces()),
    md = async () => {
      const p = await any();
      return at(p.endsWith('.md') ? p : p + '/index.md');
    };
  const pictures = async () =>
    (await readdir(at('content'), { recursive: true }))
      .filter((f) => /\.jpg$/i.test(f))
      .map((f) => at('content', f));
  const paint = (file: string, w = 100 + r.int(900), h = 100 + r.int(900)) =>
    sharp({
      create: {
        width: w,
        height: h,
        channels: 3,
        background: { r: r.int(255), g: r.int(255), b: r.int(255) },
      },
    })
      .jpeg()
      .toFile(file);
  const source = async () =>
    r.of(
      (await readdir(at('content/program'), { recursive: true, withFileTypes: true }).catch(() => []))
        .filter((f) => f.isFile() && !f.parentPath.includes('.git'))
        .map((f) => path.join(f.parentPath, f.name)),
    );
  const lying = async () =>
    r.of(
      (await readdir(at('dist'), { recursive: true, withFileTypes: true }).catch(() => []))
        .filter((f) => f.isFile())
        .map((f) => path.join(f.parentPath, f.name)),
    );
  let n = 0;
  return {
    async 'a word'() {
      await words(await md(), (t) => t + `\nWord ${n++}.\n`);
    },
    async 'a word is taken back'() {
      await words(await md(), (t) => t.replace(/\nWord \d+\.\n$/, ''));
    },
    async 'a title'() {
      await words(await md(), (t) => t.replace(/^title: .*/m, `title: Title ${n++}`));
    },
    async 'a date'() {
      await words(await md(), (t) => t.replace(/^date: .*/m, `date: ${1990 + r.int(60)}-01-01`));
    },
    async 'a link'() {
      const to = path
        .basename(await any(), '.md')
        .replace(/^_/, '')
        .replace(/ /g, '-');
      await words(await md(), (t) => t + `\n[There](#${to})\n`);
    },
    async 'another name'() {
      await words(await md(), (t) =>
        /^aliases/m.test(t)
          ? t.replace(/^aliases: .*\n/m, '')
          : t.replace(/^title/m, `aliases: once-${n++}\ntitle`),
      );
    },
    async 'a folder is renamed'() {
      const p = await any();
      await rename(at(p), at(path.dirname(p), `named ${n++}${path.extname(p)}`));
    },
    async 'a draft'() {
      const p = await any(),
        f = path.basename(p);
      await rename(at(p), at(path.dirname(p), f.startsWith('_') ? f.slice(1) : '_' + f));
    },
    async 'a piece is taken away'() {
      const all = await pieces();
      if (all.length > 4) await rm(at(r.of(all)), { recursive: true });
    },
    async 'a new piece'() {
      const dir = at('content/photo-essays', `new ${n++}`);
      await mkdir(dir);
      await paint(path.join(dir, 'a.jpg'));
      await writeFile(
        path.join(dir, 'index.md'),
        `---\ntitle: New\ndate: ${2000 + r.int(40)}-01-01\n---\n![A](a.jpg)\n\nWords.\n`,
      );
    },
    async 'a picture is another'() {
      const f = r.of(await pictures());
      if (f) await paint(f);
    },
    async 'a picture is another of the same size and age'() {
      const f = r.of(await pictures());
      if (!f) return;
      const was = await stat(f),
        bytes = await readFile(f);
      // Only a remark in it is different.
      bytes[bytes.length - 3] ^= 1;
      await writeFile(f, bytes);
      await utimes(f, was.atime, was.mtime);
    },
    async 'two pictures change places'() {
      const [a, b] = [r.of(await pictures()), r.of(await pictures())];
      if (a && a !== b) {
        await rename(a, a + '.x');
        await rename(b, a);
        await rename(a + '.x', b);
      }
    },
    async 'a picture is lost'() {
      const f = r.of(await pictures());
      if (f) await rm(f);
    },
    async 'a file is only touched'() {
      const f = await md();
      await utimes(f, new Date(), new Date());
    },
    async 'something else lies beside it'() {
      const p = await any();
      if (!p.endsWith('.md')) await writeFile(at(p, '.DS_Store'), String(n++));
    },
    async 'a mistake'() {
      await words(await md(), (t) => t + '\n<div>\n');
    },
    async 'a mistake is put right'() {
      for (const p of await pieces())
        await words(at(p.endsWith('.md') ? p : p + '/index.md'), (t) => t.replaceAll('\n<div>\n', ''));
    },
    async 'a program changes'() {
      const f = await source();
      if (f) await words(f, (t) => `// ${n++}\n` + t);
    },
    async 'a program has another file'() {
      if (!(await there(at('content/program')))) return;
      await mkdir(at('content/program/more'), { recursive: true });
      await writeFile(at('content/program/more', r.of(['a.js', 'b.js', 'c.txt'])), `${n++}\n`);
    },
    async 'a file is a folder now'() {
      const f = at('content/program/more/a.js.txt');
      if (await there(at('content/program'))) {
        if ((await stat(f).catch(() => null))?.isDirectory()) {
          await rm(f, { recursive: true });
          await writeFile(f, 'x\n');
        } else {
          await rm(f, { force: true });
          await mkdir(f, { recursive: true });
          await writeFile(path.join(f, 'b.js'), 'y\n');
        }
      }
    },
    async 'a program loses a file'() {
      const f = await source();
      if (f) await rm(f);
    },
    async 'git leaves something out'() {
      if (await there(at('content/program')))
        await writeFile(at('content/program/.gitignore'), r.of(['', 'more/\n', '*.txt\n', 'src/\n']));
    },
    async 'git comes, or goes'() {
      if (await there(at('content/program'))) {
        if (await there(at('content/program/.git')))
          await rm(at('content/program/.git'), { recursive: true });
        else await git(at('content/program'));
      }
    },
    async 'a program is lost, or found'() {
      if (await there(at('content/program'))) await rename(at('content/program'), at('lost'));
      else if (await there(at('lost'))) await rename(at('lost'), at('content/program'));
    },
    async 'what was kept is lost'() {
      for (const f of await readdir(at('content/code')))
        if (f.endsWith('.kept.json')) await rm(at('content/code', f));
    },
    async 'dist loses a file'() {
      const f = await lying();
      if (f) await rm(f);
    },
    async 'dist has something else in it'() {
      const f = await lying();
      if (f) await writeFile(f, 'Not this.');
    },
    async 'dist has a folder for a file'() {
      const f = await lying();
      if (f) {
        await rm(f);
        await mkdir(f);
        await writeFile(path.join(f, 'x'), 'x');
      }
    },
    async 'dist has more in it'() {
      await rm(at('dist/works/mine'), { recursive: true, force: true });
      await mkdir(at('dist/works/mine/deep'), { recursive: true });
      await writeFile(at('dist/works/mine/deep/x.txt'), 'x');
      if (!(await there(at('dist/extra.txt')))) await writeFile(at('dist/extra.txt'), 'x');
    },
    async 'dist is gone'() {
      await rm(at('dist'), { recursive: true, force: true });
    },
    async 'what was made is forgotten'(store: string) {
      for (const f of await readdir(store))
        if (f.startsWith('made-'))
          await writeFile(
            path.join(store, f),
            r.of(['', '{', '{}', '[]', 'null', '{"steps":[["third",null]]}']),
          );
    },
  };
}
void test('whatever happens, it is as if everything had been made again', async (t) => {
  for (const seed of seeds)
    await t.test('from ' + seed, async () => {
      const r = random(seed + 7e5),
        { at, make, anew, store } = await place('seed-' + seed),
        git = (dir: string) => run('git', '-C', dir, 'init', '-q'),
        all = happenings({ r, at, git }),
        done: string[] = [];
      let portable = true,
        made = 0,
        pieces = 0,
        right: Map<string, string> | null = null,
        since = 0;
      // Whoever is writing does what it says.
      const heed = async (error: string) => {
        await all['a mistake is put right'](store);
        for (const [, p, f] of error.matchAll(/^(content\/.*\.md):\d+\n    There is no (.*?\.jpg)\./gm))
          await sharp({ create: { width: 300, height: 200, channels: 3, background: '#987' } })
            .jpeg()
            .toFile(path.join(path.dirname(at(p)), f));
        if (/in the same place/.test(error)) await rm(at('content/program/more'), { recursive: true });
      };
      await make();
      for (let step = 0; step < 24; step++) {
        for (let k = 1 + r.int(3); k > 0; k--) {
          const what = r.of(Object.keys(all));
          done.push(what);
          await all[what](store);
        }
        if (r.odds(0.1)) {
          portable = !portable;
          done.push(portable ? 'to be carried' : 'to be hosted');
        }
        const label = `seed ${seed}, after ${done.slice(-6).join(', ')}`,
          other = await anew(portable),
          was = await every(at('dist')),
          now = await make(portable),
          clean = await other.make();
        assert.equal(now.error, clean.error, label);
        const lies = await every(at('dist'));
        // If it cannot be built, nothing in dist is touched. Otherwise what is right is not.
        if (now.error) {
          assert.deepEqual([...lies], [...was], label);
          if (r.odds(0.6)) await heed(now.error);
          continue;
        }
        assert.deepEqual(is(lies), is(await every(path.join(other.dir, 'dist'))), label);
        // Without a memory it cannot be known, and a picture can be another and look the same.
        const alike = done.some((d) => /same size and age/.test(d));
        if (!done.slice(since).some((d) => /forgotten/.test(d)))
          for (const [f, { is, like }] of lies)
            if (!(alike && f.includes('.jpg')) && right?.get(f) === is && was.get(f)?.is === is)
              assert.equal(like, was.get(f)!.like, `${label}: ${f} was written for nothing`);
        right = new Map([...lies].map(([f, { is }]) => [f, is]));
        since = done.length;
        assert.deepEqual(
          [...now.notes].filter((n) => !/any more/.test(n)),
          clean.notes,
          label,
        );
        for (const f of await readdir(at('content'), { recursive: true }))
          if (f.endsWith('.kept.json'))
            assert.equal(
              await readFile(at('content', f), 'utf8'),
              await readFile(path.join(other.dir, 'content', f), 'utf8'),
              label,
            );
        made += now.did.made.length;
        pieces += now.did.pieces;
        const again = await make(portable);
        assert.deepEqual([again.did.wrote, again.did.gone], [[], []], label);
        assert.deepEqual((await make(portable)).did.made, [], label);
      }
      assert(pieces && made < pieces * 0.6, `${made} of ${pieces} were made`);
    });
});
void test('a build that is stopped halfway is made good by the next', async () => {
  const { at, make, anew, store } = await place('stopped'),
    r = random(from);
  await make();
  for (let i = 0; i < 8; i++) {
    // Much of it changes, so that there is something to be in the middle of.
    for (const k of ['photo-essays/second', 'photo-essays/third', 'photo-essays/low water'])
      await words(at('content', k, 'index.md'), (t) => t + `\nTime ${i}.\n`);
    await rename(
      at(i % 2 ? 'content/photo-essays/fourth' : 'content/photo-essays/third'),
      at(i % 2 ? 'content/photo-essays/third' : 'content/photo-essays/fourth'),
    ).catch(() => {});
    await rm(at('content/photo-essays', i % 2 ? 'third' : 'fourth'), { recursive: true, force: true });
    await cp(path.join(start, 'content/photo-essays/third'), at('content/photo-essays/third'), {
      recursive: true,
    });
    const child = spawn(
      process.execPath,
      [
        path.join(import.meta.dirname, 'help/interrupt.ts'),
        store,
        at('content'),
        at('dist'),
        String(i % 4 < 2),
      ],
      { stdio: ['ignore', 'pipe', 'ignore'] },
    );
    const ended = once(child, 'exit');
    await once(child.stdout, 'data');
    await new Promise((f) => setTimeout(f, r.int(45)));
    child.kill('SIGKILL');
    await ended;
    const other = await anew();
    const now = await make(),
      clean = await other.make();
    assert(!now.error && !clean.error, now.error);
    assert.deepEqual(is(await every(at('dist'))), is(await every(path.join(other.dir, 'dist'))));
  }
});
// All of this again, somewhere else, so that the website itself can be changed as well.
async function whole(name: string) {
  const dir = path.join(root, name);
  await cp(path.join(start, 'content'), path.join(dir, 'content'), { recursive: true });
  await cp(path.join(start, 'cache'), path.join(dir, '.cache'), { recursive: true });
  for (const f of ['build', 'site'])
    await cp(path.join(ROOT, f), path.join(dir, f), { recursive: true });
  await writeFile(path.join(dir, 'package.json'), '{"type":"module"}');
  await symlink(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'));
  return {
    dir,
    at: (...p: string[]) => path.join(dir, ...p),
    make: async () => (await run(process.execPath, path.join(dir, 'build/index.ts'))).toString(),
  };
}
void test('a change to the website itself changes what depends on it', async () => {
  const { at, make } = await whole('itself');
  assert.match(await make(), /Built dist/);
  assert.match(await make(), /Nothing to build/);
  const changes: [string, () => Promise<unknown>, string[] | null][] = [
    ['the style', () => words(at('site/style.css'), (t) => t + '\n.other{color:red}\n'), ['style.css']],
    ['the script', () => words(at('site/js/main.ts'), (t) => t + '\nwindow.other=1;\n'), ['site.js']],
    ['a remark in it', () => words(at('site/js/main.ts'), (t) => t + '// Nothing.\n'), []],
    ['a font', () => writeFile(at('site/fonts/other.woff2'), 'x'), ['fonts/other.woff2']],
    ['no such font', () => rm(at('site/fonts/other.woff2')), []],
    [
      'the page round a piece',
      () => words(at('site/page.html'), (t) => t.replace('</title>', ' here</title>')),
      null,
    ],
    [
      'the landing page',
      () => words(at('site/index.html'), (t) => t.replace('</body>', '<!-- x --></body>')),
      ['index.html'],
    ],
    // How things are made is another way, and yet nothing comes out differently.
    ['a remark in the build', () => words(at('build/words.ts'), (t) => t + '// Nothing.\n'), []],
  ];
  for (const [what, change, files] of changes) {
    const was = await every(at('dist'));
    await change();
    await make();
    const now = await every(at('dist')),
      wrote = [...now].filter(([f, { like }]) => was.get(f)?.like !== like).map(([f]) => f);
    if (files) assert.deepEqual(wrote, files, what);
    else
      assert(wrote.length > 8 && wrote.every((f) => /index\.html(\.js)?$/.test(f)), what + ': ' + wrote);
    assert.match(await make(), /Nothing to build/, what);
  }
  const made = is(await every(at('dist')));
  await rm(at('dist'), { recursive: true });
  await rm(at('.cache'), { recursive: true });
  await make();
  assert.deepEqual(is(await every(at('dist'))), made);
});
void test('a page that is open hears of every save, and of nothing else', async () => {
  const { at } = await whole('open');
  await mkdir(at('elsewhere'));
  await writeFile(at('elsewhere/far.js'), '// Far.\nconst far=1;\n');
  await writeFile(at('elsewhere/not.txt'), 'x\n');
  await writeFile(
    at('content/code/far.md'),
    '---\ntitle: Far\nsource: ../../elsewhere\nfiles: *.js\n---\n```js far.js "const far"\n```\n',
  );
  const child = spawn(process.execPath, [at('build/index.ts'), '--watch'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let said = '';
  child.stdout.on('data', (d) => {
    said += d;
  });
  child.stderr.on('data', (d) => {
    said += d;
  });
  const until = async (what: () => boolean, most = 9000) => {
    for (
      const end = performance.now() + most;
      performance.now() < end;
      await new Promise((f) => setTimeout(f, 5))
    )
      if (what()) return true;
    return false;
  };
  try {
    assert(await until(() => /Open http/.test(said)), said);
    const url = said.match(/Open (http:\S+\d)/)![1],
      leave = new AbortController(),
      page = await fetch(url + '/changes', { signal: leave.signal });
    let heard = 0;
    (async () => {
      for await (const part of page.body!)
        heard += Buffer.from(part).toString().split('data: changed').length - 1;
    })().catch(() => {});
    const shows = async (where: string, what: string) =>
      (await (await fetch(url + where)).text()).includes(what);
    for (const [change, where, what] of [
      [
        () => words(at('content/photo-essays/third/index.md'), (t) => t + '\nA new word.\n'),
        '/third/',
        'A new word.',
      ],
      [() => words(at('elsewhere/far.js'), (t) => t.replace('far=1', 'far=2')), '/far/', 'far=2'],
      [() => words(at('site/style.css'), (t) => t + '\n.newer{color:red}\n'), '/style.css', '.newer'],
      [
        () => rename(at('content/photo-essays/_later'), at('content/photo-essays/later')),
        '/later/',
        'Later on.',
      ],
    ] as const) {
      if (what === 'Later on.') {
        await mkdir(at('content/photo-essays/_later'));
        await writeFile(at('content/photo-essays/_later/index.md'), 'Later on.\n');
      }
      const was = heard;
      await change();
      assert(await until(() => heard > was), `${where} was not heard of: ${said}`);
      assert(await shows(where, what), where);
    }
    // Many at once: whatever comes in between, what is open ends up with the last.
    let seen = '';
    const follow = (async () => {
        for (let last = -1; ; await new Promise((f) => setTimeout(f, 2))) {
          if (leave.signal.aborted) return;
          if (heard !== last) {
            last = heard;
            seen = await (await fetch(url + '/third/')).text();
          }
        }
      })(),
      r = random(from);
    for (let i = 0; i < 25; i++) {
      await words(at('content/photo-essays/third/index.md'), (t) => t + `\nQuick ${i}.\n`);
      await new Promise((f) => setTimeout(f, r.int(130)));
    }
    assert(await until(() => seen.includes('Quick 24.')), 'the last of many saves was not heard of');
    // A mistake is said, and the page stays. So does it if what was saved is no different.
    await new Promise((f) => setTimeout(f, 300));
    const was = heard;
    await words(at('content/photo-essays/third/index.md'), (t) => t + '\n<div>\n');
    assert(await until(() => /<div> cannot be used/.test(said)));
    await words(at('content/photo-essays/third/index.md'), (t) => t.replace('\n<div>\n', ''));
    await writeFile(at('elsewhere/not.txt'), 'y\n');
    assert(await until(() => /Nothing to build[^]*$/.test(said.slice(said.lastIndexOf('<div>')))), said);
    assert.equal(heard, was);
    leave.abort();
    await follow;
  } finally {
    child.kill();
  }
});
void test("two at once do not get in each other's way for long", async () => {
  const { at, make } = await whole('both');
  await make();
  const said = ['', ''],
    both = [0, 1].map((i) => {
      const c = spawn(process.execPath, [at('build/index.ts'), '--watch', ...(i ? ['--web'] : [])], {
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      for (const s of [c.stdout, c.stderr])
        s.on('data', (d) => {
          said[i] += d;
        });
      return c;
    });
  try {
    for (
      const end = performance.now() + 9000;
      !said.every((s) => /Open http/.test(s));
      await new Promise((f) => setTimeout(f, 5))
    )
      assert(performance.now() < end, said.join('\n'));
    for (let i = 0; i < 12; i++) {
      await words(
        at('content/photo-essays', i % 2 ? 'third' : 'second', 'index.md'),
        (t) => t + `\nBoth ${i}.\n`,
      );
      await new Promise((f) => setTimeout(f, (i % 3) * 70));
    }
    await new Promise((f) => setTimeout(f, 900));
  } finally {
    for (const c of both) c.kill();
  }
  // Whoever comes next puts right what is left of it.
  await make();
  const made = is(await every(at('dist')));
  await rm(at('dist'), { recursive: true });
  await make();
  assert.deepEqual(is(await every(at('dist'))), made);
  assert.match(await make(), /Nothing to build/);
});
