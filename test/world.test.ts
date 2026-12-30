// The rules of the place, checked without a browser: what may stand where, and how things
// move. All of it is worked out from the same files the scene is drawn from.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HOME, camera } from '../site/js/world/camera.ts';
import { DAY, hour } from '../site/js/world/day.ts';
import { survey } from '../site/js/world/land.ts';
import { plant } from '../site/js/world/reeds.ts';
import { THINGS, ALBUM } from '../site/js/things/index.ts';
import { arch, DEEP } from '../site/js/things/album.ts';
import { PART, VERTEX } from '../site/js/things/mesh.ts';
import { Afloat } from '../site/js/afloat.ts';
import { Journey, LENGTH, TIP } from '../site/js/journey.ts';
import type { Body } from '../site/js/world/body.ts';

type Place = ReturnType<typeof place>;

const WINDOWS = [
    [1440, 860],
    [1920, 1080],
    [2560, 1080],
    [820, 1180],
    [390, 844],
    [844, 390],
  ],
  NAMES = ['album', 'laptop', 'television', 'briefcase'];
function place(w: number, h: number, at = LENGTH) {
  const land = survey(w, h),
    ratio = land.cols / land.rows,
    narrow = ratio < 0.95,
    window = { w, h, ratio, narrow },
    afloat = new Afloat([1, 1, 1, 1], [1, 1]),
    journey = new Journey(afloat);
  afloat.resize(window, TIP);
  journey.resize(window);
  journey.at = at;
  journey.look(0);
  afloat.still(journey.walked, journey.near, journey.view.eye);
  const step = (dt = 1 / 60) => {
    journey.look(dt);
    afloat.live(dt, {
      walked: journey.walked,
      near: journey.near,
      eye: journey.view.eye,
      clock: (step.clock += dt),
      tide: 0,
      walking: false,
    });
  };
  step.clock = 0;
  return { land, window, afloat, journey, step, bodies: afloat.bodies };
}
const each = (f: (place: Place, size: string) => void) => {
  for (const [w, h] of WINDOWS) f(place(w, h), `${w} × ${h}`);
};
const settle = ({ step }: Place, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) step();
};

// Every corner of a thing's own surfaces. The album's curved paper is tested below.
const stride = VERTEX.reduce((a, b) => a + b),
  curved = [PART.PAGES, PART.LEAVES, PART.TURNING];
const surfaces = THINGS.map((t) => {
  const { data } = t.shape();
  return Array.from({ length: data.length / stride }, (_, i) => data.slice(i * stride, (i + 1) * stride))
    .filter((v) => !curved.includes(v[16]))
    .map((v) => v.slice(0, 3));
});
void test('nothing stands in front of the far bank', () =>
  each(({ journey, bodies, land, afloat }, size) => {
    const { view } = journey,
      horizon = view.on([0, 1, 1e5])[1];
    surfaces.forEach((all, i) => {
      for (const v of all) {
        const p = bodies[i].put(v);
        assert(p[1] < 1 && view.on(p)[1] > horizon, `${NAMES[i]} in ${size}: ${p[1].toFixed(3)} high`);
      }
    });
    const { blades } = plant(land, afloat.seat, afloat.free);
    for (let k = 0; k < blades.length; k += 22)
      assert(
        blades[k + 7] + blades[k + 19] < 1.02,
        `a reed in ${size} is ${blades[k + 7] + blades[k + 19]} high`,
      );
  }));

void test('on arrival all four are in view, and none hides behind another', () =>
  each(({ journey, bodies }, size) => {
    const middle = (b: Body) => journey.view.on(b.put([0, b.hull[3] * 0.5, 0]));
    THINGS.forEach((_, i) => {
      const [x, y] = middle(bodies[i]);
      assert(
        x > 0.02 && x < 0.98 && y > 0.02 && y < 1,
        `${NAMES[i]} is at ${x.toFixed(2)}, ${y.toFixed(2)} in ${size}`,
      );
    });
    THINGS.forEach((_, i) => {
      const [x, y] = middle(bodies[i]);
      assert.equal(pick(journey, x, y), i, `${NAMES[i]} in ${size}`);
    });
  }));
