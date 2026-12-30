// The files of a program, chosen so that nothing private is published by accident: only
// what git keeps, where there is git, and never what looks like a secret, a lock file or
// something no one would read. And quotations from them.
import {
  record as isRecord,
  strings,
  reason,
  type Work,
  type Source,
  type Memory,
  type Complain,
} from './model.ts';
import { readFile, readdir, lstat, realpath } from 'node:fs/promises';
import { existsSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { run, about } from './media.ts';
import type { Queries } from './last.ts';

const SKIP =
  /(^|\/)(\.|node_modules\/|dist\/|vendor\/|__pycache__\/)|(lock|\.lock|-lock\.(json|yaml)|\.min\.\w+|\.map|\.snap)$/i;
const SECRET =
  /(^|\/)[^/]*(secret|credential|passw|private[-_]?key|id_rsa|\.(pem|key|p12|pfx|keystore))[^/]*$/i;
const LEAK =
  /-----BEGIN [A-Z ]*PRIVATE KEY|\b(AKIA[0-9A-Z]{16}|gh[pousr]_\w{30,}|sk-[\w-]{30,}|xox[baprs]-[\w-]{10,}|AIza[\w-]{35})/;
// Something called a password, given a value: in quotes, or on a line of its own in a file
// of settings.
const NAMED =
  '["\'`]?[\\w-]*(?:passw(?:or)?d|passphrase|secret|api[_-]?key|access[_-]?key|private[_-]?key|token)[\\w-]*["\'`]?\\s*(?::=|=>|(?::\\s*\\w+\\s*)?=|:)\\s*';
// The first can begin anywhere, so what is before the name is left out of it. Looking for that
// too, from every letter of a long line, took seconds.
const QUOTED = RegExp(NAMED.replace(/^.*?(?=\(\?:passw)/, '') + '(["\'`])(?!\\1)[^\\n]{5,}?\\1', 'i'),
  SETTING = RegExp('^\\s*(?:export\\s+)?' + NAMED + '[^\\s"\'`#$<{]\\S{5,}', 'im'),
  SETTINGS = /\.(ya?ml|toml|ini|cfg|conf|properties|env|sh|bash|tfvars)$|(^|\/)[^.]*$/i;
const risky = (name: string, text: string) =>
  QUOTED.test(text) || (SETTINGS.test(name) && SETTING.test(text));
const glob = (g: string) =>
  RegExp(
    '^' +
      g
        .trim()
        .replace(/^\.\//, '')
        .replace(/\/$/, '/**')
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*\*\/?|\*|\?/g, (m) => (m === '*' ? '[^/]*' : m === '?' ? '[^/]' : '.*')) +
      '$',
  );
// Folders after the files beside them, as they are usually listed.
const deep = (n: string) =>
  n
    .split('/')
    .map((part, i, all) => (i < all.length - 1 ? '1' : '0') + part.toLowerCase())
    .join('/');

// Which of a program's files are asked for. `files` is what it says at the top of the piece.
export function wants(files: string) {
  const globs = files
    .split(',')
    .map((g) => g.trim())
    .filter(Boolean)
    .map(glob);
  return (name: string) =>
    !!name && !SKIP.test(name) && !SECRET.test(name) && globs.some((g) => g.test(name));
}
export const rootOf = (work: Work) =>
  path.resolve(path.dirname(work.file), work.source!.replace(/^~(?=\/|$)/, process.env.HOME || '~'));
// The repository that a folder is in, if it is in one.
const repository = (dir: string | null) => {
  if (!dir) return null;
  for (let at = dir; ; at = path.dirname(at)) {
    if (existsSync(path.join(at, '.git'))) return at;
    if (path.dirname(at) === at) return null;
  }
};
const real = (dir: string) => {
  try {
    return realpathSync.native(dir);
  } catch {
    return null;
  }
};
// Every file there is in these folders: what git keeps, or simply all of them where there is
// no git. Each repository is asked once, however many programs are in it. Gives a function
// that says which files of a folder are wanted by a program, and whether the folder comes
// along with the writing `beside` it anyway. It is null if there is no such folder.
export async function listed(roots: string[]) {
  const names = new Map<string, string[]>(),
    wrong = new Map<string, string>(),
    within = new Map<string, [string, string][]>();
  await Promise.all(
    [...new Set(roots)]
      .filter((r) => about(r)?.isDirectory())
      .map(async (root) => {
        const at = real(root),
          repo = repository(at);
        if (repo && at)
          within.set(repo, [
            ...(within.get(repo) || []),
            [root, path.relative(repo, at).split(path.sep).join('/')],
          ]);
        else
          names.set(
            root,
            (await readdir(root, { recursive: true, withFileTypes: true }))
              .filter((f) => f.isFile())
              .map((f) =>
                path.relative(root, path.join(f.parentPath, f.name)).split(path.sep).join('/'),
              ),
          );
      }),
  );
  await Promise.all(
    [...within].map(async ([repo, inside]) => {
      try {
        const all = (
          await run(
            'git',
            '-C',
            repo,
            '--literal-pathspecs',
            'ls-files',
            '-z',
            '--cached',
            '--others',
            '--exclude-standard',
            '--',
            ...inside.map(([, at]) => at || '.'),
          )
        )
          .toString()
          .split('\0')
          .filter(Boolean);
        // Each file goes to every one of the folders that it is somewhere in.
        const folders = new Map<string, string[]>();
        for (const [root, at] of inside) {
          names.set(root, []);
          folders.set(at.normalize(), [...(folders.get(at.normalize()) || []), root]);
        }
        for (const parts of all.map((n) => n.split('/')))
          for (const i of parts.keys())
            for (const root of folders.get(parts.slice(0, i).join('/').normalize()) || [])
              names.get(root)!.push(parts.slice(i).join('/'));
      } catch (error) {
        for (const [root] of inside) wrong.set(root, reason(error));
      }
    }),
  );
  return ([root, files, beside]: [string, string, string]) => {
    if (!names.has(root) && !wrong.has(root)) return null;
    const repo = repository(real(root)),
      apart = !repo || repo !== repository(real(beside));
    return JSON.stringify(
      wrong.has(root)
        ? { wrong: wrong.get(root) }
        : { names: [...new Set(names.get(root)!.filter(wants(files)))].sort(), apart },
    );
  };
}
const shown = (work: Work, name: string, text: string) => ({
  name,
  text,
  lines: text.split('\n').length,
  href: `works/${work.slug}/source/${name.split('/').map(encodeURIComponent).join('/')}.txt`,
});
// `record` is what was kept of it (kept.ts), for when it is not there. `ask` is where to ask
// for what is there (last.ts).
export async function filesOf(
  work: Work,
  record: Memory | null,
  note: (what: string) => void,
  ask: Queries,
) {
  if (!work.source) return [];
  function gone(why: string, where: string) {
    if (!record) {
      work.complain(why, where);
      return [];
    }
    note(
      `${why} ${record.files ? 'Its files are shown as they were when it was last built.' : 'What was quoted from it is shown as it was, without its files.'}`,
    );
    work.apart = true;
    return (record.files || []).map((f) => shown(work, f.name, f.text));
  }
  const root = rootOf(work),
    there: unknown = JSON.parse(
      ask.program([root, work.files || '', path.dirname(work.file)]) ?? 'null',
    );
  if (!there) return gone(`There is no folder at ${work.source}.`, work.source);
  if (!work.files) {
    work.complain(
      'Say which files go with it, because anyone will be able to read them. Like this: files: src/**, README.md',
      'source',
    );
    return [];
  }
  if (!isRecord(there)) throw Error('Invalid source listing');
  if (typeof there.wrong === 'string') {
    work.complain(
      `git could not say which files of ${work.source} are private: ${there.wrong}`,
      work.source,
    );
    return [];
  }
  if (!strings(there.names) || typeof there.apart !== 'boolean') throw Error('Invalid source listing');
  work.apart = there.apart;
  const picked = work.files
      .split(',')
      .map((g) => g.trim())
      .filter(Boolean),
    inside = await realpath(root);
  const found = (
    await Promise.all(
      there.names.map(async (name) => {
        // Links are not followed, so nothing outside the folder can come along.
        const from = path.join(root, name);
        ask.link(from);
        const about = await lstat(from).catch(() => null);
        if (!about?.isFile() || !(await realpath(from)).startsWith(inside + path.sep)) return;
        if (about.size > 400e3) {
          if (picked.includes(name))
            work.complain(
              `${name} is too long to show, at ${Math.round(about.size / 1e3)} KB. Leave it out, or quote from it.`,
              'files',
            );
          return;
        }
        const body = await readFile(from);
        if (body.includes(0)) return;
        const text = body.toString('utf8').replace(/\r\n/g, '\n').replace(/\n$/, ''),
          leaks = LEAK.test(text);
        // A file chosen by its whole name has been looked at. The unmistakable kinds never pass.
        if (leaks || (risky(name, text) && !picked.includes(name))) {
          work.leaked = true;
          work.complain(
            `${name} seems to have a password or a key in it, so it will not be published. Take it out${leaks ? ', or leave the file out' : `, or if it is harmless name the file in full: files: ${name}`}.`,
          );
          return;
        }
        return shown(work, name, text);
      }),
    )
  ).filter((file) => file !== undefined);
  if (found.length > 600)
    work.complain(
      `There are ${found.length} files in ${work.source}. Choose some, like this: files: src/**, README.md`,
      work.source,
    );
  // Each is published with an ending of its own, and a folder can have that name already.
  const folders = new Set(
    found.flatMap((f) => f.name.split('/').map((_, i, all) => all.slice(0, i).join('/'))),
  );
  for (const { name } of found)
    if (folders.has(name + '.txt') || folders.has(name + '.txt.js'))
      work.complain(
        `${name} and what is in the folder ${name}.txt would be in the same place. Leave one of them out.`,
        'files',
      );
  if (!found.length && !work.leaked)
    return gone(`There is nothing to show in ${work.source} that matches ${work.files}.`, work.source);
  return found.sort((a, b) => (deep(a.name) < deep(b.name) ? -1 : 1));
}

// A quotation, so that a page and its program can never disagree. The place is some of its
// own words, and the quotation runs from the remark above them to the end of what they
// begin. Or it can be a line, or a few: name:12-30. Gives the text, and where it starts.
export function quote(
  file: Source,
  { words, from, to }: { words?: string; from?: number | string; to?: number | string },
  complain: Complain,
) {
  const lines = file.text.split('\n'),
    depth = (l: string) => (l.trim() ? l.search(/\S/) : Infinity);
  let a = (Number(from) || 1) - 1,
    b = Number(to) || (from ? a + 1 : lines.length);
  if (words) {
    a = lines.findIndex((l) => l.includes(words));
    b = a + 1;
    if (a < 0) {
      complain(`“${words}” is nowhere in ${file.name}.`, words);
      return null;
    }
    const at = depth(lines[a]);
    while (b < lines.length && depth(lines[b]) > at) b++;
    if (b > a + 1 && /^\s*([\])}]|end\b)/.test(lines[b] || '')) b++;
    while (a > 0 && depth(lines[a - 1]) === at && /^\s*(\/\/|#|\*|\/\*)/.test(lines[a - 1])) a--;
  }
  const quoted = lines.slice(a, b),
    edge = Math.min(...quoted.map(depth)),
    text = quoted.map((l) => l.slice(edge)).join('\n');
  if (!text.trim()) {
    complain(
      from ? `${file.name} has no line ${from}. It has ${file.lines}.` : `${file.name} is empty.`,
      from ? `:${from}` : file.name,
    );
    return null;
  }
  return { text, line: a + 1 };
}
// Lines that are quoted by their numbers may have moved since. Where they are now, if there
// is just one such place.
export function moved(file: Source, text: string) {
  const lines = file.text.split('\n'),
    n = text.split('\n').length,
    first = text.split('\n')[0].trim();
  const found = lines.flatMap((l, i) =>
    l.trim() === first &&
    i + n <= lines.length &&
    quote(file, { from: i + 1, to: i + n }, () => {})?.text === text
      ? [i + 1]
      : [],
  );
  return found.length === 1 ? { text, line: found[0] } : null;
}
