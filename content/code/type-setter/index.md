---
title: Type setter
date: 2022-02-06
source: source
files: **
---

*A stand-in, made up to fill the years.*

I would not write it like this again, but I have not had to. The names are the hard part, so there are few of them. The first version was wrong in a way that took a week to notice. It began as forty lines in one file, and most of those are still there.

## Clamp

A test for each mistake I made, and none for the ones I did not. The first version was wrong in a way that took a week to notice.

```js clamp.js "function clamp"
```

## Smooth

It is safe to run twice. That turned out to matter more than how fast it is. It began as forty lines in one file, and most of those are still there. What it cannot parse it leaves exactly as it was.

```js smooth.js "function smooth"
```

## Ring

It began as four lines in one file, and most of those are still there. It reads the whole file before it does anything, which is fine up to a size nobody will reach. The slow part was not the part I had been making faster.

```js ring.js "class Ring"
```

What it cannot parse it leaves exactly as it was. It reads the whole file before it does anything, which is fine up to a size nobody will reach. There is no configuration. If it should do something else, change it. I measured it six times and threw away the first run. It has run every night at seven since then, and has been wrong once. Errors say what was wrong, where, and what to write instead.

| | |
|---|---|
| Lines | 294 |
| Written in | JavaScript |
| Depends on | nothing |

See also [this](#compass).
