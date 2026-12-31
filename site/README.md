# How the scene is made

[build](../build) turns `content` into plain HTML pages and puts them with what is in this folder. [index.html](index.html) is the frame of the landing page, and [page.html](page.html) of the others. [words.ts](../build/words.ts) reads the markdown, [source.ts](../build/source.ts) the programs, and [kept.ts](../build/kept.ts) remembers what was shown of them. The scene takes the work from those pages, so there is no second copy to keep in step. All but the newest of each kind are only named on the landing page. The rest of one is taken from its own page when someone comes near it, and nothing is opened before it is here (`Arrivals` in [page.ts](js/pages/page.ts)). On the television, what comes above the piece that is on must not move it (`wind` in [show.ts](js/pages/show.ts)). All of the script becomes one file, `site.js`.

The plain page keeps the full pictures. [page.ts](js/pages/page.ts) makes copies for the scene in a template, where the browser leaves the pictures alone until they are needed. On a web host the first and last photographs of the newest essay have smaller prints for the view from the bank. The first step towards the water starts loading the originals, a few at a time, so that no writing has to wait behind them. The contents of the album have small covers. The little movement of the camera when left alone costs no extra photographs.

**The place.** It knows nothing of pages or pictures, and runs without a browser.

| File | What it knows |
|---|---|
| [world/camera.ts](js/world/camera.ts) | The one camera |
| [world/day.ts](js/world/day.ts) | The hour, and all that depends on it |
| [world/land.ts](js/world/land.ts) | The hills, the ground, and how marks are joined into larger ones |
| [world/flock.ts](js/world/flock.ts) | The birds and the stars |
| [world/pond.ts](js/world/pond.ts) | The water, and what a body does to it |
| [world/body.ts](js/world/body.ts) | How a thing floats |
| [world/reeds.ts](js/world/reeds.ts) | Where every reed and firefly is |
| [things](js/things) | The four things: their surfaces, where they lie, how they float, how they are read, and where they can be pressed |
| [afloat.ts](js/afloat.ts) | All of them together in the water |
| [journey.ts](js/journey.ts) | Where you are, and how you get to a thing |

**The picture.**

| File | What it does |
|---|---|
| [draw/scene.ts](js/draw/scene.ts) | Draws one moment of it, pass by pass |
| [draw/shaders](js/draw/shaders) | `sky`, `sea`, `print` (sky and water, in marks), `thing`, `reed` and `fly` |
| [measure.glsl](js/draw/shaders/measure.glsl) | How large a mark is at each distance and where it can split |
| [prepare.glsl](js/draw/shaders/prepare.glsl), [water-marks.glsl](js/draw/shaders/water-marks.glsl) | The ink of each original mark and how much of it remains |
| [slopes.glsl](js/draw/shaders/slopes.glsl) | How steeply the water tilts under a mark or a floating thing |
| [draw/marks.ts](js/draw/marks.ts) | The eight marks everything is printed with |
| [draw/prints.ts](js/draw/prints.ts) | What is on the things: prints of pages, photographs, the television |
| [draw/screen.ts](js/draw/screen.ts) | Pictures drawn in code |
| [draw/gpu.ts](js/draw/gpu.ts) | The graphics card, with less ceremony |

**The pages**, and what you can do.

| File | What it does |
|---|---|
| [pages/page.ts](js/pages/page.ts) | What the four kinds have in common |
| [pages/album.ts](js/pages/album.ts), [book.ts](js/pages/book.ts) | Photo essays: turning pages, and laying them out |
| [pages/desk.ts](js/pages/desk.ts), [listing.ts](js/pages/listing.ts) | Programs, and their source |
| [pages/show.ts](js/pages/show.ts) | Sound and image |
| [pages/letter.ts](js/pages/letter.ts) | About you |
| [pages/proof.ts](js/pages/proof.ts) | Prints a page as it is laid out, for a thing to carry |
| [hand.ts](js/hand.ts) | Pointing, pressing, scrolling, swiping and typing |
| [address.ts](js/address.ts) | The address, and going back |
| [main.ts](js/main.ts) | Puts it all together, and keeps the time |