const pick = ({ afloat, view, near }: Journey, x: number, y: number) =>
  afloat.hit(view.eye, view.out(x, y), near);

// Where a thing is on the page: every triangle of its surfaces that is out of the water.
// The album is stretched to fit the window, and its pages stand up from the spine.
function drawn({ journey, bodies, afloat }: Place, i: number) {
  const { data, index } = THINGS[i].shape(),
    b = bodies[i],
    tall = i === ALBUM ? afloat.things[ALBUM].deep / DEEP : 1,
    out: { c: number[][]; x: number[]; y: number[]; dry: boolean }[] = [];
  const on = (k: number) => {
    const [x, y, z] = data.slice(k * stride, k * stride + 3),
      high = curved.includes(data[k * stride + 16]) ? arch(x, 0) : 1;
    const p = b.put([x, y * high, z * tall]),
      q = journey.view.on(p);
    return [q[0] * journey.w, q[1] * journey.h, p[1]];
  };
  for (let k = 0; k < index.length; k += 3) {
    const t = index.slice(k, k + 3);
    if (data[t[0] * stride + 16] === PART.TURNING) continue;
    const c = t.map(on);
    if (c.some((p) => p[2] > -0.03))
      out.push({ c, x: c.map((p) => p[0]), y: c.map((p) => p[1]), dry: c.every((p) => p[2] > 0.05) });
  }
  // Those that are near a point.
  const boxed = out.map((t) => ({
    ...t,
    l: Math.min(...t.x),
    r: Math.max(...t.x),
    t: Math.min(...t.y),
    b: Math.max(...t.y),
  }));
  return (x: number, y: number, by = 0) =>
    boxed.filter((t) => x > t.l - by && x < t.r + by && y > t.t - by && y < t.b + by);
}
// How far a point is outside a triangle, in pixels. 0 inside it.
function outside(x: number, y: number, t: number[][]) {
  const signs: number[] = [],
    apart = Math.min(
      ...t.map(([ax, ay], i) => {
        const [bx, by] = t[(i + 1) % 3],
          dx = bx - ax,
          dy = by - ay,
          k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
        signs.push(Math.sign(dx * (y - ay) - dy * (x - ax)));
        return Math.hypot(x - ax - dx * k, y - ay - dy * k);
      }),
    );
  return signs.every((v) => v >= 0) || signs.every((v) => v <= 0) ? 0 : apart;
}
void test('what can be pressed is the thing itself, and not the water round it', () =>
  each((p, size) => {
    const { journey } = p,
      { w, h } = journey,
      shapes = [0, 1, 2, 3].map((i) => drawn(p, i)),
      places = [0, 0, 0, 0];
    let missed = 0;
    for (let y = 4; y < h; y += 15)
      for (let x = 4; x < w; x += 15) {
        const i = pick(journey, x / w, y / h),
          off = (k: number) => Math.min(99, ...shapes[k](x, y, 30).map((t) => outside(x, y, t.c)));
        if (i < 0) {
          missed += +[0, 1, 2, 3].some((k) => shapes[k](x, y).some((t) => t.dry && !outside(x, y, t.c)));
          continue;
        }
        places[i]++;
        // The two loose photographs open the album, and are not part of its surfaces.
        if (
          i === ALBUM &&
          p.bodies.slice(4).some((b) => {
            const [u, v] = journey.view.on(b.spot.slice(0, 3));
            return Math.hypot(u * w - x, v * h - y) < b.size * w * 0.12;
          })
        )
          continue;
        assert(
          off(i) < 4 + w * 0.002,
          `${NAMES[i]} is pressed ${off(i).toFixed(1)} pixels off, at ${x}, ${y} in ${size}`,
        );
      }
    assert(Math.min(...places) > 4, `${places.join()} places in ${size}`);
    // An edge may be missed by a hair, but not more.
    assert(
      missed < 0.02 * places.reduce((a, b) => a + b),
      `${missed} places on a thing in ${size} cannot be pressed`,
    );
  }));

