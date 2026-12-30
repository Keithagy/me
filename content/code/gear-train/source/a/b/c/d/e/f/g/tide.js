// The height of the water, from a few waves that never quite agree.
export function tide(hours,waves){
  return waves.reduce((h,{high,period,late})=>h+high*Math.cos((hours-late)/period*2*Math.PI),0);
}
