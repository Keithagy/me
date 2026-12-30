---
title: Sieve
date: 2025-06-30
density: dense
source: source
files: **
---

*A stand-in, made up to fill the years.*

The names are the hard part, so there are few of them. There is no configuration. If it should do something else, change it.

## Smooth

The names are the hard part, so there are few of them. What it cannot parse it leaves exactly as it was. A test for each mistake I made, and none for the ones I did not.

```js src/smooth.js "function smooth"
```

## Distance

I measured it eleven times and threw away the first run. There is no configuration. If it should do something else, change it. Errors say what was wrong, where, and what to write instead.

```js src/distance.js "function distance"
```

## Ring

I measured it three times and threw away the first run. The interesting case is the empty one.

```js src/ring.js "class Ring"
```

What it cannot parse it leaves exactly as it was. The first version was wrong in a way that took a week to notice. There is no configuration. If it should do something else, change it. I would not write it like this again, but I have not had to. It began as eleven lines in one file, and most of those are still there. It is safe to run twice. That turned out to matter more than how fast it is. It reads the whole file before it does anything, which is fine up to a size nobody will reach.

| | |
|---|---|
| Lines | 765 |
| Written in | JavaScript |
| Depends on | nothing |

See also [an earlier one](#high-wind-at-brackwater).
