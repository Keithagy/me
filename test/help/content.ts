// A website to test with: one or two of everything, made up as it is needed, so that
// the tests do not depend on what is really on the site.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { run, cache } from '../../build/media.ts';

const WORDS =
  'The tide had gone a long way out and left the boats where they were. Nobody minded. There was a smell of mud and of something burning, and the light went on for much longer than anyone had said it would. '.split(
    ' ',
  );
const words = (n: number, from = 0) =>
  Array.from({ length: n }, (_, i) => WORDS[(i + from) % (WORDS.length - 1)]).join(' ');
const paragraphs = (n: number, each: number) =>
  Array.from({ length: n }, (_, i) => words(each, i * 7)).join('\n\n');
const picture = (file: string, w: number, h: number, hue: number) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><linearGradient id="a" y2="1"><stop stop-color="hsl(${hue} 40% 70%)"/><stop offset="1" stop-color="hsl(${hue} 50% 15%)"/></linearGradient><rect width="100%" height="100%" fill="url(#a)"/><circle cx="50%" cy="60%" r="${h / 6}" fill="#fff"/></svg>`,
    ),
  )
    .jpeg()
    .toFile(file);

export async function content(dir: string) {
  cache.dir = path.join(dir, '../cache');
  const put = async (name: string, text: string) => {
    const file = path.join(dir, name);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, text);
    return path.dirname(file);
  };
  const essay = await put(
    'photo-essays/low water/index.md',
    `---
title: Low water
by: Someone
date: 2020-01-02
---
${words(20)}

![Boats on mud](boats at dusk.jpg)
**The boats.** ${words(30)}

${paragraphs(4, 90)}

## Afterwards

![A wide view](wide.jpg "full")

${paragraphs(3, 80)}

![One](tall.jpg)
![Two](portrait.jpg)
![Three](wide.jpg)
**Three together.**

${paragraphs(6, 90)}
`,
  );
  await Promise.all([
    picture(path.join(essay, 'boats at dusk.jpg'), 900, 600, 20),
    picture(path.join(essay, 'wide.jpg'), 1600, 500, 200),
    picture(path.join(essay, 'tall.jpg'), 500, 900, 120),
    picture(path.join(essay, 'portrait.jpg'), 640, 860, 330),
  ]);
  const second = await put(
    'photo-essays/second/index.md',
    `---\ntitle: Second\ndate: 2019-05-05\n---\n![Only one](one.jpg)\n\n${paragraphs(2, 60)}\n`,
  );
  await picture(path.join(second, 'one.jpg'), 800, 800, 300);
  const third = await put(
    'photo-essays/third/index.md',
    `---\ntitle: Third\ndate: 2018-05-05\n---\n![Only one](one.jpg)\n\n${paragraphs(9, 90)}\n`,
  );
  await picture(path.join(third, 'one.jpg'), 800, 600, 60);
  await put(
    'program/src/clock.js',
    '// Tells the time.\nexport function clock(now){\n  const hands=[now%12,now%60];\n  return hands;\n}\n' +
      Array.from({ length: 400 }, (_, i) => `const line${i}=${i};`).join('\n') +
      '\n',
  );
  await put('program/README.md', '# Clock\n');
  await put('program/.env', 'PASSWORD=hunter2hunter2\n');
  await put(
    'code/clock.md',
    `---\ntitle: Clock\ndate: 2021-01-01\nsource: ../program\nfiles: **\n---\n${words(60)}\n\n\`\`\`js src/clock.js "function clock"\n\`\`\`\n\n${paragraphs(8, 60)}\n`,
  );
  await put('ledger/src/balance.ts', '// How much.\nexport const balance: number = 42;\n');
  await put('ledger/src/ledger.js', '// Keeps count.\nexport const count=1;\n');
  await put(
    'code/ledger.md',
    `---\ntitle: Ledger\ndate: 2019-01-01\nsource: ../ledger\nfiles: **\n---\n${paragraphs(3, 60)}\n`,
  );
  await put('code/_draft.md', 'Not ready.\n');
  await put(
    'audiovisual/lines.md',
    '---\ntitle: Lines\ndate: 2022-02-02\n---\n```glsl picture\nvec3 picture(vec2 p){return vec3(.5+.5*sin(p.y*20.+time),.3,.2);}\n```\n\n' +
      paragraphs(8, 60) +
      '\n',
  );
  const tone = await put(
    'audiovisual/tone/index.md',
    '---\ntitle: Tone\ndate: 2021-02-02\n---\n![A tone](tone.wav)\n\nA note.\n',
  );
  await run(
    'ffmpeg',
    '-v',
    'error',
    '-y',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=220:duration=3',
    path.join(tone, 'tone.wav'),
  );
  const lines = (n: number) =>
    '```glsl picture\nvec3 picture(vec2 p){return vec3(.2,.5+.5*sin(p.x*' + n + '.+time),.3);}\n```\n\n';
  await put(
    'audiovisual/swell.md',
    `---\ntitle: Swell\ndate: 2020-02-02\n---\n${lines(8)}${paragraphs(4, 60)}\n\n${lines(30)}${paragraphs(2, 60)}\n`,
  );
  await put(
    'audiovisual/drift.md',
    `---\ntitle: Drift\ndate: 2019-02-02\n---\n${lines(14)}${paragraphs(12, 70)}\n`,
  );
  await put(
    'about/letter.md',
    `# A Name\n\n${words(40)}\n\n[Write to me](mailto:hello@example.com).\n\n---\n\n${words(30)}\n`,
  );
  return dir;
}
