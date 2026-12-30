// The water round where you come to a stop: heights on a grid. Two forces level it:
// weight, which carries long waves, and the skin of the water, which carries short ones
// faster, so that a disturbance goes out as a train of fine rings.
import {clamp,noise} from '../math.js';

const {min,max,abs,floor,hypot,exp,sin,cos}=Math;
export const STEP=1/60;

export class Pond{
  nx=216;nz=236;cell=.032;x0=-3.45;z0=-.75;time=0;
  constructor(){
    const n=this.nx*this.nz,sheet=()=>new Float32Array(n);
    this.h=sheet();this.v=sheet();                    // how high it stands, and how fast that changes
    this.bend=sheet();                                // how much higher its neighbours are
    this.full=sheet();this.was=sheet();               // how much of each column a thing takes up, now and just before
    this.calm=sheet();this.under=new Uint8Array(n);   // how glassy it has been left, and whether something lies at its surface
    this.out=new Float32Array(n*4);
    // Waves die out before they reach the end of the grid.
    this.keep=Float32Array.from({length:n},(_,k)=>{const i=k%this.nx,j=floor(k/this.nx),e=min(i,j,this.nx-1-i,this.nz-1-j)/20;return .9935*(1-.12*(1-min(1,e))**2)});
    this.fresh=true;
  }
  clear(){for(const sheet of [this.h,this.v,this.was,this.calm])sheet.fill(0);this.fresh=true}
  at(x,z){
    const {nx,nz,h}=this,u=(x-this.x0)/this.cell-.5,w=(z-this.z0)/this.cell-.5;
    if(u<0||w<0||u>=nx-1||w>=nz-1)return 0;
    const i=floor(u),j=floor(w),f=u-i,g=w-j,k=j*nx+i;
    return (h[k]*(1-f)+h[k+1]*f)*(1-g)+(h[k+nx]*(1-f)+h[k+nx+1]*f)*g;
  }
  // The cells within `reach` of a place, as [first column, last, first row, last].
  span(x,z,reach){
    const {cell,x0,z0,nx,nz}=this,a=v=>floor(v/cell);
    return [max(2,a(x-reach-x0)),min(nx-3,a(x+reach-x0)+1),max(2,a(z-reach-z0)),min(nz-3,a(z+reach-z0)+1)];
  }
  // Something small touches the surface: a drop, or a leg.
  press(x,z,r,amount){
    const {nx,cell,v}=this,[i0,i1,j0,j1]=this.span(x,z,r*1.7);
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const dx=this.x0+(i+.5)*cell-x,dz=this.z0+(j+.5)*cell-z,d=(dx*dx+dz*dz)/(r*r);
      if(d<2.9)v[j*nx+i]+=amount*(1-1.7*d)*exp(-1.7*d);
    }
  }
  // What a body does to the water, column by column, in its own shape.
  hold(body){
    const {nx,cell,h,v,full,calm,under,time:t}=this,{size,vy}=body,[x,,z]=body.at,m=body.pose[1],[yaw,lean_,roll_]=[body.turn[0],body.spin[1],body.spin[2]];
    const c=cos(yaw),s=sin(yaw),soft=.9*cell/size,rim=[];
    let skin=0,lifted=0;     // how much of it is at the surface, and how much water it lifts
    for(const [cx,cz,hx,hz,low,high] of body.float.slabs){
      const [i0,i1,j0,j1]=this.span(x+(cx*c+cz*s)*size,z+(-cx*s+cz*c)*size,hypot(hx,hz)*size+cell*5);
      for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
        const dx=(this.x0+(i+.5)*cell-x)/size,dz=(this.z0+(j+.5)*cell-z)/size,px=dx*c-dz*s,pz=dx*s+dz*c,n=j*nx+i;
        const ex=(hx-abs(px-cx))/soft,ez=(hz-abs(pz-cz))/soft;
        if(ex<=-1||ez<=-1){
          // Just outside its edge, where the water it moves goes, or comes from.
          const far=hypot(max(0,-ex),max(0,-ez))*.9;
          if(far<4)rim.push(n,1-far/4);
          continue;
        }
        const share=min(1,(ex+1)*.5)*min(1,(ez+1)*.5),level=h[n],middle=body.y+(m[0]*px+m[2]*pz)*size;
        const top=middle+m[1]*high*size,foot=middle+m[1]*low*size,up=vy+(roll_*px-lean_*pz)*size,gap=level-top;
        full[n]+=share*max(0,min(top,level)-foot);
        if(gap<.05&&foot<level+.02){under[n]=1;skin+=share}
        if(up<=0)continue;
        if(gap<0&&foot<level){
          // Water clings to a side that slides up through it and lets go, here and there along
          // the edge and not all at once. Each time, a piece of a ring leaves.
          const edge=share*(1-share)*4;
          if(edge>.05){
            const u=(px+pz*1.7)*5.5+x*3,loose=clamp((noise(u+t*.35,z*2+t*.22)-.42)*4,0,1),when=noise(u*.6+40,t*.5+z);
            v[n]+=.0080*size**.10*min(.42,up)*edge*loose*min(1,-gap/(.10*size))*sin(t*(11+5*when)/size+u*1.3);
          }
        }
        if(gap>-.02&&gap<.6){
          // Coming up from below, it lifts the water over it before it breaks it, and that
          // water spreads out as smooth as glass.
          const lift=.0008*up*share*exp(-max(gap,0)/.085)/size;
          v[n]+=lift;lifted+=lift;
          calm[n]=max(calm[n],min(1,up*3.4)*exp(-max(gap,0)/.17)*share);
        }
      }
    }
    // Going through the surface, either way, it draws the water after it and lets it go, along
    // its whole outline and in slow surges. Each surge goes out as a ring. What it has
    // lifted comes back down round it, so that there is never more water than there was.
    const speed=min(.45,abs(vy)),through=min(1,skin/40);
    if(!lifted&&speed*through<.004)return;
    let all=0;
    for(let k=1;k<rim.length;k+=2)all+=rim[k];
    const surge=.0125*speed*through*sin(t*11.5/size**.4+x*5),back=lifted/(all||1);
    for(let k=0;k<rim.length;k+=2){
      const n=rim[k];
      v[n]-=back*rim[k+1];
      if(!under[n])h[n]+=surge*rim[k+1]*(.45+1.1*noise(n%nx*.11+t*.3,floor(n/nx)*.11));
    }
  }
  step(bodies){
    const {nx,nz,h,v,bend,keep,full,was,calm,under}=this,WEIGHT=.092,SKIN=.030;
    full.fill(0);under.fill(0);
    this.time+=STEP;
    for(const b of bodies)if(b.near)this.hold(b);
    // Water closes in where a thing has left it and moves aside where one comes down. What
    // is hidden under a thing cannot heave about.
    if(this.fresh){was.set(full);this.fresh=false}
    for(let n=0;n<full.length;n++){
      const d=full[n]-was[n];
      if(d){h[n]+=clamp(d,-.02,.02)*.10;was[n]=full[n]}
      if(under[n])v[n]*=.93;
    }
    for(let j=1;j<nz-1;j++)for(let i=1,n=j*nx+1;i<nx-1;i++,n++)bend[n]=h[n-1]+h[n+1]+h[n-nx]+h[n+nx]-4*h[n];
    for(let j=2;j<nz-2;j++)for(let i=2,n=j*nx+2;i<nx-2;i++,n++)
      v[n]+=WEIGHT*bend[n]-SKIN*(bend[n-1]+bend[n+1]+bend[n-nx]+bend[n+nx]-4*bend[n]);
    // The estuary is large. Nothing done here changes its level.
    let level=0;
    for(let n=0;n<h.length;n++)level+=h[n];
    level*=.06/h.length;
    for(let n=0;n<h.length;n++){v[n]*=keep[n];h[n]=clamp((h[n]+v[n]-level)*.9988,-.09,.09)}
    for(let j=1;j<nz-1;j++)for(let i=1,n=j*nx+1;i<nx-1;i++,n++)
      if(calm[n]>.002||calm[n-1]>.002||calm[n+1]>.002||calm[n-nx]>.002||calm[n+nx]>.002)
        calm[n]=(calm[n]*.84+(calm[n-1]+calm[n+1]+calm[n-nx]+calm[n+nx])*.04)*.9935;
  }
  // Height, slope each way, and stillness, for the picture.
  pack(){
    const {nx,nz,h,out,cell,calm}=this,s=.5/cell;
    for(let j=1;j<nz-1;j++)for(let i=1,n=j*nx+1;i<nx-1;i++,n++){
      const k=n*4;out[k]=h[n];out[k+1]=(h[n+1]-h[n-1])*s;out[k+2]=(h[n+nx]-h[n-nx])*s;out[k+3]=calm[n];
    }
    return out;
  }
}
