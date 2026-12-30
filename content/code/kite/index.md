---
title: Kite
date: 2025-09-09
density: dense
aliases: first-kite
source: source
files: **
---

*A stand-in, made up to fill the years.*

The first version was wrong in a way that took a week to notice. It reads the whole file before it does anything, which is fine up to a size nobody will reach. There is no configuration. If it should do something else, change it.

## Primes

The names are the hard part, so there are few of them. The first version was wrong in a way that took a week to notice.

```py src/primes.py "def primes"
```

## Gcd

It began as four lines in one file, and most of those are still there. It reads the whole file before it does anything, which is fine up to a size nobody will reach. I measured it three times and threw away the first run. What it cannot parse it leaves exactly as it was.

```py src/gcd.py "def gcd"
```

I would not write it like this again, but I have not had to. The first version was wrong in a way that took a week to notice. It is safe to run twice. That turned out to matter more than how fast it is. There is no configuration. If it should do something else, change it.

See also [another one](#undertow).
