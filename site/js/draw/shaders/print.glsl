// Then the page: every pixel of it is part of a mark on the sky or on the water, or lies
// between marks.
out vec4 color;
uniform sampler2D dome,domePen,ground,hills,wide,widePen,close,closePen;
uniform vec4 wideAt,closeAt;      // the corners of the two sheets of water, and the size of their patches
uniform vec3 stood,stoodAhead;    // where you stand on the water, and the way you face from there

// ---- Looking up a patch of water. Close by there is a finer sheet of them.
bool nearby(vec2 g,out vec2 at){at=(g-closeAt.xy)/closeAt.zw;return closeAt.z>0.&&all(greaterThan(at,vec2(1.)))&&all(lessThan(at,vec2(textureSize(close,0))-1.));}
vec4 toneAt(vec2 g){vec2 p;return nearby(g,p)?texture(close,p/vec2(textureSize(close,0))):texture(wide,(g-wideAt.xy)/vec2(textureSize(wide,0)));}
vec4 penAt(vec2 g){vec2 p;return nearby(g,p)?texture(closePen,p/vec2(textureSize(closePen,0))):texture(widePen,(g-wideAt.xy)/vec2(textureSize(widePen,0)));}
// Over all that a mark covers, when it covers several.
vec4 toneOver(vec2 g,vec2 size){
  vec2 d=max(size-1.,0.)*.25;
  return size.x+size.y<2.5?toneAt(g):(toneAt(g+d*vec2(-1.,-1.5))+toneAt(g+d*vec2(1.,-.5))+toneAt(g+d*vec2(-1.,.5))+toneAt(g+d*vec2(1.,1.5)))*.25;
}
float choose(float q,float glint,float least,float few){return sun.z*glint>least&&q<few?GLINT:sign_(q);}

// ---- One of the landing page's own marks, and how far it has been outgrown: 0 not at
// all, 1 altogether.
struct Mark{vec2 corner,span,cell,own;float sign,q,Z,gone;}; // cell: how large one of its cells has become. own: how large it counts as.
Mark markAt(vec2 g){
  Mark o;
  vec4 T=course(floor(g));
  o.corner=floor(g)-T.xy;o.span=vec2(T.z,T.z>3.5?2.:1.);o.sign=floor(T.w)-1.;o.q=fract(T.w);
  float Zh;
  vec3 M=spot(o.corner+o.span*.5,Zh);
  float Z=max(dot(M-eye,ahead),.03),m=max(Zh/Z,.05);
  o.cell=vec2(m,eye.y*m*m);
  // The size of a mark is settled mostly from where you stand on the water, not from
  // wherever a passage has taken you. So on the way to a thing the marks round it grow as it
  // does, and the two are never sheets that slide over each other. A little does depend on
  // how near you are, or up close a mark would be as large as a plate.
  float Zs=max(dot(M-stood,stoodAhead),.85);m=max(Zh/Zs,.05);
  o.own=pow(vec2(m,stood.y*m*m),vec2(.62))*pow(o.cell,vec2(.38));o.Z=pow(Zs,.62)*pow(Z,.38);
  vec2 more=log2(o.own/(W(o.Z)/W(Zh)));
  o.gone=smoothstep(-.09,.09,max(max(more.x,more.y),-more.y-.35)-.62-.5*(hash(o.corner,43)-.5));
  return o;
}
vec3 seaPrint(vec2 g){
  Mark was=markAt(g);
  vec4 M=vec4(0.);float ink=0.;
  if(was.gone<1.){
    vec2 mid=was.corner+was.span*.5;vec4 pen=penAt(mid);
    ink=stamp((g-was.corner)/was.span,was.span*was.cell*grid.z,was.sign<0.?choose(was.q,pen.z,.48,.34):was.sign,pen.x,pen.y)*(1.-was.gone);
    M=toneOver(mid,was.span)*ink;
  }
  // It has split, or closed up with its neighbours. These marks lie on the same patches in
  // staggered courses, in steps of two, each with a threshold of its own. A mark is whole
  // or absent, never cut.
  vec2 want=vec2(W(was.Z),max(1.,W(was.Z)/2.1)),level=log2(want/was.own),top=ceil(level),id=floor(g/exp2(top));
  vec2 h=.12+.76*vec2(hash(id,int(top.x)+20),hash(id.yx,int(top.y)+50)),v=smoothstep(h-.12,h+.12,top-level);
  for(int i=0;i<2;i++){
    float share=i==0?1.-max(v.x,v.y):max(v.x,v.y);
    if(share<=.004)continue;
    vec2 size=exp2(top-(i==0?step(.998,v):step(.002,v)));
    float slide=hash(vec2(floor(g.y/size.y),3.),int(size.y*64.)+7)*size.x;
    vec2 p=vec2(g.x+slide,g.y)/size,n=floor(p),mid=(n+.5)*size-vec2(slide,0.);
    Mark there=markAt(mid);
    if(there.gone<=.004)continue;
    float q=hash(n,int(size.x*16.)+13);vec4 pen=penAt(mid);
    float a=stamp(p-n,size*was.cell*grid.z,choose(q,pen.z,.62,.20),pen.x,pen.y)*share*there.gone;
    if(a>.003){M+=toneOver(mid,size)*a;ink=max(ink,a);}
  }
  // Each mark has one tone, on a ground that has none of its edges.
  vec4 G=toneOver(g,exp2(max(top,vec2(0.))));
  vec3 between=G.rgb*(1.-.6*G.a),print=ink>.003?mix(between,M.rgb/ink*(1.+.4*G.a),min(ink,1.)):between;
  float Zh;
  return mix(G.rgb,print,clear(passing(spot(g,Zh)-eye),want*was.cell/was.own))/255.;
}

