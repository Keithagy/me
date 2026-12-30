---
title: Recording
date: 2019-02-02
aliases: song
---
![A recording, with its own picture](tone.mp3)

```glsl picture
// It has a function of its own.
float wave(float x){return sin(x*6.+time)*loud;}
vec3 picture(vec2 p){return vec3(bell((p.y-wave(p.x))*12.));}
```

Its notes.

![A second recording, without one](tone.mp3)

And its notes.
