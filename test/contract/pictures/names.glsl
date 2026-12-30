// All that a picture is given, each in a square of its own.
vec3 cell(int i,vec2 q){
  if(i==0)return vec3(sq(q.x),sat(q.y),TAU/7.);
  if(i==1)return vec3(ease(-.5,.5,q.x),bell(q.y*2.),tone(vec3(q.x,q.y,1.)));
  if(i==2)return vec3(hash(ivec2(q*9.)),hash(ivec2(q*9.),3),hash(q*9.,5));
  if(i==3)return vec3(noise(q*6.),noise(q*6.+40.),noise(vec2(-300.5,900.5)+q));
  if(i==4)return vec3(box(q,vec2(.5,.3))+.5);
  if(i==5)return vec3(fract(time),loud,near);
  if(i==6)return vec3(px*30.,frame.x*.3,frame.y*.3);
  if(i==7)return vec3(cover*.5,texture(feed,q).r);
  return vec3(gl_FragCoord.xy*px*.3,-1.);
}
vec3 picture(vec2 p){
  vec2 g=(p+vec2(1.5,1.))/vec2(3.,2.)*vec2(3.,3.),c=clamp(floor(g),0.,2.);
  return cell(int(c.x+c.y*3.),(g-c)*2.-1.);
}
