// The picture. Everything out there gets onto the page from here, in this order: the sky,
// cell by cell; the things as the water sees them; every patch of water; the page itself,
// mark by mark; the things; and the reeds and fireflies.
import {TAU,normal,samples} from '../math.js';
import {FOCAL,HOME,REST} from '../world/camera.js';
import {HORIZON} from '../world/day.js';
import {MORE} from '../world/land.js';
import {SHADOW} from '../world/flock.js';
import {REED,FLY,KINDS,seedHeads} from '../world/reeds.js';
import {VERTEX,FLAT,HOOP,ROUND} from '../things/mesh.js';
import {THINGS,LOOSE,measures,paints} from '../things/index.js';
import {MARKS,TILE,sheet} from './marks.js';
import {GPU,constants,shader} from './gpu.js';
import base from './shaders/base.glsl';
import view from './shaders/view.glsl';
import marks from './shaders/marks.glsl';
import skyFrag from './shaders/sky.glsl';
import envFrag from './shaders/env.glsl';
import chart from './shaders/chart.glsl';
import sea from './shaders/sea.glsl';
import brew from './shaders/brew.glsl';
import slopes from './shaders/slopes.glsl';
import measure from './shaders/measure.glsl';
import print from './shaders/print.glsl';
import bend from './shaders/bend.glsl';
import thingVert from './shaders/thing.vert.glsl';
import thingFrag from './shaders/thing.frag.glsl';
import reedVert from './shaders/reed.vert.glsl';
import reedFrag from './shaders/reed.frag.glsl';
import fly from './shaders/fly.glsl';

export const CELL=6;                 // pixels of the picture to a cell of the page
const SEGMENTS=8,REED_STRIP=2*(SEGMENTS+2)+6;
// The foot of the landing page: how far off the water there is, along the water and straight ahead.
const sin=Math.sin(REST),cos=Math.cos(REST),T=.5/FOCAL,Db=(cos+T*sin)/(T*cos-sin),Zb=Db*cos-sin;
const given=constants({
  F:FOCAL,REST,H:HORIZON,FOOT:Math.atan(T),SR:sin,CR:cos,Db,Zb,HOME_Z:HOME[2],MORE,TILE,FLAT,HOOP,ROUND,KINDS,SEGMENTS,
  STOCK:[.886,.827,.706],DARKGLASS:[.063,.075,.106],...Object.fromEntries(MARKS.map((name,i)=>[name,i])),...measures
})+`const vec3 PAINT[${paints.length}]=vec3[${paints.length}](${paints.map(p=>`vec3(${p})`)});\n`;

