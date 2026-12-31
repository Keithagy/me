// The things are drawn as cels are: each material is one flat colour, in two or three tones
// with a clean edge between them, and there is a thin line along every edge. The light is
// the scene's own. The sun or the moon is behind them, so what faces us is in shade, what
// faces the sky is lit by the sky, and a bright line runs along the edges on that side.
// A pixel straddling the fold must sample the page on its own side of the triangle.
centroid in vec3 vPlace;
in vec3 vNormal,vAlong,vAcross,vWorld;
in vec2 vOn;
flat in vec2 vSize;
flat in float vPart,vKind;
out vec4 color;
uniform vec4 body;
uniform mat3 pose;
uniform bool cased;               // it is a case, and dry inside
uniform float murk;               // how much of what is under water can be seen: none of it, on the bottom
uniform vec3 soaked;              // heights above its middle: the waterline, how far water still runs, how far it is wet
uniform vec4 which;               // which of the four it is, for its outline
uniform vec4 lights[2];uniform vec3 facing[2]; // the two screens
uniform float close;              // how much of the view its picture fills: 0 a glimpse, 1 enough to read

bool is(float part){return vPart==part;}
bool screen(){return is(SCREEN)||is(GLASS);}
bool picture(){return is(PAGES)||is(TURNING)||is(LETTER)||is(NEXT)||screen();}
// A clean edge between two tones, as sharp as the page allows.
float over_(float at,float x){float w=max(fwidth(x)*.75,1e-4);return smoothstep(at-w,at+w,x);}

// ---- What is written or shown on them. Everything was laid out as a page and printed
// (proof.js), and is read by how far one goes along it from one pixel to the next, so that
// it stays sharp however it lies.
uniform sampler2DArray leaves,photos;
uniform sampler2D screenPrint,film,letterPrint,nextPrint;
uniform vec4 open,flat_;          // which leaf is on the left, on the right, and on the two sides of the one being turned, and how flat the pictures on each are
uniform float layer,awake;        // which loose photograph this is, and how bright the television is
uniform vec4 desk;                // where the writing is on the laptop's screen: its middle, and half its size
vec2 right_,down_;
vec3 sharp(sampler2D from,vec2 uv,vec2 k){return textureGrad(from,uv,right_*k,down_*k).rgb;}
vec3 page(int side,vec2 uv,float way){
  if(open[side]<0.)return STOCK;
  vec2 k=vec2(way/LEAF,-1./leaf.z);
  vec3 c=textureGrad(leaves,vec3(uv,open[side]),right_*k,down_*k).rgb;
  // From across the water a flat grey photograph is lifted a little, so that it can be made out.
  return mix(min(pow(c*(1.+.35*flat_[side]),vec3(1.+.3*flat_[side]))*1.05,vec3(1.)),c,close);
}
vec3 stuff(vec3 l,vec2 on,bool back){
  if(is(PAGES)){vec2 uv=vec2(abs(l.x)/LEAF,.5-l.z/leaf.z);return l.x>0.?page(1,uv,1.):page(0,vec2(1.-uv.x,uv.y),1.);}
  if(is(TURNING)){vec2 uv=vec2(on.x/LEAF,1.-on.y/leaf.z);return back?page(3,vec2(1.-uv.x,uv.y),-1.):page(2,uv,1.);}
  if(is(PHOTO))return textureGrad(photos,vec3(.5+vec2(l.x,.016-l.z)/.152,layer),right_*vec2(1.,-1.)/.152,down_*vec2(1.,-1.)/.152).rgb*1.1;
  if(is(SCREEN)){
    vec3 h=l-HINGE;vec2 q=(vec2(h.x,h.y*cos(LEANS)+h.z*sin(LEANS)-SIZE.y)-desk.xy)/desk.zw;
    vec3 c=max(abs(q.x),abs(q.y))>1.?DARKGLASS:sharp(screenPrint,vec2(q.x,-q.y)*.5+.5,vec2(.5,-.5)/desk.zw);
    return mix(pow(c,vec3(.90))*1.28,c,close);
  }
  if(is(GLASS)){
    vec2 e=(l.xy-PANE.xy)/VIEW;
    return max(sharp(film,e*.5+.5,.5/VIEW)*awake,vec3(.012,.020,.028))*(1.-.28*sq(sq(e.x))-.28*sq(sq(e.y)));
  }
  if(is(LETTER)||is(NEXT)){vec2 uv=vec2(on.x/letter.x,1.-on.y/letter.y),k=vec2(1.,-1.)/letter.xy;return is(LETTER)?sharp(letterPrint,uv,k):sharp(nextPrint,uv,k);}
  return PAINT[int(vPart)];
}
// The colour of the light the television gives: all that is playing, together. Dim pictures
// give less, but not in proportion.
vec3 playing(){vec3 c=textureLod(film,vec2(.5),20.).rgb*awake;return c/(max(c.r,max(c.g,c.b))+.08);}

