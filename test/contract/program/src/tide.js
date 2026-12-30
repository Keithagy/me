// When the water is high.
const HOURS=12.42;

// How high it is, from 0 to 1, so many hours after it was highest.
export function tide(hours){
  const turn=hours/HOURS*2*Math.PI;
  return .5+.5*Math.cos(turn);
}

export const high=tide(0);
export const low=tide(HOURS/2);
console.log(high>low?'<ebb>':'flood');
