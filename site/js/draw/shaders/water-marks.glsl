// The water chart is shared by the mark preparation and the final print.
uniform sampler2D wide,widePen,close,closePen,split;
uniform vec4 wideAt,closeAt; // the corner and patch size of each sheet
uniform vec2 markOrigin;

// ---- Looking up a patch of water. Close by there is a finer sheet of them.
bool nearby(vec2 g,out vec2 at){
  at=(g-closeAt.xy)/closeAt.zw;
#ifdef FINE
  // The entire strip, including every tap around a mark, fits on this sheet.
  return true;
#else
  return closeAt.z>0.&&all(greaterThan(at,vec2(1.)))&&all(lessThan(at,vec2(textureSize(close,0))-1.));
#endif
}
vec4 toneAt(vec2 g){vec2 p;return nearby(g,p)?texture(close,p/vec2(textureSize(close,0))):texture(wide,(g-wideAt.xy)/vec2(textureSize(wide,0)));}
vec4 penAt(vec2 g){vec2 p;return nearby(g,p)?texture(closePen,p/vec2(textureSize(closePen,0))):texture(widePen,(g-wideAt.xy)/vec2(textureSize(widePen,0)));}
// Over all that a mark covers, when it covers several.
vec4 toneOver(vec2 g,vec2 size){
  vec2 d=max(size-1.,0.)*.25;
  if(size.x+size.y<2.5)return toneAt(g);
  vec4 a=toneAt(g+d*vec2(-1.,-1.5)),b=toneAt(g+d*vec2(1.,-.5));
  // On a single row the last two taps repeat the first two. Keep the
  // addition order so the average rounds exactly as it did with four taps.
  if(d.y==0.)return (a+b+a+b)*.25;
  return (a+b+toneAt(g+d*vec2(-1.,.5))+toneAt(g+d*vec2(1.,1.5)))*.25;
}
float choose(float q,float glint,float least,float few){return sun.z*glint>least&&q<few?GLINT:sign_(q);}

// ---- One of the landing page's own marks, and how far it has been outgrown: 0 not at
// all, 1 altogether.
// A random threshold belongs to a whole mark, including when its centre
// lies across the boundary of the cell currently being printed.
struct Mark{vec2 corner,span;float sign,q,gone,state;vec2 level;int row;};
Mark markAt(vec2 g){
  Mark o;
  vec4 T=course(floor(g));
  o.corner=floor(g)-T.xy;o.span=vec2(T.z,T.z>3.5?2.:1.);o.sign=floor(T.w)-1.;o.q=fract(T.w);
  o.row=clamp(int(o.corner.y*2.+o.span.y),0,textureSize(split,0).x-1);
  vec4 s=texelFetch(split,ivec2(o.row,0),0);
  // measure.glsl establishes when the whole row is on one side of the split.
  o.gone=s.w!=0.?max(0.,s.w):smoothstep(-.09,.09,s.z-.5*(hash(o.corner,43)-.5));
  o.level=s.xy;o.state=s.w;
  return o;
}

// The reflected courses beyond the left and right edges use the same offsets
// in reverse order. Keep separate entries there, where corners can overlap.
vec2 markKey(vec2 cell,Mark m){
  return cell.x>=0.&&cell.x<grid.x?m.corner:cell;
}
vec3 markPen(Mark m,vec2 mid){
  vec4 pen=penAt(mid);
  return vec3(pen.xy,m.sign<0.?choose(m.q,pen.z,.48,.34):m.sign);
}
