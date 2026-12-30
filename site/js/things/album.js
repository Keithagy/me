// The album: photo essays. A ring binder that lies open on the water. Its pages can be
// taller or wider, because it is made to fit the window it will be read in.
import {TAU,clamp,smooth} from '../math.js';
import {Shape,HOOP,block} from './mesh.js';

const {sin,cos,min,max,abs,PI}=Math;
export const LEAF=.50,DEEP=.385,GAP=.056,PAGE=.040;  // a page, how far apart they are, and how high they lie
// How high the pages stand, some way from the spine: like wings, until they are read. The
// shader has the same curve, and lets them stir a little (bend.glsl).
export const arch=(x,flat)=>{const u=min(1,abs(x)/.54);return PAGE+(1-flat)*(.62*u*(1-u)**2+.017*smooth(.5,1,u))};

function shape(){
  const s=new Shape();
  s.box('COVER',[0,-.006,0],[.578,.009,.225],.004);
  for(const side of [-1,1]){
    const x0=side>0?GAP/2:-GAP/2-LEAF,x1=x0+LEAF,z=DEEP/2,X=[LEAF,0,0];
    // The faces of a block of pages. How high they are comes from the curve they take.
    s.plate('PAGES',[x0,1,-z],X,[0,0,DEEP],[0,1,0],{nu:28,nv:8});
    s.plate('LEAVES',[x0,0,-z],X,[0,1,0],[0,0,-1],{nu:28});s.plate('LEAVES',[x0,0,z],X,[0,1,0],[0,0,1],{nu:28});
    s.plate('LEAVES',[x0,0,-z],[0,0,DEEP],[0,1,0],[-1,0,0],{nu:8});s.plate('LEAVES',[x1,0,-z],[0,0,DEEP],[0,1,0],[1,0,0],{nu:8});
  }
  for(const j of [-1,0,1])s.sheet(['RING',HOOP],16,8,.144,TAU*.0068,(u,v)=>{
    const a=PI*(u*1.24-.12),w=TAU*v,m=[cos(a)*cos(w),sin(a)*cos(w),sin(w)];
    return {l:[cos(a)*.037+m[0]*.0068,PAGE-.004+sin(a)*.037+m[1]*.0068,j*.122+m[2]*.0068],m,T:[-sin(a),cos(a),0],B:[-cos(a)*sin(w),-sin(a)*sin(w),cos(w)]};
  });
  s.spare=s.index.length;       // what comes after this is only there while a page is being turned
  s.plate('TURNING',[GAP/2,0,-DEEP/2],[LEAF,0,0],[0,0,DEEP],[0,1,0],{nu:26,nv:6});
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
    const side=max(14,w*.028),foot=max(14,h*.03),top=h*(narrow?.14:.09),W=w-2*side,H=h-top-foot,across=narrow?LEAF:2*LEAF+GAP;
    const deep=clamp(H/W*across,.36,narrow?.86:.62),tall=deep/DEEP,scale=min(W/across,H/deep);
    // High enough for its near edge to be out of the water, and deep enough for its far edge to be under.
    const ride=sin(-lean)*deep/2-cos(lean)*PAGE+.02;
    return {
      deep,ride,under:ride+sin(-lean)*.225*tall+.20,hull:[-.59,.59,-.02,.10,-.24*tall,.24*tall],
      float:{r:.45,top:.10,spring:3.4,drag:3.5,slabs:[[0,0,.578,.225*tall,-.015,.095]]},
      face:{down:PI/2+lean,mark:[narrow?GAP/2+LEAF/2:0,PAGE,0],size:[across,deep],scale,middle:[w/2,h-foot-deep*scale/2]}
    };
  },
  // The cover, and the pages in strips.
  solids:({deep},near)=>[block([0,-.006,0],[.578,.009,.225*deep/DEEP]),...[-1,1].flatMap(side=>Array.from({length:6},(_,i)=>{
    const wide=LEAF/12,x=side*(GAP/2+wide*(2*i+1)),high=arch(x,near)/2;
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
