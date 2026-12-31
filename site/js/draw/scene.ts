// The picture. Everything out there gets onto the page from here, in this order: the sky,
// cell by cell; the things as the water sees them; every patch of water; the page itself,
// mark by mark; the things; and the reeds and fireflies.
import { TAU, clamp, normal, samples, type Rect } from '../math.ts';
import { FOCAL, HOME, REST } from '../world/camera.ts';
import { HORIZON, MOON } from '../world/day.ts';
import { MORE } from '../world/land.ts';
import { SHADOW, flockRows } from '../world/flock.ts';
import { REED, FLY, KINDS, seedHeads } from '../world/reeds.ts';
import { VERTEX, FLAT, HOOP, ROUND } from '../things/mesh.ts';
import { THINGS, LOOSE, measures, paints } from '../things/index.ts';
import { MARKS, TILE, sheet } from './marks.ts';
import { GPU, constants, shader } from './gpu.ts';
import base from './shaders/base.glsl';
import view from './shaders/view.glsl';
import marks from './shaders/marks.glsl';
import skyFrag from './shaders/sky.glsl';
import envFrag from './shaders/env.glsl';
import chart from './shaders/chart.glsl';
import sea from './shaders/sea.glsl';
import brew from './shaders/brew.glsl';
import slopes from './shaders/slopes.glsl';
import measure from './shaders/measure.glsl';
import waterMarks from './shaders/water-marks.glsl';
import prepare from './shaders/prepare.glsl';
import print from './shaders/print.glsl';
import bend from './shaders/bend.glsl';
import thingVert from './shaders/thing.vert.glsl';
import thingFrag from './shaders/thing.frag.glsl';
import reedVert from './shaders/reed.vert.glsl';
import reedFrag from './shaders/reed.frag.glsl';
import fly from './shaders/fly.glsl';
import type { TextureOptions, Target, Uniforms, Program } from './gpu.ts';
import type { Landscape } from '../world/land.ts';
import type { Camera } from '../world/camera.ts';
import type { Light } from '../world/day.ts';
import type { Flock } from '../world/flock.ts';
import type { Pond } from '../world/pond.ts';
import type { Body } from '../world/body.ts';
import type { plant } from '../world/reeds.ts';

type Plants = ReturnType<typeof plant>;
type WaterAreas = {
  wide: Rect | null;
  close: Rect | null;
  marks: Rect;
  distant: number;
  fine: number;
};
interface Frame {
  cam: Camera;
  stood: Camera;
  shot: Light;
  clock: number;
  pond: Pond;
  bodies: Body[];
  width: number;
  height: number;
  rim: number;
  moving: number[];
  open: number[];
  flat_: number[];
  leaf: number[];
  crease: number;
  awake: number;
  desk: number[];
  letter: number[];
  ajar: number;
  lights: number[][];
  facing: number[][];
  behind: number[];
  halo: number[];
}

export const CELL = 6; // pixels of the picture to a cell of the page
const SEGMENTS = 8,
  REED_STRIP = 2 * (SEGMENTS + 2) + 6;
// The foot of the landing page: how far off the water there is, along the water and straight ahead.
const sin = Math.sin(REST),
  cos = Math.cos(REST),
  T = 0.5 / FOCAL,
  Db = (cos + T * sin) / (T * cos - sin),
  Zb = Db * cos - sin;
const given =
  constants({
    F: FOCAL,
    REST,
    H: HORIZON,
    FOOT: Math.atan(T),
    SR: sin,
    CR: cos,
    Db,
    Zb,
    HOME_Z: HOME[2],
    MORE,
    TILE,
    FLAT,
    HOOP,
    ROUND,
    KINDS,
    SEGMENTS,
    STOCK: [0.886, 0.827, 0.706],
    DARKGLASS: [0.063, 0.075, 0.106],
    ...Object.fromEntries(MARKS.map((name, i) => [name, i])),
    ...measures,
  }) +
  `const vec3 PAINT[${paints.length}]=vec3[${paints.length}](${paints.map((p) => `vec3(${p.join()})`).join()});\n`;

