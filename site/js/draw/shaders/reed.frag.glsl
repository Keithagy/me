flat in vec3 vBody,vEdge;
flat in float vSide,vReach,vHead;
in vec4 vOn;
in float vHeight,vDash;
out vec4 color;
uniform sampler2D seeds;
void main(){
  if(vHead>.5){
    vec2 seed=texture(seeds,vOn.xy,-.8).rg;
    float edge=min(1.,seed.g*vReach*1.9),there=max(seed.r,edge);
    color=vec4(mix(vBody,vEdge,edge/max(there,.004)),1.)*there;
    return;
  }
  // A blade goes down into its own shade at the water.
  float per=max(fwidth(vDash),1e-4);
  if(vHeight<0.)discard;
  float down=vOn.w,x=vOn.x,w=vOn.y;
  vec3 body=vBody*(down<.4?mix(1.,.80,sat(down/.4)):mix(.80,.36,sat((down-.4)/.6)));
  float there=sat(x+.5)-sat(x-w+.5);
  // Its bright edge is set in marks like everything else, end to end along it.
  float off=vSide>0.?x:w-x,dash=sat((.617-abs(fract(vDash)-.5)*2.)*.5/per+.5);
  float line=sat(vOn.z*.5-abs(off)+.5)*min(1.,vOn.z)*dash*sat(vReach*(down<.45?mix(.95,.62,sat(down/.45)):mix(.62,.05,sat((down-.45)/.55))));
  color=vec4(body,1.)*there*(1.-line)+vec4(vEdge,1.)*line;
}
