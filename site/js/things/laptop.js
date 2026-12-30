// The laptop: programs.
import {add} from '../math.js';
import {Shape,VERTEX,block} from './mesh.js';

const {sin,cos,min,max}=Math;
export const LEANS=.27;                              // how far back its screen leans
export const HINGE=[0,.026,.125],SIZE=[.285,.195];   // where it folds, and half the size of the lid
export const TUBE=[.262,.170];                       // half the size of the screen
export const KEYS=[.252,-.030,.098],PAD=[.085,-.1885,.0465]; // half as wide, where, and half as deep
// A place on the screen, from its middle: across, and up along it.
export const onScreen=(a,b)=>[a,HINGE[1]+(b+SIZE[1])*cos(LEANS)+.007*sin(LEANS),HINGE[2]+(b+SIZE[1])*sin(LEANS)-.007*cos(LEANS)];

function shape(){
  const s=new Shape(),c=cos(LEANS),n=sin(LEANS),y=.024;
  s.box('METAL',[0,.012,-.070],[SIZE[0],.012,.192],.005,{open:'y+'});
  s.top('DECK',[.005-SIZE[0],-.257],[SIZE[0]-.005,.117],y);          // the keys are drawn on it
  s.turned('METAL',[-.262,.022,.120],[.262,.022,.120],()=>.017,1,10);
  // The lid is made lying in its own plane and then stood up.
  const from=s.data.length,z=.007,face=(part,[u,v],z)=>s.plate(part,[-u,-v,z],[2*u,0,0],[0,2*v,0],[0,0,1]);
  s.box('METAL',[0,0,0],[...SIZE,z],.004,{open:'z+'});
  face('BEZEL',SIZE.map(v=>v-.004),z);face('SCREEN',TUBE,z+.0006);
  const up=v=>[v[0],v[1]*c+v[2]*n,v[1]*n-v[2]*c],stride=VERTEX.reduce((a,b)=>a+b),d=s.data;
  for(let i=from;i<d.length;i+=stride)for(let j=0;j<4;j++){
    const v=d.slice(i+j*3,i+j*3+3);
    (j?up(v):add(HINGE,up([v[0],v[1]+SIZE[1],v[2]]))).forEach((x,k)=>{d[i+j*3+k]=x});
  }
  return s;
}

const lean=-.09,lid=[0,HINGE[1]+SIZE[1]*cos(LEANS),HINGE[2]+SIZE[1]*sin(LEANS)];
export default {
  shape,section:1,
  at:[[.600,.470,.200],[.715,.475,.46]],wide:.60,tall:.415,
  turn:[0,lean,.035],ride:.004,under:.46,rises:[.18,.72],hull:[-.29,.29,-.01,.42,-.27,.25],
  float:{r:.26,top:.40,spring:3.8,drag:3.6,slabs:[[0,-.07,.285,.192,0,.024],[0,.178,.285,.055,.02,.40]]},
  fit({w,h,narrow}){
    // On a narrow page the window shows only the middle of a wider screen, from its top.
    const [a,b]=TUBE,side=max(14,w*.028),top=h*(narrow?.16:.10),H=h*(narrow?1:.90)-top;
    const scale=narrow?max(H/(2*b),w/(2*a))*1.02:min(H/(2*b),(w-2*side)/(2*a)),size=narrow?[w/scale,H/scale]:[2*a,2*b];
    return {face:{down:LEANS+lean,mark:onScreen(0,narrow?b-size[1]/2:0),size,scale,middle:[w/2,top+H/2]}};
  },
  solids:()=>[block([0,.012,-.070],[SIZE[0],.016,.192]),block(lid,[...SIZE,.010],LEANS)],
  // What is written on it is what it shines with.
  lamp:{at:onScreen(0,0),facing:[0,sin(LEANS),-cos(LEANS)],power:.30}
};