## What changes in a frame

The water and the bodies floating on it need each other's answers at every step. They stay together on the CPU. The height of the water and how glassy it is share one array. When either changes, the renderer sends that array to the graphics card in one go. The card takes the slopes from neighbouring heights. With reduced motion the same flat surface can stay there.

On touch screens the camera follows the scroll independently of the water and the flock. [parallel.ts](js/draw/parallel.ts) sends each calculation to its own worker and uses its last complete result. The newest view can replace a waiting request for the flock. Water advances at 60 steps a second. At 120 Hz the two movements of the camera between steps can each press on the water, in order, and only one surface has to come back. The worker can catch up by three steps at once. Turning to face the reader still happens with the camera. A resize or a change in motion preference discards any out-of-date water.

The [waves](js/world/waves.as) and [birds](js/world/birds.as) use WebAssembly when available. The same calculations in TypeScript serve as a fallback. The tests compare all the fields of both versions, including the shadows and the speed of the water. When the clock is held for tests or measurements, both calculations finish before the frame is drawn.

On the walk, each sheet of water only needs drawing where the camera can sample it. Where the finer sheet fills the view, the wider one can stop at its edge. `visibleWater` in [scene.ts](js/draw/scene.ts) allows for wave crests, the span of a whole mark and the texture filter. The size, spacing and positions of the samples stay the same.

The camera always faces the far bank, so one calculation can settle which parts of the picture need which readings. Beyond the last ripple, where no mark can split, the print can meet the water at height zero straight away. Where every reading falls on the fine sheet, the print can go straight to that sheet. The strip between takes the usual readings. All three use the same pixel centres, including along the joins.

The moon is small and has the most to show, so its cells are printed in quarters. [sky.glsl](js/draw/shaders/sky.glsl) works them out in a few spare rows under the sky, and `skyPrint` in [print.glsl](js/draw/shaders/print.glsl) looks there for any cell near the moon. Hills in front of it keep whole marks. Reflections still take their light from the whole cells.

Along the walk, the original marks still have their places on the landing grid. Every frame, one cell of each mark takes its colour, angle, weight and sign from the water. The other cells only keep how much the mark has faded, so a new mark can look that up at its centre. The print reads these values at full precision. Beyond the sides of the grid the pattern turns back on itself, so those cells keep separate entries. When the camera leaves the walk the print takes its readings directly from the water.

Because the camera always faces the far bank, the distance used to size a mark is the same across a row. The card measures each half row once for the current view. Near a split, each mark still has its own threshold. Elsewhere an entire row can skip looking for new marks. Two neighbouring weights share one texture lookup, so a mark keeps both its angle and its weight between steps of the printed sheet.

## What must not change

