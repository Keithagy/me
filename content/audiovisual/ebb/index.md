---
title: Ebb
date: 2026-12-29
---

![Ebb, twenty-one seconds of a slow tide.](ebb.mp3)

```glsl picture
// Warm and cold light moving over each other in long, slow swells. Come closer
// and the same light turns out to lie along fine lines.
float heave(vec2 p,float t){
  return .60*sin(p.y*4.6+1.3*sin(p.x*1.7+t*.23)-t*.38)
    +.42*sin(p.x*2.7+p.y*1.9+t*.29+1.1*sin(p.y*2.1-t*.17))
    +.22*sin(p.x*5.7-p.y*2.6-t*.46+2.);
}
vec3 picture(vec2 p){
  vec2 o=p*vec2(.69,-.69);
  float lift=heave(o,time),swing=(1.1+3.4*loud)*bell(o.x*.60)*bell(o.y*.80),y=o.y*21.+lift*swing;
  float gx=(heave(o+vec2(.01,0.),time)-lift)*100.*swing,gy=21.+(heave(o+vec2(0.,.01),time)-lift)*100.*swing;
  float slope=length(vec2(gx,gy))*px*.69;
  float line=mix(1.-smoothstep(slope*.35,slope*1.35,.5-abs(fract(y)-.5)),.13,ease(.28,.8,slope));
  vec3 wash=mix(vec3(.05,.20,.34),vec3(1.05,.56,.34),ease(-.85,.95,lift*.95-.50*o.y));
  float band=ease(.30,.12,abs(fract(o.y*2.7+lift*.62)-.5));
  vec3 c=wash*(.52+.30*lift)+mix(vec3(.75,1.,1.10),vec3(1.25,.96,.62),ease(-.5,.6,-o.y+lift*.4))*band*.62;
  c*=mix(1.,.40+1.35*line,ease(.20,1.,near));
  // The lines part for the words.
  return mix(c,vec3(.027,.056,.082),.94*near*ease(.227,.013,box(p-vec2(0.,-.76),vec2(.307,.04))));
}
```

*A stand-in, until there is a piece here.*

| | |
|---|---|
| Sound | twenty-one seconds, in stereo |
| Picture | drawn as you watch, never twice the same |

The picture is not a recording. Two swells of light, one warm and one cold, move over each other at speeds that never quite meet, and forty lines are laid along them. From across the water you see only the light. Close to, you see only the lines.

When the sound plays, the lines follow how loud it is, thirty times a second. When it stops they go back to breathing by themselves.
