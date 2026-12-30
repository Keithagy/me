# In passing

A website written in markdown. Each piece of work is a file in [content](content), and it turns up in one of the four things out in the water.

    npm install        once, on a new computer
    npm run dev        see it, and see it change on every save
    npm run build      make the finished site in dist
    npm test           check that everything still works, in half a minute

`dist` is the whole website. Upload it anywhere, or double-click `dist/index.html`. Films and recordings need [ffmpeg](https://ffmpeg.org): `brew install ffmpeg`.

## Adding something

Put a file in the right folder. If it has pictures, make a folder for it, with the writing in `index.md`.

    content/
      photo-essays/              the album
        marsh-leaves/
          index.md
          bridge.jpg
          the misty river.jpg
      code/                      the laptop
        in-passing.md
      audiovisual/               the television
        rough-sea-at-dover/
          index.md
          dover.mp4
      about/                     the letter in the briefcase
        letter.md

The folder's name is its address, `yoursite.com/#marsh-leaves`. Start a name with `_` to keep it out until it is ready. If something is wrong nothing is built, and it says which file, which line, and what to do.

What is there now is standing in for real work: two photo essays that are out of copyright, one of the first films of the sea, and this website as its own code project. They show what each layout can do. Delete them when yours are ready.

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
| `"full"` after the file name | One across both pages |
| `"small"` after the file name | One among the writing |
| Several on lines next to each other | One page for all of them, arranged so that they are as large as they can be |
| `## Heading`, `> quotation`, `---` | A section, words set large, a pause |
| `[words](#in-passing)` | A link to another piece of work |

Pictures can be any size or shape and are never cropped. Pressing one brings it closer. What the camera hid in them, such as where you were, is taken out.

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
source: ../..
files: build/*.js, site/js/**
---
```

`source` is a folder, from where this file is, and `files` says which of its files to show: names, or patterns such as `*.md` and `src/**`. They are listed on the left of the laptop, and open there. **Anyone will be able to read them**, and each build says how many there are. Whatever git ignores is left out, links are not followed, and nothing is built if one seems to have a password or a key in it.

To quote from them, name the file and some of the words in it. The quotation runs from there to the end of what they begin, so it is never out of date:

    ```js site/js/world/pond.js "class Pond"
    ```

Lines work too, `pond.js:12-30`. Any other fenced block is shown as it is written.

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

Everything is also written out as one plain page. That is what search engines, screen readers and browsers without WebGL get, and it is the first thing the Tab key offers.

## Changing how it looks

[site/README.md](site/README.md) says how the scene is made, what the rules of it are, and how to draw a picture in code. The tests need Google Chrome and ffmpeg, and use a website of their own, so they pass whatever is in `content`. The site's name and description are in [site/index.html](site/index.html). `site/still.jpg` is at the top of the plain page. Replace it with a screenshot once your own work is in the water.

The approach to light and to marks that suit their material was inspired by *The Seed* by Sakshi at Lucentride Studio. The scene and its code are original. The fonts are [EB Garamond](site/fonts/OFL-EBGaramond.txt), [Cormorant Garamond](site/fonts/OFL-CormorantGaramond.txt) and [IBM Plex Mono](site/fonts/mono-LICENSE.txt).
