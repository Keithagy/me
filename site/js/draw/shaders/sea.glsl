// One patch of water: how it lies, what light it gives, and how a mark on it should be
// drawn. `g` is its place in the chart, and `q` a number of its own.
uniform sampler2D ground,tones,shadow,mirrored;
struct Sea{vec3 rgb;float contrast,angle,weight,glint;};
Sea sea(vec2 g,float q){
  float Zh;
  vec3 P=spot(g,Zh);
  vec4 lift=swell(P.xz);
  P.y=lift.x;
  vec3 r=P-eye,dir=normalize(r);
  float far=length(r),Z=max(dot(r,ahead),.02),m=Zh/Z,ratio=grid.w;
  vec2 uv=g/grid.xy,d=unroll(dir),page=onPage(P);
  vec4 land=texture(ground,vec2(uv.x,g.y/floor(grid.y*MORE)));
  float p=land.x,c=land.y,jitter=land.z,shoal=land.w;
  float v=(d.y-H)/(1.-H),near=sat(v),past=ease(1.,3.8,v); // how far down the landing page, and how far past its foot

  // ---- How it lies: waves, and the smaller ones they turn out to carry as you come closer
  float Y=188.*sqrt(max(.002,(uv.y-H)/(1.-H)+.16));
  float wave=sin(uv.x*28.*ratio+Y+c*9.+tide*2.),chop=sin(uv.x*62.*ratio-Y*.83+16.*p+tide*3.),run=cos(Y*1.32+uv.x*17.+9.*p+tide*3.);
  float cells=F*grid.y*eye.y/(Z*Z),fine=ease(2.2,6.,cells*.115),finer=ease(2.2,6.,cells*.050),home=1.-.42*fine-.20*finer;
  // Water that has just been lifted lies smooth, whatever the breeze does.
  float glass=sat(lift.w),rough=1.-.88*glass;
  float nx=((.44*wave+.27*chop)*home+.51*(p-.5))*rough,ny=((.62*run+.43*chop)*home+.29*(jitter-.5)*(1.-finer))*rough;
  if(fine>0.){
    float a=noise(P.xz*3.1+vec2(0.,.11*clock)),b=noise(P.xz*vec2(4.6,8.)+vec2(7.3,-.16*clock));
    float w1=sin(54.6*(P.z+.30*P.x)+9.*a-clock*1.15),w2=sin(125.*(P.z-.21*P.x)+15.*b+5.*a+clock*1.5);
    ny+=(fine*.52*w1+finer*.40*w2)*rough;nx+=(fine*.30*sin(38.*P.x+7.*b+3.*a)+finer*.24*(b-.5)*2.)*rough;
    wave=mix(wave,.6*w1+.5*w2,.55*fine);
  }
  wave*=rough;
  // And everything that has moved in this water.
  vec2 pushed=clamp(vec2(lift.y*3.4,lift.z*5.2),vec2(-1.2,-1.6),vec2(1.2,1.6));
  nx+=pushed.x;ny+=pushed.y;
  float crest=lift.x*19.-lift.z*5.8+lift.y*sign(sun.x-d.x)*1.6,stirred=ease(.004,.05,abs(lift.y)+abs(lift.z)+abs(lift.x)*3.);
  // Seen very low, a patch is thinner than a mark, and only its average is left.
  float thin=ease(.10,.55,eye.y*m*m);
  nx*=mix(.5,1.,thin);ny*=mix(.35,1.,thin);

  // ---- The path of the sun, which widens under you and thins into single glints
  float s=clamp(v,0.,3.4),u=(d.x-sun.x)*ratio;
  float local=exp(-sq((u+nx*(.038+s*.11))/(.065+s*.085)))*(1.-.80*past);
  float spec=exp(-sq(ny*mix(2.39,3.5,past))-sq((u+nx*(.05+.14*s))/(.035+.082*s)));
  float diffuse=sat(.55+.33*wave+.32*ny+.25*(q-.5));
  // A little of it comes round whatever can be opened, and catches in the ripples.
  float round_=ring(page),caught=round_*(.26+1.05*sq(sat(.5+.55*ny))+.32*sat(nx));

  // ---- Its colour
  int row=int((H+(1.-H)*mix(near,.60,past))*grid.y);
  vec3 wet=mix(texelFetch(tones,ivec2(2,row),0).rgb,texelFetch(tones,ivec2(3,row),0).rgb,sky.x);
  wet*=mix(1.,.34+.62*ease(.32,.70,c),past);              // from above you see long, slow bands where it deepens
  wet*=mix(.73+.31*diffuse+.19*(jitter-.45),.52+.74*diffuse+.19*(jitter-.45),past);
  ivec2 bird=ivec2(floor(vec2((d.x+.026*nx)*144.,61.-60.*v+4.*ny)));
  if(all(greaterThanEqual(bird,ivec2(0)))&&bird.x<144&&bird.y<64)wet*=1.-.42*sat(texelFetch(shadow,bird,0).r);
  // What it sees instead of the sky: the things standing over it. Long waves bend that, and
  // small ones only roughen it, or it would go to pieces.
  vec2 bent=vec2(.44*wave+.27*chop,.62*run+.30*chop)+pushed+vec2(.10,.12)*(vec2(nx,ny)-vec2(.44*wave,.62*run));
  vec2 off=vec2(bent.x*.026/ratio,(bent.y*.052+.004)*abs(dir.y)*F)*min(1.,2.2/far);
  vec4 seen=textureLod(mirrored,vec2(page.x+off.x,1.-page.y-off.y),mix(.6,1.7,ease(.16,.60,-dir.y)));
  float there=seen.a*bounce(-dir.y);
  float gold=(local*(14.+diffuse*80.)+mix(spec,1.25*pow(spec,2.6),past)*335.)*mix(1.-near*.48,.62,past)*fire*(1.-there);
  float airlight=1.04-.095*sq(2.*d.x-1.)-.06*sq(2.*min(d.y,1.)-1.);
  vec3 rgb=wet*airlight+gold*vec3(1.64-.45*sky.x,.94,.28+.56*sky.x);
  rgb=mix(rgb,wet*vec3(.084,.27,.45)*mix(1.,1.5,past)+gold*vec3(.37,.55,.65),sky.y);
  rgb=mix(rgb,vec3(9.,19.,25.)+vec3(31.,27.,26.)*p,shoal);
  rgb+=vec3(106.,37.,9.)*sky.z*exp(-sq((d.y-H+.09)/.14)-sq((d.x-sundown)*ratio/.52))*(.8+.4*p);
  // Slopes that face the bright part of the sky carry it. The others are dark.
  rgb*=1.-.58*ease(-.08,-.80,crest)*stirred;
  rgb+=heaven(vec3(dir.x,.03,1.))*(.78*ease(.10,1.05,crest)*stirred+.085*glass*ease(.97,.12,-dir.y))*(1.-.30*sky.y);
  rgb=mix(rgb,seen.rgb/max(seen.a,.004)*255.*.88*(.80+.30*diffuse),there);

  // ---- Where something stands in it. Whatever is really out of the water just behind this
  // patch throws a narrow shadow on it, and the water climbs it in a bright, uneven lip.
  // Under an edge that has come clear, it sees a gap before it sees the thing.
  if(round_>.002||seen.a>0.){
    vec2 t=vec2(page.x,1.-page.y);float a=F/Z;
    float meets=textureLod(mirrored,t-vec2(0.,max(.006*a,.8/grid.y)),.5).a;
    float lip=meets*dot(textureLod(mask,t+vec2(0.,max(.013*a,1.2/grid.y)),0.),vec4(1.));
    float shade=dot(textureLod(mask,t+vec2(0.,max(.045*a,3./grid.y)),1.6),vec4(1.));
    rgb*=1.-.42*sat(shade)*mix(.35,1.,meets);
    rgb+=heaven(vec3(dir.x,.02,1.))*sat(lip)*(.16+.62*sat(.30+.8*ny+7.*lift.x));
  }
  rgb+=behind*caught*mix(1.,.6,past);

  Sea o;
  o.rgb=min(rgb,vec3(900.));
  o.contrast=mix(.55+.39*near,.86,past);
  o.angle=nx*.14+ny*.15;
  // A mark swells where a ring passes under it.
  o.weight=sat(.28+diffuse*.29+sun.z*(.5*spec+local*.14)-.24*mix(near,.45,past)+caught*.22+.26*clamp(crest,-1.,1.1)*stirred);
  o.glint=spec;
  return o;
}
