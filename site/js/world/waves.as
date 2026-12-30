// Pairs of adjacent columns in the same Float32Arrays as Pond.step. Only
// round to single precision where JavaScript stores a value in the grid.
@inline function pair(p:usize):v128{
  return f64x2.promote_low_f32x4(v128.load64_zero(p));
}
// Each pair's right neighbours are the next pair's left neighbours.
@inline function bendAt(p:usize,row:usize,centre:v128,left:v128,right:v128):v128{
  const across=f64x2.add(left,right);
  const sum=f64x2.add(f64x2.add(across,pair(p-row)),pair(p+row));
  return f64x2.sub(sum,f64x2.mul(f64x2.splat(4),centre));
}

// 'speed' and 'keep' are already single precision. Their product fits
// exactly in a double, so one single-precision multiplication rounds it
// just like Math.fround(speed * keep).
@inline function settle(h:usize,v:usize,keep:usize,speed:v128,mean:v128):void{
  const damped=f32x4.mul(speed,v128.load64_zero(keep));
  v128.store64_lane(v,damped,0);
  const next=f64x2.add(pair(h),f64x2.promote_low_f32x4(damped));
  const height=f64x2.mul(f64x2.sub(next,mean),f64x2.splat(.9988));
  const limited=f64x2.max(f64x2.splat(-.09),f64x2.min(f64x2.splat(.09),height));
  v128.store64_lane(h,f32x4.demote_f64x2_zero(limited),0);
}

export function waves(h:usize,v:usize,bend:usize,keep:usize,nx:usize,nz:usize):void{
  const row=nx*4,end=row*nz;
  // Sum in exactly the same order as JavaScript while taking the first bend.
  let level:f64=0;
  for(let i:usize=0;i<row;i+=4)level+=load<f32>(h+i);
  for(let j=row;j<end-row;j+=row){
    let left=pair(h+j);
    level+=load<f32>(h+j);
    const stop=j+row-4;
    for(let i=j+4;i<stop;i+=8){
      const p=h+i,centre=pair(p),right=pair(p+4);
      level+=f64x2.extract_lane(centre,0);level+=f64x2.extract_lane(centre,1);
      const a=bendAt(p,row,centre,left,right);
      v128.store64_lane(bend+i,f32x4.demote_f64x2_zero(a),0);
      left=right;
    }
    level+=load<f32>(h+stop);
  }
  for(let i=end-row;i<end;i+=4)level+=load<f32>(h+i);

  // The second bend reads only the first. Write each height immediately.
  // The outer two cells on each side are damped without a force.
  const mean=f64x2.splat(level*(.06/f64(nx*nz))),weight=f64x2.splat(.092),skin=f64x2.splat(.030);
  for(let j:usize=0;j<end;j+=row){
    const stop=j+row-8;
    if(j<row*2||j>=end-row*2){
      for(let i=j;i<=stop;i+=8)settle(h+i,v+i,keep+i,v128.load64_zero(v+i),mean);
      continue;
    }
    settle(h+j,v+j,keep+j,v128.load64_zero(v+j),mean);
    let left=pair(bend+j+4);
    for(let i=j+8;i<stop;i+=8){
      const p=bend+i,a=pair(p),right=pair(p+4);
      const force=f64x2.sub(f64x2.mul(weight,a),f64x2.mul(skin,bendAt(p,row,a,left,right)));
      const speed=f32x4.demote_f64x2_zero(f64x2.add(pair(v+i),force));
      settle(h+i,v+i,keep+i,speed,mean);
      left=right;
    }
    settle(h+stop,v+stop,keep+stop,v128.load64_zero(v+stop),mean);
  }
}
