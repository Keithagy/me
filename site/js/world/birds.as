// The same flight as flock.ts, with double-precision arithmetic and one rounding
// each time ink lands on the page. Use the browser's maths so even the last bit agrees.
@external("Math","sin") declare function sin(x:f64):f64;
@external("Math","cos") declare function cos(x:f64):f64;
@external("Math","exp") declare function exp(x:f64):f64;

// These fields are filled just once by flock.ts. The addresses are exported so
// the layout is known here alone. The stream and wing phases change each frame.
const COUNT=12800;
export const along=changetype<StaticArray<f64>>(memory.data(COUNT*8,8));
export const up=changetype<StaticArray<f64>>(memory.data(COUNT*8,8));
export const depth=changetype<StaticArray<f64>>(memory.data(COUNT*8,8));
export const wander=changetype<StaticArray<f64>>(memory.data(COUNT*8,8));
export const scale=changetype<StaticArray<f64>>(memory.data(COUNT*8,8));
export const between=changetype<StaticArray<f64>>(memory.data(COUNT*8,8));
export const starY=changetype<StaticArray<f64>>(memory.data(COUNT*8,8));
export const cosWander=changetype<StaticArray<f64>>(memory.data(COUNT*8,8));
export const sinWander=changetype<StaticArray<f64>>(memory.data(COUNT*8,8));
export const cosBeat=changetype<StaticArray<f64>>(memory.data(COUNT*8,8));
export const sinBeat=changetype<StaticArray<f64>>(memory.data(COUNT*8,8));
export const cosSlant=changetype<StaticArray<f64>>(memory.data(COUNT*8,8));
export const sinSlant=changetype<StaticArray<f64>>(memory.data(COUNT*8,8));
export const cosFlap=changetype<StaticArray<f64>>(memory.data(COUNT*8,8));
export const sinFlap=changetype<StaticArray<f64>>(memory.data(COUNT*8,8));
export const station=changetype<StaticArray<u16>>(memory.data(COUNT*2,2));
export const rate=changetype<StaticArray<u8>>(memory.data(COUNT));
export const shadow=memory.data(144*64*4,4);
const stream=changetype<StaticArray<f32>>(memory.data(257*4*7*4,4));
const wingSin=changetype<StaticArray<f64>>(memory.data(41*8,8));
const wingCos=changetype<StaticArray<f64>>(memory.data(41*8,8));

// Four streams share one bend and turn at each station. Only the phase and
// fold differ between them. Keep the same Float32 boundary as the JS stream.
function gather(t:f64,slow:f64,portrait:bool):void{
  const cx=.49+.082*sin(slow*2+.5),cy=.275+.045*sin(slow*3-.35),width=(portrait?.81:.685)+.08*cos(2*slow);
  const roll=.5+.5*sin(slow*3+.4),bank=.55*cos(slow*2+.75),aspect=portrait?.82:1.;
  const wave=5.4+1.2*sin(slow),s=sin(t),bulge=.14*cos(3*slow);
  for(let j=0;j<=256;j++){
    const u=f64(j)/256,swell=sin(Math.PI*u),away=(u-.44-bulge)/.29;
    const bend=wave*u-2*slow+.56*s+.52,twist=10*u+3*slow+s+1,curl=.67+.33*cos(2*slow+3*u);
    const radius=.023+.030*swell+.064*exp(-(away*away)),turn=9*u+2*slow-1.1*s;
    const c=cos(turn),dx=.043*c*roll,dy=.047*sin(turn)*roll,across=cx+(u-.5)*width;
    for(let g=0;g<4;g++){
      const n=(g*257+j)*7,layer=f64(g)-1.5,phase=bend+layer*.13,fold=twist+layer*.4;
      const sp=sin(phase),cp=cos(phase),sf=sin(fold),cf=cos(fold);
      const x=across+.052*sp*curl+dx,y=.081*cp+.05*cf+dy;
      const depthScale=.035+.014*swell+.017*c,slant=-.51*sp-.37*sf;
      unchecked(stream[n]=f32(x+.029*sin(24*y+t)+layer*.025*swell));
      unchecked(stream[n+1]=f32(cy+aspect*(y+bank*.47*(x-cx)+.022*sin(18*x-2*t)+layer*.028*cf*swell)));
      unchecked(stream[n+2]=f32(depthScale));
      unchecked(stream[n+3]=f32(radius*.26*cf));
      unchecked(stream[n+4]=f32(aspect*radius*(.51+.20*sf)));
      unchecked(stream[n+5]=f32(aspect*radius*(.44+.24*cp)));
      unchecked(stream[n+6]=f32(slant));
    }
  }
}

