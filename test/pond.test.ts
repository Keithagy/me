import test from 'node:test';
import assert from 'node:assert/strict';
import { Pond } from '../site/js/world/pond.ts';
import { Afloat } from '../site/js/afloat.ts';
import { Journey, TIP, LENGTH } from '../site/js/journey.ts';
import { THINGS, ALBUM } from '../site/js/things/index.ts';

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
