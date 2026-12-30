// What was made the last time, so that only what has changed since is made again. While a
// piece of work is made, everything it asks is written down with the answer: what a file is
// like, where a link leads, what git says is in a folder. If all the answers are the same
// now, and what came of it still lies in dist, so would the piece be, and it is left alone.
import { record, strings } from './model.ts';
import { statSync, readdirSync, renameSync, mkdirSync } from 'node:fs';
import { readFile, writeFile, rename, rm, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { cache, known, tidy, about, sign } from './media.ts';

export const hash = (...said: (string | number | boolean | Buffer)[]) =>
  createHash('sha1').update(said.join('\0')).digest('base64url');
// All the files in a folder, and all of that and what each is like.
export const filesIn = (dir: string) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((f) => !f.isDirectory())
    .map((f) => path.relative(dir, path.join(f.parentPath, f.name)))
    .sort();
export const signAll = (dir: string) =>
  JSON.stringify(filesIn(dir).map((f) => [f, sign(path.join(dir, f))]));

// Notes what is asked, and the answer. Only the first one counts: if a file is changed while
// it is being read, it will not be what it was said to be, and is read again the next time.
type Request = [string, string, string];
export interface Queries {
  file: (file: string) => string | null;
  link: (file: string) => string | null;
  folder: (dir: string) => string | null;
  name: (name: string) => string | null;
  program: (what: Request) => string | null;
}
type Question =
  | [Exclude<keyof Queries, 'program'>, string, string | null]
  | ['program', Request, string | null];
export interface Page {
  brief: string;
  whole: string;
  notes: string[];
  left?: boolean;
}
export interface Step {
  key: string;
  asked: Question[];
  outs: [string, string][];
  page?: Page;
}
export interface Output {
  id: string;
  make?: (to: string) => Promise<void>;
}
export interface Result {
  files: Map<string, Output>;
  page?: Page;
  keep?: () => Promise<void>;
}
type Stamp = [string, number, number];
type Print = [signature: string | null, id: string];
// Reject a malformed cache and let the ordinary clean build recover it.
function entries<T>(value: unknown, valid: (entry: unknown) => entry is T): Map<string, T> {
  if (!Array.isArray(value)) throw Error('Missing cache entries');
  const out = new Map<string, T>();
  for (const pair of value as unknown[]) {
    if (!Array.isArray(pair) || typeof pair[0] !== 'string' || !valid(pair[1]))
      throw Error('Invalid cache entry');
    out.set(pair[0], pair[1]);
  }
  return out;
}
function question(value: unknown): value is Question {
  if (
    !Array.isArray(value) ||
    value.length !== 3 ||
    !(typeof value[2] === 'string' || value[2] === null)
  )
    return false;
  if (value[0] === 'program') return strings(value[1]) && value[1].length === 3;
  return ['name', 'file', 'link', 'folder'].some((k) => k === value[0]) && typeof value[1] === 'string';
}
function savedStep(value: unknown): value is Step {
  if (
    !record(value) ||
    typeof value.key !== 'string' ||
    !Array.isArray(value.asked) ||
    !value.asked.every(question) ||
    !Array.isArray(value.outs) ||
    !value.outs.every((out) => strings(out) && out.length === 2)
  )
    return false;
  const page = value.page;
  return (
    page === undefined ||
    (record(page) &&
      typeof page.whole === 'string' &&
      typeof page.brief === 'string' &&
      strings(page.notes) &&
      (page.left === undefined || typeof page.left === 'boolean'))
  );
}
function answer(ask: Queries, [kind, what]: Question) {
  return kind === 'program' ? ask.program(what) : ask[kind](what);
}
export function asking(ask: Queries) {
  const asked = new Map<string, Question>();
  function put(question: Question) {
    const key = JSON.stringify(question.slice(0, 2));
    question[2] = answer(ask, question);
    if (!asked.has(key)) asked.set(key, question);
    return question[2];
  }
  const queries: Queries = {
    file: (f) => put(['file', f, null]),
    link: (f) => put(['link', f, null]),
    folder: (f) => put(['folder', f, null]),
    name: (n) => put(['name', n, null]),
    program: (p) => put(['program', p, null]),
  };
  return { asked: () => [...asked.values()], queries };
}

let tidied = false;
// A few at a time, because a film is held in memory twice over. If one goes wrong, those that
// are under way are finished first.
async function lanes<T>(list: T[], each: (value: T) => Promise<void>, n = 8) {
  const left = list.values();
  let wrong: unknown;
  await Promise.all(
    Array.from({ length: n }, async () => {
      for (const one of left) {
        if (wrong) return;
        await each(one).catch((error) => {
          wrong ??= error;
        });
      }
    }),
  );
  if (wrong) throw wrong;
}

export async function last(dist: string) {
  const file = path.join(cache.dir, `made-${hash(path.resolve(dist)).slice(0, 16)}.json`);
  // `steps` are the pieces, by name. `files` is what lies in dist: what is in each, and what
  // it was like when it was put there. If it cannot be read, nothing was made yet.
  const { steps, files, prints } = await readFile(file, 'utf8')
    .then((text) => {
      const saved: unknown = JSON.parse(text);
      if (!record(saved)) throw Error('Invalid build cache');
      return {
        steps: entries(saved.steps, savedStep),
        files: entries(
          saved.files,
          (v): v is Stamp =>
            Array.isArray(v) &&
            typeof v[0] === 'string' &&
            typeof v[1] === 'number' &&
            typeof v[2] === 'number',
        ),
        prints: entries(
          saved.known,
          (v): v is Print =>
            Array.isArray(v) && (typeof v[0] === 'string' || v[0] === null) && typeof v[1] === 'string',
        ),
      };
    })
    .catch(() => ({
      steps: new Map<string, Step>(),
      files: new Map<string, Stamp>(),
      prints: new Map<string, Print>(),
    }));
  const had = [...files.values()],
    sound = new Map<string, string | null>();
  for (const [name, print] of prints) if (!known.has(name)) known.set(name, print);
  // Whether that is still there, and no one has touched it.
  function there(to: string, id: string) {
    if (!sound.has(to)) {
      const [had, size, at] = files.get(to) || [],
        s = had === undefined ? undefined : about(path.join(dist, to));
      sound.set(to, had && s?.isFile() && s.size === size && s.mtimeMs === at ? had : null);
    }
    return sound.get(to) === id;
  }
  return {
    // What was made under this name, if it would only come out the same.
    same(name: string, key: string, ask: Queries) {
      const one = steps.get(name);
      return one?.key === key &&
        one.asked.every((question) => answer(ask, question) === question[2]) &&
        one.outs.every(([to, id]) => there(to, id))
        ? one
        : null;
    },
    // Makes dist what is `wanted`: for every file, what is in it and how to `make` it. What is
    // there already is not touched. All that is new is made beside it first, so if something
    // goes wrong dist is as it was. What is put in place last is the page that leads to it.
    // Someone else may be at it too, so what a file is like is noted before it goes there.
    async put(wanted: Map<string, Output>) {
      const making = path.join(path.dirname(dist), '.dist-' + process.pid),
        fresh = [...wanted].filter(([to, { id }]) => !there(to, id)),
        folders = new Set<string>();
      try {
        await lanes(fresh, async ([to, { make }]) => {
          const at = path.join(making, to);
          await mkdir(path.dirname(at), { recursive: true });
          if (!make) throw Error('Missing output for ' + to);
          await make(at);
        });
        const names = new Set<string>();
        for (const to of wanted.keys()) {
          names.add(to.normalize());
          for (let dir = path.dirname(to); dir !== '.'; dir = path.dirname(dir))
            folders.add(dir.normalize());
        }
        const gone: string[] = [],
          stray = (dir: string) => {
            for (const f of about(path.join(dist, dir))?.isDirectory()
              ? readdirSync(path.join(dist, dir), { withFileTypes: true })
              : []) {
              const at = path.posix.join(dir, f.name),
                is = at.normalize();
              if (!(f.isDirectory() ? folders : names).has(is)) gone.push(at);
              else if (f.isDirectory()) stray(at);
            }
          };
        mkdirSync(dist, { recursive: true });
        stray('');
        await lanes(gone, (at) => rm(path.join(dist, at), { recursive: true, force: true }));
        const made = new Set<string>();
        for (const [to, { id }] of fresh) {
          const at = path.join(dist, to),
            dir = path.dirname(at);
          if (!made.has(dir)) {
            mkdirSync(dir, { recursive: true });
            made.add(dir);
          }
          const from = path.join(making, to),
            { size, mtimeMs } = statSync(from);
          renameSync(from, at);
          files.set(to, [id, size, mtimeMs]);
        }
        for (const to of files.keys()) if (!wanted.has(to)) files.delete(to);
        return { wrote: fresh.map(([to]) => to), gone };
      } finally {
        await rm(making, { recursive: true, force: true });
      }
    },
    // Remembers all this for the next time.
    async keep(now: Map<string, Step>) {
      const read = new Set(
        [...now.values()].flatMap((s) =>
          s.asked.filter(([how]) => how === 'file').map(([, what]) => what),
        ),
      );
      const said = JSON.stringify({
        'what this is': 'What was made the last time, and from what. It can be deleted.',
        steps: [...now],
        files: [...files],
        known: [...known].filter(([name]) => read.has(name)),
      });
      await mkdir(cache.dir, { recursive: true });
      const making = `${file}.${process.pid}`;
      await writeFile(making, said);
      await rename(making, file);
      const bases = (files: Stamp[]) =>
          new Set(
            files.map(([id]) => id.match(/^([0-9a-f]{16})\./)?.[1]).filter((b) => b !== undefined),
          ),
        used = bases([...files.values()]),
        before = bases(had);
      if (!tidied || [...before].some((b) => !used.has(b))) {
        tidied = true;
        await tidy(used, before);
      }
    },
  };
}
