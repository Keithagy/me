// TypeScript ignores JavaScript files by default. Check the source tree as well, so
// a new script cannot silently escape type checking. Published files are data.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const problems: string[] = [];
async function inspect(dir: string) {
  for (const entry of await readdir(path.join(root, dir), { withFileTypes: true })) {
    const file = path.posix.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (
        ['.git', 'node_modules', 'content', 'test/contract', 'dist', '.cache'].includes(file) ||
        file.startsWith('.dist-')
      )
        continue;
      await inspect(file);
      continue;
    }
    if (/\.(?:[mc]?jsx?|[mc]ts|tsx)$/i.test(file)) problems.push(file + ' must be a .ts source file');
    if (/\.html$/i.test(file)) {
      const html = await readFile(path.join(root, file), 'utf8');
      if (/<script\b[^>]*>\s*(?!\s|<\/script>)/i.test(html))
        problems.push(
          file + ' contains an inline script. Author it in TypeScript and insert it at build time.',
        );
    }
  }
}
await inspect('');
if (problems.length) throw Error(problems.join('\n'));
