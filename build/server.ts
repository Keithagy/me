// Serve a finished site. The development server also tells open pages when to reload.
import { inline, reload } from './inline.ts';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';

const TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  txt: 'text/plain; charset=utf-8',
};

export function serverFor(dist: string, open?: Set<ServerResponse>) {
  async function answer(request: IncomingMessage, response: ServerResponse) {
    const name = decodeURIComponent(new URL(request.url ?? '/', 'http://x').pathname);
    if (open && name === '/changes') {
      response
        .writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' })
        .write('\n');
      open.add(response);
      request.on('close', () => open.delete(response));
      return;
    }
    const file = path.join(dist, name.endsWith('/') ? name + 'index.html' : name),
      about = file.startsWith(dist + path.sep) ? await stat(file).catch(() => null) : null;
    if (!about?.isFile()) {
      response.writeHead(404).end();
      return;
    }
    const headers: Record<string, string> = {
      'Content-Type': TYPES[path.extname(file).slice(1)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
      'Accept-Ranges': 'bytes',
    };
    if (open && file.endsWith('.html')) {
      response.writeHead(200, headers).end((await readFile(file, 'utf8')) + inline(reload));
      return;
    }
    // Films and recordings are asked for in parts.
    const [, from, to] = request.headers.range?.match(/bytes=(\d*)-(\d*)/) || [],
      part = from || to,
      start = from ? +from : to ? about.size - Number(to) : 0,
      end = from && to ? Math.min(+to, about.size - 1) : about.size - 1;
    if (part) headers['Content-Range'] = `bytes ${start}-${end}/${about.size}`;
    response.writeHead(part ? 206 : 200, { ...headers, 'Content-Length': end - start + 1 });
    createReadStream(file, { start, end })
      .on('error', () => response.destroy())
      .pipe(response);
  }
  return createServer((request, response) => answer(request, response).catch(() => response.destroy()));
}

export function portOf(server: ReturnType<typeof serverFor>) {
  const address = server.address();
  if (!address || typeof address === 'string') throw Error('Server is not listening on a TCP port');
  return address.port;
}
