---
title: Wash
date: 2020-11-20
---

![A hum, and another a little above it.](sound.wav)

```glsl picture
vec3 picture(vec2 p){
  float v=sin(p.x*21.+time*.4)+sin(p.y*11.-time*.3);
  return mix(vec3(.04,.09,.14),vec3(.95,.55,.30),ease(-1.6,1.6,v));
}
```

| | |
|---|---|
| Picture | The slow part is the point of it. |
| Shot | Nothing is cut. What sounds like a cut is a wave. |
| Picture | Nothing is cut. What sounds like a cut is a wave. |

See also [this](#seiche).

<!-- A stand-in, made up to fill the years. -->