void test('no reed grows through a thing, and on a phone none stands in front of one', () =>
  each(({ land, window, afloat, bodies }, size) => {
    const { blades } = plant(land, afloat.seat, afloat.free);
    for (let k = 0; k < blades.length; k += 22) {
      const [x, , z] = blades.subarray(k, k + 3);
      if (z < 1.5) continue; // the bed down each side, not those by the bank or at your feet
      for (const [
        i,
        {
          at: [X, , Z],
          hull,
          size: s,
        },
      ] of bodies.slice(0, 4).entries()) {
        assert(Math.abs(x - X) > hull[1] * s || Math.abs(z - Z) > hull[5] * s, `${NAMES[i]} in ${size}`);
        const across = (x: number, z: number) => afloat.seat.on([x, 0, z])[0];
        if (window.narrow && z < Z)
          assert(
            across(x, z) < across(X - hull[1] * s, Z) || across(x, z) > across(X + hull[1] * s, Z),
            `one in front of the ${NAMES[i]} in ${size}`,
          );
      }
    }
  }));

void test('things stay where they are, and only the view moves', () => {
  const p = place(1440, 860),
    were = p.bodies.map((b) => [b.at[0], b.at[2], b.size, b.turn[0]]);
  for (const to of [2, 0, 1, 3, 0, -1]) {
    p.journey.go(to);
    settle(p, 3.2);
    assert.equal(p.journey.passage, null, 'it has arrived');
    p.bodies.forEach((b, i) => {
      assert.deepEqual([b.at[0], b.at[2], b.size], were[i].slice(0, 3));
      assert(Math.abs(b.turn[0] - were[i][3]) < 0.06, 'turned by ' + (b.turn[0] - were[i][3]));
    });
  }
});

void test('a passage ends exactly where the page will lie, without a jump on the way', () =>
  each((p) => {
    const { journey, step, bodies, afloat } = p;
    for (const to of [3, 1, 0, 2, -1, 0, -1]) {
      let was = journey.view.eye,
        most = 0,
        first = 0;
      journey.go(to);
      for (let i = 0; journey.passage; i++) {
        step();
        const d = Math.hypot(...journey.view.eye.map((v, k) => v - was[k]));
        if (!i) first = d;
        most = Math.max(most, d);
        was = journey.view.eye;
      }
      assert(first < 0.02, 'sets off by ' + first);
      assert(most < 0.16, 'at most ' + most);
      if (to < 0) continue;
      step();
      const {
          rect: [x, y, w, h],
          mark,
        } = afloat.faces[to],
        on = (v: number[]) => {
          const q = journey.view.on(bodies[to].put(v));
          return [q[0] * journey.w, q[1] * journey.h];
        };
      const [cx, cy] = on(mark);
      assert(
        Math.hypot(cx - x - w / 2, cy - y - h / 2) < 0.6,
        `${NAMES[to]}: ${cx - x - w / 2}, ${cy - y - h / 2}`,
      );
    }
  }));

void test('they come up from the bottom and go back, slowly, and never leap or overshoot', () => {
  const p = place(1440, 860, 0),
    { bodies, journey, afloat } = p,
    gone = () => {
      afloat.sink();
      return bodies.every((b) => !b.murk);
    };
  assert(gone(), 'none can be seen from the landing page');
  const most = bodies.map(() => 0),
    high = bodies.map(() => -9);
  let murk = bodies.map((b) => b.murk),
    leap = 0;
  const walk = (from: number, to: number, seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) {
      journey.at = from + (to - from) * Math.min(1, i / 90);
      p.step();
      afloat.sink();
      bodies.forEach((b, k) => {
        most[k] = Math.max(most[k], Math.abs(b.vy) / b.size);
        high[k] = Math.max(high[k], b.y);
        leap = Math.max(leap, Math.abs(b.murk - murk[k]));
        murk[k] = b.murk;
      });
    }
  };
  walk(0, LENGTH, 9);
  bodies.forEach((b, i) =>
    assert(
      Math.abs(b.y - b.goal.y) < 0.03 * b.size && high[i] < b.goal.y + 0.03 * b.size,
      `${NAMES[i]} settles`,
    ),
  );
  walk(LENGTH, 0, 9);
  assert(gone(), 'all of them are down again');
  assert(leap < 0.12, 'nothing appears or vanishes at once: ' + leap);
  assert(Math.max(...most) < 0.65, 'fastest, in its own lengths a second: ' + most);
});

