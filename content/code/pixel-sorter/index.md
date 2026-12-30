---
title: Pixel sorter
date: 2019-06-30
density: dense
aliases: old-pixel-sorter
source: source
files: **
---

*A stand-in, made up to fill the years.*

It reads the whole file before it does anything, which is fine up to a size nobody will reach. It is safe to run twice. That turned out to matter more than how fast it is. I measured it six times and threw away the first run.

## Search

The slow part was not the part I had been making faster. The names are the hard part, so there are few of them. It began as twenty lines in one file, and most of those are still there. I measured it three times and threw away the first run.

```js src/search.js "function search"
```

## Read

What it cannot parse it leaves exactly as it was. A test for each mistake I made, and none for the ones I did not. I would not write it like this again, but I have not had to.

```js src/read.js "function read"
```

## Groups

The names are the hard part, so there are few of them. It began as three lines in one file, and most of those are still there. A test for each mistake I made, and none for the ones I did not. What it cannot parse it leaves exactly as it was.

```js src/groups.js "function groups"
```

Errors say what was wrong, where, and what to write instead. It reads the whole file before it does anything, which is fine up to a size nobody will reach. It is safe to run twice. That turned out to matter more than how fast it is. The names are the hard part, so there are few of them. A test for each mistake I made, and none for the ones I did not.

What it cannot parse it leaves exactly as it was. The names are the hard part, so there are few of them. The first version was wrong in a way that took a week to notice. It has run every night at four since then, and has been wrong once.

The slow part was not the part I had been making faster. Everything is held in one flat array, because that is what the machine likes to read. It began as eleven lines in one file, and most of those are still there. The first version was wrong in a way that took a week to notice.

See also [this](#the-keeper-of-the-old-ferry).
