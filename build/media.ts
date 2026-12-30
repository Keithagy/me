// Pictures, films and recordings, made ready to be published. Slow work is done once for
// whatever is in a file, however many pages use it and wherever it is moved to, and kept in
// .cache.
import { record } from './model.ts';
import { readFile, writeFile, mkdir, stat, readdir, rm, utimes } from 'node:fs/promises';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import path from 'node:path';
import type { SharpOptions } from 'sharp';

function prepared(value: unknown): value is Media {
  if (!record(value)) return false;
  return (
    (value.ending === undefined || typeof value.ending === 'string') &&
    (value.also === undefined ||
      (record(value.also) && Object.values(value.also).every((v) => typeof v === 'string'))) &&
    [value.width, value.height, value.lift].every((v) => v === undefined || typeof v === 'number') &&
    (value.loudness === undefined || typeof value.loudness === 'string') &&
    (value.silent === undefined || typeof value.silent === 'boolean')
  );
}

interface Media {
  ending?: string;
  also?: Record<string, string>;
  width?: number;
  height?: number;
  lift?: number;
  silent?: boolean;
  loudness?: string;
}
type Prepared = Media & { base: string };
type Prepare = (base: string) => Promise<Media>;

// Where it is kept. The tests keep theirs elsewhere.
export const cache = { dir: path.join(import.meta.dirname, '../.cache') };
const exec = promisify(execFile);
export const run = async (tool: string, ...args: string[]) =>
  (await exec(tool, args, { encoding: 'buffer', maxBuffer: Infinity })).stdout;
// It takes a while to start, and mostly there is nothing for it to do.
const sharp = async (file: string, options?: SharpOptions) =>
  (await import('sharp')).default(file, options);
