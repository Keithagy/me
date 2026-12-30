// What is written in content/ arrives on the page, and what is wrong with it is said.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build } from '../build/site.ts';
import { content } from './help/content.ts';

let dir: string, dist: string, page: string, all: string;
before(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'in-passing-'));
  dist = path.join(dir, 'dist');
  await build({ content: await content(path.join(dir, 'content')), dist });
  page = await readFile(path.join(dist, 'index.html'), 'utf8');
  all = await readFile(path.join(dist, 'all/index.html'), 'utf8');
});
after(() => rm(dir, { recursive: true }));
// Builds one file, or a few, and gives back what was wrong.
async function wrong(files: Record<string, string>) {
  const at = await mkdtemp(path.join(dir, 'wrong-'));
  for (const [name, text] of Object.entries(files)) {
    const file = path.join(at, 'content', name);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, text);
  }
  return build({ content: path.join(at, 'content'), dist: path.join(at, 'dist') }).then(
    () => '',
    (e: Error & { expected?: boolean }) => {
      assert(e.expected, e.stack);
      return e.message;
    },
  );
}

void test('everything is on one plain page, the newest first', () => {
  for (const said of [
    'Low water',
    'Boats on mud',
    '<strong>The boats.</strong>',
    'A Name',
    'id="clock"',
    '<audio',
    'id="tone"',
    'Only one',
  ])
    assert(all.includes(said), said);
  assert(all.indexOf('id="low-water"') < all.indexOf('id="second"'));
  assert(!all.includes('Not ready'), 'a draft is left out');
});
void test('the landing page has the newest of each kind, and only names the others, which have pages of their own', async () => {
  assert(page.includes('<strong>The boats.</strong>'));
  for (const [there, not, id] of [
    ['id="clock"', 'ledger.js', 'ledger'],
    ['id="lines"', 'data-loudness', 'tone'],
    ['id="lines"', 'p.x*14.', 'drift'],
  ]) {
    assert(page.includes(there) && !page.includes(not) && all.includes(not), not);
    assert(
      page.includes(`data-from="${id}/index.html"`) &&
        (await readFile(path.join(dist, id, 'index.html'), 'utf8')).includes(not),
      id,
    );
  }
  const [entry] = page.match(/<article id="second".*?<\/article>/s)!;
  assert(entry.length < 500 && !entry.includes('<img'), entry);
  assert.match(
    entry,
    /data-pictures="1" data-cover="works\/second\/one\.jpg\.cover\.jpg" data-shape="1" data-from="second\/index\.html"/,
  );
  const own = await readFile(path.join(dist, 'second/index.html'), 'utf8'),
    article = (html: string) => html.match(/<article id="second".*?<\/article>/s)![0];
  assert(
    own.includes('<base href="../index.html">') &&
      own.includes('<title>Second</title>') &&
      !own.includes('<script'),
  );
  assert.equal(article(own), article(all), 'and it is the same in both');
  assert(
    (await readFile(path.join(dist, 'second/index.html.js'), 'utf8')).startsWith(
      'carry("second/index.html"',
    ),
  );
});
void test('pictures are written afresh, at the sizes the page says', async () => {
  const src = page.match(/src="(works\/low-water\/boats-at-dusk\.jpg)" width="900" height="600"/)?.[1];
  assert(src);
  assert(!(await readFile(path.join(dist, src))).includes('Exif'));
  assert(
    (await readFile(path.join(dist, src + '.js'), 'utf8')).startsWith('carry('),
    'and carried in a script for a page opened from a folder',
  );
});
void test('a program is quoted from its own file, and only what is wanted is published', async () => {
  assert.match(page, /data-file="src\/clock\.js" data-line="1"/);
  assert(page.includes('const hands=[now%12,now%60];'));
  const files = await readdir(path.join(dist, 'works/clock/source'), { recursive: true });
  assert(files.includes(path.join('src', 'clock.js.txt')));
  assert(!files.some((f) => /env/.test(f)), 'nothing secret: ' + files);
});
void test('a mistake names its file and line, and what to do', async () => {
  assert.match(
    await wrong({ 'photo-essays/a/index.md': '---\ntitle: A\ndate: yesterday\n---\nWords\n' }),
    /content\/photo-essays\/a\/index\.md:3\n.*yesterday.*not a date/,
  );
  assert.match(
    await wrong({
      'photo-essays/a/index.md': 'Words\n\n![x](Boat.jpg)\n',
      'photo-essays/a/boat.jpg': '',
    }),
    /index\.md:3\n.*There is boat\.jpg/,
  );
  assert.match(
    await wrong({
      'code/a.md': '---\nsource: ../p\nfiles: *.js\n---\n```js a.js "nowhere"\n```\n',
      'p/a.js': '1\n',
    }),
    /a\.md:5\n.*“nowhere” is nowhere in a\.js/,
  );
  assert.match(await wrong({ 'about/a.md': '' }), /nothing in it yet/);
  assert.match(await wrong({ 'code/a.md': 'x', 'about/a.md': 'y' }), /same name/);
  assert.match(await wrong({ 'code/works.md': 'x' }), /cannot be called works/);
});
void test('nothing is published that has a password in it', async () => {
  const key = 'AKIA' + 'ABCDEFGHIJKLMNOP',
    program = (text: string) => ({
      'code/a.md': '---\nsource: ../p\nfiles: *.js\n---\nWords\n',
      'p/a.js': text,
    });
  assert.match(await wrong(program(`const id="${key}"\n`)), /password or a key/);
  assert.match(await wrong(program('const password="correct horse"\n')), /password or a key/);
  assert.equal(await wrong(program('const colour="blue"\n')), '');
});
