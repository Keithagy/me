// The birds and the stars, as ink and light in each cell of the sky: how much ink, its
// slant, its wingbeat, and starlight. And the shadow the birds throw on the water.
import {TAU,sq,smooth,rng} from '../math.js';

const {cos,sin,exp,floor}=Math;
const random=rng(314157),gaussian=()=>{
  // The generator can return 0 but not 1. The logarithm needs it the other way.
  const radius=Math.sqrt(-2*Math.log(1-random()));
  return Math.min(3.8,Math.max(-3.8,radius*sin(TAU*random())));
};
const birds=Array.from({length:12800},(_,i)=>({
  u:random(),v:gaussian(),d:gaussian(),wander:random()*TAU,beat:random()*TAU,rate:26+(random()*15|0),
  scale:.55+random()*.6+(i%41===0?1.15:0),flock:i%4
}));

// Four overlapping streams follow the same front at different depths. The flow is worked
// out at 256 stations, and the birds between two of them are carried by both.
const STATIONS=256,PARTS=7,stream=new Float32Array((STATIONS+1)*4*PARTS);
function gather(t,slow,portrait){
  const cx=.49+.082*sin(slow*2+.5),cy=.275+.045*sin(slow*3-.35),width=(portrait?.81:.685)+.08*cos(2*slow);
  const roll=.5+.5*sin(slow*3+.4),bank=.55*cos(slow*2+.75),aspect=portrait?.82:1;
  for(let j=0;j<=STATIONS;j++){
    const u=j/STATIONS,swell=sin(Math.PI*u);
    const bend=(5.4+1.2*sin(slow))*u-2*slow+.56*sin(t)+.52,twist=10*u+3*slow+sin(t)+1,curl=.67+.33*cos(2*slow+3*u);
    const radius=.023+.030*swell+.064*exp(-sq((u-.44-.14*cos(3*slow))/.29)),turn=9*u+2*slow-1.1*sin(t);
    for(let g=0;g<4;g++){
      const n=(g*(STATIONS+1)+j)*PARTS,layer=g-1.5,phase=bend+layer*.13,fold=twist+layer*.4;
      const x=cx+(u-.5)*width+.052*sin(phase)*curl+.043*cos(turn)*roll;
      const y=.081*cos(phase)+.05*cos(fold)+.047*sin(turn)*roll;
      stream[n]=x+.029*sin(24*y+t)+layer*.025*swell;
      stream[n+1]=cy+aspect*(y+bank*.47*(x-cx)+.022*sin(18*x-2*t)+layer*.028*cos(fold)*swell);
      stream[n+2]=.035+.014*swell+.017*cos(turn);
      stream[n+3]=radius*.26*cos(fold);
      stream[n+4]=aspect*radius*(.51+.20*sin(fold));
      stream[n+5]=aspect*radius*(.44+.24*cos(phase));
      stream[n+6]=-.51*sin(phase)-.37*sin(fold);
    }
  }
}

export const SHADOW=[144,64];
export function Flock(){
  const shadow=new Float32Array(SHADOW[0]*SHADOW[1]);
  let cols,rows,ink,count,portrait;
  // Spread over the four nearest cells, so that a wing moves without snapping.
  function spread(x,y,put){
    const gx=x*cols-.5,gy=y*rows-.5,ix=floor(gx),iy=floor(gy);
    if(ix<0||iy<0||ix>=cols-1||iy>=rows-1)return false;
    const fx=smooth(0,1,gx-ix),fy=smooth(0,1,gy-iy),k=4*(iy*cols+ix);
    put(k,(1-fx)*(1-fy));put(k+4,fx*(1-fy));put(k+4*cols,(1-fx)*fy);put(k+4*cols+4,fx*fy);
    return true;
  }
  return {
    shadow,get ink(){return ink},
    resize(land){({cols,rows}=land);ink=new Float32Array(cols*rows*4);portrait=land.ratio<=1;count=land.ratio<1?7800:12800},
    fly({roost,stars,starDrift,flight,banking}){
      const t=TAU*(flight%3);
      ink.fill(0);shadow.fill(0);
      // The stars drift together, and each twinkles by itself.
      if(stars>0)for(let i=0;i<count;i+=5){
        const b=birds[i],shine=stars*(.41+.59*sq(sin(t+b.beat)));
        spread(b.u*1.2-.1+starDrift,.31+.30*cos(b.wander)+.09*b.v+.14*starDrift*(b.u-.5),(k,w)=>{ink[k+3]+=shine*w});
      }
      if(roost===1)return;
      gather(t,banking,portrait);
      const density=cols*rows/count*.157*sq(1-roost),span=.49-.23*roost,middle=.395+.155*roost;
      for(let i=0;i<count;i++){
        const b=birds[i],at=b.u*STATIONS,j=at|0,f=at-j,n=(b.flock*(STATIONS+1)+j)*PARTS;
        const flow=k=>(1-f)*stream[n+k]+f*stream[n+k+PARTS];
        const run=cos(2*t+b.wander),v=b.v+.18*run,z=b.d+.17*sin(t*3+b.beat);
        const x=.307+(flow(0)+v*flow(2)+z*flow(3)+.009*run+.012*b.d-.5)*span;
        const y=middle+(flow(1)+v*flow(4)+z*flow(5)+.008*sin(b.wander+3*t+v*1.4)-.28)*span;
        if(y>.66)continue;
        const flap=sin(b.beat+b.rate*t+b.u*4),slant=flow(6)+.28*sin(b.u*18+b.wander+t*3)+.19*b.v;
        const much=density*b.scale*(1.08+.17*b.d)*(.89-.22*flap);
        if(!spread(x,y,(k,w)=>{w*=much;ink[k]+=w;ink[k+1]+=w*slant;ink[k+2]+=w*flap}))continue;
        const cx=SHADOW[0]*x|0,cy=92*y|0;
        if(cx>=0&&cx<SHADOW[0]&&cy>=0&&cy<SHADOW[1])shadow[cy*SHADOW[0]+cx]+=.035*sq(1-roost);
      }
    }
  };
}
