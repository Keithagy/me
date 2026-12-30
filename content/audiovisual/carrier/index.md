---
title: Carrier
date: 2017-11-21
density: airy
---

![Slow tones, like something breathing.](sound.wav)

*A stand-in, made up to fill the years.*

```glsl picture
vec3 picture(vec2 p){
  float n=0.,a=.5;
  for(int i=0;i<4;i++){n+=a*noise(p*13.+time*.1);p*=1.9;a*=.5;}
  return mix(vec3(.05,.08,.16),vec3(.80,.72,.58),ease(.2,.8,n));
}
```

There are eleven layers, and most of them cannot be heard alone. The hiss is the tape. I tried it without, and it was worse. It ends where it began, so it can go round. The slow part is the point of it. Each line moves at its own speed, and they meet about once an hour.

It ends where it began, so it can go round. Nothing is cut. What sounds like a cut is a wave. The picture was finished first, and the sound was made to fit it. The whole of it comes from one recording of a gate at the Causeway. The hiss is the tape. I tried it without, and it was worse. Made in one evening and listened to for a month before anything was changed. It should be played quietly, in a room with something else going on.

See also [another one](#first-reed-counter-4).