// ---- In the light of this hour
vec3 sunlight(){return hours(vec3(1.42,.94,.60),vec3(1.16,1.13,1.04),vec3(.52,.74,1.12))*mix(.55,1.,sat(sun.z*2.));}
// Water runs off a hard surface quickly. Paper and leather stay dark a little longer.
float dampness(float y){
  bool paper=is(PAGES)||is(TURNING)||is(LEAVES)||is(CARD)||is(PHOTO);
  bool leather=is(COVER)||is(SPINE)||is(LEATHER)||is(LID);
  float hold=paper?1.:leather?.75:is(CABINET)?.45:.08;
  float wet=(mix(soaked.y,soaked.z,hold)-soaked.x)/body.w,above=(y-body.y-soaked.x)/body.w;
  if(above>=2.*wet)return 0.;
  // Each patch dries in its own time. Keep it on the object as it rocks, and let
  // even the last damp patches shrink back to the waterline.
  vec2 p=vPlace.xz+(paper?vec2(17.*layer):vPlace.y*vec2(.53,.85));
  float grain=noise(p*7.5)-.5+.45*(noise(mat2(21.,-13.,13.,21.)*p)-.5);
  return mix(.05,.10,hold)*ease(-.27*wet,.08+.32*wet,wet*(1.+grain)-above);
}
vec3 cel(vec3 a,vec3 n,vec3 P,bool dry){
  vec3 shade=hours(vec3(.44,.355,.475),vec3(.56,.58,.67),vec3(.25,.275,.46)),sky_=hours(vec3(.80,.575,.545),vec3(.92,.89,.88),vec3(.345,.375,.545));
  float top=over_(.50,n.y);
  vec3 light=mix(shade*mix(1.,.80,over_(.25,-n.y)),sky_,top);
  light=mix(light,sunlight(),over_(.42,dot(n,lamp))*sat(sun.z*1.6)*.85);
  // A little comes back up off the water, onto what stands close to it.
  light+=hours(vec3(1.,.58,.36),vec3(.70,.94,.94),vec3(.22,.60,1.))*.13*exp(-max(P.y,0.)*4.)*(1.-top)*sat(.95-1.3*n.y);
  // The two screens light what is in front of them.
  for(int i=0;i<2;i++){
    vec3 o=lights[i].xyz-P;float r2=dot(o,o);o/=sqrt(r2);
    float e=lights[i].w*max(dot(n,o),0.)*max(dot(-o,facing[i]),0.)/(r2+.012*body.w*body.w);
    light+=(i==0?vec3(.30,.52,.60):playing()*.75)*1.05*ease(.02,.60,e);
  }
  return a*light*(dry?1.:1.-dampness(P.y));
}

#ifndef DRAWN
// How a thing looks to the water, and its outline, and how far away it is.
uniform int only;                 // 1 the look of it, 2 its outline, 3 its distance, 4 that too, under water as well
#else
// How it is drawn.
uniform float rim;                // how much of the edge of a written page is left to be drawn, in pixels of the page
uniform float crease;             // gentler where the type runs across the fold
uniform float pixel;              // the size of a pixel of the page, in pixels of the picture
uniform bool covered;             // the page itself lies over its print
float line(float d,float wide){return sat(wide*.5-abs(d)+.5);}
#endif

