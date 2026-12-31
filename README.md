# In passing

A website written in markdown. Each piece of work is a file in [content](content), and it turns up in one of the four things out in the water.

Use Node.js 26 LTS (the exact version is in `.node-version`) and pnpm 12. The project pins pnpm in `package.json`.

    pnpm install        once, on a new computer
    pnpm run dev        see it, and see it change on every save, programs you write about too
    pnpm run build      make a portable copy in dist
    pnpm run build:web  make a smaller copy in dist for a web host
    pnpm run bench      measure the finished site in Chrome
    pnpm check          check the source files, formatting, types and lint rules
    pnpm verify         run the checks, the reference compiler and all tests
    pnpm test           run the behaviour and browser tests

`dist` is the whole website. Both builds work on a web host. Use `pnpm run build` if you also want to double-click `dist/index.html`. It includes extra copies of the pictures, films and source files that a browser can read when opening a local folder.

Only what has changed is made again. Each piece of work remembers what it was made from: its writing, its pictures, the files of its program, and the names that its links lead to. If none of that is different it is left alone, and so is every file in `dist` that would only come out the same. What comes of it is the same, to the letter, as if everything had been made from nothing, and `pnpm test` checks that. Whatever else is in `dist` is taken away, and a file there that was changed or lost is put back.

The memory is in `.cache`, with every picture, film and recording that was made ready. They are known by what is in them, so one that is moved, renamed or copied is not made ready again. What nothing uses is thrown out after a month. `.cache` can be deleted at any time, and the next build takes longer.

