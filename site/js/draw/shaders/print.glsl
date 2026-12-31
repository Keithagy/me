// Every pixel is part of a mark on the sky or water, or lies between marks.
out vec4 color;
uniform sampler2D dome,domePen,ground,hills,scale;
#ifdef PREPARED
uniform sampler2D markPaint,markPenSheet;
#endif

vec3 seaPrint(vec2 g){
  Mark was=markAt(g);
  vec4 measure=texelFetch(scale,ivec2(was.row,0),0);
  vec4 M=vec4(0.);float ink=0.;
#ifdef PREPARED
  ivec2 at=ivec2(markKey(floor(g),was)-markOrigin);
  vec4 paint=texelFetch(markPaint,at,0);
  was.gone=paint.w;
#endif
  if(was.gone<1.){
#ifdef PREPARED
    vec3 pen=texelFetch(markPenSheet,at,0).xyz;
#else
    vec2 mid=was.corner+was.span*.5;
    vec3 pen=markPen(was,mid);
#endif
    ink=stamp((g-was.corner)/was.span,was.span*measure.xy*grid.z,pen.z,pen.x,pen.y)*(1.-was.gone);
#ifdef PREPARED
    M=paint*ink;
#else
    if(ink>0.)M=toneOver(mid,was.span)*ink;
#endif
  }
  // It has split, or closed up with its neighbours. These marks lie on the same patches in
  // staggered courses, in steps of two, each with a threshold of its own. A mark is whole
  // or absent, never cut.
  vec2 level=was.level,top=ceil(level);
#ifndef DISTANT
  if(was.state>=0.){
    vec2 id=floor(g/exp2(top));
    vec2 h=.12+.76*vec2(hash(id,int(top.x)+20),hash(id.yx,int(top.y)+50)),v=smoothstep(h-.12,h+.12,top-level);
    for(int i=0;i<2;i++){
      float share=i==0?1.-max(v.x,v.y):max(v.x,v.y);
      if(share<=.004)continue;
      vec2 size=exp2(top-(i==0?step(.998,v):step(.002,v)));
      float slide=hash(vec2(floor(g.y/size.y),3.),int(size.y*64.)+7)*size.x;
      vec2 p=vec2(g.x+slide,g.y)/size,n=floor(p),mid=(n+.5)*size-vec2(slide,0.);
#ifdef PREPARED
      float gone=was.state>0.?1.:texelFetch(markPaint,ivec2(floor(mid)-markOrigin),0).w;
#else
      float gone=was.state>0.?1.:markAt(mid).gone;
#endif
      if(gone<=.004)continue;
      float q=hash(n,int(size.x*16.)+13);vec4 pen=penAt(mid);
      float a=stamp(p-n,size*measure.xy*grid.z,choose(q,pen.z,.62,.20),pen.x,pen.y)*share*gone;
      if(a>.003){M+=toneOver(mid,size)*a;ink=max(ink,a);}
    }
  }
#endif
  // Each mark has one tone, on a ground that has none of its edges.
  vec4 G=toneOver(g,exp2(max(top,vec2(0.))));
  vec3 between=G.rgb*(1.-.6*G.a),print=ink>.003?mix(between,M.rgb/ink*(1.+.4*G.a),min(ink,1.)):between;
  if(moving==vec4(0.))return print/255.;
  float Zh;
  return mix(G.rgb,print,clear(passing(spot(g,Zh)-eye),measure.zw))/255.;
}

// ---- The sky's cells, as patches of a dome. Those of the moon are in quarters.
uniform vec4 quarters;
vec3 skyPrint(vec2 g,vec2 at,vec3 dir){
  vec2 cell=floor(g);
  ivec2 c=ivec2(clamp(cell,vec2(0.),vec2(grid.x,quarters.w)-1.));
  vec2 near=cell-quarters.xy,quarter=floor(2.*(g-cell));
  bool fine=min(near.x,near.y)>=0.&&max(near.x,near.y)<quarters.z;
  if(fine)c=ivec2(2.*near+quarter+vec2(0.,quarters.w));
  vec4 light=texelFetch(dome,c,0),pen=texelFetch(domePen,c,0);
  vec2 span=vec2(1.),part=vec2(0.);
  if(pen.z>WING+.5){int i=int(pen.z-WING-.5);span=vec2(2.);part=vec2(i&1,i>>1);pen.z=WING;}
  if(fine&&pen.z==DISC){span=vec2(.5);part=-.5*quarter;}
  float ink=mix(.6,stamp((g-cell+part)/span,span*grid.z,pen.z,pen.x,pen.y),clear(passing(dir*60.),span));
  light.rgb+=behind*ring(at)*.60;
  return (light.rgb*(1.+light.w*(ink-.6))+ink*pen.w*vec3(1.,.97,.84))/255.;
}
void main(){
  vec2 at=gl_FragCoord.xy/(grid.xy*grid.z);at.y=1.-at.y;
  vec3 dir=look(at),c=vec3(0.);
  // Below the lowest possible shoreline, no hill or sky can appear. Skip
  // the trigonometry that maps a direction back onto the sky.
  vec2 d=-dir.y>.12*dir.z?vec2(.5,1.):unroll(dir),g=d*grid.xy;
  // Along the far bank the hills stand in the water, and give way to it over a few rows.
  float shore=step(.70,d.y);
  if(d.y>.65&&d.y<.76){
    ivec2 cell=ivec2(clamp(g,vec2(0.),grid.xy-1.));
    shore=ease(-.008,.056,(float(cell.y)+.5)/grid.y-texelFetch(hills,ivec2(cell.x,1),0).x+.014*(texelFetch(ground,cell,0).x-.5));
  }
  if(shore<1.)c=skyPrint(g,at,dir);
  if(shore>0.){
    dir.y=min(dir.y,-.0035);
#ifdef DISTANT
    // Past the pond the height is exactly zero on all three readings.
    vec3 P=eye+dir*(eye.y/-dir.y);
#else
    vec3 P=eye-dir*(eye.y/dir.y);
    for(int i=0;i<3;i++)P=eye+dir*((eye.y-swell(P.xz).x)/-dir.y);
#endif
    c=mix(c,seaPrint(chart(P.xz)),shore);
  }
  color=vec4(c,1.);
}
