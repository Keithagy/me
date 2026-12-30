// Where you are. Scrolling walks out over the water and tips the view down. Going to a
// thing is a passage: everything stays where it is, and you go round to where it can be
// read, square to it and level with it. All the thing does is to lie still for you.
import {clamp,mix,unit,smooth,add,apply,path} from './math.js';
import {FOCAL,HOME,REST,camera} from './world/camera.js';
import {turned} from './world/body.js';

const {min,max,abs,exp,hypot,sin,atan,PI}=Math;
export const LENGTH=1.12;                          // of the walk, in screens
export const TIP=REST+atan(.285/FOCAL);            // how far down you look at the end of it
const tilt=path([[0,0],[.5,TIP*.52],[1,TIP],[LENGTH,TIP]]),wade=path([[0,HOME[2]],[.5,HOME[2]*.40],[1,0],[LENGTH,0]]);
const STEPS=48,WATER=-1;
// How far along you are follows from one number that sets off promptly and settles slowly.
const settle=p=>p*p*(6-8*p+3*p*p),bow=(a,b,c,k)=>a.map((v,i)=>(1-k)*(1-k)*v+2*k*(1-k)*c[i]+k*k*b[i]);

export class Journey{
  at=0;lean=0;idle=0;          // how far you have walked, the opening lean, and its clock
  here=WATER;                  // the thing you are in front of, or on the way to
  passage=null;near=[0,0,0,0]; // and how far each of them has turned to face you
  closer=null;                 // leaning in to look at one picture
  view=null;speed=[0,0,0,0];
  constructor(afloat){this.afloat=afloat}
  get walked(){return clamp(this.at+this.lean,0,LENGTH)}
  get still(){return hypot(...this.speed)<.01}
  camera(eye,pitch){return camera(eye,pitch,this.ratio)}
  // Where you would stand on the water, had you not gone up to anything.
  get stood(){return this.camera([0,1,wade(this.walked)],tilt(this.walked))}

  face(i){return {...this.afloat.faces[i],...this.closer}}
  // Where to stand so that what is written on a thing is exactly where it should be on the
  // page. It floats, and you float with it.
  stand(i){
    if(i===WATER)return {eye:[0,1,wade(this.walked)],pitch:tilt(this.walked)};
    const {down,ride,turn,mark,scale,rect:[x,y,wide,high]}=this.face(i),b=this.afloat.bodies[i],{w,h,ratio}=this,far=FOCAL*h*b.size/scale;
    const right=((x+wide/2)/w-.5)*ratio*far/FOCAL,up=(.5-(y+high/2)/h)*far/FOCAL,pitch=REST+down,{side,over,ahead}=this.camera([0,0,0],pitch);
    const middle=add([b.at[0],ride*b.size+b.bob,b.at[2]],apply(turned(...turn),mark),b.size);
    return {eye:add(add(add(middle,ahead,-far),side,-right),over,-up),pitch,middle};
  }
  // Another window. Whoever was on the way has arrived.
  resize({w,h,ratio}){
    Object.assign(this,{w,h,ratio,closer:null});
    this.jump(this.here);
  }
  jump(to){
    this.here=to;this.passage=null;this.near=this.near.map((_,i)=>+(i===to));this.speed=[0,0,0,0];
    const {eye,pitch}=this.stand(to);
    this.view=this.camera(eye,pitch);
  }
  go(to){
    const from=this.here,{eye,pitch}=this.view,end=this.stand(to),between=from!==to&&from!==WATER&&to!==WATER;
    // The path is even to the eye: slow close to things, faster far from them. From one
    // thing to another it rises a little over the water.
    const marks=[from!==to&&from!==WATER&&this.stand(from).middle,end.middle].filter(Boolean),middle=eye.map((v,i)=>(v+end.eye[i])/2);
    if(between){middle[1]=max(eye[1],end.eye[1])+.60;middle[2]=min(eye[2],end.eye[2])-.16}
    this.here=to;
    const apart=(a,b)=>hypot(...a.map((v,i)=>v-b[i])),way=[0];
    for(let i=1,p=eye;i<=STEPS;i++){
      const q=bow(eye,end.eye,middle,i/STEPS);
      way.push(way.at(-1)+apart(p,q)/max(.16,min(...marks.map(m=>apart(q,m)))));p=q;
    }
    const all=way.at(-1)||1;
    this.passage={t:0,eye:[...eye],pitch,middle,way:way.map(v=>v/all),near:[...this.near],speed:[...this.speed],
      long:min(2.9,max(from===to?.75:1.7,1.05+.50*way.at(-1)+.5*abs(end.pitch-pitch)))};
  }
  // Moves the view on. Says whether that is where the passage ends.
  look(dt){
    const {passage:p,here,view:was}=this,end=this.stand(here);
    let {eye,pitch}=end,arrived=false;
    if(p){
      p.t+=dt;
      const s=min(1,p.t/p.long),e=min(1,settle(s)),rest=p.t*exp(-p.t*5)*(1-e),i=max(1,p.way.findIndex(v=>v>=e)),[a,b]=[p.way[i-1],p.way[i]],k=(i-1+unit((e-a)/max(1e-6,b-a)))/STEPS;
      eye=bow(p.eye,end.eye,p.middle,k).map((v,j)=>v+p.speed[j]*rest);
      pitch=mix(p.pitch,end.pitch,e)+p.speed[3]*rest;
      // What you leave goes back to the waves. What you come to lies still for you.
      this.near=p.near.map((v,j)=>mix(v,+(j===here),smooth(0,j===here?.90:.72,s)));
      if(arrived=s>=1)this.passage=null;
    }
    this.speed=dt?[...eye.map((v,i)=>(v-was.eye[i])/dt),(pitch-was.pitch)/dt]:[0,0,0,0];
    this.view=this.camera(eye,pitch);
    return arrived;
  }
  // Follows the scroll to `to`. While something is open, the walk waits where it is.
  walk(dt,to,calm){
    const busy=this.here!==WATER||this.passage;
    if(this.here!==WATER)this.at+=(LENGTH-this.at)*(calm?1:1-exp(-dt*3));
    // A light spring removes the wheel's steps.
    if(!busy)this.at=calm||abs(to-this.at)<.0003?to:this.at+(to-this.at)*(1-exp(-dt*7.5));
    // Left alone, the view leans once. Whoever has already scrolled needs no invitation.
    const delay=5,end=delay+6.5;
    if(this.idle>=end&&!this.lean)return;
    if(busy||calm||this.at>.01||to>0){
      this.idle=end;
      this.lean-=this.lean*(1-exp(-dt*5));return
    }
    this.idle+=dt;
    const wish=this.idle>delay&&this.idle<end?.34*sin(PI*smooth(delay,end,this.idle))**2:0;
    this.lean+=(wish-this.lean)*(1-exp(-dt*9));
    if(this.lean<.0004)this.lean=0;
  }
}
