// A reed, as one strip: up from the water to its root, in a curve to its tip, and then the
// seed head at the end of it, if it has one.
layout(location=0) in vec4 aRoot;
layout(location=1) in vec4 aBend;
layout(location=2) in vec4 aSway;
layout(location=3) in vec4 aLight;
layout(location=4) in vec4 aShade;
layout(location=5) in vec2 aHead;
uniform vec2 pen;                 // how wide the bright edge is and how long its marks are, in pixels of the landing page
uniform float page,pixel;         // how tall the page is in pixels, and how large each is in the picture
flat out vec3 vBody,vEdge;
flat out float vSide,vReach,vHead;
out vec4 vOn;                     // across it, how wide it is, how wide its line is, and how far down its shade
out float vHeight,vDash;
// The near ones lean out of your way.
vec3 part(vec3 p){
  float by=p.x-eye.x,near=max(0.,.95-(p.z-eye.z));
  p.x+=(by<0.?-1.:1.)*near*near*.55*max(0.,p.y);
  return p;
}
void main(){
  const int BLADE=2*(int(SEGMENTS)+2);
  float gust=sin(tide+aSway.y)+.3*sin(3.*tide+aSway.z),wide=aRoot.w,z=aRoot.z;
  vec2 A=aRoot.xy,M=aBend.xy+vec2(.21*aSway.x*gust,0.),T=aBend.zw+vec2(aSway.x*gust,0.);
  vec3 near_=hours(vec3(24.,20.,21.),vec3(14.,32.,31.),vec3(7.,16.,27.)),far_=hours(vec3(142.,92.,58.),vec3(104.,122.,78.),vec3(48.,80.,110.));
  vBody=mix(near_,far_,aLight.w)*aShade.x/255.;vEdge=hours(vec3(255.,178.,104.),vec3(250.,242.,196.),vec3(150.,198.,232.))/255.;
  // The sun or moon is behind them, and those nearest its place on the page catch most of it.
  float at=onPage(part(vec3(A,z))).x;
  vReach=(.27+.10*sky.z+.06*sky.x+.62*sun.z*exp(-sq((at-sun.x)/.30)))*aLight.y;vSide=aLight.x;
  vHead=float(gl_VertexID>BLADE);vHeight=0.;vDash=0.;
  vec3 P;
  if(gl_VertexID>BLADE){
    // The first corner is given twice, to come away from the blade.
    int k=max(gl_VertexID-BLADE-2,0);
    float turn=aHead.x+aSway.x*gust*.9/max(aShade.w,.02)*.5;vec2 q=vec2(k&1,k>>1),o=vec2((q.x-.5)*1.4/3.,q.y*1.4-.12)*aShade.w;
    P=part(vec3(T,z))+vec3(o.x*cos(turn)+o.y*sin(turn),o.y*cos(turn)-o.x*sin(turn),0.);
    // The light comes from the other side of those on the right.
    vOn=vec4((aHead.y+(vSide>0.?1.-q.x:q.x))/KINDS,1.-q.y,0.,0.);
    vBody*=1.10;
  }else{
    int id=min(gl_VertexID,BLADE-1),i=id>>1;
    float u=max(0.,float(i-1))/SEGMENTS,right=float(id&1),k=A.y/max(.02,M.y-A.y);
    vec2 q=i==0?vec2(A.x+(A.x-M.x)*k,0.):mix(mix(A,M,u),mix(M,T,u),u);
    P=part(vec3(q,z));
    float Z=max(dot(P-eye,ahead),.02),grown=aLight.z/Z,cell=Z/(F*grid.y*grid.z); // how large a pixel of the picture is there
    // However near you come, it is still a blade.
    float w=wide*min(1.,7./grown)*(i==0?1.:(1.-u)*((1.-u)+2.*u*aSway.w)),line=pen.x*min(grown,3.)*pixel,pad=line*.5+.75;
    P.x+=mix(-pad*cell,w+pad*cell,right);
    vOn=vec4(mix(-pad,w/cell+pad,right),w/cell,line,(aShade.y-q.y)/(aShade.y-aShade.z));
    vHeight=P.y;
    float mark=pen.y*aLight.z/(F*page);        // a bright mark and the gap after it, on the blade
    vDash=(i==0?-length(q-A):u*(length(M-A)+length(T-M))*.97)/mark;
  }
  vec3 r=P-eye;float Z=dot(r,ahead);
  gl_Position=vec4(2.*F*dot(r,side)/grid.w,2.*F*dot(r,over),Z-.03,Z);
}