// Work out each byte address once. Neighbouring stations are seven floats
// apart, and a cell of ink is four floats (weight, slant, flap, starlight).
@inline function flow(p:usize,f:f64):f64{
  return (1-f)*f64(load<f32>(p))+f*f64(load<f32>(p+7*4));
}
@inline function smooth(x:f64):f64{return x*x*(3-2*x)}
@inline function add(p:usize,v:f64):void{
  store<f32>(p,f32(f64(load<f32>(p))+v));
}
@inline function put(p:usize,w:f64,slant:f64,flap:f64,star:bool):void{
  if(star)add(p+12,w);
  else{add(p,w);add(p+4,w*slant);add(p+8,w*flap)}
}
@inline function spread(ink:usize,cols:i32,rows:i32,x:f64,y:f64,much:f64,slant:f64,flap:f64,star:bool):bool{
  const gx=x*cols-.5,gy=y*rows-.5,ix=i32(Math.floor(gx)),iy=i32(Math.floor(gy));
  if(ix<0||iy<0||ix>=cols-1||iy>=rows-1)return false;
  const fx=smooth(gx-ix),fy=smooth(gy-iy),k=ink+16*(iy*cols+ix),below=k+16*cols;
  put(k,(1-fx)*(1-fy)*much,slant,flap,star);put(k+16,fx*(1-fy)*much,slant,flap,star);
  put(below,(1-fx)*fy*much,slant,flap,star);put(below+16,fx*fy*much,slant,flap,star);
  return true;
}

export function light(ink:usize,cols:i32,rows:i32,count:i32,stars:f64,starDrift:f64,s1:f64,c1:f64):void{
  for(let i=0;i<count;i+=5){
    const phase=unchecked(s1*cosBeat[i]+c1*sinBeat[i]),shine=stars*(.41+.59*(phase*phase));
    const x=unchecked(along[i]*1.2-.1+starDrift),y=unchecked(starY[i]+.14*starDrift*(along[i]-.5));
    spread(ink,cols,rows,x,y,shine,0,0,true);
  }
}
export function fly(ink:usize,cols:i32,rows:i32,count:i32,t:f64,banking:f64,portrait:bool,
  active:f64,density:f64,span:f64,middle:f64):void{
  gather(t,banking,portrait);
  const s2=sin(2*t),c2=cos(2*t),s3=sin(3*t),c3=cos(3*t);
  for(let r=26;r<=40;r++){unchecked(wingSin[r]=sin(r*t));unchecked(wingCos[r]=cos(r*t))}
  const drift=3*t,shade=.035*active;
  for(let i=0;i<count;i++){
    const n=changetype<usize>(stream)+4*usize(unchecked(station[i])),f=unchecked(between[i]);
    const depthAt=unchecked(depth[i]),rise=unchecked(up[i]);
    const run=unchecked(c2*cosWander[i]-s2*sinWander[i]),v=rise+.18*run,z=unchecked(depthAt+.17*(s3*cosBeat[i]+c3*sinBeat[i]));
    const x=.307+(flow(n,f)+v*flow(n+8,f)+z*flow(n+12,f)+.009*run+.012*depthAt-.5)*span;
    const y=middle+(flow(n+4,f)+v*flow(n+16,f)+z*flow(n+20,f)+.008*sin(unchecked(wander[i])+drift+v*1.4)-.28)*span;
    if(y>.66)continue;
    const beat=i32(unchecked(rate[i])),flap=unchecked(wingSin[beat]*cosFlap[i]+wingCos[beat]*sinFlap[i]);
    const slant=flow(n+24,f)+unchecked(.28*(s3*cosSlant[i]+c3*sinSlant[i]))+.19*rise;
    const much=unchecked(density*scale[i]*(1.08+.17*depthAt)*(.89-.22*flap));
    if(!spread(ink,cols,rows,x,y,much,slant,flap,false))continue;
    const cx=i32(144*x),cy=i32(92*y);
    if(cx>=0&&cx<144&&cy>=0&&cy<64)add(shadow+4*(cy*144+cx),shade);
  }
}
