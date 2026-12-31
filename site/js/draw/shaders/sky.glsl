// What every cell of the sky and the hills looks like: its colour and contrast, and the
// angle, weight and sign of its mark, and any light of its own. Under the last row the cells
// round the moon come again in quarters, for a disc and markings twice as fine.
layout(location=0) out vec4 light;
layout(location=1) out vec4 pen;
uniform vec4 grid;
uniform vec3 sky;
uniform vec4 sun;
uniform vec4 meteor;              // how far across it is, how bright, how much of it is left, and whether this is the moon
uniform vec4 quarters;            // the first of the cells in quarters, how many each way, and the row they start from
uniform float tide,sundown;
uniform sampler2D ground,hills,tones,flock;

float crater(vec2 p,vec2 centre,float r){
  vec2 q=(p-centre)/r;float d=dot(q,q);
  return (.05*q.x-.112)*exp(-1.35*d)+.035*exp(-sq(1.6*(d-.94)));
}
// Birds are drawn in pairs of rows and columns, one wing to each block of four cells.
bool wing(ivec2 cell,out ivec2 first){
  int row=cell.y/2,late=hash(ivec2(row,7))<.5?1:0,col=(cell.x+late)/2;
  first=ivec2(col*2-late,row*2);
  return first.x>=0&&first.x+1<int(grid.x)&&hash(ivec2(col,row),5)<.66;
}
void main(){
  ivec2 cell=ivec2(gl_FragCoord.xy),first;
  vec2 at=gl_FragCoord.xy;
  bool fine=at.y>quarters.w;
  if(fine){
    at.y-=quarters.w;
    if(max(at.x,at.y)>2.*quarters.z){light=pen=vec4(0.);return;}
    at=quarters.xy+.5*at;cell=ivec2(at);
  }
  vec4 birds=texelFetch(flock,cell,0);
  // A wing takes four cells, if there are birds enough for one.
  bool winged=wing(cell,first);
  if(winged){
    vec4 all=texelFetch(flock,first,0)+texelFetch(flock,first+ivec2(1,0),0)+texelFetch(flock,first+ivec2(0,1),0)+texelFetch(flock,first+ivec2(1,1),0);
    winged=all.x>.25;
    if(winged)birds.xyz=all.xyz*.25;
  }
  ivec2 own=winged?first:cell;
  vec2 uv=(vec2(cell)+.5)/grid.xy;
  float x=uv.x,y=uv.y,ratio=grid.w,daylight=sky.x,night=sky.y,solar=sun.z,radius=sun.w,q=hash(own,11);
  vec4 land=texelFetch(ground,own,0);
  float p=land.x,c=land.y,jitter=land.z,sway=sin(tide),flow=cos(tide);
  float u=(x-sun.x)*ratio,dy=y-sun.y,d=sq(u)+sq(dy);
  float airlight=1.04-.095*sq(2.*x-1.)-.06*sq(2.*y-1.),warmth=exp(-d*22.)*solar;

  // ---- The air, and the clouds in it
  vec3 air=mix(texelFetch(tones,ivec2(0,cell.y),0).rgb,texelFetch(tones,ivec2(1,cell.y),0).rgb,daylight);
  float mist=ease(.38,.83,c+.068*sway+.065*p),strand=noise(vec2(x*5.*ratio+.35*flow,y*32.+3.*c+.08*sway));
  float cloud=sat((p-.47)*3.+.33*strand-.21)*mist*(.65+.45*strand);
  vec3 rgb=air*airlight*(1.+.04*(q-.5)+.066*(jitter-.5))
    +cloud*vec3(78.-daylight*15.,29.+daylight*25.,17.+daylight*32.)
    +exp(-d*4.6)*solar*vec3(36.,8.,daylight*34.-16.)+warmth*vec3(58.,55.,34.)+exp(-d*178.)*solar*vec3(0.,37.,64.);
  float mark=q<.17?DOT:q<.72?DASH:q<.9?TILDE:EQUALS;
  float angle=-.16+.53*(c-.52)+(p-.5)*.25+.08*sin(x*16.+6.*y+sway),weight=.21+mist*.25+cloud*.38;
  float contrast=.088+.15*cloud+.08*sat(.37*sq(2.*x-1.)+.22*sq(2.*y-1.));

  // ---- The sun or the moon
  bool lunar=meteor.w>0.;
  float halo=exp(-d*42.)*solar,rim=.004,away=d;
  vec2 off=vec2(u,dy),inner=max(abs(off)-.5/grid.y,0.); // from its middle, and where the cell comes nearest to that
  if(fine){
    // Only the moon itself is any finer. All else in a quarter is as in its cell.
    off=(at/grid.xy-sun.xy)*vec2(ratio,1.);away=dot(off,off);rim=.5/grid.y;
  }
  float disc=solar*(1.-ease(sq(radius-rim),sq(radius+rim),away));
  // A cell is in quarters or whole, never cut by the rim.
  bool on=disc>0.||fine&&solar>0.&&dot(inner,inner)<sq(radius+rim);
  if(on){
    if(!lunar)rgb=mix(rgb,vec3(275.,268.,237.),disc);
    mark=DISC;contrast=.12;weight=.81;
  }
  vec3 dark=vec3(5.,16.,34.)+vec3(92.,114.,185.)*y*y+vec3(32.,26.,33.)*c*cloud;
  dark+=lunar?vec3(28.,45.,62.)*halo:vec3(47.,69.,82.)*halo+vec3(180.,150.,120.)*disc;
  rgb=mix(rgb,dark,night);
  if(lunar&&on){
    // Its markings are fixed to the sphere as it moves through the mist.
    vec2 face=off/radius;
    float relief=.13*(noise(3.2*face+vec2(7.5,31.))-.5)+.042*(noise(8.*face+vec2(33.,24.))-.5)
      +crater(face,vec2(-.31,-.32),.32)+crater(face,vec2(.05,-.19),.14)+crater(face,vec2(.42,.12),.21)
      +crater(face,vec2(-.19,.54),.12)+crater(face,vec2(.44,-.48),.15);
    rgb=mix(rgb,vec3(213.,229.,237.)*(.84+.15*sqrt(max(0.,1.-dot(face,face)))+.09*face.x-.032*face.y+relief),disc);
    contrast=.076;weight=.69;
  }else if(!lunar){
    rgb+=solar*exp(-d/(2.4*sq(radius)))*(1.-.7*daylight)*vec3(82.,56.,16.);
    rgb=mix(rgb,vec3(278.,266.,213.),disc*.48);
  }

  // ---- Four ranges of hills. Below the bank they are upside down, in the still water there.
  vec4 heights=texelFetch(hills,ivec2(cell.x,0),0);
  float out_=y-texelFetch(hills,ivec2(cell.x,1),0).x,wave=sin(x*28.*ratio+188.*sqrt(max(.002,(y-H)/(1.-H)+.16))+c*9.+tide*2.);
  float level=y-2.*max(0.,out_)+ease(0.,.05,out_)*(.018*wave+.022*(p-.5));
  for(int i=0;i<4;i++){
    float in_=level-heights[i],there=ease(-1.15,.78,in_*grid.y);
    if(there==0.)continue;
    float j=float(i),l=(p-.45)*22.+q*8.+min(36.,in_*540.);
    vec3 lit=vec3(163.,106.,123.)-vec3(48.,26.,21.)*j+l+warmth*vec3(143.,67.,25.)+daylight*vec3(12.*j-48.,34.,27.);
    rgb=mix(rgb,mix(lit,vec3(21.,47.,74.)-vec3(6.,10.,14.)*j+vec3(.42,.5,.5)*l,night),there);
    weight=.57+(q-.4)*.6;angle=-.2+1.5*(p-.5)+q*.26;mark=q<.18?BRACKET:DASH;contrast=.23;
  }
  // What the sun leaves behind, over the place where it went down.
  rgb+=vec3(106.,37.,9.)*sky.z*exp(-sq((y-H+.09)/.14)-sq((x-sundown)*ratio/.52))*(.8+.4*p);

  // ---- Birds
  if(birds.x>.005){
    float density=birds.x/(birds.x+1.85),stroke=sat(density*1.55),base=1.-.6*contrast;
    contrast=mix(contrast,-2.09+.30*warmth,stroke);
    rgb=mix(rgb,vec3(8.,19.,33.),.47*density*density)*(base/(1.-.6*contrast));
    angle=mix(angle,(birds.y+.45*birds.z)/birds.x,stroke);
    weight=mix(weight,.21+.78*density,stroke);
    if(winged)mark=WING+1.+float(cell.x-first.x)+2.*float(cell.y-first.y); // which quarter of a large one
    else if(stroke>.05)mark=q<.68?WING:q<.88?BRACKET:DASH;
  }
  // ---- Stars
  float star=sat(birds.w*1.37)*ease(.61,.4,y)*ease(sq(radius),sq(radius+.072),d),glow=star*star*249.;
  if(star>.005){mark=q>.92?GLINT:DOT;weight=.125+.57*star;}
  // ---- The meteor, and what it leaves
  float lag=meteor.x-x,arc=.115+.62*sq(x-.19),span=.245*(.57+.43*meteor.z);
  if(lag<span+1./grid.x&&lag>-.06/ratio&&abs(y-arc)<.055+1./grid.y){
    float slope=1.24*(x-.19)/ratio,shape=min(1.,.43+.52*ratio);
    float width=length(vec2(.00155*shape+.004*sat(lag/span),.47/grid.y))*length(vec2(1.,slope));
    float ridge=min(min(heights.x,heights.y),min(heights.z,heights.w)),through=ease(.008,.092,ridge-y)*(1.-.25*c);
    float r=length(vec2(.0046*shape*(.62+.38*meteor.z),.60/grid.y)),d2=(sq(lag*ratio)+sq(y-.115-.62*sq(meteor.x-.19)))/sq(r);
    float core=exp(-d2)*meteor.z*through,haze=exp(-d2/8.41)*meteor.z*through;
    float along=meteor.y*ease(.98,.68,x)*ease(span,0.,lag)*through*ease(-.4,1.2,lag*grid.x),off=sq((y-arc)/width);
    float thread=exp(-off)*along,vapour=exp(-off/12.25)*along;
    rgb+=haze*vec3(103.,52.,15.)+vapour*vec3(65.,25.,8.)+thread*vec3(149.,122.,69.)+core*vec3(330.,310.,236.);
    glow+=core*119.+thread*82.;
    angle=mix(angle,atan(slope),sat(thread*4.));
    weight=mix(weight,.86,sat(core+thread));
  }
  light=vec4(rgb,contrast);
  pen=vec4(angle,weight,mark,glow);
}
