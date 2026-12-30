// The chart: the landing page's grid laid out on the water, as (column, row). Nearer than
// the landing page can see, its patches carry on at an even size.
uniform sampler2D courses;
const float BACK=-HOME_Z;
vec2 chart(vec2 xz){
  float D=xz.y+BACK,Z=D*CR-SR,Zh=D<Db?Zb:Z;
  return vec2((.5+F*xz.x/(Zh*grid.w))*grid.x,(D<Db?1.+(Db-D)*F/(Zb*Zb):.5+F*(CR+D*SR)/Z)*grid.y);
}
// Where a patch is, and how far the landing page would say it is.
vec3 spot(vec2 g,out float Zh){
  float y=g.y/grid.y,D;
  if(y>1.){D=Db-(y-1.)*Zb*Zb/F;Zh=Zb;}
  else{float t=(y-.5)/F;D=(CR+t*SR)/max(t*CR-SR,.0005);Zh=D*CR-SR;}
  return vec3((g.x/grid.x-.5)*grid.w*Zh/F,0.,D-BACK);
}
// How marks are joined there. Beyond the edges the same courses come round again.
vec4 course(vec2 cell){
  float n=grid.x,x=mod(cell.x,2.*n),last=floor(grid.y*MORE)-1.;
  return texelFetch(courses,ivec2(x<n?x:2.*n-1.-x,cell.y>last?last-mod(cell.y-last,40.):max(cell.y,0.)),0);
}
