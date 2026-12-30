---
title: Mooring
date: 2021-06-30
---

```glsl picture
vec3 picture(vec2 p){
  float n=0.,a=.5;
  for(int i=0;i<4;i++){n+=a*noise(p*6.+time*.1);p*=1.9;a*=.5;}
  return mix(vec3(.05,.08,.16),vec3(.80,.72,.58),ease(.2,.8,n));
}
```

*A stand-in, made up to fill the years.*

There are twenty layers, and most of them cannot be heard alone. The picture was finished first, and the sound was made to fit it. Made in one evening and listened to for a month before anything was changed.

| | |
|---|---|
| Length | Shot at five, from the same place, on six different days. |
| Tape | The whole of it comes from one recording of a gate at Cold Harbour. |
| Tape | Nothing is cut. What sounds like a cut is a wave. |
