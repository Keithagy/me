// Small tools, and the one grain of noise that everything here is made from.
export const TAU=Math.PI*2;
export const sq=x=>x*x;
export const clamp=(x,a,b)=>x<a?a:x>b?b:x;
export const unit=x=>clamp(x,0,1);
export const mix=(a,b,t)=>a+(b-a)*t;
export const smooth=(a,b,v)=>{const x=unit((v-a)/(b-a));return x*x*(3-2*x)};

// The same numbers every time, so that the place is the same place.
export const rng=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
export const samples=new Float32Array(65536);
for(let i=0,random=rng(748186);i<samples.length;i++)samples[i]=random();
export function noise(x,y){
  const i=Math.floor(x),j=Math.floor(y),a=i&255,b=i+1&255,c=(j&255)*256,d=(j+1&255)*256;
  const f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g);
  return mix(mix(samples[c+a],samples[c+b],u),mix(samples[d+a],samples[d+b],u),v);
}
export const grain=(x,y)=>.52*noise(x,y)+.27*noise(x*2.1+9.1,y*2.1)+.14*noise(x*4.4,y*4.4)+.07*noise(x*9.3+22,y*9.3);

// Places and directions are [x, y, z], and a way of turning is three rows of a matrix.
export const add=(a,b,k=1)=>a.map((v,i)=>v+b[i]*k);
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const normal=a=>{const n=Math.hypot(...a)||1;return a.map(v=>v/n)};
export const apply=(m,v)=>m.map(row=>dot(row,v));
export const across=(m,v)=>[0,1,2].map(k=>m[0][k]*v[0]+m[1][k]*v[1]+m[2][k]*v[2]);

// A smooth path through key frames [x, y], level at both ends.
export function path(keys){
  const slope=keys.map(([x,y],i)=>{
    if(!i||i===keys.length-1)return 0;
    const a=(y-keys[i-1][1])/(x-keys[i-1][0]),b=(keys[i+1][1]-y)/(keys[i+1][0]-x);
    return a*b<=0?0:2*a*b/(a+b);
  });
  return x=>{
    let i=1;
    while(i<keys.length-1&&x>keys[i][0])i++;
    const [a,p]=keys[i-1],[b,q]=keys[i],t=unit((x-a)/(b-a)),s=1-t;
    return s*s*(1+2*t)*p+t*t*(3-2*t)*q+(b-a)*s*t*(s*slope[i-1]-t*slope[i]);
  };
}