// What a file or a folder is like, without reading it. Nothing can be written to it, or put
// in its place, without this being something else.
export const about = (file: string, look = statSync) => {
  try {
    return look(file, { throwIfNoEntry: false });
  } catch {
    return undefined;
  }
};
export const sign = (file: string, look?: typeof statSync) => {
  const s = about(file, look);
  return s ? `${s.size} ${s.mtimeMs} ${s.ctimeMs}` : null;
};
const smooth = (a: number, b: number, v: number) => {
  const x = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

// What is in a file, as a number, with its ending, which says how it is read. The file is
// only gone through again if it is not like it was.
export const known = new Map<string, [string | null, string]>();
export async function within(file: string) {
  // What is kept here is called by what is in it.
  if (path.dirname(file) === cache.dir) return path.basename(file);
  const now = sign(file),
    was = known.get(file);
  if (was && was[0] === now) return was[1];
  const sum = createHash('sha1');
  for await (const part of createReadStream(file) as AsyncIterable<Buffer>) sum.update(part);
  const is = sum.digest('hex') + path.extname(file).toLowerCase();
  known.set(file, [now, is]);
  return is;
}
// `make` is given a path to write to, without an ending, and returns the ending it chose
// and what else is worth keeping. `recipe` changes whenever `make` does.
const underway = new Map<string, Promise<Prepared>>();
async function once(source: string, recipe: string, make: Prepare) {
  const at = sign(source),
    base = path.join(
      cache.dir,
      createHash('sha1')
        .update(recipe + ' ' + (await within(source)))
        .digest('hex')
        .slice(0, 16),
    );
  if (!underway.has(base))
    underway.set(
      base,
      (async () => {
        try {
          const made: unknown = JSON.parse(await readFile(base + '.json', 'utf8'));
          if (!prepared(made)) throw Error('Invalid media metadata');
          if ([made.ending, ...Object.values(made.also || {})].every((e) => !e || existsSync(base + e)))
            return { base, ...made };
        } catch {}
        await mkdir(cache.dir, { recursive: true });
        const made = await make(base);
        // It may have been saved again in the meantime, and then this is of something else.
        if (sign(source) !== at) throw Error('it was changed while it was being read. Save it again');
        await writeFile(base + '.json', JSON.stringify(made));
        return { base, ...made };
      })().finally(() => underway.delete(base)),
    );
  return underway.get(base)!;
}
// What nothing uses any more stays for a month, in case it comes back.
export async function tidy(used: Set<string>, before: Set<string>, now = Date.now()) {
  for (const name of await readdir(cache.dir)) {
    const [, base] = name.match(/^([0-9a-f]{16}|made-[\w-]{16})\.(?:[a-z]+\.)?[a-z\d]+$/) || [],
      file = path.join(cache.dir, name);
    if (!base || used.has(base)) continue;
    if (before.has(base)) await utimes(file, now / 1000, now / 1000).catch(() => {});
    else if ((about(file)?.mtimeMs ?? Infinity) < now - 30 * 864e5) await rm(file, { force: true });
  }
}
// Encoding takes the whole computer, so it is done one file at a time.
let queue: Promise<unknown> = Promise.resolve();
const inTurn =
  (source: string, make: Prepare): Prepare =>
  (base) => {
    const result = queue
      .catch(() => {})
      .then(() => {
        console.log('Preparing ' + path.basename(source));
        return make(base);
      });
    queue = result;
    return result;
  };
const ffmpeg = (...args: string[]) => run('ffmpeg', '-v', 'error', '-y', ...args);
async function probe(source: string) {
  const result: unknown = JSON.parse(
    (
      await run('ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', source)
    ).toString(),
  );
  if (!record(result) || !record(result.format) || !Array.isArray(result.streams))
    throw Error('Unreadable media');
  const streams = result.streams.filter(record);
  const video = streams.find((s) => s.codec_type === 'video');
  if (!video || typeof video.width !== 'number' || typeof video.height !== 'number')
    throw Error('there is no picture in it');
  return {
    width: video.width,
    height: video.height,
    codec: String(video.codec_name),
    pixels: video.pix_fmt,
    silent: !streams.some((s) => s.codec_type === 'audio'),
    bitRate: Number(result.format.bit_rate),
    duration: Number(result.format.duration),
  };
}
const BARE = ['-map_metadata', '-1', '-map_chapters', '-1', '-fflags', '+bitexact'],
  FAST = ['-movflags', '+faststart'],
  H264 = ['-c:v', 'libx264', '-pix_fmt', 'yuv420p'],
  AAC = ['-c:a', 'aac', '-b:a', '192k'];

// Photographs are written afresh, so that nothing hidden in them is published, such as
// where they were taken. None is larger than a page can show.
const picture = (source: string) =>
  once(source, 'picture 3', async (base) => {
    const image = await sharp(source, { failOn: 'error' }),
      { format, hasAlpha } = await image.metadata(),
      png = format === 'png',
      ending = png ? '.webp' : '.jpg';
    image
      .autoOrient()
      .resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true })
      .toColourspace('srgb');
    if (hasAlpha) image.flatten({ background: '#0a161d' });
    const { width, height } = await (
      png ? image.webp({ quality: 92 }) : image.jpeg({ quality: 90, mozjpeg: true })
    ).toFile(base + ending);
    // Flat grey pictures are lifted a little, so that they can be made out from across the
    // water. How flat: between its darkest and lightest tenths.
    const { data, info } = await (
        await sharp(base + ending)
      )
        .resize({ width: 256, height: 256, fit: 'inside' })
        .greyscale()
        .raw()
        .toBuffer({ resolveWithObject: true }),
      tones = data.filter((_, i) => i % info.channels === 0).sort();
    return {
      ending,
      width,
      height,
      lift: +(
        1 - smooth(15, 60, tones[(tones.length * 0.9) | 0] - tones[(tones.length * 0.1) | 0])
      ).toFixed(2),
    };
  });
// On the water the two loose prints are only 384 pixels square. Leave room for the
// middle to be cut out of each, and for the same picture to lie open in the album.
export const print = (source: string) =>
  once(source, 'print 2', async (base) => {
    const photo = await sharp(source),
      { width, height } = await photo.metadata(),
      edge = Math.max(640, Math.ceil(384 * Math.max(width / height, height / width)));
    if (edge >= Math.max(width, height)) return {};
    const ending = '.print.jpg';
    const { size } = await photo
      .resize({ width: edge, height: edge, fit: 'inside' })
      .jpeg({ quality: 90, mozjpeg: true })
      .toFile(base + ending);
    return size < (await stat(source)).size ? { ending } : {};
  });
