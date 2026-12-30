// The album opens flat. One surface runs from edge to edge, so a photograph can
// cross the fold. Its proportions follow the window it will be read in.
import {clamp,smooth} from '../math.js';
import {Shape,block} from './mesh.js';

const {sin,cos,min,max,abs,PI}=Math;
export const LEAF=.50,DEEP=.385,PAGE=.040;  // width, depth and height of a page
const BOARD=.545,HEAD=.211,STRIPS=14;
// How high the pages stand, some way from the spine: like wings, until they are read. The
// shader has the same curve, and lets them stir a little (bend.glsl).
export const arch=(x,flat)=>{const u=min(1,abs(x)/LEAF);return PAGE+(1-flat)*(.62*u*(1-u)**2+.017*smooth(.5,1,u))};

function shape(){
  const s=new Shape(),z=DEEP/2,X=[2*LEAF,0,0],Z=[0,0,DEEP];
  s.box('COVER',[0,-.006,0],[BOARD,.009,HEAD],.004);
  s.box('SPINE',[0,-.004,0],[.018,.010,HEAD+.002],.003);
  s.plate('PAGES',[-LEAF,1,-z],X,Z,[0,1,0],{nu:4*STRIPS,nv:8});
  for(const side of [-1,1]){
    s.plate('LEAVES',[-LEAF,0,side*z],X,[0,1,0],[0,0,side],{nu:4*STRIPS});
    s.plate('LEAVES',[side*LEAF,0,-z],Z,[0,1,0],[side,0,0],{nu:8});
  }
  s.spare=s.index.length;       // what comes after this is only there while a page is being turned
  s.plate('TURNING',[0,0,-z],[LEAF,0,0],Z,[0,1,0],{nu:48,nv:10});
  return s;
}

const lean=-.56;
export default {
  shape,section:0,
  // Where it is on the page once you have arrived and how wide, on a wide page and on a narrow one.
  at:[[.262,.765,.400],[.42,.665,.74]],wide:1.30,tall:.20,
  turn:[0,lean,.05],rises:[.24,.76],
  // How it is made to fit a page, how high it rides, how deep it waits, and how it is read.
  fit({w,h,narrow}){
    const portrait=narrow&&w<660;
    const side=max(14,w*(portrait?.055:narrow?.045:.028)),foot=max(14,h*.03),top=h*(narrow?.14:.09),W=w-2*side,H=h-top-foot,across=2*LEAF;
    const deep=clamp(H/W*across,.36,portrait?1.52:narrow?1.34:.62),tall=deep/DEEP,scale=min(W/across,H/deep);
    // High enough for its near edge to be out of the water, and deep enough for its far edge to be under.
    const ride=sin(-lean)*deep/2-cos(lean)*PAGE+.02;
    return {
      deep,ride,under:ride+sin(-lean)*HEAD*tall+.20,hull:[-BOARD,BOARD,-.02,.10,-.22*tall,.22*tall],
      float:{r:.45,top:.10,spring:3.4,drag:3.5,slabs:[[0,0,BOARD,HEAD*tall,-.015,.095]]},
      face:{down:PI/2+lean,mark:[0,PAGE,0],size:[across,deep],scale,middle:[w/2,portrait?h/2:narrow?top+H/2:h-foot-deep*scale/2]}
    };
  },
  // One strip for each pair of facets, down into the hollow at the fold.
  solids:({deep},near)=>[block([0,-.006,0],[BOARD,.009,HEAD*deep/DEEP]),...[-1,1].flatMap(side=>Array.from({length:STRIPS},(_,i)=>{
    const wide=LEAF/(2*STRIPS),x=side*wide*(2*i+1),high=arch(x,near)/2;
    return block([x,high,0],[wide,high,deep/2]);
  }))]
};

// Two photographs that have come out of it: how far across and away from it, yaw and roll.
export const LOOSE=[[.780,.60,-.30,.12],[.800,.15,.30,-.05]].map(([x,z,yaw,roll],i)=>({
  x,z,size:1.38,turn:[yaw,-.09,roll*.6],ride:.014,under:.30,rises:[.24,.76],hull:[-.1,.1,-.02,.02,-.12,.12],layer:i,
  float:{r:.10,top:.003,spring:5.0,drag:4.2,slabs:[[0,0,.092,.108,-.003,.003]]},
  shape(){const s=new Shape(),y=.0028;s.box('CARD',[0,0,0],[.092,y,.108],.0012);s.top('PHOTO',[-.076,-.060],[.076,.092],y+.0004);return s},
  solids:()=>[block([0,0,0],[.092,.006,.108])]
}));
