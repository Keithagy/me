// The sky's colours, gathered into something small enough to look up freely.
out vec4 color;
uniform sampler2D dome;
uniform vec4 grid;
void main(){
  vec2 at=gl_FragCoord.xy/vec2(24.,14.);
  vec3 sum=vec3(0.);float n=.0001;
  for(int j=0;j<5;j++)for(int i=0;i<5;i++){
    vec2 p=(at+(vec2(i,j)-2.)*vec2(.2/24.,.2/14.))*vec2(1.,.68);
    vec4 a=texelFetch(dome,ivec2(clamp(p,vec2(.004),vec2(.996,.645))*grid.xy),0);
    float w=a.w<0.?.05:1.;       // birds are not sky
    sum+=min(a.rgb,vec3(255.))*w;n+=w;
  }
  color=vec4(sum/n,1.);
}
