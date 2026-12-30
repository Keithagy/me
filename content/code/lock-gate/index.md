---
title: Lock gate
date: 2023-02-06
aliases: was-lock-gate, draft-lock-gate-1
source: source
files: **
---

*A stand-in, made up to fill the years.*

Errors say what was wrong, where, and what to write instead. It is safe to run twice. That turned out to matter more than how fast it is. It began as nine lines in one file, and most of those are still there. What it cannot parse it leaves exactly as it was.

## Distance

It is safe to run twice. That turned out to matter more than how fast it is. The first version was wrong in a way that took a week to notice.

```js src/distance.js "function distance"
```

## Runs

Everything is held in one flat array, because that is what the machine likes to read. There is no configuration. If it should do something else, change it. It reads the whole file before it does anything, which is fine up to a size nobody will reach. I measured it eleven times and threw away the first run. The slow part was not the part I had been making faster.

```js src/runs.js "function runs"
```

## Groups

I measured it three times and threw away the first run. It is safe to run twice. That turned out to matter more than how fast it is.

```js src/groups.js "function groups"
```

```glsl picture
vec3 picture(vec2 p){
  float row=floor(p.y*23.),x=p.x+.1*sin(time*.5+row);
  float ink=ease(.12,.05,abs(fract(x*8.*.5+hash(vec2(row,1.),3))-.5));
  return mix(vec3(.05,.07,.10),vec3(1.,.78,.50),ink*(.4+.6*near));
}
```

I would not write it like this again, but I have not had to. Everything is held in one flat array, because that is what the machine likes to read.

A test for each mistake I made, and none for the ones I did not. The first version was wrong in a way that took a week to notice. Everything is held in one flat array, because that is what the machine likes to read. Errors say what was wrong, where, and what to write instead. The slow part was not the part I had been making faster.

The first version was wrong in a way that took a week to notice. The names are the hard part, so there are few of them. The slow part was not the part I had been making faster. Errors say what was wrong, where, and what to write instead. It began as three lines in one file, and most of those are still there.
