---
title: Offing
date: 2026-11-21
aliases: was-offing
---

![A low chord that comes and goes.](sound.mp3)

*A stand-in, made up to fill the years.*

```glsl picture
vec3 picture(vec2 p){
  float n=0.,a=.5;
  for(int i=0;i<4;i++){n+=a*noise(p*4.+time*.1);p*=1.9;a*=.5;}
  return mix(vec3(.05,.08,.16),vec3(.80,.72,.58),ease(.2,.8,n));
}
```

Made in one evening and listened to for a month before anything was changed. It should be played quietly, in a room with something else going on. There are three layers, and most of them cannot be heard alone. The hiss is the tape. I tried it without, and it was worse.

The whole of it comes from one recording of a gate at Mudlark Reach. Shot at five, from the same place, on three different days. I asked four people where it ends, and got as many answers. Made in one evening and listened to for a month before anything was changed.

The whole of it comes from one recording of a gate at Heron Sluice. It ends where it began, so it can go round. There are twenty layers, and most of them cannot be heard alone. The hiss is the tape. I tried it without, and it was worse.
