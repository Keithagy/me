---
title: Lantern
date: 2026-04-19
density: dense
source: source
files: **
---

*A stand-in, made up to fill the years.*

What it cannot parse it leaves exactly as it was. The first version was wrong in a way that took a week to notice. The slow part was not the part I had been making faster. Everything is held in one flat array, because that is what the machine likes to read.

## Clamp

It has run every night at noon since then, and has been wrong once. Errors say what was wrong, where, and what to write instead. I would not write it like this again, but I have not had to. There is no configuration. If it should do something else, change it.

```js clamp.js "function clamp"
```

```glsl picture
vec3 picture(vec2 p){
  float v=sin(p.x*19.+time*.4)+sin(p.y*13.-time*.3);
  return mix(vec3(.04,.09,.14),vec3(.95,.55,.30),ease(-1.6,1.6,v));
}
```

Everything is held in one flat array, because that is what the machine likes to read. A test for each mistake I made, and none for the ones I did not.

The interesting case is the empty one. I measured it twenty times and threw away the first run. It is safe to run twice. That turned out to matter more than how fast it is. The first version was wrong in a way that took a week to notice. I would not write it like this again, but I have not had to. A test for each mistake I made, and none for the ones I did not. The names are the hard part, so there are few of them.
