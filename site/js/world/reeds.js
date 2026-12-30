// The reeds, and the fireflies among them. Every blade stands at its own place in the
// shallows, so they are passed like anything else that is near, and hidden by whatever
// stands in front of them. There are three kinds: those on the near bank, which are
// composed as a drawing on the landing page and then stood in the water where they were
// drawn; a low fringe round where you arrive; and a bed down each side of the channel.
import {TAU,clamp,rng} from '../math.js';
import {FOCAL,HOME,camera} from './camera.js';

const {min,atan2}=Math;
const random=rng(1710),five=()=>[random(),random(),random(),random(),random()];
const BANK=Array.from({length:372},five),FRINGE=Array.from({length:112},five),BED=Array.from({length:168},five);
// A few fireflies, each tied to a reed on the bank: which, how far up it, how often it
// lights, and when.
const GLINTS=[[123,.91,6,.24],[160,.81,5,.68],[200,.58,7,.51],[235,.83,6,.87],[270,.62,5,.03],[289,.76,7,.29],[322,.88,5,.99],[353,.56,6,.37],[357,.97,7,.74]];

// The numbers the shader is given for each blade: its root (x, y, z) and width; the bend of
// it and its tip; how far it sways, when, and how it tapers; which side the light is on,
// how much it catches, how far off it was drawn, and how much air is in front of it; its
// shade, where that begins and ends; and its seed head: how long, which way, and which kind.
export const REED=[4,4,4,4,4,2],FLY=[3,3,2];
export const KINDS=8;    // of seed head

// `seat` is the camera where you arrive, and `free(x,z)` whether nothing else is there.
export function plant({w,h,ratio},seat,free){
  const home=camera(HOME,0,ratio),L=min(h,w*1.1),narrow=ratio<.95,all=[],flies=[];
  // From a point on the landing page to the place it would be, this far off.
  const lift=(x,y,far)=>{const d=home.out(x/w,y/h),k=far/d[2];return [d[0]*k,1+d[1]*k,HOME[2]+far]};
  // How much a pixel of the landing page is, there.
  const pixel=place=>home.on(place)[2]/(FOCAL*h);
  function blade({root,bend,tip,sway,phase,taper,side,shine,deep,tone,from,to,seed=0,angle=0,kind=0}){
    const far=home.on(bend)[2],haze=.80*(1-deep/11)**1.25;
    all.push([...root,.0038*L*pixel(bend),bend[0],bend[1],tip[0],tip[1],sway,...phase,taper,side,shine,far,haze,tone,from,to,seed,angle,kind]);
  }

  BANK.forEach(([a,b,c,d,e],i)=>{
    const side=i%3?1:-1,far=2.25-i/(BANK.length-1),deep=min(11,Math.floor(i*12/BANK.length));
    const x=w*(side===1?1-.37*a:.2*a),y=h*(1.03+.03*d),height=L*(side===1?.285:.245)*(.27+.85*b)*(1-a*.88),reach=height*(.54+e*.8),dx=(-.27*side+e*.97-.41)*reach;
    const tip=lift(x+dx,y-height,far),k=pixel(tip),seeded=c<.21&&height>40;
    blade({root:lift(x,y,far),bend:lift(x+dx*.21,y-height*.78,far),tip,sway:.034*reach*k,phase:[7*x/w,.62*d-16*x/w],taper:c,side,shine:.55+.45*e,
      deep,tone:d<.24?1.2:a<.5?1:.82,from:lift(w/2,h*.70,far)[1],to:lift(w/2,h,far)[1],seed:seeded?.26*height*k:0,angle:atan2(dx*.62,height*.4),kind:i%KINDS});
    const fly=GLINTS.find(g=>g[0]===i);
    if(!fly)return;
    const [,s,rate,when]=fly;
    flies.push([...lift(x+dx*s*(.42+.58*s),y-height*s*(1.56-.56*s),far),L*k*.013,i%TAU,home.on(tip)[2],rate,when]);
  });

  FRINGE.forEach(([a,tall,c,,lean],i)=>{
    const side=i%2?1:-1,out=a*a,z=1.34-.40*i/FRINGE.length,d=seat.out(side>0?1.05-.21*out:.21*out-.05,.9),x=d[0]*z/d[2];
    if(!free(x,z))return;
    const H=(1-(z-HOME[2])*.262)*(.35+.65*tall)*(1-.55*out),push=(-side*.10+(lean-.5)*.16)*H*2;
    blade({root:[x,0,z],bend:[x+push*.21,H*.78,z],tip:[x+push,H,z],sway:.024*H,phase:[5*out*side,-9*lean],taper:c,side,shine:.55+.45*lean,deep:9,tone:1,from:H,to:0});
  });

  // They are tallest at the edge of the view, and never as tall as the eye. On a narrow page
  // there is only room for a few, and none in front of anything.
  BED.forEach(([a,tall,c,d,lean],i)=>{
    if(narrow&&i%6>1)return;
    const side=i%2?1:-1,out=a**1.7,z=4.3-2.55*(i/BED.length)**.8,x=side*(.550-(z<2.9?.055:.115)*out)*ratio*z/FOCAL;
    if(!free(x,z,narrow))return;
    const seeded=d<.40,H=min(seeded?.80:.93,(.40+.56*tall)*(1-.42*out)),push=(-side*.13+(lean-.5)*.24)*H;
    blade({root:[x,0,z],bend:[x+push*.24,H*.74,z],tip:[x+push,H,z],sway:.016*H,phase:[3*x+z,-9*lean],taper:c,side,shine:.70+.40*lean,
      deep:clamp(Math.floor(3+8*(4.3-z)/2.6),0,11),tone:1,from:.8,to:0,seed:seeded?.17*H:0,angle:atan2(push*.76,H*.26)-side*.22,kind:i%KINDS});
  });

  // Those furthest away are drawn first.
  all.sort((a,b)=>b[2]-a[2]);
  return {blades:new Float32Array(all.flat()),count:all.length,flies:new Float32Array(flies.flat()),lights:flies.length,stroke:L};
}

// The seed heads: a stalk and its seeds in one colour, and the edge of each that the light
// catches in another. A strip of kinds, each a third as wide as it is tall.
export function seedHeads(size=320){
  const wide=Math.round(size/3),canvas=Object.assign(document.createElement('canvas'),{width:wide*KINDS,height:size}),ctx=canvas.getContext('2d'),n=size/1.4;
  ctx.globalCompositeOperation='lighter';ctx.lineCap='round';
  for(let kind=0;kind<KINDS;kind++){
    ctx.setTransform(n,0,0,n,(kind+.5)*wide,size-.12*n);
    const body=new Path2D(),stalk=new Path2D(),edge=new Path2D();
    stalk.moveTo(0,.1);stalk.lineTo(0,-1);
    for(let j=0;j<33;j++){
      const v=j/33,drift=Math.sin(v*423+kind*61.7),side=j%2?1:-1,reach=side*(.09+.054*drift)*(1-v*v),y=-(v+.11+.081*Math.cos(j*58));
      stalk.moveTo(0,-v);stalk.quadraticCurveTo(.35*reach,y+.069,reach,y);
      body.moveTo(reach,y);body.ellipse(reach,y,.021,.055,side*.38,0,TAU);
      if(side===1){edge.moveTo(reach+.006,y+.02);edge.lineTo(reach+.034,y-.05)}
    }
    ctx.fillStyle=ctx.strokeStyle='#f00';ctx.lineWidth=.013;ctx.fill(body);ctx.stroke(stalk);
    ctx.strokeStyle='#0f0';ctx.lineWidth=.015;ctx.stroke(edge);
  }
  return canvas;
}