export function Scene(gl: WebGL2RenderingContext) {
  const g = GPU(gl),
    { texture, write, shrink, target } = g,
    write_ = (...parts: string[]) => shader(given, base, ...parts);
  const thing = write_(view, bend, thingVert);
  const walking = (part = '') =>
    g.program(write_('#define PREPARED', part, view, marks, chart, waterMarks, print));
  const programs = {
    sky: g.program(write_(skyFrag)),
    env: g.program(write_(envFrag)),
    brew: g.program(write_(view, marks, chart, sea, brew)),
    prepare: g.program(write_(view, marks, chart, waterMarks, prepare)),
    walk: walking(),
    distant: walking('#define DISTANT'),
    fine: walking('#define FINE'),
    print: g.program(write_(view, marks, chart, waterMarks, print)),
    seen: g.program(write_(view, bend, thingFrag), thing),
    drawn: g.program(write_('#define DRAWN', view, bend, thingFrag), thing),
    reeds: g.program(write_(reedFrag), write_(view, reedVert)),
    flies: g.program(write_(fly), write_('#define VERTEX', view, fly)),
    slopes: g.program(write_(slopes)),
    measure: g.program(write_(view, marks, chart, measure)),
  };
  // ---- What does not depend on the window
  const type = sheet();
  texture('grit', { format: 'R16F', w: 256, h: 256, data: samples, wrap: 'REPEAT' });
  texture('stamps', { format: 'RG8', w: type.w, h: type.h, data: type.data, mip: true, levels: 3 });
  const heads = seedHeads();
  texture('seeds', { w: heads.width, h: heads.height, data: heads, mip: true });
  texture('shadow', { format: 'R32F', w: SHADOW[0], h: SHADOW[1], smooth: false });
  texture('env', { format: 'RGBA16F', w: 24, h: 14 });
  // Two sheets of patches of water: all there are, and a finer one close by. Each has the
  // light of a patch, and how a mark on it lies.
  const targets: Record<string, Target> = { env: target(['env']) };
  const page = (name: string, w: number, h: number, options?: TextureOptions) => {
    targets[name]?.drop();
    const names = [name, name + 'Pen'];
    for (const n of names) texture(n, { format: 'RGBA16F', w, h, ...options });
    targets[name] = target(names);
  };
  page('close', 960, 640);
  // The surfaces of everything afloat, in one piece.
  const ranges: { from: number; all: number; plain: number }[] = [],
    data: number[] = [],
    index: number[] = [],
    stride = VERTEX.reduce((a, b) => a + b);
  for (const make of [...THINGS, ...LOOSE]) {
    const s = make.shape(),
      from = index.length,
      first = data.length / stride;
    for (const v of s.data) data.push(v);
    for (const i of s.index) index.push(first + i);
    ranges.push({ from, all: s.index.length, plain: s.spare ?? s.index.length });
  }
  const surfaces = g.vertices(VERTEX, new Float32Array(data), { index: new Uint16Array(index) });
  const strips = {
    reeds: g.vertices(REED, new Float32Array(0), { each: 1 }),
    flies: g.vertices(FLY, new Float32Array(0), { each: 1 }),
  };

  let land: Landscape,
    plants: Plants,
    wide: { pad: number; corner: number[] },
    bare: boolean,
    pondRevision = -1,
    measured: { cam: Camera; stood: Camera; visible: WaterAreas | null } | null,
    detail: number[],
    quarters: number[];
  function resize(land_: Landscape, plants_: Plants) {
    // The mask and its reflection need clearing once, including their mip levels.
    land = land_;
    plants = plants_;
    bare = false;
    measured = null;
    const { cols, rows, more } = land;
    texture('ground', {
      format: 'RGBA16F',
      w: cols,
      h: more,
      data: land.ground,
      wrap: 'MIRRORED_REPEAT',
    });
    texture('courses', { format: 'RGBA32F', w: cols, h: more, data: land.courses, smooth: false });
    texture('hills', { format: 'RGBA32F', w: cols, h: 2, data: land.hills, smooth: false });
    texture('tones', { format: 'RGBA32F', w: 4, h: rows, data: land.tones, smooth: false });
    // The dome only reads the top of the flock. A wing can span a pair of rows.
    const skyRows = Math.ceil(rows * 0.77);
    texture('flock', {
      format: 'RGBA32F',
      w: cols,
      h: flockRows(rows),
      smooth: false,
    });
    const at = (name: string, options?: { depth?: boolean }) => {
      targets[name]?.drop();
      targets[name] = target([name], options);
    };
    // Under it is room for the cells round the moon, in quarters.
    const span = 2 * Math.ceil(MOON * rows) + 4;
    quarters = [0, 0, 0, skyRows];
    page('dome', cols, skyRows + 2 * span, { smooth: false });
    // Room at the sides, for views that lean over the edge of the landing page.
    const pad = Math.ceil(cols * 0.3),
      first = Math.floor(rows * 0.66);
    wide = { pad, corner: [-pad, first, 1, 1] };
    page('wide', cols + 2 * pad, more - first);
    // Bilinear samples and mark averages need full precision between passes.
    targets.marks?.drop();
    const fields = ['markPaint', 'markPenSheet'];
    for (const name of fields)
      texture(name, { format: 'RGBA32F', w: cols + 2 * pad, h: more - first, smooth: false });
    targets.marks = target(fields);
    // Two readings per row, with another page of water below the landing view.
    targets.measure?.drop();
    for (const name of ['scale', 'split'])
      texture(name, { format: 'RGBA32F', w: 4 * rows + 1, h: 1, smooth: false });
    targets.measure = target(['scale', 'split']);
    // The widest lookups in ring() and sea() use levels 3.7 and 1.7.
    texture('mask', { w: cols >> 1, h: rows >> 1, mip: true, levels: 4 });
    at('mask');
    texture('mirrored', { w: cols * 2, h: rows * 2, mip: true, levels: 2 });
    at('mirrored', { depth: true });
    strips.reeds.fill(plants.blades);
    strips.flies.fill(plants.flies);
    // Validate the programs for the fine water and submerged things before the first walk, without
    // having to draw a second view or read pixels back from the graphics card.
    programs.fine.check();
    programs.seen.check();
    programs.drawn.check();
  }

  // What the sky looks like at this hour, with everything that flies in it.
  function sky(shot: Light, flock?: Pick<ReturnType<typeof Flock>, 'ink' | 'shadow'>) {
    const { cols, rows, ratio } = land;
    // Keep the last birds and their shadows if the next flock is still being drawn.
    if (flock) {
      write('flock', flock.ink);
      write('shadow', flock.shadow);
    }
    // The page may be drawn several times before the sky is again. Until then the moon
    // stays in the same cells.
    const span = shot.moon ? (targets.dome.h - quarters[3]) / 2 : 0;
    quarters = [
      Math.round(shot.sunX * cols - span / 2),
      Math.round(shot.sunY * rows - span / 2),
      span,
      quarters[3],
    ];
    targets.dome.draw(() => {
      programs.sky.use({
        grid: [cols, rows, CELL, ratio],
        sky: [shot.daylight, shot.night, shot.afterglow],
        sun: [shot.sunX, shot.sunY, shot.solar, shot.radius],
        meteor: [shot.meteor, shot.envelope, shot.fade, +shot.moon],
        tide: shot.tide * TAU,
        sundown: shot.horizonX,
        quarters,
      });
      g.cover();
    });
    targets.env.draw(() => {
      programs.env.use({ grid: [cols, rows, CELL, ratio] });
      g.cover();
    });
  }

  // Which patches have grown larger than a cell or two, and so need cutting finer: the
  // corner of all of them in the chart, and the size to cut them to.
  function nearest(cam: Camera) {
    const { cols, rows } = land,
      ratio = cols / rows,
      { eye, ahead } = cam,
      seen: number[][] = [];
    let across = 0,
      down = 0,
      west = 0,
      east = cols;
    for (let j = 0; j <= 8; j++)
      for (let i = 0; i <= 4; i++) {
        const d = cam.out(i / 4, j / 8);
        if (d[1] > -0.02) continue;
        const t = eye[1] / -d[1],
          x = eye[0] + d[0] * t,
          D = eye[2] + d[2] * t - HOME[2],
          Z = t * (d[1] * ahead[1] + d[2] * ahead[2]),
          z = D * cos - sin;
        const home = D < Db ? Zb : z,
          m = home / Z,
          tall = eye[1] * m * m,
          col = (0.5 + (FOCAL * x) / (home * ratio)) * cols;
        west = Math.min(west, col);
        east = Math.max(east, col);
        if (m < 1.9 && tall < 1.9) continue;
        seen.push([
          col,
          (D < Db ? 1 + ((Db - D) * FOCAL) / (Zb * Zb) : 0.5 + (FOCAL * (cos + D * sin)) / z) * rows,
        ]);
        across = Math.max(across, m);
        down = Math.max(down, tall);
      }
    // The wide sheet moves over to whichever side is looked at.
    wide.corner[0] =
      -wide.pad +
      Math.round(Math.max(0, east - cols - wide.pad + 4) - Math.max(0, -west - wide.pad + 4));
    if (seen.length < 2) return null;
    const corner: number[] = [],
      size = [
        [across, targets.close.w],
        [down, targets.close.h],
      ].map(([most, n], k) => {
        const all = seen.map((p) => p[k]),
          lo = Math.min(...all),
          hi = Math.max(...all);
        let cut = 2 ** Math.min(0, Math.floor(Math.log2(1.9 / most)));
        while (((hi - lo) * 1.12) / cut > n - 24) cut *= 2;
        corner.push(Math.floor(((lo + hi) / 2 - (n * cut) / 2) / (cut * 8)) * cut * 8);
        return cut;
      });
    return [...corner, ...size];
  }

  // On the walk the eye stays one unit high, on the centre line, facing forward.
  // Leave both sheets and their lookups in place. Draw only the rectangles
  // print.glsl can read, including marks centred outside the picture.
  function visibleWater(cam: Camera, finer: number[], pond: Pond): WaterAreas | null {
    const { eye, ahead, over } = cam,
      { cols, rows } = land,
      advance = eye[2] - HOME[2];
    const forward = ahead[2] - T * Math.abs(over[2]);
    if (forward <= 0 || advance < 0 || eye[0] !== 0 || eye[1] !== 1) return null;
    // How far either side can reach, starting at a given row of the chart.
    function halfWidth(row: number) {
      // Looking up, bound (D-advance)/Zh at the join and the horizon.
      if (ahead[1] > 0) return (0.5 * cols * Math.max((Db - advance) / Zb, 1 / cos)) / forward;
      // Looking down, the grazing clamp only increases camera depth Z.
      // At the edge of the picture the horizontal scale is at most Z/Zh.
      // Bound Z by the deepest trough. Since D <= (Zh+sin)/cos, the
      // result is linear in 1/Zh, which grows with the row up to the join.
      const k = ahead[2] * (sin / cos - advance) - 1.1 * ahead[1];
      const inverse = k < 0 ? clamp(((row / rows - HORIZON) * cos) / FOCAL, 0, 1 / Zb) : 1 / Zb;
      return 0.5 * cols * (ahead[2] / cos + k * inverse);
    }
    // Bound the nearest intersection with a crest (.09 in Pond, rounded
    // outwards). Include the grazing ray clamp in print.glsl's normalised look.
    const grazing = 0.0035 * Math.hypot(1, T, (T * cols) / rows),
      down = Math.max(T * over[1] - ahead[1], grazing);
    const near = advance + ((1 - 0.1) * forward) / down;
    const last = rows * (1 + (Math.max(0, Db - near) * FOCAL) / (Zb * Zb));
    // In measure.glsl both distances are at most max(D,0)+1, so magnification
    // m >= Zb/(Db+1) > .75. At distances below 2.5, m > 1.5 and W <= 7.
    // Further away W <= 6.8/sqrt(2.5). In both cases W/m and max(1,W/2.1)/m²
    // round up to at most 8 and 4. Even with toneOver, a mark reaches less
    // than one full span from the pixel that reads it.
    const span = 8,
      depth = 4,
      half = halfWidth(0) + span,
      top = rows * HORIZON - depth,
      bottom = last + depth;
    // Include one texel for linear filtering and keep the edge texel when
    // a lookup outside the sheet is clamped to its border.
    function area({ w, h }: Target, [x, y, dx, dy]: number[], end: number, reach: number): Rect {
      const l = clamp(Math.floor((cols / 2 - reach - x) / dx) - 1, 0, w - 1),
        r = clamp(Math.ceil((cols / 2 + reach - x) / dx) + 1, 1, w),
        t = clamp(Math.floor((top - y) / dy) - 1, 0, h - 1),
        b = clamp(Math.ceil((end - y) / dy) + 1, 1, h);
      return [l, t, r - l, b - t];
    }
    // nearby() takes every lookup more than one texel inside the fine sheet.
    // If it reaches past both sides and the foot, only the strip above it
    // can still need the wide sheet.
    const [x, y, dx, dy] = finer,
      { w, h } = targets.close;
    const across = dx > 0 && cols / 2 - half > x + dx && cols / 2 + half < x + (w - 1) * dx;
    const coversFoot = across && bottom < y + (h - 1) * dy,
      end = coversFoot ? Math.min(bottom, y + dy) : bottom;
    // The mark sheet is indexed in whole chart cells. For a view that can't
    // fit it, take the original direct path, just as we do during a passage.
    const left = Math.floor(cols / 2 - half),
      first = Math.floor(top),
      width = Math.ceil(cols / 2 + half) - left + 1,
      height = Math.ceil(bottom) - first + 1;
    if (width > targets.marks.w || height > targets.marks.h || first < 0) return null;
    // Project a chart row back to a line of the picture, from the top. Use
    // the same two parts of the chart as spot(), with one guard pixel.
    const pixels = rows * CELL;
    function line(row: number, distant: boolean) {
      if (row <= HORIZON) return 0;
      const t = (row - 0.5) / FOCAL,
        D = row > 1 ? Db - ((row - 1) * Zb * Zb) / FOCAL : (cos + t * sin) / (t * cos - sin);
      // At grazing incidence print.glsl can bring the intersection closer.
      if (distant && D >= advance + forward / grazing) return 0;
      const [, at, z] = cam.on([0, distant ? 0 : -0.1, D + HOME[2]]);
      if (D <= advance || z <= 0) return distant ? 0 : pixels;
      return clamp(distant ? Math.floor(at * pixels) - 1 : Math.ceil(at * pixels) + 1, 0, pixels);
    }
    // Above the far line the first ray already misses the pond. Also require
    // m = (D*cos - sin) / ((D-advance)*ahead.z - ahead.y) <= 1.09. Beyond
    // the pond m > .93, so even 2*abs(log2(m)) is below .62 - .34 in
    // measure.glsl. Neither the original nor a neighbouring mark can split.
    const limit = 1.09,
      boundary = (limit * (advance * ahead[2] + ahead[1]) - sin) / (limit * ahead[2] - cos),
      far = Math.max(pond.z0 + pond.nz * pond.cell - HOME[2], boundary),
      // A split mark can read the fade at the centre of a two-row original.
      margin = (depth + 1) / rows,
      distant = line(0.5 + (FOCAL * (cos + far * sin)) / (far * cos - sin) - margin, true);
    // Below the other line even a trough, including the mark and filter
    // around it, lies inside the fine sheet. Keep the general shader between.
    const fine = coversFoot ? pixels - line((y + dy) / rows + margin, false) : 0;
    return {
      distant,
      fine: Math.min(fine, pixels - distant),
      marks: [left, first, width, height],
      wide: end < top ? null : area(targets.wide, wide.corner, end, half),
      // A pixel above the first usable row by a full mark cannot reach this sheet.
      close: dx ? area(targets.close, finer, bottom, halfWidth(y + dy - depth) + span) : null,
    };
  }

  // One moment of it.
  //   cam, stood: where we are, and where that would be if we had not gone up to anything
  //   bodies: everything afloat. Those with a `murk` of 0 are on the bottom, and not seen.
  //   the rest: values for the shaders, by name
  function draw({ cam, stood, shot, clock, pond, bodies, width, height, ...rest }: Frame) {
    const { cols, rows } = land,
      ratio = cols / rows,
      pixel = (cols * CELL) / width;
    const now = {
      ...rest,
      clock,
      mirror: 1,
      eye: cam.eye,
      ahead: cam.ahead,
      over: cam.over,
      side: cam.side,
      stood: stood.eye,
      stoodAhead: stood.ahead,
      grid: [cols, rows, CELL, ratio],
      sky: [shot.daylight, shot.night, shot.afterglow],
      sun: [shot.sunX, shot.sunY, shot.solar, shot.radius],
      tide: shot.tide * TAU,
      sundown: shot.horizonX,
      fire: shot.reflection,
      quarters,
      lamp: normal([(shot.sunX - 0.5) * ratio, Math.max(0.1, HORIZON - shot.sunY), FOCAL]),
      bay: [pond.x0, pond.z0, 1 / (pond.nx * pond.cell), 1 / (pond.nz * pond.cell)],
    };
    if (!targets.pond) {
      const w = pond.nx,
        h = pond.nz;
      texture('waves', { format: 'R32F', w, h: 2 * h, smooth: false });
      texture('pond', { format: 'RGBA16F', w, h });
      targets.pond = target(['pond']);
    }
    if (pondRevision !== pond.revision) {
      write('waves', pond.surface);
      targets.pond.draw(() => {
        programs.slopes.use({ slope: 0.5 / pond.cell });
        g.cover();
      });
      pondRevision = pond.revision;
    }
    // The same surfaces are used in five passes. Place each body just once, furthest first.
    const shown: { far: number; values: Uniforms; from: number; count: number }[] = [];
    bodies.forEach((b, i) => {
      if (!b.murk) return;
      const { from, all, plain } = ranges[i],
        body = b.spot,
        far = Math.hypot(...cam.eye.map((v, k) => body[k] - v));
      const values = {
        body,
        pose: b.pose.flat(),
        murk: b.murk,
        soaked: [b.line, b.film, b.damp],
        close: b.close,
        covered: b.covered,
        cased: b.cased,
        layer: b.layer,
        which: b.which,
      };
      shown.push({ far, values, from, count: b.turning ? all : plain });
    });
    shown.sort((a, b) => b.far - a.far);
    const clear = () => {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    };
    const cast = (p: Program, settings: Uniforms) => {
      if (!shown.length) return;
      p.use(settings);
      surfaces.use(() => {
        for (const { values, count, from } of shown) {
          p.set(values);
          gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, from * 2);
        }
      });
    };
    // The outlines of the things, softened, for the light that comes round them, and the
    // things as the water sees them.
    if (shown.length || !bare) {
      // All four uses of 'seen' share this frame's uniforms.
      targets.mask.draw(() => {
        clear();
        cast(programs.seen, { ...now, only: 2 });
      });
      shrink('mask');
      gl.enable(gl.DEPTH_TEST);
      targets.mirrored.draw(() => {
        clear();
        cast(programs.seen, { only: 1, mirror: -1 });
        // Only the reflected colour is sampled. Let tile GPUs discard the depth.
        gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
      });
      shrink('mirrored');
      gl.disable(gl.DEPTH_TEST);
      bare = !shown.length;
    }
    // Waves move within a sheet. Only a new view changes its position or mark sizes.
    const same = (a: Camera, b: Camera) => a.pitch === b.pitch && a.eye.every((v, i) => v === b.eye[i]);
    if (!measured || !same(measured.cam, cam) || !same(measured.stood, stood)) {
      detail = nearest(cam) || [0, 0, 0, 0];
      const visible = same(cam, stood) ? visibleWater(cam, detail, pond) : null;
      targets.measure.draw(() => {
        if (visible) {
          // One reading per half row, including the centre of a two-row mark.
          const [, first, , height] = visible.marks;
          gl.viewport(2 * first, 0, 2 * height + 1, 1);
        }
        programs.measure.use(now);
        g.cover();
      });
      measured = { cam, stood, visible };
    }
    // Every patch of water, once.
    const finer = detail,
      { visible } = measured;
    for (const [name, sheet] of [
      ['wide', wide.corner],
      ['close', finer],
    ] as const) {
      const area = visible?.[name];
      if (!sheet[2] || area === null) continue;
      targets[name].draw(() => {
        if (area) gl.viewport(...area);
        programs.brew.use({ ...now, sheet });
        g.cover();
      });
    }
    // The camera moves over many pixels of one mark. Prepare its ink once
    // after the light and waves have been refreshed for this frame.
    const sheets = {
      ...now,
      wideAt: wide.corner,
      closeAt: finer,
      markOrigin: visible ? visible.marks.slice(0, 2) : [0, 0],
    };
    if (visible)
      targets.marks.draw(() => {
        const [, , width, height] = visible.marks;
        gl.viewport(0, 0, width, height);
        programs.prepare.use(sheets);
        g.cover();
      });
    // Then the page. First how far away the things are, so that nothing hidden is worked
    // out; then sky and water; then the things, through whatever water is over them; and
    // last the reeds, which are hidden by any thing they stand behind.
    const silent = (f: () => void) => {
      gl.colorMask(false, false, false, false);
      f();
      gl.colorMask(true, true, true, true);
    };
    g.page();
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    silent(() => cast(programs.seen, { only: 3, mirror: 1 }));
    gl.depthMask(false);
    const w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight;
    if (visible && (visible.fine || visible.distant) && w === cols * CELL && h === rows * CELL) {
      // Only the viewport changes. The print uses absolute pixel centres,
      // so these adjacent strips still make exactly one full-resolution page.
      const { fine, distant } = visible;
      const strip = (program: Program, y: number, height: number) => {
        if (!height) return;
        gl.viewport(0, y, w, height);
        program.use(sheets);
        g.cover();
      };
      strip(programs.fine, 0, fine);
      strip(programs.walk, fine, h - fine - distant);
      strip(programs.distant, h - distant, distant);
      gl.viewport(0, 0, w, h);
    } else {
      (visible ? programs.walk : programs.print).use(sheets);
      g.cover();
    }
    // The dry parts already wrote their depth. Only a nearer surface can change it.
    gl.depthMask(true);
    gl.depthFunc(gl.LESS);
    silent(() => cast(programs.seen, { only: 4 }));
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    cast(programs.drawn, { ...now, pixel });
    const L = plants.stroke,
      many = (strip: typeof strips.reeds, program: Program, n: number, count: number) => {
        program.use({
          ...now,
          pixel,
          page: height,
          stroke: L,
          pen: [Math.max(1, L * 0.0014), Math.max(2.6, L * 0.0052) * 1.62],
        });
        strip.use(() => gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, n, count));
      };
    many(strips.reeds, programs.reeds, REED_STRIP, plants.count);
    if (shot.night > 0) many(strips.flies, programs.flies, 4, plants.lights);
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH]);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.disable(gl.DEPTH_TEST);
  }
  return { g, resize, sky, draw };
}
