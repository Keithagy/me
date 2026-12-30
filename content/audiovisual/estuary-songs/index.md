---
title: Estuary songs
date: 2022-11-21
---

![Slow tones, like something breathing.](sound.wav)

*A stand-in, made up to fill the years.*

```glsl picture
vec3 picture(vec2 p){
  float row=floor(p.y*23.),x=p.x+.1*sin(time*.5+row);
  float ink=ease(.12,.05,abs(fract(x*4.*.5+hash(vec2(row,1.),3))-.5));
  return mix(vec3(.05,.07,.10),vec3(1.,.78,.50),ink*(.4+.6*near));
}
```

The whole of it comes from one recording of a gate at the Old Ferry. The slow part is the point of it. There are twenty layers, and most of them cannot be heard alone. It should be played quietly, in a room with something else going on.