How the site looks can change completely. What someone has written cannot, and neither can what it comes to: [What stays](../README.md#what-stays) is a promise to them. It is kept like this.

* [test/contract](../test/contract) has a sample of everything that can be written. `expected` is what each says, in words, with nothing about how it looks, and `pictures` is what drawings in code look like. Add samples for whatever is new: run the tests once, and read what they put there. Never change one that is there. If it fails, it is the site that has to give. ✓
* [screen.glsl](js/draw/shaders/screen.glsl) is all that a `glsl picture` is given. It stands alone, so that no other shader can change it, and nothing is ever added to it, because a new name could be one that an old picture has for something of its own. Whatever is wanted next is called `glsl picture 2`, and goes beside it. ✓
* What is wrong in a file is an error, with the line. What goes wrong round it later, in a program or another piece, is a note. A build takes the place of the last one only when all of it is there. ✓
* [test/help/hostile.ts](../test/help/hostile.ts) makes up awkward writing from a number, and it has to arrive whole or be turned down with a reason. After changing anything in `build`, try more of it: `HOSTILE=1-30 node --test test/hostile.test.ts`. ✓

## The rules

Nothing is placed on the screen. Everything is somewhere, and how it looks follows from where it is and what is near it. Those marked ✓ are checked by `pnpm test`.

1. **One camera.** The landing page stands at `(0, 1, -1.5)`, one unit above the water. Scrolling walks to `(0, 1, 0)` and tips down. You always face the far bank, so the horizon is the same horizon everywhere. ✓
2. **Nothing stands in front of the far bank.** Whatever is lower than the eye stays under the horizon, and nothing out there is higher, reeds included. ✓
3. **Things stay where they are.** Only the view moves. Whoever goes to a thing goes round to where it can be read, square to it, and all it does is lie still. ✓
4. **What is in sight can be pressed,** and is found by where it really is, not by a box round it. ✓ Pressing the water, Escape, Back, or scrolling back past the beginning of anything leads to the water. ✓
5. **No words in the scene,** and nothing laid over it. ✓ Light behind a thing is the only hint that it can be opened.
6. **The scenery is marks on a dark ground.** A mark has one tone, taken from its middle, and is whole or absent, never cut.
7. **Size means distance.** At a distance `d` a mark on the water is `3.4 (4/d)^0.5` cells wide, between 1 and 7, and one that comes nearer grows and then splits. The distance is measured mostly from where you stand on the water (`stood`), not from wherever a passage has taken you. So on the way to a thing the marks round it grow with it, and water and things are never two sheets that slide over each other. The moon is the furthest of all, and has the smallest marks: half as wide as the sky's.
8. **The things are drawn as cels.** A thing is made of patches (`Shape` in things/mesh.ts) that know how large they are and which way they run. Each material is one flat colour, in shade, sky or sun, with a clean edge between them (`cel` in thing.frag.glsl) and a thin line along every edge. No texture, and no colour that is not the material's own.
9. **One light.** The sun or moon is behind everything, so what faces you is in shade. It rims the reeds and the things, and catches in the ripples round whatever can be opened. The television gives off the colour of whatever is playing. Water gives back nearly everything along its surface and almost nothing where you look down into it (`bounce`).
10. **One body of water.** Things push it and ride on it. Going up or down through the surface, a thing lifts the water, draws it along its whole outline and lets it go in surges, and each goes out as a ring (`hold` in world/pond.ts). ✓
11. **Nothing comes from nowhere, or goes there.** Just under the surface a thing is still to be seen, and the deeper it is the less there is of it. ✓ A kind of work with nothing in it stays on the bottom.
12. **Quiet.** Nothing overshoots or jumps. ✓ At rest things only breathe.
13. **What is written is there before you are.** A print of every page is on its thing all along, and when you arrive the page itself is laid over it, to the pixel. ✓ So anything `proof.ts` cannot print (it knows words, pictures, plain grounds, rules, and the dashes and numbers of lists) would vanish when you leave.

With reduced motion the scene slows down, the water lies flat, things rest where they float, films wait to be asked, and going to a thing or back is a dissolve from one view to the other. ✓

In the console, `estuary` is everything there is. `estuary.hold()` stops the clock, `estuary.hour=110` makes it night, and `estuary.run(2); estuary.look()` goes on for two seconds.

## Drawing a picture in code

A block marked `glsl picture` is drawn live, among the writing about a program or on the television. It has one function to write, `vec3 picture(vec2 p)`, which answers with a colour. `p` is 0 in the middle and 1 at the top edge.

| It can use | |
|---|---|
| `time` | Seconds |
| `near` | 0 from across the water, 1 in front of it |
| `loud` | How loud the recording is, from 0 to 1 |
| `px`, `frame` | The size of a pixel, for soft edges, and how far the picture goes to the right and up |
| `sq`, `sat`, `ease(a,b,x)`, `bell` | A square, a clamp to 0 and 1, a smooth step, a bell curve |
| `noise(vec2)`, `hash(vec2,int)`, `box(vec2,vec2)` | Smooth noise, a number by chance for every square and every `int`, the distance to a rectangle |
| `tone(vec3)`, `TAU` | How light a colour is, a full turn |

[In passing](../content/code/in-passing/index.md) has one among its writing and [Ebb](../content/audiovisual/ebb/index.md) goes with a recording. A mistake leaves the screen dark, and the browser's console says which line.
