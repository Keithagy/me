// Everything afloat: the four things, the two photographs that have come out of the album,
// and the water they lie in. Where each one is follows from where it should be on the page
// once you have arrived, so they are placed anew for every window.
import {FOCAL,camera} from './world/camera.js';
import {gust,Body} from './world/body.js';
import {Pond,STEP} from './world/pond.js';
import {THINGS,LOOSE,ALBUM,BRIEFCASE} from './things/index.js';
import {smooth} from './math.js';

const {min,max,abs,round}=Math;
const all=[...THINGS,...LOOSE],own=i=>i<THINGS.length?i:ALBUM;    // the photographs belong to the album
const SEAT=[0,1,0];

// `there` says which of the four have anything in them, `photos` which photographs there are.
export class Afloat{
  pond=new Pond();bodies=[];things=[];faces=[];late=0;trod=null;
  constructor(there,photos){this.there=all.map((_,i)=>i<THINGS.length?there[i]:there[ALBUM]&&photos[i-THINGS.length])}

  // `tip` is how far down you look from where you arrive.
  resize({w,h,ratio,narrow},tip){
    const cam=this.seat=camera(SEAT,tip,ratio),were=this.bodies;
    this.things=all.map(t=>({...t,...t.fit?.({w,h,narrow})}));
    this.bodies=[];this.solids=null;
    for(const [i,t] of this.things.entries()){
      let at,size;
      if(i<THINGS.length){
        const [x,y,wide]=t.at[+narrow],d=cam.out(x,y);
        at=[-d[0]/d[1],0,-d[2]/d[1]];
        // Nothing is as tall as the eye is high, so nothing stands in front of the far bank.
        size=min(wide*ratio*cam.on(at)[2]/FOCAL/t.wide,.95/t.tall);
      }else{
        const {at:[X,,Z],size:s}=this.bodies[ALBUM];
        at=[X+t.x*s*(narrow?.97:1),0,Z+t.z*s];size=s*t.size;
      }
      this.bodies.push(Object.assign(new Body(at,size,t.float,t.hull),{which:[0,1,2,3].map(k=>+(k===own(i))),cased:!!t.cased,layer:t.layer??0,covered:false,turning:false}));
    }
    // Where each can be read from, to whole pixels, so that what is written lands exactly
    // on its print. `down` is how far down you look at it, `mark` the middle of what is
    // written, `size` how large that is, and `scale` pixels to a length.
    this.faces=this.things.slice(0,THINGS.length).map(({face,turn,ride})=>{
      const {size,middle}=face,high=round(size[1]*face.scale),scale=high/size[1],wide=round(size[0]*scale*w/h/ratio);
      return {...face,ride,turn:[0,turn[1],0],scale,rect:[round(middle[0]-wide/2),round(middle[1]-high/2),wide,high]};
    });
    // A change of window is not an event out here. Everything carries on.
    were.forEach((o,i)=>this.bodies[i].like(o));
    this.pond.fresh=true;
    return !were.length;
  }
  // Whether a reed can grow here: not through a thing, and where there is little room, not
  // in front of one either.
  free=(x,z,narrow)=>{
    const across=(x,z)=>this.seat.on([x,0,z])[0];
    return this.bodies.slice(0,THINGS.length).every(({at:[X,,Z],hull,size})=>{
      const wide=hull[1]*size+.07,deep=hull[5]*size+.07;
      if(abs(x-X)<wide&&abs(z-Z)<deep)return false;
      return !narrow||z>=Z||across(x,z)<across(X-wide,Z)-.03||across(x,z)>across(X+wide,Z)+.03;
    });
  };
  // How far each of the four has come up, at a point in the walk.
  risen(s){return THINGS.map(({rises:[a,b]},i)=>this.there[i]*smooth(a,b,s))}
  // The lid of the briefcase opens on the way to it, and shuts on the way out.
  ajar=near=>2.25*smooth(.10,.82,near[BRIEFCASE]);

  // What is asked of each at this moment: how far up to be, how still to lie, and to face
  // whoever is `near`.
  ask(walked,near,calm){
    const up=this.risen(walked);
    this.bodies.forEach((b,i)=>{
      const {ride,under,turn}=this.things[i],k=up[own(i)],f=this.faces[i];
      // What has nothing in it stays on the bottom.
      b.goal=this.there[i]?{y:(ride-(1-k)*under)*b.size,turn,calm,afloat:k*k}:{y:-9*b.size,turn:[0,0,0],calm:1,afloat:0};
      b.face=f&&this.there[i]&&near[i]>0?{y:f.ride*b.size,turn:f.turn,k:near[i]}:null;
    });
  }
  // On the bottom nothing can be seen of them.
  sink(){this.bodies.forEach((b,i)=>{const {ride,under}=this.things[i];b.murk=this.there[i]?smooth(.004,.12,b.y/b.size-ride+under):0})}
  // Everything where it would come to rest, on flat water: for moving about while time
  // stands still, or when motion is not wanted.
  still(walked,near,eye){
    this.ask(walked,near,.9);
    // With reduced motion the same flat water can stay on the graphics card.
    if(!this.pond.flat)this.pond.clear();
    for(const b of this.bodies)b.rest();
    this.trod=eye[2];
  }
  live(dt,{walked,near,eye,walking,clock,tide}){
    this.ask(walked,near,0);
    // Walking pushes the water ahead of you.
    const [x,y,z]=eye,went=z-(this.trod??z);
    this.trod=z;
    if(walking&&abs(went)<.4&&y<1.2)this.pond.press(x,z+.42,.17,-max(-.004,min(.004,went*.06)));
    for(this.late=min(this.late+dt,.05);this.late>=STEP;this.late-=STEP){
      for(const b of this.bodies)b.step(this.pond,STEP,clock,gust(b.at[0]*.3,tide));
      this.pond.step(this.bodies);
    }
  }
  // Which of the four is on a line of sight, or -1. `out(x,y)` is that line.
  hit(eye,d,near){
    // A finger sends several rays through one view. Only turning the album's pages
    // flat or opening the case changes the shapes in their own coordinates.
    const flat=near[ALBUM],ajar=this.ajar(near);
    if(!this.solids||flat!==this.flat||ajar!==this.lid){
      this.solids=this.things.map((t,i)=>{
        const parts=t.solids(t,flat,ajar),radius=max(...parts.map(p=>p.radius))*this.bodies[i].size;
        return {parts,radius};
      });
      this.flat=flat;this.lid=ajar;
    }
    // Where the water is, and the little way you can see into it.
    let best=d[1]<0?(eye[1]+.028)/-d[1]:Infinity,which=-1;
    const [dx,dy,dz]=d,dd=dx*dx+dy*dy+dz*dz;
    for(let i=0;i<this.bodies.length;i++){
      if(!this.there[i])continue;
      // The nearest point on the visible ray must be within reach of the thing.
      const b=this.bodies[i],{parts,radius}=this.solids[i],x=b.at[0]-eye[0],y=b.y-eye[1],z=b.at[2]-eye[2];
      const at=min(best,max(0,(x*dx+y*dy+z*dz)/dd));
      if((x-at*dx)**2+(y-at*dy)**2+(z-at*dz)**2>radius*radius)continue;
      const o=b.into(eye),q=b.along(d);
      for(const solid of parts){const t=solid(o,q)*b.size;if(t<best){best=t;which=own(i)}}
    }
    return which;
  }
}
