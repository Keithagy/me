// The water round where you come to a stop: heights on a grid. Two forces level it:
// weight, which carries long waves, and the skin of the water, which carries short ones
// faster, so that a disturbance goes out as a train of fine rings.
import {clamp,noise} from '../math.js';

const {min,max,abs,floor,hypot,exp,sin,cos}=Math;
export const STEP=1/60;
const NX=216,NZ=236;    // even width: neighbouring columns are solved in pairs
const empty=()=>({i0:NX,i1:0,j0:NZ,j1:0});

export class Pond{
  nx=NX;nz=NZ;cell=.032;x0=-3.45;z0=-.75;time=0;revision=0;flat=true;
  constructor(){
    const n=this.nx*this.nz,sheet=()=>new Float32Array(n);
    // The two fields the renderer reads live together, ready for one upload with no copy.
    this.surface=new Float32Array(n*2);
    this.h=this.surface.subarray(0,n);this.v=sheet(); // how high it stands, and how fast that changes
    this.bend=sheet();                                // how much higher its neighbours are
    this.full=sheet();this.was=sheet();               // how much of each column a thing takes up, now and just before
    this.calm=this.surface.subarray(n);this.under=new Uint8Array(n); // glassiness and contact with a body
    this.left=new Uint16Array(NZ).fill(NX);this.right=new Uint16Array(NZ); // extent of glassy water on each row
    this.occupied=empty();                           // bounds of all the bodies touching the water
    this.rim=[];                                      // scratch space for the outline of one body
    // Waves die out before they reach the end of the grid.
    this.keep=sheet();
    for(let j=0;j<this.nz;j++)for(let i=0;i<this.nx;i++){
      const edge=min(i,j,this.nx-1-i,this.nz-1-j,20);
      this.keep[j*this.nx+i]=.9935*(1-.12*(1-edge/20)**2);
    }
    this.fresh=true;
  }
  clear(){
    for(const sheet of [this.h,this.v,this.was,this.calm])sheet.fill(0);
    this.left.fill(NX);this.right.fill(0);this.occupied=empty();
    if(!this.flat)this.revision++;
    this.fresh=this.flat=true;
  }
  at(x,z){
    const {nx,nz,h}=this,u=(x-this.x0)/this.cell-.5,w=(z-this.z0)/this.cell-.5;
    if(u<0||w<0||u>=nx-1||w>=nz-1)return 0;
    const i=floor(u),j=floor(w),f=u-i,g=w-j,k=j*nx+i;
    return (h[k]*(1-f)+h[k+1]*f)*(1-g)+(h[k+nx]*(1-f)+h[k+nx+1]*f)*g;
  }
  // The cells within `reach` of a place, as [first column, last, first row, last].
  span(x,z,reach,depth=reach){
    const {cell,x0,z0,nx,nz}=this,a=v=>floor(v/cell);
    return [max(2,a(x-reach-x0)),min(nx-3,a(x+reach-x0)+1),max(2,a(z-depth-z0)),min(nz-3,a(z+depth-z0)+1)];
  }
  // Something small touches the surface: a drop, or a leg.
  press(x,z,r,amount){
    if(!amount)return;
    this.flat=false;
    const {nx,cell,v}=this,[i0,i1,j0,j1]=this.span(x,z,r*1.7);
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const dx=this.x0+(i+.5)*cell-x,dz=this.z0+(j+.5)*cell-z,d=(dx*dx+dz*dz)/(r*r);
      if(d<2.9)v[j*nx+i]+=amount*(1-1.7*d)*exp(-1.7*d);
    }
  }
  // What a body does to the water, column by column, in its own shape.
  hold(body){
    this.flat=false;
    const {nx,cell,h,v,full,calm,under,time:t,left,right,occupied}=this,{size,vy}=body,[x,,z]=body.at,m=body.pose[1],[yaw,lean_,roll_]=[body.turn[0],body.spin[1],body.spin[2]];
    const c=cos(yaw),s=sin(yaw),soft=.9*cell/size,rim=this.rim;
    let end=0,all=0,skin=0,lifted=0;
    for(const [cx,cz,hx,hz,low,high] of body.float.slabs){
      // The slab's outline seen from above, plus the four cells where the water falls back.
      const wide=(abs(c)*hx+abs(s)*hz)*size,deep=(abs(s)*hx+abs(c)*hz)*size;
      const [i0,i1,j0,j1]=this.span(x+(cx*c+cz*s)*size,z+(-cx*s+cz*c)*size,wide+cell*4,deep+cell*4);
      occupied.i0=min(occupied.i0,i0);occupied.i1=max(occupied.i1,i1);
      occupied.j0=min(occupied.j0,j0);occupied.j1=max(occupied.j1,j1);
      for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
        const dx=(this.x0+(i+.5)*cell-x)/size,dz=(this.z0+(j+.5)*cell-z)/size,px=dx*c-dz*s,pz=dx*s+dz*c,n=j*nx+i;
        const ex=(hx-abs(px-cx))/soft,ez=(hz-abs(pz-cz))/soft;
        if(ex<=-1||ez<=-1){
          // Just outside its edge, where the water it moves goes, or comes from.
          if(ex<=-4/.9||ez<=-4/.9)continue;
          const far=(ex>=0?-ez:ez>=0?-ex:hypot(ex,ez))*.9;
          if(far<4){
            const weight=1-far/4;
            rim[end++]=n;rim[end++]=weight;all+=weight;
          }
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
          if(calm[n]>.002){left[j]=min(left[j],i);right[j]=max(right[j],i)}
        }
      }
    }
    // Going through the surface, either way, it draws the water after it and lets it go, along
    // its whole outline and in slow surges. Each surge goes out as a ring. What it has
    // lifted comes back down round it, so that there is never more water than there was.
    const speed=min(.45,abs(vy)),through=min(1,skin/40);
    if(!lifted&&speed*through<.004)return;
    const surge=.0125*speed*through*sin(t*11.5/size**.4+x*5),back=lifted/(all||1);
    for(let k=0;k<end;k+=2){
      const n=rim[k];
      v[n]-=back*rim[k+1];
      if(!under[n])h[n]+=surge*rim[k+1]*(.45+1.1*noise(n%nx*.11+t*.3,floor(n/nx)*.11));
    }
  }
  step(bodies){
    const {h,v,bend,keep,full,was,under}=this,nx=NX,nz=NZ,WEIGHT=.092,SKIN=.030;
    this.flat=false;this.revision++;
    const before=this.occupied,now=this.occupied=empty();
    full.fill(0);under.fill(0);
    this.time+=STEP;
    for(const b of bodies)if(b.near)this.hold(b);
    // Water closes in where a thing has left it and moves aside where one comes down. What
    // is hidden under a thing cannot heave about.
    if(this.fresh){was.set(full);this.fresh=false}
    // Outside both outlines, now and a step ago, no column can have been displaced.
    const i0=min(before.i0,now.i0),i1=max(before.i1,now.i1),j1=max(before.j1,now.j1);
    for(let j=min(before.j0,now.j0);j<=j1;j++)for(let i=i0,n=j*nx+i;i<=i1;i++,n++){
      const d=full[n]-was[n];
      if(d){h[n]+=clamp(d,-.02,.02)*.10;was[n]=full[n]}
      if(under[n])v[n]*=.93;
    }
    // Two neighbours share their readings. Count the level on the same pass, in
    // row order, including the four edges where the water does not bend.
    let level=0;
    for(let n=0;n<nx;n++)level+=h[n];
    for(let j=1;j<nz-1;j++){
      level+=h[j*nx];
      for(let n=j*nx+1,end=n+nx-2;n<end;n+=2){
        const a=h[n],b=h[n+1];
        level+=a;level+=b;
        bend[n]=h[n-1]+b+h[n-nx]+h[n+nx]-4*a;
        bend[n+1]=a+h[n+2]+h[n+1-nx]+h[n+1+nx]-4*b;
      }
      level+=h[(j+1)*nx-1];
    }
    for(let n=(nz-1)*nx;n<h.length;n++)level+=h[n];
    for(let j=2;j<nz-2;j++)for(let n=j*nx+2,end=n+nx-4;n<end;n+=2){
      const a=bend[n],b=bend[n+1];
      v[n]+=WEIGHT*a-SKIN*(bend[n-1]+b+bend[n-nx]+bend[n+nx]-4*a);
      v[n+1]+=WEIGHT*b-SKIN*(a+bend[n+2]+bend[n+1-nx]+bend[n+1+nx]-4*b);
    }
    // The estuary is large. Nothing done here changes its level.
    level*=.06/h.length;
    for(let n=0;n<h.length;n++){
      const speed=Math.fround(v[n]*keep[n]);
      v[n]=speed;h[n]=max(-.09,min(.09,(h[n]+speed-level)*.9988));
    }
    this.spread();
  }
  // Glassy water spreads only to its neighbours. The row above is already up to
  // date, the one below is still as it was. If the right edge grows, follow it.
  spread(){
    const {left,right,calm}=this,nx=NX;
    for(let j=1;j<NZ-1;j++){
      const start=max(1,min(left[j]-1,left[j-1],left[j+1]));
      let end=min(nx-2,max(right[j]+1,right[j-1],right[j+1]));
      left[j]=nx;right[j]=0;
      for(let i=start,n=j*nx+i;i<=end;i++,n++){
        if(calm[n]<=.002&&calm[n-1]<=.002&&calm[n+1]<=.002&&calm[n-nx]<=.002&&calm[n+nx]<=.002)continue;
        calm[n]=(calm[n]*.84+(calm[n-1]+calm[n+1]+calm[n-nx]+calm[n+nx])*.04)*.9935;
        if(calm[n]>.002){
          if(i<left[j])left[j]=i;
          right[j]=i;
          if(i===end&&i<nx-2)end++;
        }
      }
    }
  }
  // Reference for tests and the console. The scene does this on the card in slopes.glsl.
  pack(){
    const {nx,nz,h,cell,calm}=this,s=.5/cell,out=new Float32Array(h.length*4);
    for(let j=1;j<nz-1;j++)for(let i=1,n=j*nx+1;i<nx-1;i++,n++){
      const k=n*4;out[k]=h[n];out[k+1]=(h[n+1]-h[n-1])*s;out[k+2]=(h[n+nx]-h[n-nx])*s;out[k+3]=calm[n];
    }
    return out;
  }
}
