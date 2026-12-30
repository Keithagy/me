// Pictures drawn in code. Someone writes `vec3 picture(vec2 p)`, and it runs on the
// television or among the writing about a program.
import { samples } from '../math.ts';
import { GPU, shader } from './gpu.ts';
import screen from './shaders/screen.glsl';

// What it is given, by name: see screen.glsl. An error counts lines from the writer's first.
export const picture = (draw: string) =>
  shader(
    screen,
    '#line 1\n' + draw,
    'void main(){color=vec4(max(picture(gl_FragCoord.xy*px-frame),0.),1.);}',
  );
export const undrawn = (name: string, error: unknown) =>
  console.error(
    'The picture of “' +
      name +
      '” could not be drawn. The numbers are lines of its glsl block.\n' +
      (error instanceof Error ? error.message : String(error)),
  );

// A recording that comes with no picture has a line of light that trembles with it.
export const trembling = `vec3 picture(vec2 p){
  float y=loud*bell(p.x*1.1)*(.34*sin(p.x*7.+time*1.9)+.24*sin(p.x*13.-time*2.7)+.12*sin(p.x*31.+time*5.));
  float d=abs(p.y-.10-y),width=mix(.07,.010,near)+px;
  return vec3(1.,.86,.62)*(bell(d/width)+.20*bell(d*5.))*mix(.25,1.,bell(p.x*.9));
}`;
// A photograph or a film, as large as fits.
export const shown = `vec3 picture(vec2 p){
  vec2 q=p/(frame*cover);
  return max(abs(q.x),abs(q.y))>1.?vec3(0.):texture(feed,vec2(q.x,-q.y)*.5+.5).rgb;
}`;

// Draw a single picture at a given size and time.
export function glPicture(draw: string, name: string) {
  const el = document.createElement('canvas'),
    gl = el.getContext('webgl2', { preserveDrawingBuffer: true, powerPreference: 'low-power' });
  let g: ReturnType<typeof GPU>,
    program: ReturnType<ReturnType<typeof GPU>['program']> | null = null;
  if (gl)
    try {
      g = GPU(gl);
      program = g.program(picture(draw)).check();
      g.texture('grit', { format: 'R16F', w: 256, h: 256, data: samples, wrap: 'REPEAT' });
      g.texture('feed', { w: 1, h: 1 });
    } catch (error) {
      program = null;
      undrawn(name, error);
    }
  function paint(
    w: number,
    h: number,
    time: number,
    loud: number,
    near: number,
    px: number,
    x: number,
    y: number,
  ) {
    if (!program) return false;
    if (el.width !== w || el.height !== h) {
      el.width = w;
      el.height = h;
    }
    g.page();
    program.use({ time, loud, near, px, frame: [x, y], cover: [1, 1] });
    g.cover();
    return true;
  }
  return { el, paint, stop: () => gl?.getExtension('WEBGL_lose_context')?.loseContext() };
}

// One among the writing about a program. It has a small canvas of its own, and only moves
// while it is in sight.
export function Live(draw: string, name: string, drawn?: (() => void) | null) {
  const { el, paint, stop } = glPicture(draw, name);
  let frame = 0,
    on = false,
    seen = true,
    stopped = false;
  function step(ms: number) {
    const fine = Math.min(2, devicePixelRatio),
      w = Math.round(el.clientWidth * fine),
      h = Math.round(el.clientHeight * fine),
      s = Math.min(w, h);
    if (!s) return;
    if (el.width !== w || el.height !== h) {
      el.width = w;
      el.height = h;
    }
    if (paint(w, h, ms / 1000, 0.2, 1, 2 / s, w / s, h / s) === false) return;
    drawn?.();
    drawn = null;
    if (on && seen) frame = requestAnimationFrame(step);
  }
  const redraw = () => {
    if (!stopped) {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(step);
    }
  };
  const run = (v: boolean) => {
    on = v;
    redraw();
  };
  const watch = new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    redraw();
  });
  watch.observe(el);
  redraw();
  return {
    el,
    run,
    stop() {
      if (stopped) return;
      stopped = true;
      on = false;
      cancelAnimationFrame(frame);
      watch.disconnect();
      stop();
    },
  };
}
