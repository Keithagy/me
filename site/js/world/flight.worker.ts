// The flock only depends on the hour and the shape of the sky.
import { Flock, flockRows } from './flock.ts';
import type { Light } from './day.ts';
import type { Landscape } from './land.ts';

export type SkySize = Pick<Landscape, 'cols' | 'rows' | 'ratio'>;
export type SkyRequest = { shot: Light };
export type SkyResult = Pick<ReturnType<typeof Flock>, 'ink' | 'shadow'>;
type Message =
  | { module: WebAssembly.Module }
  | { land: SkySize }
  | (SkyRequest & { buffers: ArrayBuffer[]; epoch: number });

let flock: ReturnType<typeof Flock>, visible: Float32Array<ArrayBuffer>;
self.onmessage = ({ data }: MessageEvent<Message>) => {
  if ('module' in data) {
    flock = Flock(data.module);
    return;
  }
  if ('land' in data) {
    flock.resize(data.land);
    visible = flock.ink.subarray(0, 4 * data.land.cols * flockRows(data.land.rows));
    return;
  }
  const { shot, buffers, epoch } = data;
  flock.fly(shot);
  const [ink, shadow] = [visible, flock.shadow].map((field, i) => {
    if (buffers[i]?.byteLength !== field.byteLength) buffers[i] = new ArrayBuffer(field.byteLength);
    const copy = new Float32Array(buffers[i]);
    copy.set(field);
    return copy;
  });
  const result: SkyResult = { ink, shadow };
  postMessage({ ...result, buffers, epoch }, { transfer: buffers });
};
