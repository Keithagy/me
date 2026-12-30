// A phone can move the camera without waiting for the next wave or wingbeat.
// There is at most one job running per worker and one waiting to replace it.
// After a field has been uploaded, send its storage back for the next one.
import sky from '../world/flight.worker.ts?worker';
import water from '../world/water.worker.ts?worker';
import type { SkyRequest, SkyResult, SkySize } from '../world/flight.worker.ts';
import type { Restart, WaterRequest, WaterResult, WaterStep } from '../world/water.worker.ts';
import type { Light } from '../world/day.ts';
import { MAX_TICKS, plan, type Motion, type Push } from '../world/advance.ts';
import type { Afloat } from '../afloat.ts';

function thread<Request, Result, Setup>(source: string, module: WebAssembly.Module) {
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  type Reply = Result & { epoch: number; buffers: ArrayBuffer[] };
  let worker: Worker | undefined,
    busy = false,
    next: Request | undefined,
    result: Reply | undefined,
    spare: ArrayBuffer[] | undefined,
    epoch = 0;
  function stop() {
    worker?.terminate();
    worker = undefined;
    result = undefined;
    next = undefined;
  }
  function run(data: Request) {
    if (busy) {
      next = data;
      return;
    }
    busy = true;
    const buffers = spare || [];
    worker?.postMessage({ ...data, epoch, buffers }, buffers);
    spare = undefined;
  }
  try {
    worker = new Worker(url);
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      busy = false;
      if (result) spare = result.buffers;
      if (data.epoch === epoch) result = data;
      else spare = data.buffers;
      if (next) {
        run(next);
        next = undefined;
      }
    };
    worker.onerror = stop;
    worker.postMessage({ module });
  } catch {
    stop();
    return;
  } finally {
    URL.revokeObjectURL(url);
  }
  return {
    get running() {
      return !!worker;
    },
    get queued() {
      return next;
    },
    run,
    stop,
    take() {
      const data = result;
      if (data) {
        spare = data.buffers;
        result = undefined;
      }
      return data;
    },
    // A previous view may still be on the way when the phone turns.
    reset(data: Setup) {
      epoch++;
      next = undefined;
      result = undefined;
      worker?.postMessage(data);
    },
  };
}

// Retain each queued tick's goals and clock, up to the same catch-up limit
// as the synchronous simulation. Only the last surface needs to come back.
function queue(step: WaterStep, previous?: WaterStep) {
  let left = MAX_TICKS - step.ticks;
  while (previous && left > 0) {
    previous.ticks = Math.min(previous.ticks, left);
    left -= previous.ticks;
    step.previous = previous;
    step = previous;
    previous = previous.previous;
  }
  delete step.previous;
}

const goals = (afloat: Afloat) => afloat.bodies.map(({ goal, face }) => ({ goal, face }));
export function parallel(birds?: WebAssembly.Module, waves?: WebAssembly.Module) {
  if (!birds || !waves || !window.Worker) return;
  const air = thread<SkyRequest, SkyResult, { land: SkySize }>(sky, birds);
  const sea = thread<WaterRequest, WaterResult, Restart>(water, waves);
  if (!air || !sea) {
    air?.stop();
    sea?.stop();
    return;
  }
  let pushes: Push[] = [];
  return {
    resize({ cols, rows, ratio }: SkySize, afloat: Afloat) {
      air.reset({ land: { cols, rows, ratio } });
      sea.reset({
        resize: afloat.bodies.map(({ at, size, float, hull }) => ({ at, size, float, hull })),
      });
    },
    rest(afloat: Afloat) {
      pushes = [];
      sea.reset({ rest: { goals: goals(afloat) } });
    },
    get flying() {
      return air.running;
    },
    fly(shot: Light) {
      air.run({ shot });
      return air.take();
    },
    live(afloat: Afloat, dt: number, motion: Motion) {
      if (!sea.running) {
        for (const push of pushes) afloat.pond.press(...push);
        pushes.length = 0;
        return afloat.live(dt, motion);
      }
      afloat.ask(motion.walked, motion.near, 0);
      const result = sea.take();
      if (result) {
        result.bodies.forEach((pose, i) => Object.assign(afloat.bodies[i], pose));
        afloat.pond.surface.set(result.surface);
        afloat.pond.revision = result.revision;
        afloat.pond.flat = false;
      }
      const due = plan(afloat, dt, motion, pushes);
      if (due.ticks) {
        const step: WaterStep = { ...due, goals: goals(afloat) };
        if (sea.queued) queue(step, sea.queued.step);
        sea.run({ step });
        pushes = [];
      }
      // Facing the reader follows the camera even between wave steps.
      for (const b of afloat.bodies) b.lie(0, motion.clock);
    },
  };
}
