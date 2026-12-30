// Names someone would choose for something of their own. If `glsl picture` were ever given
// one of these, this would not compile, and neither would what people have written.
uniform float unused;
const float PI=3.14159265;
#define rot(a) mat2(cos(a),-sin(a),sin(a),cos(a))
struct Wave{vec2 at;float size;};
float random(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.03+7.;a*=.5;}return v;}
float circle(vec2 p,float r){return length(p)-r;}
float line(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.));}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
vec3 palette(float t){return .5+.5*cos(6.28318*(t+vec3(0.,.33,.67)));}
vec3 hsv(vec3 c){vec3 p=abs(fract(c.xxx+vec3(1.,2./3.,1./3.))*6.-3.);return c.z*mix(vec3(1.),clamp(p-1.,0.,1.),c.y);}
float luma(vec3 c){return dot(c,vec3(.299,.587,.114));}
float wave(float x){return sin(x);}
vec2 rotate(vec2 p,float a){return rot(a)*p;}
float remap(float x,float a,float b){return (x-a)/(b-a);}
float saturate(float x){return clamp(x,0.,1.);}
vec4 blend(vec4 a,vec4 b){return mix(a,b,b.a);}
vec3 colour(float x){return palette(x);}
float grid(vec2 p){vec2 q=abs(fract(p)-.5);return min(q.x,q.y);}
vec3 picture(vec2 p){
  Wave w=Wave(rotate(p,time*.1),.4);
  float t=time,mouse=.3,resolution=2.,aspect=1.5,seed=4.,light=.8,shade=.4,depth=remap(p.y,-1.,1.),scale=1.,uv=p.x,st=p.y,ink=.2,d=smin(circle(w.at,w.size),line(w.at,vec2(-.6),vec2(.7,.2)),.2);
  vec3 c=mix(colour(fbm(w.at*3.)+depth),hsv(vec3(uv*.2+st*.1,.7,light)),step(d,0.));
  c=blend(vec4(c,1.),vec4(vec3(shade),smoothstep(px*2.,0.,grid(p*resolution*aspect))*ink)).rgb;
  return saturate(luma(c)*scale+mouse)*c+random(floor(p*9.)+seed)*.05*wave(t);
}
