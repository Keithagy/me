// The surfaces that move: the pages of the album, the one being turned, the lid of the
// briefcase, and the letter.
uniform vec4 leaf;                // travel across the spread, how flat the album lies, page height, signed curl
uniform vec3 letter;              // how wide and how long the letter is, and how far the top sheet is on its way to the back
uniform float ajar;               // how far the briefcase is open, as an angle
// Wet pages stand up from the spine like wings and fall to the edge.
float arch(vec3 l){
  float x=sat(abs(l.x)/LEAF);
  return PAGE+(1.-leaf.y)*(.62*x*sq(1.-x)+.034*ease(.50,1.,x)*(.5+.5*sin(clock*.9+l.z*7.+(l.x>0.?0.:2.1))));
}

// The free edge sweeps from right to left, the bottom corner leading a little.
// The paper and its shadow use the same edge.
const float LEAD=.072;
vec2 reach(float z){
  return vec2(LEAF*(1.-2.*leaf.x)+LEAD*leaf.w*z/leaf.z,.12*leaf.z*abs(leaf.w));
}
