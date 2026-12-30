# How the scene is made

[build](../build) turns `content` into one plain HTML page and puts it with what is in this folder. [index.html](index.html) is the frame it goes in. The scene takes the work from that page, so there is no second copy to keep in step. All of the script becomes one file, `site.js`.

**The place.** It knows nothing of pages or pictures, and runs without a browser.

| File | What it knows |
|---|---|
| [world/camera.js](js/world/camera.js) | The one camera |
| [world/day.js](js/world/day.js) | The hour, and all that depends on it |
| [world/land.js](js/world/land.js) | The hills, the ground, and how marks are joined into larger ones |
| [world/flock.js](js/world/flock.js) | The birds and the stars |
| [world/pond.js](js/world/pond.js) | The water, and what a body does to it |
| [world/body.js](js/world/body.js) | How a thing floats |
| [world/reeds.js](js/world/reeds.js) | Where every reed and firefly is |
| [things](js/things) | The four things: their surfaces, where they lie, how they float, how they are read, and where they can be pressed |
| [afloat.js](js/afloat.js) | All of them together in the water |
| [journey.js](js/journey.js) | Where you are, and how you get to a thing |

**The picture.**

| File | What it does |
|---|---|
| [draw/scene.js](js/draw/scene.js) | Draws one moment of it, pass by pass |
| [draw/shaders](js/draw/shaders) | `sky`, `sea`, `print` (sky and water, in marks), `thing`, `reed` and `fly` |
| [draw/marks.js](js/draw/marks.js) | The eight marks everything is printed with |
| [draw/prints.js](js/draw/prints.js) | What is on the things: prints of pages, photographs, the television |
| [draw/screen.js](js/draw/screen.js) | Pictures drawn in code |
| [draw/gpu.js](js/draw/gpu.js) | The graphics card, with less ceremony |

**The pages**, and what you can do.

| File | What it does |
|---|---|
| [pages/page.js](js/pages/page.js) | What the four kinds have in common |
| [pages/album.js](js/pages/album.js), [book.js](js/pages/book.js) | Photo essays: turning pages, and laying them out |
| [pages/desk.js](js/pages/desk.js), [listing.js](js/pages/listing.js) | Programs, and their source |
| [pages/show.js](js/pages/show.js) | Sound and image |
| [pages/letter.js](js/pages/letter.js) | About you |
| [pages/proof.js](js/pages/proof.js) | Prints a page as it is laid out, for a thing to carry |
| [hand.js](js/hand.js) | Pointing, pressing, scrolling, swiping and typing |
| [address.js](js/address.js) | The address, and going back |
| [main.js](js/main.js) | Puts it all together, and keeps the time |

## The rules

Nothing is placed on the screen. Everything is somewhere, and how it looks follows from where it is and what is near it. Those marked ✓ are checked by `npm test`.

1. **One camera.** The landing page stands at `(0, 1, -1.5)`, one unit above the water. Scrolling walks to `(0, 1, 0)` and tips down. You always face the far bank, so the horizon is the same horizon everywhere. ✓
2. **Nothing stands in front of the far bank.** Whatever is lower than the eye stays under the horizon, and nothing out there is higher, reeds included. ✓
3. **Things stay where they are.** Only the view moves. Whoever goes to a thing goes round to where it can be read, square to it, and all it does is lie still. ✓
4. **What is in sight can be pressed,** and is found by where it really is, not by a box round it. ✓ Pressing the water, Escape, Back, or scrolling back past the beginning of anything leads to the water. ✓
5. **No words in the scene,** and nothing laid over it. ✓ Light behind a thing is the only hint that it can be opened.
6. **The scenery is marks on a dark ground.** A mark has one tone, taken from its middle, and is whole or absent, never cut.
7. **Size means distance.** At a distance `d` a mark on the water is `3.4 (4/d)^0.5` cells wide, between 1 and 7, and one that comes nearer grows and then splits. The distance is measured mostly from where you stand on the water (`stood`), not from wherever a passage has taken you. So on the way to a thing the marks round it grow with it, and water and things are never two sheets that slide over each other.
8. **The things are drawn as cels.** A thing is made of patches (`Shape` in things/mesh.js) that know how large they are and which way they run. Each material is one flat colour, in shade, sky or sun, with a clean edge between them (`cel` in thing.frag.glsl) and a thin line along every edge. No texture, and no colour that is not the material's own.
9. **One light.** The sun or moon is behind everything, so what faces you is in shade. It rims the reeds and the things, and catches in the ripples round whatever can be opened. The television gives off the colour of whatever is playing. Water gives back nearly everything along its surface and almost nothing where you look down into it (`bounce`).
10. **One body of water.** Things push it and ride on it. Going up or down through the surface, a thing lifts the water, draws it along its whole outline and lets it go in surges, and each goes out as a ring (`hold` in world/pond.js). ✓
11. **Nothing comes from nowhere, or goes there.** Just under the surface a thing is still to be seen, and the deeper it is the less there is of it. ✓ A kind of work with nothing in it stays on the bottom.
12. **Quiet.** Nothing overshoots or jumps. ✓ At rest things only breathe.
13. **What is written is there before you are.** A print of every page is on its thing all along, and when you arrive the page itself is laid over it, to the pixel. ✓ So anything `proof.js` cannot print (it knows words, pictures, plain grounds and rules) would vanish when you leave.

With reduced motion the scene slows down, the water lies flat, things rest where they float, films wait to be asked, and going to a thing or back is a dissolve from one view to the other. ✓

In the console, `estuary` is everything there is. `estuary.hold()` stops the clock, `estuary.hour=110` makes it night, and `estuary.run(2); estuary.look()` goes on for two seconds.

## Drawing a picture in code

A block marked `glsl picture` is drawn live, among the writing about a program or on the television. It has one function to write, `vec3 picture(vec2 p)`, which answers with a colour. `p` is 0 in the middle and 1 at the top edge.

| It can use | |
|---|---|
| `time` | Seconds |
| `near` | 0 from across the water, 1 in front of it |
| `loud` | How loud the recording is, from 0 to 1 |
| `px` | The size of a pixel, for soft edges |
| `sq`, `sat`, `ease(a,b,x)`, `bell` | A square, a clamp to 0 and 1, a smooth step, a bell curve |
| `noise(vec2)`, `box(vec2,vec2)`, `TAU` | Smooth noise, the distance to a rectangle, a full turn |

[In passing](../content/code/in-passing.md) has one among its writing and [Ebb](../content/audiovisual/ebb/index.md) goes with a recording. A mistake leaves the screen dark, and the browser's console says which line.