// In the contents of the album a photograph is never more than 230 points across. All of
// them are on one page, and must not stand in the way of the essay that is asked for there.
export const cover = (source: string) =>
  once(source, 'cover 1', async (base) => {
    const photo = await sharp(source),
      { width, height } = await photo.metadata();
    if (Math.max(width, height) <= 480) return {};
    await photo
      .resize({ width: 480, height: 480, fit: 'inside' })
      .jpeg({ quality: 84, mozjpeg: true })
      .toFile(base + '.cover.jpg');
    return { ending: '.cover.jpg' };
  });
// Films are only encoded again if a browser could not play them, or they are far larger
// than the television. Either way they lose their metadata. With each goes a still, and a
// few small, silent seconds for the television to play until someone comes close.
const film = (source: string) =>
  once(
    source,
    'film 5',
    inTurn(source, async (base) => {
      const video = await probe(source),
        { silent } = video;
      const plays =
        /\.(mp4|m4v|webm)$/i.test(source) &&
        /^(h264|vp8|vp9|av1)$/.test(video.codec) &&
        video.pixels === 'yuv420p' &&
        video.width <= 1920 &&
        video.bitRate < 12e6;
      const webm = plays && /\.webm$/i.test(source),
        ending = webm ? '.webm' : '.mp4',
        out = base + ending,
        from = String(Math.max(0, Math.min(video.duration * 0.2, video.duration - 8)));
      await ffmpeg(
        '-i',
        source,
        '-map',
        '0:v:0',
        '-map',
        '0:a:0?',
        ...(plays
          ? ['-c', 'copy']
          : [...H264, '-crf', '19', '-preset', 'slow', '-vf', "scale='min(1920,iw)':-2", ...AAC]),
        ...BARE,
        ...(webm ? [] : FAST),
        out,
      );
      await ffmpeg(
        '-ss',
        from,
        '-i',
        out,
        '-t',
        '8',
        '-an',
        '-vf',
        'fps=15,scale=320:-2',
        ...H264,
        '-crf',
        '30',
        ...BARE,
        ...FAST,
        base + '.glimpse.mp4',
      );
      await ffmpeg('-ss', from, '-i', out, '-frames:v', '1', '-q:v', '3', base + '.poster.jpg');
      const { width, height } = await probe(out);
      return { ending, width, height, silent, also: { glimpse: '.glimpse.mp4', poster: '.poster.jpg' } };
    }),
  );
// How loud a recording is, thirty times a second, for the picture that goes with it.
const sound = (source: string) =>
  once(
    source,
    'sound 3',
    inTurn(source, async (base) => {
      const plays = /\.(mp3|m4a)$/i.test(source),
        ending = plays ? path.extname(source).toLowerCase() : '.m4a';
      await ffmpeg(
        '-i',
        source,
        ...BARE,
        '-map',
        '0:a:0',
        ...(plays ? ['-c', 'copy'] : AAC),
        base + ending,
      );
      const raw = await run(
          'ffmpeg',
          '-v',
          'error',
          '-i',
          source,
          '-f',
          'f32le',
          '-ac',
          '1',
          '-ar',
          '24000',
          '-',
        ),
        wave = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)),
        levels = [];
      for (let i = 0; i < wave.length; i += 800)
        levels.push(Math.sqrt(wave.subarray(i, i + 800).reduce((n, v) => n + v * v, 0) / 800));
      const most = levels.reduce((a, b) => Math.max(a, b), 0) || 1;
      return {
        ending,
        loudness: Buffer.from(levels.map((v) => Math.round((v / most) * 255))).toString('base64'),
      };
    }),
  );

// What kind of thing a file is, by its name, and how it is made ready.
const KINDS = [
  { kind: 'picture', is: /\.(jpe?g|png|webp|avif|tiff?|gif|svg)$/i, make: picture },
  { kind: 'film', is: /\.(mp4|m4v|mov|webm|mkv|avi)$/i, make: film },
  { kind: 'sound', is: /\.(mp3|m4a|aac|wav|aiff?|flac|ogg|opus)$/i, make: sound },
];
export const mediaOf = (name: string) => KINDS.find((k) => k.is.test(name));
