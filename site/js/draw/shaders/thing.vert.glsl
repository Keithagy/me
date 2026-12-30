layout(location=0) in vec3 aPlace;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aAlong;
layout(location=3) in vec3 aAcross;
layout(location=4) in vec4 aPatch;
layout(location=5) in vec2 aKind;
uniform vec4 body;                // where it is, and how large
uniform mat3 pose;
centroid out vec3 vPlace;
out vec3 vNormal,vAlong,vAcross,vWorld;
out vec2 vOn;                     // where this is on its patch
flat out vec2 vSize;              // how large the patch is
flat out float vPart,vKind;
invariant gl_Position;

void bend(float id,inout vec3 l,inout vec3 n,inout vec3 T,inout vec3 B,inout vec2 on,inout vec2 size){
  float deep=leaf.z,tall=deep/DEEP;
  if(id==PAGES||id==TURNING||id==COVER||id==SPINE||id==LEAVES){
    // An album is made to fit the window, so its pages can be taller or wider.
    l.z*=tall;
    vec2 k=id==PAGES||id==TURNING?vec2(1.,tall):mix(vec2(1.),vec2(tall),abs(vec2(T.z,B.z)));
    on*=k;size*=k;
  }
  if(id==PAGES||id==LEAVES){
    float h=arch(l);const float e=.004;
    if(id==PAGES){
      float dx=(arch(l+vec3(e,0.,0.))-arch(l-vec3(e,0.,0.)))/(2.*e),dz=(arch(l+vec3(0.,0.,e))-arch(l-vec3(0.,0.,e)))/(2.*e);
      T=normalize(vec3(1.,dx,0.));B=normalize(vec3(0.,dz,1.));n=normalize(vec3(-dx,1.,-dz));
    }else{on.y*=h;size.y=h;}
    l.y*=h;
  }else if(id==TURNING){
    // Keep the fold fixed and let the sheet bow towards the hand. Its two
    // tangents give the light the same curve as the words and photographs.
    float u=l.x/LEAF;
    vec2 end=reach(l.z),bow=vec2(.29*leaf.w,.28*end.y);
    l.xy=vec2(0.,PAGE+.00005)+u*(end+(1.-u)*bow);
    l.z+=u*.27*end.y;
    T=normalize(vec3(end+(1.-2.*u)*bow,.27*end.y));
    B=vec3(LEAD*leaf.w*u/leaf.z,0.,1.);
    n=normalize(cross(B,T));
  }else if(id==LETTER||id==NEXT){
    l.xz*=letter.xy;on*=letter.xy;size=letter.xy;
    if(id==LETTER&&letter.z>0.){
      // Out to one side, bending over the edge of the case, and back in under the next.
      l.x+=letter.x*1.05*sin(3.14159*letter.z);
      float over=ease(.17,.36,l.x);
      l.y+=over*.046-.0024*step(.5,letter.z);
      T=normalize(vec3(1.,.046*6.*over*(1.-over)/.19,0.));n=vec3(-T.y,T.x,0.);
    }
  }else if(id==PAPER&&size.x>.25){
    // The loose sheets are of the same paper, so they are cut to the same size.
    vec2 k=letter.xy/vec2(.310,.400);l.xz*=k;on*=k;size*=k;
  }else if(id==LID||id==LATCH||id==LIDLINING){
    float c=cos(ajar),s=sin(ajar);mat3 k=mat3(1.,0.,0.,0.,c,s,0.,-s,c);vec3 pin=vec3(0.,SEAM,CASE.y);
    l=pin+k*(l-pin);n=k*n;T=k*T;B=k*B;
  }
}
void main(){
  vec3 l=aPlace,n=aNormal,T=aAlong,B=aAcross;vec2 on=aPatch.xy,size=aPatch.zw;
  bend(aKind.x,l,n,T,B,on,size);
  vWorld=body.xyz+pose*l*body.w;vAlong=pose*T;
  vec3 from=vec3(eye.x,eye.y*mirror,eye.z),forward=vec3(ahead.x,ahead.y*mirror,ahead.z);
  if(dot(n,n)<.01){
    // A rod turns its one side to you, and however far away, it is wide enough to be seen.
    vec3 to=normalize(vWorld-from),t=normalize(vAlong);
    vAcross=normalize(cross(t,to));
    float wide=max(1.,.85*dot(vWorld-from,forward)/(F*grid.y*size.y*body.w));on.y*=wide;size.y*=wide;
    vWorld+=vAcross*(on.y-size.y*.5)*body.w;
    vNormal=cross(vAcross,t);if(dot(vNormal,to)>0.)vNormal=-vNormal;
  }else{vNormal=pose*n;vAcross=pose*B;}
  vPlace=l;vOn=on;vSize=size;vPart=aKind.x;vKind=aKind.y;
  vec3 r=vec3(vWorld.x,vWorld.y*mirror,vWorld.z)-eye;float Z=dot(r,ahead);
  gl_Position=vec4(2.*F*dot(r,side)/grid.w,2.*F*dot(r,over),Z-.03,Z);
}
