// The marks everything out there is printed with.
uniform sampler2D stamps;
// How many cells wide a mark is at this distance. This is the rule: size means distance.
float W(float z){return clamp(3.4*pow(4./max(z,.02),.5),1.,7.);}
// One mark, stretched over a patch. px is the size of the patch in pixels, known exactly,
// so that no mark ever shimmers.
float stamp(vec2 q,vec2 px,float mark,float angle,float weight){
  if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)return 0.;
  float a=mod(angle*7.63943727,24.),w=clamp(weight*7.,0.,7.),a0=floor(a),w0=min(floor(w),6.),a1=mod(a0+1.,24.),r=mark*8.+w0;
  vec2 S=vec2(24.,64.),c=clamp(q,.5/TILE,1.-.5/TILE),dx=vec2(1./max(px.x,.5)/24.,0.),dy=vec2(0.,1./max(px.y,.5)/64.);
  float lo=mix(textureGrad(stamps,(vec2(a0,r)+c)/S,dx,dy).r,textureGrad(stamps,(vec2(a1,r)+c)/S,dx,dy).r,fract(a));
  float hi=mix(textureGrad(stamps,(vec2(a0,r+1.)+c)/S,dx,dy).r,textureGrad(stamps,(vec2(a1,r+1.)+c)/S,dx,dy).r,fract(a));
  return mix(lo,hi,w-w0);
}
float sign_(float q){return q<.7?DASH:q<.82?EQUALS:q<.94?TILDE:DOT;}
// How far something moves across the page while an eye takes it in, in cells, because we
// are moving. What goes by faster than its own marks are large grows a little fainter.
uniform vec4 moving;
vec2 passing(vec3 r){
  float Y=dot(r,over),Z=max(dot(r,ahead),.02);vec2 at=vec2(dot(r,side),Y);
  vec3 d=vec3(-dot(moving.xyz,side),Z*moving.w-dot(moving.xyz,over),-dot(moving.xyz,ahead)-Y*moving.w);
  return F*grid.y*(d.xy*Z-at*d.z)/(Z*Z);
}
float clear(vec2 v,vec2 size){v/=size;return .82+.18*exp(-1.5*dot(v,v));}
// Light from behind: the outline of whatever can be opened, softened.
uniform sampler2D mask;
uniform vec4 halo;                // how much of the sun or moon shows behind each
uniform vec3 behind;
float ring(vec2 page){
  vec2 t=vec2(page.x,1.-page.y);
  return min(dot(halo,textureLod(mask,t,.8)*1.05+textureLod(mask,t,2.2)*.95+textureLod(mask,t,3.7)*.55),1.35);
}
