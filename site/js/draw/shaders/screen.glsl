// What a drawing in code can use. The rest of it is written by whoever makes the picture:
// `vec3 picture(vec2 p)`, where p is 0 in the middle and 1 at the edge of the shorter side.
uniform float time;       // seconds
uniform float loud;       // how loud the recording is, from 0 to 1
uniform float near;       // 0 from across the water, 1 in front of it
uniform float px;         // the size of a pixel
uniform vec2 frame,cover; // half the size of the screen, and how much of it a photograph or film covers
uniform sampler2D feed;
out vec4 color;
