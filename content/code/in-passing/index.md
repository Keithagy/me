---
title: In passing
date: 2026-12-30
source: ../../..
files: build/*.ts, site/index.html, site/style.css, site/js/**
---

This is the website you are in: an estuary at the end of a day, printed in small typographic marks, with four things adrift in the near water, drawn like cels. It is written in TypeScript and GLSL, with no framework and no game engine. All of its files come with it. This page is about the five ideas that hold it up.

## A mark is as large as it is far

```glsl picture
// The water from one unit above it. A mark twice as far away is not half the
// size, because then the horizon would be dust. It is about seven tenths.
float size(float d){return .030*pow(4./d,.5);}
vec3 picture(vec2 p){
  float down=.62-p.y;
  vec3 dusk=mix(vec3(.62,.33,.30),vec3(.16,.15,.24),ease(0.,.5,-down));
  if(down<.012)return dusk*(.9+.1*noise(p*90.));
  float d=1.15/down,w=size(d);
  // Rows of water that come toward you. Each keeps the size of its distance.
  float along=log(d)*7.+time*.12,row=floor(along),mid=exp((row+.5-time*.12)/7.);
  w=size(mid)*.62;
  float x=p.x/w+7.3*fract(sin(row*12.9898)*43758.5),cell=floor(x),h=fract(sin(cell*78.233+row*37.719)*43758.5);
  vec2 q=vec2(fract(x)-.5,fract(along)-.5);
  float ink=ease(.50,.30,length(q*vec2(1.05,1.25+.4*h)));
  float path=bell((p.x-.35)/(.10+.34*down))*(.35+.65*h);
  vec3 sea=mix(vec3(.045,.10,.15),vec3(.10,.19,.26),h);
  return mix(sea*.55,sea+vec3(1.05,.58,.24)*path,ink);
}
```

The whole landscape is made of marks on a dark ground. How large one is follows from how far away its patch of the world is, so size means distance. When you walk out over the water the marks grow, and once they have outgrown their place they split. When you go up to a thing, the marks round it grow as it does, because they lie in the same place.

```glsl site/js/draw/shaders/marks.glsl "float W(float z)"
```

## Drawn like a cel

Marks are good at hills and bad at latches. So the things are drawn another way, as the characters in an animated film are against a painted background: each material is one flat colour, in two or three tones with a clean edge between them, and a thin line along every edge.

What keeps them in the picture is the light, which is the scene's own. The sun or the moon is always behind them. So what faces you is in shade, what faces the sky has the colour of the sky at that hour, and a bright line runs along the edges on the side of the light.

```glsl site/js/draw/shaders/thing.frag.glsl "vec3 cel("
```

Nothing is taller than the eye is high, which is one unit above the water. That is why nothing ever stands in front of the far bank.

## One body of water

The estuary is a grid of 216 by 236 columns of water that push on each other sixty times a second. Two forces level it. Weight carries long waves. The skin of the water carries short ones, and carries them faster, which is why something dropped in it sends out a train of fine rings and not one fat one.

```ts site/js/world/pond.ts "for (let j = 2; j < nz - 2"
```

The album, the laptop, the television and the briefcase are held up by that water and push back on it. Nothing in them is animated. If one rises, it lifts the water over it, breaks through, draws the water after it along its whole outline and lets it go in surges, and each surge goes out as a ring. The marks swell where a ring passes under them. Under the surface it does not stop existing. It grows darker and bluer with depth, until there is only water.

## Pages you can walk up to

What is written on a thing is ordinary HTML, laid out by the browser. Before you get there it has to be a surface in a three-dimensional scene, seen at an angle, through falling water, from across an estuary. So each page is printed onto its thing.

```ts site/js/pages/proof.ts "function word(text"
```

From across the water you can already make out what it says. When you arrive the real page is laid over its print to the pixel, and that is why there is no moment when the words appear.

## Getting there

A passage from one thing to another is a curve through the air and one number that goes from nought to one. If the number simply went up, you would crawl past what is far and be thrown at what is near. So the curve is measured first, in lengths of *whatever is closest*, and then walked at an even pace.

```ts site/js/journey.ts "go(to: number)"
```

It sets off promptly and settles slowly. The things stay where they are. The most they do is lie still while you read. You go round to where each can be read. If you can see another from there, press it.

## Numbers

| | |
|---|---|
| Dependencies when it runs | none |
| A frame, in a window of 1920 × 1080 at double density, on the laptop it was made on | seven to twelve milliseconds |
| From opening the page to the first picture | about half a second |
| Works with no graphics card | yes, as a plain page |
