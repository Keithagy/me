// What a piece showed of its program when that was last there. A program can be moved,
// rewritten or lost years after it was written about, and the piece is not to change or
// break because of it. It lies beside the writing, and belongs with it.
import { record, strings, type Work, type Source, type Memory, type Quote } from './model.ts';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Queries } from './last.ts';

const place = (work: Work, slug: string) =>
  path.join(path.dirname(work.file), work.own ? '.kept.json' : `.${slug}.kept.json`);
const lines = (text: string) => text.split('\n'),
  text = (lines: string[]) => lines.join('\n');

// Gives the quotations, by how they are written, and the files, or null if there is nothing.
export async function recall(work: Work, ask: Queries): Promise<Memory | null> {
  // Under another name if the piece had one.
  for (const slug of [work.slug, ...work.aliases]) {
    const file = place(work, slug);
    ask.file(file);
    const said = await readFile(file, 'utf8').catch(() => null);
    if (said === null) continue;
    try {
      const data: unknown = JSON.parse(said);
      if (!record(data) || !record(data.quotes)) throw Error('Missing quotations');
      const quotes = new Map<string, Quote>();
      for (const [key, q] of Object.entries(data.quotes)) {
        if (!record(q) || typeof q.name !== 'string' || typeof q.line !== 'number' || !strings(q.text))
          throw Error('Invalid quotation');
        quotes.set(key, { name: q.name, line: q.line, text: text(q.text) });
      }
      if (data.files === undefined) return { quotes };
      if (!record(data.files)) throw Error('Invalid files');
      const files = Object.entries(data.files).map(([name, lines]) => {
        if (!strings(lines)) throw Error('Invalid source lines');
        return { name, text: text(lines) };
      });
      return { quotes, files };
    } catch {
      work.complain(
        `${path.basename(file)}, beside it, cannot be read. Bring back an earlier version of it. If the program is still there it can also be deleted.`,
      );
      return null;
    }
  }
  return null;
}
// Files that lie in the same repository as the writing come along with it anyway.
export async function remember(work: Work, files: Source[], quotes: Map<string, Quote>) {
  const keep = {
    'what this is': `What ${path.basename(work.file)} shows of its program. It is used if the program moves, changes or is lost. Keep it with the writing.`,
    quotes: Object.fromEntries(
      [...quotes].map(([k, q]) => [k, { name: q.name, line: q.line, text: lines(q.text) }]),
    ),
    ...(work.apart && files.length
      ? { files: Object.fromEntries(files.map((f) => [f.name, lines(f.text)])) }
      : {}),
  };
  const file = place(work, work.slug),
    said = JSON.stringify(keep, null, 1) + '\n';
  if ((await readFile(file, 'utf8').catch(() => null)) !== said) await writeFile(file, said);
}
