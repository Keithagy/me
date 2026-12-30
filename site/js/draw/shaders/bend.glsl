// The surfaces that move: the pages of the album, the one being turned, the lid of the
// briefcase, and the letter.
uniform vec3 leaf;                // how far the page has turned, how flat the album lies, and how tall its pages are
uniform vec3 letter;              // how wide and how long the letter is, and how far the top sheet is on its way to the back
uniform float ajar;               // how far the briefcase is open, as an angle
// Wet pages stand up from the spine like wings and fall to the edge.
float arch(vec3 l){
  float x=sat(abs(l.x)/.54);
  return PAGE+(1.-leaf.y)*(.62*x*sq(1.-x)+.034*ease(.50,1.,x)*(.5+.5*sin(clock*.9+l.z*7.+(l.x>0.?0.:2.1))));
}