export function Scene(gl){
  const g=GPU(gl),{texture,write,shrink,target}=g,write_=(...parts)=>shader(given,base,...parts);
  const thing=write_(view,bend,thingVert);
  const programs={
    sky:g.program(write_(skyFrag)),
    env:g.program(write_(envFrag)),
    brew:g.program(write_(view,marks,chart,sea,brew)),
    print:g.program(write_(view,marks,chart,print)),
    seen:g.program(write_(view,bend,thingFrag),thing),
    drawn:g.program(write_('#define DRAWN',view,bend,thingFrag),thing),
    reeds:g.program(write_(reedFrag),write_(view,reedVert)),
    flies:g.program(write_(fly),write_('#define VERTEX',view,fly)),
    slopes:g.program(write_(slopes)),
    measure:g.program(write_(view,marks,chart,measure))
  };
  // ---- What does not depend on the window
  const type=sheet();
  texture('grit',{format:'R16F',w:256,h:256,data:samples,wrap:'REPEAT'});
  texture('stamps',{format:'RG8',w:type.w,h:type.h,data:type.data,mip:true,levels:3});
  const heads=seedHeads();
  texture('seeds',{w:heads.width,h:heads.height,data:heads,mip:true});
  texture('shadow',{format:'R32F',w:SHADOW[0],h:SHADOW[1],smooth:false});
  texture('env',{format:'RGBA16F',w:24,h:14});
  // Two sheets of patches of water: all there are, and a finer one close by. Each has the
  // light of a patch, and how a mark on it lies.
  const targets={env:target(['env'])};
  const page=(name,w,h,options)=>{targets[name]?.drop();const names=[name,name+'Pen'];for(const n of names)texture(n,{format:'RGBA16F',w,h,...options});targets[name]=target(names)};
  page('close',960,640);
  // The surfaces of everything afloat, in one piece.
  const ranges=[],data=[],index=[],stride=VERTEX.reduce((a,b)=>a+b);
  for(const make of [...THINGS,...LOOSE]){
    const s=make.shape(),from=index.length,first=data.length/stride;
    for(const v of s.data)data.push(v);
    for(const i of s.index)index.push(first+i);
    ranges.push({from,all:s.index.length,plain:s.spare??s.index.length});
  }
  const surfaces=g.vertices(VERTEX,new Float32Array(data),{index:new Uint16Array(index)});
  const strips={reeds:g.vertices(REED,new Float32Array(0),{each:1}),flies:g.vertices(FLY,new Float32Array(0),{each:1})};

  let land,plants,wide,bare,pondRevision=-1,measured,detail;
  function resize(land_,plants_){
    // The mask and its reflection need clearing once, including their mip levels.
    land=land_;plants=plants_;bare=false;measured=null;
    const {cols,rows,more}=land;
    texture('ground',{format:'RGBA16F',w:cols,h:more,data:land.ground,wrap:'MIRRORED_REPEAT'});
    texture('courses',{format:'RGBA32F',w:cols,h:more,data:land.courses,smooth:false});
    texture('hills',{format:'RGBA32F',w:cols,h:2,data:land.hills,smooth:false});
    texture('tones',{format:'RGBA32F',w:4,h:rows,data:land.tones,smooth:false});
    // The dome only reads the top of the flock. A wing can span a pair of rows.
    const skyRows=Math.ceil(rows*.77);
    texture('flock',{format:'RGBA32F',w:cols,h:Math.min(rows,skyRows+(skyRows&1)),smooth:false});
    const at=(name,options)=>{targets[name]?.drop();targets[name]=target([name],options)};
    page('dome',cols,skyRows,{smooth:false});
    // Room at the sides, for views that lean over the edge of the landing page.
    const pad=Math.ceil(cols*.3),first=Math.floor(rows*.66);
    wide={pad,corner:[-pad,first,1,1]};
    page('wide',cols+2*pad,more-first);
    // Two readings per row, with another page of water below the landing view.
    targets.measure?.drop();
    for(const name of ['scale','split'])texture(name,{format:'RGBA32F',w:4*rows+1,h:1,smooth:false});
    targets.measure=target(['scale','split']);
    // The widest lookups in ring() and sea() use levels 3.7 and 1.7.
    texture('mask',{w:cols>>1,h:rows>>1,mip:true,levels:4});at('mask');
    texture('mirrored',{w:cols*2,h:rows*2,mip:true,levels:2});at('mirrored',{depth:true});
    strips.reeds.fill(plants.blades);strips.flies.fill(plants.flies);
    // Validate the programs for submerged things before the first walk, without
    // having to draw a second view or read pixels back from the graphics card.
    programs.seen.check();programs.drawn.check();
  }

  // What the sky looks like at this hour, with everything that flies in it.
  function sky(shot,flock){
    const {cols,rows,ratio}=land;
    write('flock',flock.ink);write('shadow',flock.shadow);
    targets.dome.draw(()=>{
      programs.sky.use({grid:[cols,rows,CELL,ratio],sky:[shot.daylight,shot.night,shot.afterglow],sun:[shot.sunX,shot.sunY,shot.solar,shot.radius],
        meteor:[shot.meteor,shot.envelope,shot.fade,+shot.moon],tide:shot.tide*TAU,sundown:shot.horizonX});
      g.cover();
    });
    targets.env.draw(()=>{programs.env.use({grid:[cols,rows,CELL,ratio]});g.cover()});
  }

  // Which patches have grown larger than a cell or two, and so need cutting finer: the
  // corner of all of them in the chart, and the size to cut them to.
  function nearest(cam){
    const {cols,rows}=land,ratio=cols/rows,{eye,ahead}=cam,seen=[];
    let across=0,down=0,west=0,east=cols;
    for(let j=0;j<=8;j++)for(let i=0;i<=4;i++){
      const d=cam.out(i/4,j/8);
      if(d[1]>-.02)continue;
      const t=eye[1]/-d[1],x=eye[0]+d[0]*t,D=eye[2]+d[2]*t-HOME[2],Z=t*(d[1]*ahead[1]+d[2]*ahead[2]),z=D*cos-sin;
      const home=D<Db?Zb:z,m=home/Z,tall=eye[1]*m*m,col=(.5+FOCAL*x/(home*ratio))*cols;
      west=Math.min(west,col);east=Math.max(east,col);
      if(m<1.9&&tall<1.9)continue;
      seen.push([col,(D<Db?1+(Db-D)*FOCAL/(Zb*Zb):.5+FOCAL*(cos+D*sin)/z)*rows]);
      across=Math.max(across,m);down=Math.max(down,tall);
    }
    // The wide sheet moves over to whichever side is looked at.
    wide.corner[0]=-wide.pad+Math.round(Math.max(0,east-cols-wide.pad+4)-Math.max(0,-west-wide.pad+4));
    if(seen.length<2)return null;
    const corner=[],size=[[across,targets.close.w],[down,targets.close.h]].map(([most,n],k)=>{
      const all=seen.map(p=>p[k]),lo=Math.min(...all),hi=Math.max(...all);
      let cut=2**Math.min(0,Math.floor(Math.log2(1.9/most)));
      while((hi-lo)*1.12/cut>n-24)cut*=2;
      corner.push(Math.floor(((lo+hi)/2-n*cut/2)/(cut*8))*cut*8);
      return cut;
    });
    return [...corner,...size];
  }

  // One moment of it.
  //   cam, stood: where we are, and where that would be if we had not gone up to anything
  //   bodies: everything afloat. Those with a `murk` of 0 are on the bottom, and not seen.
  //   the rest: values for the shaders, by name
  function draw({cam,stood,shot,clock,pond,bodies,width,height,...rest}){
    const {cols,rows}=land,ratio=cols/rows,pixel=cols*CELL/width;
    const now={
      ...rest,clock,mirror:1,eye:cam.eye,ahead:cam.ahead,over:cam.over,side:cam.side,stood:stood.eye,stoodAhead:stood.ahead,
      grid:[cols,rows,CELL,ratio],sky:[shot.daylight,shot.night,shot.afterglow],sun:[shot.sunX,shot.sunY,shot.solar,shot.radius],
      tide:shot.tide*TAU,sundown:shot.horizonX,fire:shot.reflection,lamp:normal([(shot.sunX-.5)*ratio,Math.max(.10,HORIZON-shot.sunY),FOCAL]),
      bay:[pond.x0,pond.z0,1/(pond.nx*pond.cell),1/(pond.nz*pond.cell)]
    };
    if(!targets.pond){
      const w=pond.nx,h=pond.nz;
      texture('waves',{format:'R32F',w,h:2*h,smooth:false});
      texture('pond',{format:'RGBA16F',w,h});
      targets.pond=target(['pond']);
    }
    if(pondRevision!==pond.revision){
      write('waves',pond.surface);
      targets.pond.draw(()=>{programs.slopes.use({slope:.5/pond.cell});g.cover()});
      pondRevision=pond.revision;
    }
    // The same surfaces are used in five passes. Place each body just once, furthest first.
    const shown=[];
    bodies.forEach((b,i)=>{
      if(!b.murk)return;
      const {from,all,plain}=ranges[i],body=b.spot,far=Math.hypot(...cam.eye.map((v,k)=>body[k]-v));
      const values={body,pose:b.pose.flat(),murk:b.murk,soaked:[b.line,b.film,b.damp],close:b.close,covered:b.covered,cased:b.cased,layer:b.layer,which:b.which};
      shown.push({far,values,from,count:b.turning?all:plain});
    });
    shown.sort((a,b)=>b.far-a.far);
    const clear=()=>{gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)};
    const cast=(p,settings)=>{
      if(!shown.length)return;
      p.use(settings);
      surfaces.use(()=>{for(const {values,count,from} of shown){
        p.set(values);
        gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,from*2);
      }});
    };
    // The outlines of the things, softened, for the light that comes round them, and the
    // things as the water sees them.
    if(shown.length||!bare){
      // All four uses of 'seen' share this frame's uniforms.
      targets.mask.draw(()=>{clear();cast(programs.seen,{...now,only:2})});shrink('mask');
      gl.enable(gl.DEPTH_TEST);
      targets.mirrored.draw(()=>{clear();cast(programs.seen,{only:1,mirror:-1})});shrink('mirrored');
      gl.disable(gl.DEPTH_TEST);
      bare=!shown.length;
    }
    // Waves move within a sheet. Only a new view changes its position or mark sizes.
    const same=(a,b)=>a.pitch===b.pitch&&a.eye.every((v,i)=>v===b.eye[i]);
    if(!measured||!same(measured.cam,cam)||!same(measured.stood,stood)){
      targets.measure.draw(()=>{programs.measure.use(now);g.cover()});
      detail=nearest(cam)||[0,0,0,0];
      measured={cam,stood};
    }
    // Every patch of water, once.
    const finer=detail;
    for(const [name,sheet] of [['wide',wide.corner],['close',finer]])if(sheet[2])targets[name].draw(()=>{programs.brew.use({...now,sheet});g.cover()});
    // Then the page. First how far away the things are, so that nothing hidden is worked
    // out; then sky and water; then the things, through whatever water is over them; and
    // last the reeds, which are hidden by any thing they stand behind.
    const silent=f=>{gl.colorMask(false,false,false,false);f();gl.colorMask(true,true,true,true)};
    g.page();
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clear(gl.DEPTH_BUFFER_BIT);
    silent(()=>cast(programs.seen,{only:3,mirror:1}));
    gl.depthMask(false);
    programs.print.use({...now,wideAt:wide.corner,closeAt:finer});g.cover();
    // The dry parts already wrote their depth. Only a nearer surface can change it.
    gl.depthMask(true);gl.depthFunc(gl.LESS);
    silent(()=>cast(programs.seen,{only:4}));
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    cast(programs.drawn,{...now,pixel});
    const L=plants.stroke,many=(strip,program,n,count)=>{program.use({...now,pixel,page:height,stroke:L,pen:[Math.max(1,L*.0014),Math.max(2.6,L*.0052)*1.62]});strip.use(()=>gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,n,count))};
    many(strips.reeds,programs.reeds,REED_STRIP,plants.count);
    if(shot.night>0)many(strips.flies,programs.flies,4,plants.lights);
    gl.disable(gl.BLEND);gl.depthMask(true);gl.disable(gl.DEPTH_TEST);
  }
  return {g,resize,sky,draw};
}
