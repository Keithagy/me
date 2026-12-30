// Fireflies. VERTEX is where one is, and how bright; the rest is what it looks like.
#ifdef VERTEX
layout(location=0) in vec3 aPlace;
layout(location=1) in vec3 aDrift;
layout(location=2) in vec2 aWhen;
uniform float page,stroke;
out vec2 vOn;
flat out float vPulse;
void main(){
  float phase=aWhen.x*tide/TAU+aWhen.y+.07*sin(2.*tide+aDrift.y),dt=(phase-floor(phase+.5))*15./aWhen.x;
  vPulse=exp(-sq(dt/(dt<0.?.125:.245)))*ease(.02,.33,sky.y)*(.72+.13*sky.y);
  vec3 r=aPlace+aDrift.x*vec3(sin(tide+aDrift.y),-.6*cos(2.*tide+aDrift.y),0.)-eye;float Z=dot(r,ahead);
  vOn=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
  float size=clamp(stroke*.0017,.9,1.55)*min(aDrift.z/max(Z,.05),2.6)*7./page*2.*Z;
  if(vPulse<.015||Z<.12){gl_Position=vec4(2.,2.,2.,1.);return;}
  gl_Position=vec4(2.*F*dot(r,side)/grid.w+vOn.x*size/grid.w,2.*F*dot(r,over)+vOn.y*size,Z-.03,Z);
}
#else
in vec2 vOn;
flat in float vPulse;
out vec4 color;
void main(){
  float d=length(vOn);
  vec3 c=mix(vec3(1.,.956,.514),vec3(1.,.80,.24),sat(d/.4));
  float a=d<.16?mix(1.,.63,d/.16):d<.45?mix(.63,.12,(d-.16)/.29):mix(.12,0.,sat((d-.45)/.55));
  color=vec4((c*a+vec3(1.,.95,.63)*ease(.17,.12,d))*vPulse,0.);
}
#endif
