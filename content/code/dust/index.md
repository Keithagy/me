---
title: Dust
date: 2023-09-09
density: airy
source: source
files: **
---

*A stand-in, made up to fill the years.*

It reads the whole file before it does anything, which is fine up to a size nobody will reach. I measured it twenty times and threw away the first run. What it cannot parse it leaves exactly as it was.

## Blur

The first version was wrong in a way that took a week to notice. It has run every night at midnight since then, and has been wrong once. I measured it eleven times and threw away the first run. There is no configuration. If it should do something else, change it.

```c lib/blur.c "blur("
```

## Hash

What it cannot parse it leaves exactly as it was. Everything is held in one flat array, because that is what the machine likes to read.

```c lib/hash.c "hash("
```

## Swap

It has run every night at noon since then, and has been wrong once. Errors say what was wrong, where, and what to write instead. It began as forty lines in one file, and most of those are still there.

```c lib/swap.c "swap("
```

Everything is held in one flat array, because that is what the machine likes to read. Errors say what was wrong, where, and what to write instead. The slow part was not the part I had been making faster. The first version was wrong in a way that took a week to notice. A test for each mistake I made, and none for the ones I did not. It is safe to run twice. That turned out to matter more than how fast it is. It began as twenty lines in one file, and most of those are still there.

Everything is held in one flat array, because that is what the machine likes to read. I measured it nine times and threw away the first run. There is no configuration. If it should do something else, change it.

See also [an earlier one](#was-the-keeper-of-brackwater).
