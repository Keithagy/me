import { gust, type Body } from './body.ts';
import { STEP, type Pond } from './pond.ts';

export interface Motion {
  walked: number;
  near: number[];
  eye: number[];
  walking: boolean;
  clock: number;
  tide: number;
}

export interface Floating {
  pond: Pond;
  bodies: Body[];
}
interface Timing {
  late: number;
  trod: number | null;
}

const { abs, max, min } = Math;
export const MAX_TICKS = 3;
export type Push = Parameters<Pond['press']>;
export type Plan = Pick<Motion, 'clock' | 'tide'> & { ticks: number; pushes: Push[] };

// The camera can move several times between two wave steps. Keep every push
// in order, including a change of direction, but send nothing until a tick is due.
export function plan(
  state: Timing,
  dt: number,
  { eye, walking, clock, tide }: Motion,
  pushes: Push[],
): Plan {
  const [x, y, z] = eye,
    went = z - (state.trod ?? z);
  state.trod = z;
  if (walking && went && abs(went) < 0.4 && y < 1.2)
    pushes.push([x, z + 0.42, 0.17, -max(-0.004, min(0.004, went * 0.06))]);
  let ticks = 0;
  for (state.late = min(state.late + dt, MAX_TICKS * STEP); state.late >= STEP; state.late -= STEP)
    ticks++;
  return { ticks, pushes, clock, tide };
}

export function integrate(state: Floating, { ticks, pushes, clock, tide }: Plan) {
  for (const push of pushes) state.pond.press(...push);
  for (let i = 0; i < ticks; i++) {
    for (const b of state.bodies) b.step(state.pond, STEP, clock, gust(b.at[0] * 0.3, tide));
    state.pond.step(state.bodies);
  }
}

export function advance(state: Floating & Timing, dt: number, motion: Motion) {
  integrate(state, plan(state, dt, motion, []));
}
