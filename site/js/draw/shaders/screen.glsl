// What a drawing in code can use. The rest of it is written by whoever makes the picture:
// `vec3 picture(vec2 p)`, where p is 0 in the middle and 1 at the edge of the shorter side.
//
// This is a promise to everything already written, so nothing in it is ever changed, and
// nothing is added: a new name could be one that an old picture has for something of its
// own. Whatever is wanted next goes in a second kind, `glsl picture 2`, beside this one.
uniform float time;       // seconds
uniform float loud;       // how loud the recording is, from 0 to 1
uniform float near;       // 0 from across the water, 1 in front of it
uniform float px;         // the size of a pixel
uniform vec2 frame,cover; // half the size of the screen, and how much of it a photograph or film covers
uniform sampler2D feed;
out vec4 color;
const float TAU=6.28318530718;
float sq(float x){return x*x;}
float sat(float x){return clamp(x,0.,1.);}
float ease(float a,float b,float x){float v=sat((x-a)/(b-a));return v*v*(3.-2.*v);}
float bell(float x){return exp(-x*x);}
float tone(vec3 c){return dot(c,vec3(.25,.62,.13));}
float hash(ivec2 p){
  uint x=uint(p.x)*0x9e3779b9u^uint(p.y)*0x85ebca6bu;
  x^=x>>16;x*=0x7feb352du;x^=x>>15;x*=0x846ca68bu;x^=x>>16;
  return float(x)*(1./4294967296.);
}
float hash(ivec2 p,int k){return hash(p+ivec2(k*197,k*-431));}
float hash(vec2 p,int k){return hash(ivec2(floor(p)),k);}
uniform sampler2D grit;
float noise(vec2 p){vec2 f=fract(p);return textureLod(grit,(floor(p)+f*f*(3.-2.*f)+.5)/256.,0.).r;}
float box(vec2 p,vec2 b){vec2 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,q.y),0.);}
