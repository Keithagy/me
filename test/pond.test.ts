import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { compile } from '../build/wasm.ts';
import { Pond } from '../site/js/world/pond.ts';
import { integrate, plan, type Push } from '../site/js/world/advance.ts';
import { Afloat } from '../site/js/afloat.ts';
import { Journey, TIP, LENGTH } from '../site/js/journey.ts';
import { THINGS, ALBUM } from '../site/js/things/index.ts';

void test('a 120 Hz walk keeps both pushes for each 60 Hz water step', () => {
  const [direct, batched] = [0, 1].map(() => new Afloat([1, 1, 1, 1], [1, 1]));
  for (const world of [direct, batched]) {
    world.resize({ w: 390, h: 844, ratio: 390 / 844, narrow: true }, TIP);
    world.still(0, [0, 0, 0, 0], [0, 1, -1.5]);
  }
  let pushes: Push[] = [],
    jobs = 0;
  for (let i = 1; i <= 240; i++) {
    // A foot moves forward, then back partway, within a single tick.
    const walked = i / 240,
      z = 1.5 * (walked - 1) + (i % 2 ? 0.025 : 0);
    const motion = {
      walked,
      near: [0, 0, 0, 0],
      eye: [0, 1, z],
      walking: true,
      clock: i / 120,
      tide: i / 1200,
    };
    direct.live(1 / 120, motion);
    batched.ask(walked, motion.near, 0);
    const step = plan(batched, 1 / 120, motion, pushes);
    if (step.ticks) {
      assert.equal(step.pushes.length, 2);
      integrate(batched, step);
      pushes = [];
      jobs++;
      assert.deepEqual(batched.pond.v, direct.pond.v);
    }
    assert.equal(batched.pond.revision, direct.pond.revision);
    assert.deepEqual(batched.pond.surface, direct.pond.surface);
    assert.deepEqual(
      batched.bodies.map((b) => b.free),
      direct.bodies.map((b) => b.free),
    );
  }
  assert.equal(jobs, 120);
});

void test('the accelerated water agrees bit for bit while walking, lifting and dipping the bodies', async () => {
  const module = await WebAssembly.compile(
    await compile(path.resolve(import.meta.dirname, '../site/js/world/waves.as')),
  );
  const [plain, fast] = [undefined, module].map((m) => new Afloat([1, 1, 1, 1], [1, 1], m));
  const size = { w: 390, h: 844, ratio: 390 / 844, narrow: true };
  for (const world of [plain, fast]) {
    world.resize(size, TIP);
    world.still(0, [0, 0, 0, 0], [0, 1, -1.5]);
  }
  assert(fast.pond.waves);
  const bytes = (a: Float32Array) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  for (let i = 0; i < 240; i++) {
    const walked = Math.min(1, i / 70, (240 - i) / 70),
      clock = i / 60;
    for (const world of [plain, fast]) {
      // Disturb both outer margins as well as the region around the objects.
      if (i % 30 === 0) world.pond.press(i % 60 ? -3.39 : 3.4, 6.72, 0.17, 0.1);
      world.live(1 / 60, {
        walked,
        near: [0, 0, 0, 0],
        eye: [0, 1, 1.5 * (walked - 1)],
        walking: true,
        clock,
        tide: clock * 0.1,
      });
    }
    for (const name of ['surface', 'v', 'bend'] as const) {
      assert.deepEqual(bytes(plain.pond[name]), bytes(fast.pond[name]), name + ' at step ' + i);
    }
  }
});

void test('the water texture can be reused between steps and while the water stays flat', () => {
  const pond = new Pond(),
    first = pond.revision;
  pond.clear();
  assert.equal(pond.revision, first);
  pond.press(0, 2, 0.08, 0.003);
  pond.step([]);
  const moved = pond.revision;
  assert.notEqual(moved, first);
  assert(pond.pack().some(Boolean));
  assert.equal(pond.revision, moved);
  pond.clear();
  const flat = pond.revision;
  assert.notEqual(flat, moved);
  assert(!pond.pack().some(Boolean));
  pond.clear();
  assert.equal(pond.revision, flat);
  pond.step([]);
  assert(!pond.pack().some(Boolean));
});

void test('a press finds the same surface as checking every part, even as the case opens and the album flattens', () => {
  const afloat = new Afloat([1, 1, 1, 1], [1, 1]),
    journey = new Journey(afloat);
  journey.at = LENGTH;
  for (const [w, h] of [
    [1440, 860],
    [390, 844],
  ]) {
    const size = { w, h, ratio: w / h, narrow: w < h };
    afloat.resize(size, TIP);
    journey.resize(size);
    for (const near of [
      [0, 0, 0, 0],
      [0, 0, 0, 0.6],
      [1, 0, 0, 1],
      [0.5, 0, 0, 0],
      [0, 0, 0, 0],
    ]) {
      const { eye, out } = journey.view;
      afloat.still(LENGTH, near, eye);
      const solids = afloat.things.map((t) => t.solids(near[ALBUM], afloat.ajar(near)));
      for (let y = 0; y < 20; y++)
        for (let x = 0; x < 24; x++) {
          const ray = out((x + 0.5) / 24, (y + 0.5) / 20);
          let best = ray[1] < 0 ? (eye[1] + 0.028) / -ray[1] : Infinity,
            which = -1;
          afloat.bodies.forEach((body, i) => {
            const origin = body.into(eye),
              direction = body.along(ray);
            for (const part of solids[i]) {
              const t = part(origin, direction) * body.size;
              if (t < best) {
                best = t;
                which = i < THINGS.length ? i : ALBUM;
              }
            }
          });
          assert.equal(afloat.hit(eye, ray, near), which);
        }
    }
  }
});
