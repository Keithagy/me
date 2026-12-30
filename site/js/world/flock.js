// The birds and the stars, as ink and light in each cell of the sky: how much ink, its
// slant, its wingbeat, and starlight. And the shadow the birds throw on the water.
import {TAU,sq,smooth,rng} from '../math.js';

const {cos,sin,exp,floor}=Math;
const random=rng(314157),gaussian=()=>{
  // The generator can return 0 but not 1. The logarithm needs it the other way.
  const radius=Math.sqrt(-2*Math.log(1-random()));
  return Math.min(3.8,Math.max(-3.8,radius*sin(TAU*random())));
};
// Birds share the same clocks and just fifteen wing speeds. Store each bird's
// fixed phase as sine and cosine, so a rotation at each speed serves the whole flock.
const COUNT=12800,STATIONS=256,PARTS=7,LOW=26,HIGH=40;
const field=()=>new Float64Array(COUNT),station=new Uint16Array(COUNT),rate=new Uint8Array(COUNT);
const along=field(),up=field(),depth=field(),wander=field(),scale=field(),between=field(),starY=field();
const cosWander=field(),sinWander=field(),cosBeat=field(),sinBeat=field();
const cosSlant=field(),sinSlant=field(),cosFlap=field(),sinFlap=field();
for(let i=0;i<COUNT;i++){
  const u=random(),v=gaussian(),d=gaussian(),w=random()*TAU,beat=random()*TAU;
  const slant=u*18+w,flap=beat+u*4;
  along[i]=u;up[i]=v;depth[i]=d;wander[i]=w;
  rate[i]=LOW+(random()*(HIGH-LOW+1)|0);scale[i]=.55+random()*.6+(i%41===0?1.15:0);
  // Its two stations, and how far it lies between them.
  const at=u*STATIONS,j=floor(at);
  station[i]=(i%4*(STATIONS+1)+j)*PARTS;between[i]=at-j;
  cosWander[i]=cos(w);sinWander[i]=sin(w);cosBeat[i]=cos(beat);sinBeat[i]=sin(beat);
  cosSlant[i]=cos(slant);sinSlant[i]=sin(slant);cosFlap[i]=cos(flap);sinFlap[i]=sin(flap);
  starY[i]=.31+.30*cosWander[i]+.09*v;
}

// Four overlapping streams follow the same front at different depths. The flow is worked
// out at 256 stations, and the birds between two of them are carried by both.
const stream=new Float32Array((STATIONS+1)*4*PARTS);
const flow=(n,f)=>(1-f)*stream[n]+f*stream[n+PARTS];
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
  const wingSin=new Float64Array(HIGH+1),wingCos=new Float64Array(HIGH+1);
  let cols,rows,ink,count,portrait;
  // Spread over the four nearest cells, so that a wing moves without snapping.
  // A star has no slant and adds only light.
  function put(k,w,much,slant,flap){
    w*=much;
    if(slant===undefined)ink[k+3]+=w;
    else{ink[k]+=w;ink[k+1]+=w*slant;ink[k+2]+=w*flap}
  }
  function spread(x,y,much,slant,flap){
    const gx=x*cols-.5,gy=y*rows-.5,ix=floor(gx),iy=floor(gy);
    if(ix<0||iy<0||ix>=cols-1||iy>=rows-1)return false;
    const fx=smooth(0,1,gx-ix),fy=smooth(0,1,gy-iy),k=4*(iy*cols+ix),below=k+4*cols;
    put(k,(1-fx)*(1-fy),much,slant,flap);put(k+4,fx*(1-fy),much,slant,flap);
    put(below,(1-fx)*fy,much,slant,flap);put(below+4,fx*fy,much,slant,flap);
    return true;
  }
  return {
    shadow,get ink(){return ink},
    resize(land){({cols,rows}=land);ink=new Float32Array(cols*rows*4);portrait=land.ratio<=1;count=land.ratio<1?7800:COUNT},
    fly({roost,stars,starDrift,flight,banking}){
      const t=TAU*(flight%3),s1=sin(t),c1=cos(t);
      ink.fill(0);shadow.fill(0);
      // The stars drift together, and each twinkles by itself.
      if(stars>0)for(let i=0;i<count;i+=5){
        const shine=stars*(.41+.59*sq(s1*cosBeat[i]+c1*sinBeat[i]));
        spread(along[i]*1.2-.1+starDrift,starY[i]+.14*starDrift*(along[i]-.5),shine);
      }
      if(roost===1)return;
      gather(t,banking,portrait);
      const s2=sin(2*t),c2=cos(2*t),s3=sin(3*t),c3=cos(3*t);
      for(let r=LOW;r<=HIGH;r++){wingSin[r]=sin(r*t);wingCos[r]=cos(r*t)}
      const active=sq(1-roost),density=cols*rows/count*.157*active,span=.49-.23*roost,middle=.395+.155*roost;
      for(let i=0;i<count;i++){
        const n=station[i],f=between[i];
        const run=c2*cosWander[i]-s2*sinWander[i],v=up[i]+.18*run,z=depth[i]+.17*(s3*cosBeat[i]+c3*sinBeat[i]);
        const x=.307+(flow(n,f)+v*flow(n+2,f)+z*flow(n+3,f)+.009*run+.012*depth[i]-.5)*span;
        const y=middle+(flow(n+1,f)+v*flow(n+4,f)+z*flow(n+5,f)+.008*sin(wander[i]+3*t+v*1.4)-.28)*span;
        if(y>.66)continue;
        const flap=wingSin[rate[i]]*cosFlap[i]+wingCos[rate[i]]*sinFlap[i];
        const slant=flow(n+6,f)+.28*(s3*cosSlant[i]+c3*sinSlant[i])+.19*up[i];
        const much=density*scale[i]*(1.08+.17*depth[i])*(.89-.22*flap);
        if(!spread(x,y,much,slant,flap))continue;
        const cx=SHADOW[0]*x|0,cy=92*y|0;
        if(cx>=0&&cx<SHADOW[0]&&cy>=0&&cy<SHADOW[1])shadow[cy*SHADOW[0]+cx]+=.035*active;
      }
    }
  };
}
