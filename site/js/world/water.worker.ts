// The water and the bodies advance together. Only the surface and the poses
// visible from the camera need to travel back to the main thread.
import { Pond } from './pond.ts';
import { Body } from './body.ts';
import { integrate, type Floating, type Plan } from './advance.ts';

type Goal = Pick<Body, 'goal' | 'face'>;
type Shape = Pick<Body, 'at' | 'size' | 'float' | 'hull'>;
type Pose = Pick<Body, 'free' | 'vy' | 'spin' | 'line' | 'film' | 'damp'>;
export type Restart = { resize: Shape[] } | { rest: { goals: Goal[] } };
export type WaterStep = Plan & { goals: Goal[]; previous?: WaterStep };
export type WaterRequest = { step: WaterStep };
export type WaterResult = { surface: Float32Array<ArrayBuffer>; bodies: Pose[]; revision: number };
type Message =
  | { module: WebAssembly.Module }
  | Restart
  | (WaterRequest & { epoch: number; buffers: ArrayBuffer[] });

let state: Floating;
function apply(step: WaterStep) {
  if (step.previous) apply(step.previous);
  step.goals.forEach((goal, i) => Object.assign(state.bodies[i], goal));
  integrate(state, step);
}

self.onmessage = ({ data }: MessageEvent<Message>) => {
  if ('module' in data) {
    state = { pond: new Pond(data.module), bodies: [] };
    return;
  }
  if ('resize' in data) {
    state.bodies = data.resize.map(({ at, size, float, hull }, i) => {
      const next = new Body(at, size, float, hull);
      if (state.bodies[i]) next.like(state.bodies[i]);
      return next;
    });
    state.pond.fresh = true;
    return;
  }
  const { pond, bodies } = state;
  if ('rest' in data) {
    data.rest.goals.forEach((goal, i) => Object.assign(bodies[i], goal));
    if (!pond.flat) pond.clear();
    for (const body of bodies) body.rest();
    return;
  }
  const { step, epoch, buffers } = data;
  apply(step);
  buffers[0] ??= new ArrayBuffer(pond.surface.byteLength);
  const surface = new Float32Array(buffers[0]);
  surface.set(pond.surface);
  const result: WaterResult = {
    surface,
    revision: pond.revision,
    bodies: bodies.map(({ vy, spin, free, line, film, damp }) => ({ vy, spin, free, line, film, damp })),
  };
  postMessage({ ...result, buffers, epoch }, { transfer: buffers });
};