void main(){
  right_=dFdx(vOn);down_=dFdy(vOn);
  vec3 n=normalize(vNormal),dir=normalize(vWorld-vec3(eye.x,eye.y*mirror,eye.z));
  float turned=dot(n,dir),S=body.w;
  bool back=is(TURNING)?gl_FrontFacing==(mirror<0.):turned>0.;
  if(back&&!is(TURNING))discard;
#ifndef DRAWN
  // For the second depth pass even the submerged parts hide what is behind them.
  if(only==4){color=vec4(0.);return;}
#endif
  if(back)n=-n;
  vec3 T=normalize(vAlong),B=normalize(vAcross-dot(vAcross,T)*T);
  if(vKind==ROUND)n=normalize(n+B*.92*(2.*sat(vOn.y/vSize.y)-1.));
  // Where the water stands against it. It is never quite level against a side: it laps.
  float lap=(noise(vec2(dot(vWorld.xz,vec2(9.,5.))/S,clock*.55))-.5)*.020+(noise(vec2(dot(vWorld.xz,vec2(27.,-16.))/S,clock*.9+7.))-.5)*.010;
  float level=swell(vWorld.xz).x+lap*S,under=level-vWorld.y;
  // It is dry inside the briefcase, once the seam is out of the water.
  bool dry=cased&&body.y+SEAM*S>level&&!is(LID)&&!is(LATCH)&&abs(vPlace.x)<CASE.x-.0155&&abs(vPlace.z)<CASE.y-.0155;
  if(dry)under=-1.;
#ifndef DRAWN
  if(under>0.)discard;
  if(only!=1){color=only==2?which:vec4(0.);return;}
  vec3 a=stuff(vPlace,vOn,back);
  color=vec4(screen()?a:cel(a,n,vWorld,dry),1.);
#else
  vec2 size=vSize;if(is(LEAVES))size.y=arch(vPlace);
  // How many pixels of the picture there are to a length here, along the patch and across
  // it, and how many to the nearest edge each way.
  vec2 a_=shift(vWorld,T*S)*grid.z,b_=shift(vWorld,B*S)*grid.z,on=clamp(vOn,vec2(0.),size);
  vec2 per=abs(a_.x*b_.y-a_.y*b_.x)/max(vec2(length(b_),length(a_)),1e-4),to=min(on,size-on)*per;
  float most=min(per.x,per.y),Z=max(dot(vWorld-eye,ahead),.1),drawn=0.;
  bool shown=picture();
  // Once the page itself lies over its print, only the edge of the print shows.
  if(shown&&covered&&min(to.x,to.y)>rim*pixel*1.5)discard;
  vec3 a=stuff(vPlace,vOn,back),o;
  float pen=1.35*pixel*mix(.80,1.20,noise(vec2(dot(vPlace,vec3(9.,7.,8.)),vPart)))*clamp(1.6/Z,.62,1.35);

  if(is(DECK)){
    // Keys, each row set a little to one side of the last, and a pad.
    vec2 q=vPlace.xz,k=q-vec2(0.,KEYS.y),h=KEYS.xz;float well=box(k,h+.004)*most;
    a=mix(a,vec3(.34,.35,.42),sat(.5-well));
    if(well<0.){
      vec2 g=(k+h)/(2.*h)*vec2(14.,5.);float row=clamp(floor(g.y),0.,4.),slip=row==3.?.5:row==2.?.75:row==1.?1.25:0.;
      float i=clamp(floor(g.x-slip),0.,12.),lo=i==0.?0.:i+slip,hi=i==12.?14.:i+1.+slip;
      if(row<.5){lo=floor(g.x);hi=lo+1.;if(g.x>4.&&g.x<9.){lo=4.;hi=9.;}}
      vec2 one=2.*h/vec2(14.,5.),p=vec2(g.x-(lo+hi)*.5,g.y-row-.5)*one;
      a=mix(a,vec3(.17,.175,.22),sat(.5-(box(p,vec2(hi-lo,1.)*one*.5-.0050)-.0028)*most)*ease(1.5,5.,one.y*most));
    }
    drawn=line((box(q-vec2(0.,PAD.y),PAD.xz-.004)-.004)*most,pen*.8)*.7;
  }
  if(screen())o=a;
  else{
    o=cel(a,n,vWorld,dry);
    // Paper is what it is once you are in front of it, though dimmer at night.
    if(shown)o=mix(o,a*(1.-.30*sky.y),close);
  }
  // While one sheet of the letter is on its way, both have edges, and one lies in the shadow
  // of the other.
  float going=is(LETTER)||is(NEXT)?ease(0.,.07,letter.z)*ease(1.,.93,letter.z):0.;
  if(going>0.){
    float gone=letter.x*1.05*sin(3.14159*letter.z),d=letter.z<.5&&is(NEXT)?gone-on.x:letter.z>=.5&&is(LETTER)?on.x+gone-letter.x:-1.;
    if(d>0.)o*=1.-.42*going*exp(-d/.011);
  }
  // A shallow crease across uninterrupted paper, as on the readable spread.
  if(is(PAGES)||is(TURNING)){
    float fold=(is(PAGES)?abs(vPlace.x):on.x)/LEAF;
    o*=1.-crease*(.05*sat(1.-fold/.06)+.08*sat(1.-fold/.006));
  }
  // Project the edge onto the page below along the line of sight, softening
  // the shadow as it lifts.
  float curl=abs(leaf.w);
  if(is(TURNING)){
    float steep=abs(dot(n,pose[0])),u=on.x/LEAF;
    o*=1.-curl*(.05+.26*steep+.14*sq(1.-u)-.085*bell((u-.68)*4.));
  }else if(is(PAGES)&&curl>0.){
    vec2 edge=reach(vPlace.z);
    vec3 ray=dir*pose;
    float d=abs(vPlace.x+edge.y*ray.x/min(ray.y,-.1)-edge.x);
    o*=1.-curl*(.30*exp(-d/(.008+.55*edge.y))+.13*exp(-abs(vPlace.x)/.105));
  }
  // A few lines that belong to what it is: the leaves of the book, the slats in front of the
  // loudspeaker, the flap of an envelope, and the capped corners of the lid.
  if(is(LEAVES))drawn=.30*line((fract(on.y/size.y*5.)-.5)*size.y*.2*per.y,pen*.7)*ease(5.,10.,size.y*.2*per.y);
  if(is(SLATS))drawn=.75*line((fract(on.y/.0152)-.5)*.0152*per.y,pen*1.15);
  if(is(PAPER)&&size.x<.25)drawn=.7*line((on.y-size.y+.062*(1.-abs(2.*on.x/size.x-1.)))*per.y*.9,pen*.8);
  if(is(LID)&&size.x>.6&&size.y>.4){
    float corner=(min(on.x,size.x-on.x)+min(on.y,size.y-on.y)-.105)*.7071;
    o=mix(o,o*vec3(.60,.54,.58),sat(.5-corner*most));drawn=line(corner*most,pen*.8)*.8;
  }
  // Light along the edges that lie toward it, just inside the line.
  float loose=shown?1.-close:1.;
  if(!dry&&!screen()&&!is(BEZEL)&&!is(LEAVES)){
    vec3 way=normalize(vec3(lamp.x,.34,lamp.z));float caught=0.,wide=1.9*pixel*clamp(1.6/Z,.75,1.3);
    if(vKind!=ROUND){
      vec4 far=vec4(on.x*per.x,(size.x-on.x)*per.x,on.y*per.y,(size.y-on.y)*per.y),lit=vec4(dot(-T,way),dot(T,way),dot(-B,way),dot(B,way));
      for(int i=0;i<4;i++)if(i<2?size.x*per.x>9.*pixel:vKind==FLAT&&size.y*per.y>9.*pixel)caught=max(caught,line(far[i]-pen*.5-wide*.6,wide)*smoothstep(.22,.60,lit[i]));
    }else caught=smoothstep(.30,.62,dot(n,way))*.75;
    o=mix(o,sunlight()*(a*.40+.52),caught*loose*mix(.45,.95,sat(sun.z*2.)));
  }
  // A thin line along every edge, and round whatever is round.
  if(vKind!=ROUND){
    if(size.y*per.y>3.*pixel)drawn=max(drawn,max(line(on.x*per.x,pen*2.),line((size.x-on.x)*per.x,pen*2.)));
    if(vKind==FLAT&&size.x*per.x>3.*pixel)drawn=max(drawn,max(line(on.y*per.y,pen*2.),line((size.y-on.y)*per.y,pen*2.)));
  }
  if(vKind==HOOP)drawn=max(drawn,1.-smoothstep(pen*.6,pen*1.3,abs(turned)/max(fwidth(turned),1e-5)));
  if(is(ANTENNA))drawn=max(drawn,.8*(1.-smoothstep(0.,.35,sat(on.y/size.y))));
  if(shown)drawn*=max(1.-ease(.5,1.,close),is(TURNING)?.55*curl:going);
  o=mix(o,hours(vec3(.105,.062,.105),vec3(.075,.105,.135),vec3(.022,.034,.070)),drawn*.88);
  // Where the water touches it, it is dark.
  if(!dry&&n.y<.6){float w=-under*F*grid.y*grid.z/Z;o*=1.-.45*sat(1.-w/(5.*pixel))*step(0.,w);}
  // The water darkens it and then hides it, sooner the deeper it is and the more the water
  // shines. What is just under the surface is still there to be seen.
  float there=1.;
  if(under>0.){
    float way=under/sqrt(1.-.56*(1.-dir.y*dir.y));
    vec3 veil=exp(-way*vec3(7.,3.2,2.2));
    o=o*veil+vec3(2.5,7.6,12.7)/255.*(1.-veil.g);
    there=exp(-way*5.5)*mix(1.,1.-.85*bounce(-dir.y),ease(0.,.035,under))*murk;
  }
  // Inside the case it is dark until the lid is out of the way. In front of everything else
  // there is the same air that is in front of the hills.
  if(dry)o*=mix(.30,1.,ease(.15,1.35,ajar));
  else if(!screen())o=mix(o,heaven(vec3(dir.x,.05,1.))/255.*.55,(1.-exp(-.035*length(vWorld-eye)))*loose);
  color=vec4(o,1.)*there;
#endif
}