void test('things coming through the water send out rings, going up and going down, and it keeps its level', () => {
  const p = place(1440, 860, 0),
    {
      journey,
      bodies,
      afloat: { pond },
    } = p;
  for (const [to, least] of [
    [LENGTH, 18],
    [0, 25],
  ]) {
    // In front of each thing, a little way off. A ring is water that rises and falls in turn.
    const most = [0, 0, 0, 0],
      side = [0, 0, 0, 0];
    let turns = 0;
    journey.at = to;
    for (let i = 0; i < 60 * 7; i++) {
      p.step();
      for (let k = 0; k < 4; k++) {
        const b = bodies[k],
          high = pond.at(b.at[0], b.at[2] + b.hull[4] * b.size - 0.16);
        most[k] = Math.max(most[k], Math.abs(high));
        if (Math.abs(high) > 0.0008) {
          if (Math.sign(high) !== side[k]) turns++;
          side[k] = Math.sign(high);
        }
      }
    }
    assert(
      Math.min(...most) > 0.006 && Math.max(...most) < 0.06,
      `the water stands ${most.map((v) => v.toFixed(4)).join()} high`,
    );
    assert(turns >= least, `${turns} times up or down, going ${to ? 'up' : 'down'}`);
    settle(p, 10);
    assert(Math.max(...pond.h.map(Math.abs)) < 0.012, 'and then it is still');
    assert(Math.abs(pond.h.reduce((a, b) => a + b) / pond.h.length) < 1e-3, 'and at the same level');
  }
});

void test('a day comes round without a seam', () => {
  for (const calm of [false, true]) {
    const a = hour(0, 1.6, calm),
      b = hour(DAY - 1 / 60, 1.6, calm);
    for (const k of ['daylight', 'night', 'sunX', 'sunY', 'solar', 'afterglow', 'stars'] as const)
      assert(Math.abs(a[k] - b[k]) < 0.004, `${k}: ${b[k]} and then ${a[k]}`);
    // The meteor is out when it goes back to where it began.
    assert(
      Math.min(...Array.from({ length: 3000 }, (_, i) => hour((i * DAY) / 3000, 1.6, calm).envelope)) <
        0.01,
    );
  }
});

void test('the landing view invites you to scroll only once, even if you come back', () => {
  const journey = new Journey(new Afloat([], []));
  function walk(seconds: number, to = 0) {
    let farthest = 0;
    for (let i = 0; i < seconds * 60; i++) {
      journey.walk(1 / 60, to, false);
      farthest = Math.max(farthest, journey.walked);
    }
    return farthest;
  }
  assert.equal(walk(5), 0);
  assert(walk(7) > 0, 'the view leans forward');
  assert.equal(walk(30), 0, 'it settles and stays still');
  assert.equal(walk(2, LENGTH), LENGTH);
  walk(2, 0);
  assert.equal(walk(30), 0, 'scrolling back does not repeat the invitation');
});

void test('the view from the landing page is the same place you walk out over', () => {
  const cam = camera(HOME, 0, 1.6),
    p = [0.4, 0, 1.2],
    [x, y, far] = cam.on(p),
    d = cam.out(x, y),
    t = far / (d[1] * cam.ahead[1] + d[2] * cam.ahead[2]);
  d.forEach((v, i) => assert(Math.abs(HOME[i] + v * t - p[i]) < 1e-9));
  assert.equal(ALBUM, 0);
});
