---
title: Bow wave
date: 2023-06-30
---

```glsl picture
vec3 picture(vec2 p){
  float row=floor(p.y*21.),x=p.x+.1*sin(time*.5+row);
  float ink=ease(.12,.05,abs(fract(x*4.*.5+hash(vec2(row,1.),3))-.5));
  return mix(vec3(.05,.07,.10),vec3(1.,.78,.50),ink*(.4+.6*near));
}
```

*A stand-in, made up to fill the years.*

The slow part is the point of it. Made in one evening and listened to for a month before anything was changed. It ends where it began, so it can go round.

Shot at midnight, from the same place, on nine different days. There are forty layers, and most of them cannot be heard alone. Each line moves at its own speed, and they meet about once an hour.

The hiss is the tape. I tried it without, and it was worse. Each line moves at its own speed, and they meet about once an hour. The slow part is the point of it. I asked six people where it ends, and got as many answers. The whole of it comes from one recording of a gate at Withy Dyke. Shot at midnight, from the same place, on four different days. The picture was finished first, and the sound was made to fit it.