// ---- The sky's cells, as patches of a dome
vec3 skyPrint(vec2 g,vec2 at,vec3 dir){
  vec2 cell=floor(g);
  ivec2 c=ivec2(clamp(cell,vec2(0.),vec2(textureSize(dome,0)-1)));
  vec4 light=texelFetch(dome,c,0),pen=texelFetch(domePen,c,0);
  vec2 span=vec2(1.),part=vec2(0.);
  if(pen.z>WING+.5){int i=int(pen.z-WING-.5);span=vec2(2.);part=vec2(i&1,i>>1);pen.z=WING;}
  float ink=mix(.6,stamp((g-cell+part)/span,span*grid.z,pen.z,pen.x,pen.y),clear(passing(dir*60.),span));
  light.rgb+=behind*ring(at)*.60;
  return (light.rgb*(1.+light.w*(ink-.6))+ink*pen.w*vec3(1.,.97,.84))/255.;
}
void main(){
  vec2 at=gl_FragCoord.xy/(grid.xy*grid.z);at.y=1.-at.y;
  vec3 dir=look(at),c=vec3(0.);
  vec2 d=unroll(dir),g=d*grid.xy;
  // Along the far bank the hills stand in the water, and give way to it over a few rows.
  float shore=step(.70,d.y);
  if(d.y>.65&&d.y<.76){
    ivec2 cell=ivec2(clamp(g,vec2(0.),grid.xy-1.));
    shore=ease(-.008,.056,(float(cell.y)+.5)/grid.y-texelFetch(hills,ivec2(cell.x,1),0).x+.014*(texelFetch(ground,cell,0).x-.5));
  }
  if(shore<1.)c=skyPrint(g,at,dir);
  if(shore>0.){
    dir.y=min(dir.y,-.0035);
    vec3 P=eye-dir*(eye.y/dir.y);
    for(int i=0;i<3;i++)P=eye+dir*((eye.y-swell(P.xz).x)/-dir.y);
    c=mix(c,seaPrint(chart(P.xz)),shore);
  }
  color=vec4(c,1.);
}
