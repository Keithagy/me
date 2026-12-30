// The one camera. Lengths are in units of the eye's height above the water: x is to
// the right, y is up, and z is away from us.
//
// It always faces the far bank, so wherever you go the horizon is the same horizon and
// every row of the water is level. And because the eye is 1 above the water, anything
// lower than that stays below the horizon from everywhere.
import {dot} from '../math.js';

export const FOCAL=1.2;
export const REST=Math.atan(.18/FOCAL);   // how far down the horizon is on the page when you look straight ahead
export const HOME=[0,1,-1.5];             // where the landing page is seen from

export function camera(eye,pitch,ratio){
  const a=REST-pitch,c=Math.cos(a),s=Math.sin(a),side=[1,0,0],ahead=[0,s,c],over=[0,c,-s];
  return {
    eye,pitch,side,ahead,over,focal:FOCAL,
    // From a point on the page (0 to 1 each way, from the top left) to a direction, and back
    // from a place to a point on the page and how far ahead it is.
    out(x,y){const p=(x-.5)*ratio,q=.5-y,n=Math.hypot(p,q,FOCAL);return [0,1,2].map(i=>(side[i]*p+over[i]*q+ahead[i]*FOCAL)/n)},
    on(place){const r=place.map((v,i)=>v-eye[i]),Z=dot(ahead,r);return [.5+FOCAL*dot(side,r)/(Z*ratio),.5-FOCAL*dot(over,r)/Z,Z]}
  };
}

// The part of the page that a box can touch, given its eight corners. Whatever of it is
// behind us is cut off first. Nothing if all of it is.
export function bounds(cam,corners){
  const NEAR=.05,seen=corners.map(cam.on),x=[],y=[],reach=([a,b])=>{x.push(a);y.push(b)};
  for(let k=0;k<8;k++){
    if(seen[k][2]>=NEAR)reach(seen[k]);
    for(const j of [k^1,k^2,k^4])if(seen[k][2]<NEAR&&seen[j][2]>NEAR){
      const t=(NEAR-seen[k][2])/(seen[j][2]-seen[k][2]);
      reach(cam.on(corners[k].map((v,i)=>v+(corners[j][i]-v)*t)));
    }
  }
  return x.length?[Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)]:null;
}
