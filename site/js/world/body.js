// A thing afloat. The water under it holds it up: it rises and tips with the surface, and
// whatever it does pushes the surface back. These are heavy, waterlogged things on a still
// evening. Nothing overshoots, nothing jumps, and at rest they only breathe.
import {TAU,clamp,mix,rng,apply,across} from '../math.js';

const {sin,cos,min,max,exp,atan2}=Math;

// Yaw, lean and roll, in that order.
export function turned(yaw,lean,roll){
  const [cy,sy,cl,sl,cr,sr]=[cos(yaw),sin(yaw),cos(lean),sin(lean),cos(roll),sin(roll)];
  return [[cy*cr+sy*sl*sr,-cy*sr+sy*sl*cr,sy*cl],[cl*sr,cl*cr,-sl],[-sy*cr+cy*sl*sr,sy*sr+cy*sl*cr,cy*cl]];
}
// One wind over the water. Its time is the tide's, so it repeats with the day.
export const gust=(x,tide)=>sin(TAU*tide+7*x)+.3*sin(3*TAU*tide-16*x);

export class Body{
  y=0;vy=0;turn=[0,0,0];spin=[0,0,0];
  free={y:0,vy:0,turn:[0,0,0],spin:[0,0,0]};   // where the water alone would have it
  goal={y:0,turn:[0,0,0],calm:1,afloat:0};     // what is asked of it: see `ask` in site.js
  face=null;                                   // how it lies for whoever has come to it, and how far it has got
  line=0;film=0;damp=0;                        // heights above its middle: the waterline, how far water still runs, how far it is wet
  near=true;due=0;bob=0;close=0;murk=1;
  constructor(at,size,float,hull){Object.assign(this,{at,size,float,hull});this.chance=rng(Math.round(at[0]*917+at[2]*371+5e4))}
  step(pond,dt,time,wind){
    const {goal,size,float,free:f}=this,[x,,z]=this.at,r=float.r*size,loose=1-.88*goal.calm,{spring:k,drag:c}=float;
    const l=pond.at(x-r*.7,z),R=pond.at(x+r*.7,z),n=pond.at(x,z-r*.5),b=pond.at(x,z+r*.5),mean=(l+R+n+b)*.25;
    const up=goal.y+(mean*.8+.006*size*sin(time*.42+x*2+z))*loose*goal.afloat;
    // The further it has to go, the more gently it sets off.
    f.vy+=(clamp(up-f.y,-.40*size,.40*size)*k-f.vy*c)*dt;
    f.y+=f.vy*dt;
    const tilt=[
      goal.turn[0]+wind*.028*loose,
      goal.turn[1]+atan2(b-n,r)*.30*loose*goal.afloat+.009*sin(time*.37+x*3)*loose,
      goal.turn[2]+atan2(R-l,r*1.4)*.30*loose*goal.afloat+.011*sin(time*.31+z*2)*loose
    ];
    for(let i=0;i<3;i++){
      f.spin[i]+=(clamp(tilt[i]-f.turn[i],-.35,.35)*k-f.spin[i]*c)*dt;
      f.turn[i]+=f.spin[i]*dt;
    }
    this.lie(dt,time);
    this.soak(mean,dt);
    this.near=this.y+float.top*size>-.75;
    this.drip(pond,dt);
  }
  // What is still running off it falls back in drops along its edge.
  drip(pond,dt){
    const {size,float}=this,[x,,z]=this.at,wet=(this.film-this.line)/size;
    this.due+=max(0,wet-.02)*dt*46*min(1,max(0,this.y+float.top*size)/(.10*size));
    for(;this.due>1;this.due--){
      const [cx,cz,hx,hz]=float.slabs[0],e=this.chance()*4,u=this.chance()*2-1,side=e<2.6?-1:e<3.3?1:0;
      const px=cx+(side?u*hx:(e<3.65?-1:1)*(hx+.012)),pz=cz+(side?side*(hz+.012):u*hz),c=cos(this.turn[0]),s=sin(this.turn[0]);
      pond.press(x+(px*c+pz*s)*size,z+(-px*s+pz*c)*size,.040+.018*this.chance(),-.0024*(.5+this.chance()));
    }
  }
  // Between lying as the water has it and facing whoever has come to it. Then it only rises
  // and falls, and does not turn, so that it can be read.
  lie(dt,time){
    const {free:f,face,size,y,turn}=this,k=face?face.k:0;
    this.bob=k*.0035*size*sin(time*.42);
    this.y=k?mix(f.y,face.y,k)+this.bob:f.y;
    this.turn=f.turn.map((v,i)=>k?mix(v,face.turn[i],k):v);
    if(dt){this.vy=clamp((this.y-y)/dt,-.6,.6);this.spin=this.turn.map((v,i)=>clamp((v-turn[i])/dt,-1,1))}
  }
  // Where the water stands on it, how far up it is still running, and how far up it is
  // still dark with wet. The water goes down faster than the wet does.
  soak(level,dt){
    const line=this.line=level-this.y,fall=(v,slow,least)=>line>v?line:max(line+least*this.size,line+(v-line)*exp(-dt/slow));
    this.film=fall(this.film,1.15,0);this.damp=fall(this.damp,6.5,.035);
  }
  // At rest, at once.
  rest(){
    Object.assign(this.free,{y:this.goal.y,vy:0,turn:[...this.goal.turn],spin:[0,0,0]});
    this.lie(0,0);
    Object.assign(this,{vy:0,spin:[0,0,0],film:-1e3,damp:-1e3,due:0});this.soak(0,1);
  }
  // It goes on as it was, at another size.
  like(o){
    const k=this.size/o.size,f=o.free;
    Object.assign(this,{y:o.y*k,vy:o.vy*k,turn:o.turn,spin:o.spin,line:o.line*k,film:o.film*k,damp:o.damp*k,free:{...f,y:f.y*k,vy:f.vy*k}});
  }
  // The water, pointer and several drawing passes need the very same rotation.
  get pose(){
    const [yaw,lean,roll]=this.turn;
    if(this.yaw!==yaw||this.lean!==lean||this.roll!==roll){
      this.yaw=yaw;this.lean=lean;this.roll=roll;
      this.rotation=turned(yaw,lean,roll);
    }
    return this.rotation;
  }
  get spot(){return [this.at[0],this.y,this.at[2],this.size]}
  // From a place on it to a place in the world and back, a direction seen from it, and the
  // corners of its hull in the world.
  put(v){const {size,spot}=this;return apply(this.pose,v).map((p,i)=>spot[i]+p*size)}
  into(v){const {size,spot}=this;return across(this.pose,v.map((p,i)=>(p-spot[i])/size))}
  along(d){return across(this.pose,d)}
  corners([a,b,c,d,e,f]=this.hull){return Array.from({length:8},(_,k)=>this.put([k&1?b:a,k&2?d:c,k&4?f:e]))}
}
