// The hour. One day lasts five minutes, the time the meteor takes to cross, and
// everything that depends on the light or the tide is worked out here, once.
import { TAU, mix, smooth } from '../math.ts';

export const DAY = 300;
export const HORIZON = 0.68; // where it is on the landing page
export const SUN = 0.665; // where the sun goes down
export const MOON = 0.0306; // how large the moon is at most, from its middle to its rim

// The sun's way round: seconds, angle, speed. Matching speeds hide the seam.
const arc = [
  [0, -0.25, 0.007],
  [55, 0, 0.005],
  [132, Math.PI / 2, 0.022],
  [206, Math.PI, 0.023],
  [247, Math.PI * 1.5, 0.039],
  [DAY, TAU - 0.25, 0.007],
];
function orbit(seconds: number) {
  let i = 1;
  while (seconds > arc[i][0]) i++;
  const [a, x, dx] = arc[i - 1],
    [b, y, dy] = arc[i],
    t = (seconds - a) / (b - a),
    s = 1 - t;
  return mix(x, y, t * t * (3 - 2 * t)) + (b - a) * s * t * (s * dx - t * dy);
}

// `calm` slows what is quicker than the day, by whole numbers of laps.
export function hour(elapsed: number, ratio: number, calm: boolean) {
  const phase = ((12 + elapsed) % DAY) / DAY,
    u = (phase + 1 - 12 / DAY) % 1,
    angle = orbit(u * DAY),
    height = -Math.sin(angle),
    moon = height < 0;
  const daylight = smooth(0.2, 1, height);
  // Both travel from east to west. The moon clears the far bank just after twilight, which
  // leaves the water without a glint for a moment.
  const sunY = HORIZON - (moon ? 0.45 * (-height - 0.13) : 0.48 * height);
  const solar = moon ? smooth(0.13, 0.35, -height) : smooth(0, 0.13, height) * (0.52 + 0.4 * daylight);
  const meteor = 0.18 + 0.815 * phase * (1.15 - 0.15 * phase),
    envelope = smooth(0, 0.04, phase) * smooth(1, 0.91, phase);
  return {
    daylight,
    moon,
    solar,
    sunY,
    night: 0.38 * (1 - daylight) + 0.45 * smooth(0.18, -0.48, height) + 0.17 * smooth(0, -1, height),
    sunX: 0.5 + (moon ? -0.21 : 0.17) * Math.cos(angle),
    horizonX: 0.5 + 0.17 * Math.cos(angle),
    radius: (ratio > 1 ? 1 : 2 / 3) * (moon ? MOON : 0.045),
    reflection: solar * mix(0.32, 1, smooth(0.18, 0.58, sunY)) * (moon ? 0.64 : 1.09),
    afterglow: 1 - smooth(0, 0.31, Math.abs(height)),
    stars: smooth(0.04, -0.74, height),
    starDrift: -0.09 * Math.cos(angle),
    meteor,
    envelope,
    fade: envelope * smooth(0.99, 0.77, meteor),
    // The birds go to roost at night.
    roost: smooth(0.17, -0.42, height),
    flight: u * (calm ? 8 : 20) + 0.145 + (calm ? 3.2 : 0),
    banking: TAU * (u + 0.145 / 4 + (calm ? 0.8 : 0)),
    tide: u * (calm ? 10 : 20),
  };
}

export type Light = ReturnType<typeof hour>;
