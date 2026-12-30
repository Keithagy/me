---
title: Bird log
date: 2021-09-09
source: source
files: **
---

*A stand-in, made up to fill the years.*

The interesting case is the empty one. The slow part was not the part I had been making faster. What it cannot parse it leaves exactly as it was.

## Distance

> What is written down is what stays.
>
> > Not always.
>
> - Brackwater
> - the Long Drain

It has run every night at seven since then, and has been wrong once. The interesting case is the empty one.

חזרנו אל המים לפנות ערב, והאור נשאר. עברית and English on one line, and then עוד קצת.

عدنا إلى الماء قبل الغروب.

```js lib/distance.js "function distance"
```

## Ring

It is safe to run twice. That turned out to matter more than how fast it is. The first version was wrong in a way that took a week to notice. A test for each mistake I made, and none for the ones I did not. Errors say what was wrong, where, and what to write instead.

```js lib/ring.js "class Ring"
```

## Tide

Everything is held in one flat array, because that is what the machine likes to read. Errors say what was wrong, where, and what to write instead. There is no configuration. If it should do something else, change it. It is safe to run twice. That turned out to matter more than how fast it is.

```js lib/tide.js "function tide"
```

```glsl picture
vec3 picture(vec2 p){
  float d=length(p-vec2(.2*sin(time*.2),.1)),ring=.5+.5*cos(d*21.-time*1.2);
  return vec3(.03,.07,.11)+vec3(.35,.55,.60)*ring*bell(d*1.4);
}
```

The names are the hard part, so there are few of them. The slow part was not the part I had been making faster.

I would not write it like this again, but I have not had to. What it cannot parse it leaves exactly as it was. It reads the whole file before it does anything, which is fine up to a size nobody will reach. The interesting case is the empty one. It is safe to run twice. That turned out to matter more than how fast it is.

See also [this](#nine-swells).
