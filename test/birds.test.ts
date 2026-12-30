import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { compile } from '../build/wasm.ts';
import { Flock } from '../site/js/world/flock.ts';
import { hour } from '../site/js/world/day.ts';
import { survey } from '../site/js/world/land.ts';

void test('the accelerated flock leaves exactly the same birds, stars and shadows, even after a resize', async () => {
  const module = await WebAssembly.compile(
    await compile(path.resolve(import.meta.dirname, '../site/js/world/birds.as')),
  );
  const plain = Flock(),
    fast = Flock(module);
  const bytes = (a: Float32Array<ArrayBuffer>) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
  for (const [w, h] of [
    [390, 739],
    [1280, 800],
    [390, 844],
  ]) {
    const land = survey(w, h);
    plain.resize(land);
    fast.resize(land);
    for (const calm of [false, true])
      for (const t of [0, 14, 59, 110, 238, 299.9]) {
        const sky = hour(t, land.ratio, calm);
        plain.fly(sky);
        fast.fly(sky);
        for (const key of ['ink', 'shadow'] as const) {
          assert(
            bytes(plain[key]).equals(bytes(fast[key])),
            key + ' at ' + t + 's, ' + w + '×' + h + ', calm=' + calm,
          );
        }
      }
  }
});
