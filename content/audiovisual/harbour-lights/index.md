---
title: Harbour lights
date: 2025-11-21
---

![A hum, and another a little above it.](sound.m4a)

*A stand-in, made up to fill the years.*

```glsl picture
vec3 picture(vec2 p){
  float n=0.,a=.5;
  for(int i=0;i<4;i++){n+=a*noise(p*8.+time*.1);p*=1.9;a*=.5;}
  return mix(vec3(.05,.08,.16),vec3(.80,.72,.58),ease(.2,.8,n));
}
```

Shot at seven, from the same place, on four different days. The whole of it comes from one recording of a gate at Tern Island. It should be played quietly, in a room with something else going on. Nothing is cut. What sounds like a cut is a wave.

Each line moves at its own speed, and they meet about once an hour. The slow part is the point of it. There are three layers, and most of them cannot be heard alone.

Each line moves at its own speed, and they meet about once an hour. Nothing is cut. What sounds like a cut is a wave. It should be played quietly, in a room with something else going on. Made in one evening and listened to for a month before anything was changed. The whole of it comes from one recording of a gate at Heron Sluice. The slow part is the point of it.

| | |
|---|---|
| Picture | Made in one evening and listened to for a month before anything was changed. |
| Shown | It should be played quietly, in a room with something else going on. |
| Length | It ends where it began, so it can go round. |

See also [this](#nets-at-brackwater).
