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
