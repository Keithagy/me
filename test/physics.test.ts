import test from 'node:test';
import assert from 'node:assert/strict';
import { Pond, type Displacement } from '../site/js/world/pond.ts';

const plank = (x: number, z: number, vy = 0): Displacement => ({
  near: true,
  at: [x, 0, z],
  y: 0,
  vy,
  size: 1,
  turn: [0, 0, 0],
  spin: [0, 0, 0],
  pose: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  float: { slabs: [[0, 0, 0.16, 0.12, -0.025, 0.01]] },
});

void test('a moving body displaces water at both its old and new footprint', () => {
  const pond = new Pond();
  pond.step([plank(-2, 1)]);
  pond.step([plank(2, 5)]);
  assert(pond.at(-2, 1) < 0);
  assert(pond.at(2, 5) > 0);
  assert.deepEqual(pond.was, pond.full);
  pond.step([]);
  assert(!pond.was.some(Boolean));
});

void test('the active rows of glassy water spread exactly as a full grid sweep', () => {
  const pond = new Pond(),
    { nx, nz } = pond;
  for (const [x, z] of [
    [-3.39, -0.71],
    [0.6, 2],
    [1.9, 2],
    [3.42, 6.73],
  ])
    pond.hold(plank(x, z, 0.35));
  const c = pond.calm.slice();
  assert(c.some((v) => v > 0.5));
  for (let step = 0; step < 100; step++) {
    for (let j = 1; j < nz - 1; j++)
      for (let i = 1, n = j * nx + 1; i < nx - 1; i++, n++) {
        if (Math.max(c[n], c[n - 1], c[n + 1], c[n - nx], c[n + nx]) > 0.002)
          c[n] = (c[n] * 0.84 + (c[n - 1] + c[n + 1] + c[n - nx] + c[n + nx]) * 0.04) * 0.9935;
      }
    pond.spread();
    assert.deepEqual(pond.calm, c);
  }
});
