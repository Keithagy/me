// The hour. One day lasts five minutes, the time the meteor takes to cross, and
// everything that depends on the light or the tide is worked out here, once.
import {TAU,mix,smooth} from '../math.js';

export const DAY=300;
export const HORIZON=.68;   // where it is on the landing page
export const SUN=.665;      // where the sun goes down

// The sun's way round: seconds, angle, speed. Matching speeds hide the seam.
const arc=[[0,-.25,.007],[55,0,.005],[132,Math.PI/2,.022],[206,Math.PI,.023],[247,Math.PI*1.5,.039],[DAY,TAU-.25,.007]];
function orbit(seconds){
  let i=1;
  while(seconds>arc[i][0])i++;
  const [a,x,dx]=arc[i-1],[b,y,dy]=arc[i],t=(seconds-a)/(b-a),s=1-t;
  return mix(x,y,t*t*(3-2*t))+(b-a)*s*t*(s*dx-t*dy);
}

// `calm` slows what is quicker than the day, by whole numbers of laps.
export function hour(elapsed,ratio,calm){
  const phase=(12+elapsed)%DAY/DAY,u=(phase+1-12/DAY)%1,angle=orbit(u*DAY),height=-Math.sin(angle),moon=height<0;
  const daylight=smooth(.20,1,height);
  // Both travel from east to west. The moon clears the far bank just after twilight, which
  // leaves the water without a glint for a moment.
  const sunY=HORIZON-(moon?.45*(-height-.13):.48*height);
  const solar=moon?smooth(.13,.35,-height):smooth(0,.13,height)*(.52+.4*daylight);
  const meteor=.18+.815*phase*(1.15-.15*phase),envelope=smooth(0,.04,phase)*smooth(1,.91,phase);
  return {
    daylight,moon,solar,sunY,
    night:.38*(1-daylight)+.45*smooth(.18,-.48,height)+.17*smooth(0,-1,height),
    sunX:.5+(moon?-.21:.17)*Math.cos(angle),horizonX:.5+.17*Math.cos(angle),
    radius:(ratio>1?.045:.03)*(moon?.68:1),
    reflection:solar*mix(.32,1,smooth(.18,.58,sunY))*(moon?.64:1.09),
    afterglow:1-smooth(0,.31,Math.abs(height)),
    stars:smooth(.04,-.74,height),starDrift:-.09*Math.cos(angle),
    meteor,envelope,fade:envelope*smooth(.99,.77,meteor),
    // The birds go to roost at night.
    roost:smooth(.17,-.42,height),flight:u*(calm?8:20)+.145+(calm?3.2:0),banking:TAU*(u+.145/4+(calm?.8:0)),
    tide:u*(calm?10:20)
  };
}