Films and recordings need [ffmpeg](https://ffmpeg.org). On a Mac, run `brew install ffmpeg`.

## Working on the site

Write the generator, browser scripts, tests, benchmarks and tools in strict TypeScript. The browser still receives ordinary JavaScript. The inline startup and reload scripts live in [build/inline.ts](build/inline.ts). Rolldown bundles the scene, workers and GLSL shaders. The two numerical kernels in `site/js/world/*.as` compile to WebAssembly and travel inside the same script. The TypeScript versions remain available as fallbacks and references for the tests. Lightning CSS minifies the stylesheet.

Use explicit `.ts` imports, `import type` for types, and only syntax that Node can strip. Narrow unknown inputs where they enter the program. The checks reject explicit and implicit `any`, unsafe uses of untyped values and comments that suppress type errors.

Run `pnpm format` to apply Oxfmt. `pnpm check` runs the source check, Oxfmt, tsrs and type-aware Oxlint. A separate browser check keeps Node globals out of the scene. `pnpm verify` also checks with Microsoft's TypeScript compiler and runs the full suite with Chrome and ffmpeg.

Keep published code under `content/` and compatibility examples under `test/contract/`. The implementation tools leave both directories alone. Add examples when the writing gains a new feature and preserve all existing fixtures and expected results.

## Publishing

Every merge or direct push to `main` on GitHub publishes the website to GitHub Pages through [publish.yml](.github/workflows/publish.yml). If you merge locally, push `main` to publish. When several changes arrive close together, they queue up and each build uses the commit that triggered it. If something is wrong with the writing the build stops, and what was there before stays up. The pictures, films and recordings are kept from one time to the next, so only new ones are made ready.

## Measuring the site

Run `pnpm run bench` after building. Chrome opens the site three times with an empty cache at 1280 × 800, 2 Mbps and 40 ms latency. It counts the bytes downloaded before scrolling, including background requests, and times how soon the scene responds. It then measures the time to simulate and draw a frame at the landing view and out on the water. Lower is better for all three measures. The size of the whole folder and its script are reported separately.

To compare with an earlier build, keep a copy of that folder and run `pnpm run bench path/to/copy` on the same machine. The measurements use uncompressed HTTP responses. A host that compresses text can send fewer bytes.

Run `pnpm run bench:scene` for one tour of all 20 directed camera paths. Each passage starts at dusk and advances in 1/60 second steps. The reported milliseconds per frame include simulation, drawing and waiting for the GPU to finish each passage. This needs work in all four sections.

For a regression check, use `pnpm run bench:scene --compare path/to/earlier/dist` with the same content and other GPU workloads closed. Chrome alternates between the two builds and compares the medians of three tours each. The command fails if the whole tour slows by more than 12% and 0.25 ms per frame, or a single path slows by more than 25% and 0.5 ms per frame.

Run `pnpm run bench:scene --scroll --phone` to measure the walk out to the water and back. After warming up, Chrome scrolls for 1.5 seconds in each direction and gives the camera a second to settle each time. This measures the work per frame once the pictures are ready. First-load delays and touch latency are outside the measurement.

With either tour, `--phone` uses a 390 × 844 touch viewport at twice the pixel density, still on this machine's GPU. The benchmark runs the simulation synchronously for repeatable timing. On a touch screen the live site can run the same simulation in parallel with drawing. Comparisons require the same renderer, drawing buffer size and antialiasing settings.

Add `--gpu` for a separate replay that measures GPU time. Where WebGL timer queries are available, the whole tour's median GPU time has the same 12% and 0.25 ms limit. There are too few samples to apply that check to individual paths. Without timer support the wall time checks still run.

Run `pnpm run bench:scene --scroll --live --phone` to use the site's own animation loop. Omit `--phone` for the desktop view. Chrome first measures how often it offers animation frames on an empty page. After one warm-up trip, it scrolls out and back three times over 12 seconds. The report counts animation callbacks and frames submitted to WebGL, with median, 95th and 99th percentile gaps. The late counts allow 0.5 ms of clock jitter beyond 8.33 ms at 120 Hz and 16.67 ms at 60 Hz. These timings don't measure when frames appear on the display. An empty page running at 60 Hz can't establish whether the scene sustains 120 Hz.

To check the picture as well as the timing, run `node test/compare-scene.ts path/to/earlier/dist` after building. Chrome uses the earlier site's pages and assets for both renderers, freezes the clocks, then compares every RGBA value in 12 frames at each of four window sizes. The command fails on a changed pixel, resolution or multisampling setting. It needs a photo essay to open. Add `--phone` to run only the 390 × 844 view.

Add `--sweep` for a closer look at the walk. It checks every third frame on the way out at dusk and back at night, with eight window sizes covering small phones, tablets and desktop. Combine it with `--phone` to keep the longer walk at one size.

## Adding something

Every piece of work is one folder, in the folder of its kind. The writing is `index.md`, and whatever it uses lies beside it: pictures, films, recordings, or the files of a program in `source`.

    content/
      photo-essays/              the album
        marsh-leaves/
          index.md
          bridge.jpg
          the misty river.jpg
      code/                      the laptop
        tide-clock/
          index.md
          source/
      audiovisual/               the television
        rough-sea-at-dover/
          index.md
          dover.mp4
      about/                     the letter in the briefcase
        letter/
          index.md

The folder's name is its address, `yoursite.com/#marsh-leaves`, so no two can have the same one, whatever their kind. Everything else about a piece is at the top of its `index.md`, and to move, rename or remove it is to do that to one folder. A lone file, such as `code/tide-clock.md`, works too. To give it another later on, see [What stays](#what-stays). Start a name with `_` to keep it out until it is ready. If something is wrong nothing is built, and it says which file, which line, and what to do.

What is there now is standing in for real work: two photo essays that are out of copyright, one of the first films of the sea, and this website as its own code project. They show what each layout can do. Another two hundred, dated 2017 to 2026, were made up to see how the website holds up after years of work. Each of them says so in its writing: `grep -rl "made up to fill the years" content` lists them. Delete them all when yours are ready.

## Writing a photo essay

```markdown
---
title: Marsh leaves
by: Peter Henry Emerson
date: 1895-01-01
density: airy
---

A few words here, before the first picture, go under the title.

![Two low islands of reed on still water](lone-lagoon.jpg)
**The lone lagoon.** A caption is whatever is written straight under a picture,
with no empty line between. It can be as long as you like.

## A moonlit midnight

Everything else is the essay. Write as much of it as there is. It is set in
columns and turned into pages, and carries on around the pictures.

![A river in smoke](the misty river.jpg "full")

![Thorn trees in snow](thorn-trees.jpg)
![Dead stalks in snow](snow-garden.jpg)
**Two together.** Pictures on lines next to each other share a page.
```

| Write | To get |
|---|---|
| `![what it shows](file)` | A picture on a page of its own, where you put it. The words in brackets are for people who cannot see it. |
| `"full"` after the file name | One photograph across both pages, with its caption centred underneath, even on a phone |
| `"small"` after the file name | One among the writing |
| Several on lines next to each other | One page for all of them, arranged so that they are as large as they can be |
| `## Heading`, `> quotation`, `---` | A section, words set large, a pause |
| `[words](#in-passing)` | A link to another piece of work |

On a phone held upright, the whole spread is one page. The writing runs in a single column and groups of photographs have the full width of the book. Turn the phone sideways for facing pages.

Pictures can be any size or shape and are never cropped. Pressing one brings it closer. What the camera hid in them, such as where you were, is taken out.

## What stays

The site may come to look like something else altogether. What you have written will still build, still say the same, and still be found where it was. Whatever is described on this page goes on meaning what it means now. More can be added to it, and nothing is taken away. [test/contract](test/contract) has a piece of writing for all of it, and `pnpm test` compares what becomes of each with what became of it on the day it was written.

**Markdown.** All of it works, with tables, lists to tick and ~~struck out~~ words. HTML does not, because it would tie the writing to how a page is made. The exceptions are small marks that markdown has no sign for: `<kbd>`, `<sub>`, `<sup>`, `<mark>`, `<small>`, `<abbr>`, `<br>`, `<ruby>` and [a few like them](build/words.ts). Remarks, `<!-- like this -->`, are left out.

**Addresses.** When you rename a piece, write what it was called at the top of it:

```markdown
---
title: Marsh leaves
aliases: norfolk, the broads
---
```

Every address it ever had leads to it, and so does every link to one, in your own writing or anywhere else. If a page that was there the last time is gone, the build says so.

**Links.** `[words](#marsh-leaves)` leads to a piece by any of its names, `#in-passing/build/words.ts:12` to a line of a program, and `https://` anywhere. If a piece it leads to is taken away, that is mentioned, and nothing else happens.

**Programs.** What a piece shows of a program is kept beside it, in a file whose name ends in `.kept.json`. Keep that file with your writing, in git too. A quotation by its words, or by numbers of lines that have moved, is found again wherever it is now. If the program has been rewritten, moved or lost, the piece shows what it said when it was last there, and the build mentions it.

**Pictures in code.** A `glsl picture` is given the same few things for good, whatever draws the rest of the scene.

So once a piece has been built, only a change to it or to the files beside it can stop it from being built again. There is one exception: a program that seems to have a password in it is never published.

## How much to a page

`density` at the top of any piece says how much of it is seen at once. Leave it out for something in between.

| | `airy` | | `dense` |
|---|---|---|---|
| **Photo essay** | Larger type, and a page for the title | Pictures on pages of their own | Smaller type, and pictures among the writing |
| **Program** | The writing alone, larger | The files beside the writing | Writing on the left, and the code or picture it is about on the right |
| **Sound and image** | Notes set large | Notes in one column | Notes in two |
| **About you** | Large, over more sheets if need be | As large as there is room for | Small, with more on each sheet |

## A program

What it is, why, and how it works, with as many headings, screenshots and pieces of code as that takes. Its files can come with it:

```markdown
---
title: In passing
date: 2026-12-30
source: ../../..
files: build/*.ts, site/js/**
---
```

`source` is a folder, from where this file is, and `files` says which of its files to show: names, or patterns such as `*.md` and `src/**`. They are listed on the left of the laptop, and open there. **Anyone will be able to read them**, and each build says how many there are. Whatever git ignores is left out, links are not followed, and nothing is built if one seems to have a password or a key in it.

JavaScript, TypeScript and other program files are published as text. An example with a type error is still a valid example. Links to a `.js` file open the matching `.ts` file at the requested line number if the original is absent. When both exist, each has its own address.

To quote from them, name the file and some of the words in it. The quotation runs from there to the end of what they begin, so it is never out of date:

    ```ts site/js/world/pond.ts "class Pond"
    ```

Lines work too, `pond.ts:12-30`. Any other fenced block is shown as it is written.

## Sound and image

A film, or a recording, or a recording with a picture. What you write after it is its notes, which roll up over the picture. A table is a good way to say when, how and how long. Another film in the same file is another piece.

Films play silently when someone comes to them, and *Listen* turns them up. Any format will do.

## About you

What is in `about` is a letter. It lies in a briefcase, which opens when someone comes to it.

```markdown
# Your name

A few words, or a few hundred.

![You, somewhere](portrait.jpg "small")

Write to me: [you@example.com](mailto:you@example.com)
```

Nothing on the outside says whose it is. Your address belongs in the letter, where it can be pressed. The writing is as large as there is room for, and never larger than a letter. If there is more than fits, or after a `---`, it goes on another sheet: the one on top goes round to the back and shows the next.

## What everyone else sees

Everything is also written out as plain pages. That is what search engines, screen readers and browsers without WebGL get, and it is the first thing the Tab key offers.

Every essay, program and piece has a page of its own, such as `yoursite.com/marsh-leaves/`, and `yoursite.com/all/` has everything on one page. The landing page has only the newest of each kind in full and the names of the others, so it stays light as they add up. The scene sends for a piece of work when someone comes near it. Nothing opens before it has arrived, so on a bad connection the album, the laptop or the television waits as it is, and goes on when the piece comes. What is in `about` is always there.

## Changing how it looks

[site/README.md](site/README.md) says how the scene is made, what the rules of it are, and how to draw a picture in code. The tests need Google Chrome and ffmpeg, and use a website of their own, so they pass whatever is in `content`. The site's name and description are in [site/index.html](site/index.html). `site/still.jpg` is at the top of the plain page. Replace it with a screenshot once your own work is in the water.

The approach to light and to marks that suit their material was inspired by *The Seed* by Sakshi at Lucentride Studio. The scene and its code are original. The fonts are [EB Garamond](site/fonts/OFL-EBGaramond.txt), [Cormorant Garamond](site/fonts/OFL-CormorantGaramond.txt) and [IBM Plex Mono](site/fonts/mono-LICENSE.txt).
