---
title: Tile packer
date: 2020-09-08
density: dense
source: source
files: **
---

*A stand-in, made up to fill the years.*

The slow part was not the part I had been making faster. It is safe to run twice. That turned out to matter more than how fast it is.

## Search

It is safe to run twice. That turned out to matter more than how fast it is. The first version was wrong in a way that took a week to notice.

```js lib/search.js "function search"
```

## Read

It reads the whole file before it does anything, which is fine up to a size nobody will reach. I would not write it like this again, but I have not had to. There is no configuration. If it should do something else, change it. I measured it six times and threw away the first run. The names are the hard part, so there are few of them.

```js lib/read.js "function read"
```

## Smooth

It has run every night at seven since then, and has been wrong once. It began as six lines in one file, and most of those are still there. Errors say what was wrong, where, and what to write instead. It is safe to run twice. That turned out to matter more than how fast it is. The first version was wrong in a way that took a week to notice.

```js lib/smooth.js "function smooth"
```

```glsl picture
vec3 picture(vec2 p){
  float row=floor(p.y*19.),x=p.x+.1*sin(time*.5+row);
  float ink=ease(.12,.05,abs(fract(x*13.*.5+hash(vec2(row,1.),3))-.5));
  return mix(vec3(.05,.07,.10),vec3(1.,.78,.50),ink*(.4+.6*near));
}
```

It reads the whole file before it does anything, which is fine up to a size nobody will reach. I measured it four times and threw away the first run.

It began as six lines in one file, and most of those are still there. I measured it forty times and threw away the first run. It is safe to run twice. That turned out to matter more than how fast it is. The interesting case is the empty one. What it cannot parse it leaves exactly as it was. The slow part was not the part I had been making faster. The names are the hard part, so there are few of them.

There is no configuration. If it should do something else, change it. It has run every night at seven since then, and has been wrong once. The names are the hard part, so there are few of them. A test for each mistake I made, and none for the ones I did not. What it cannot parse it leaves exactly as it was.
