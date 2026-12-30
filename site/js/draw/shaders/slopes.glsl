// Only the picture needs the slopes. Take the central differences here, next to the
// texture the water and the things sample. Its one-cell border stays flat.
uniform sampler2D waves;  // heights above, stillness below
uniform float slope;
out vec4 surface;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy),size=textureSize(waves,0)/ivec2(1,2);
  if(any(equal(p,ivec2(0)))||any(equal(p,size-1))){surface=vec4(0.);return;}
  float dx=texelFetchOffset(waves,p,0,ivec2(1,0)).r-texelFetchOffset(waves,p,0,ivec2(-1,0)).r;
  float dz=texelFetchOffset(waves,p,0,ivec2(0,1)).r-texelFetchOffset(waves,p,0,ivec2(0,-1)).r;
  vec4 fields=vec4(texelFetch(waves,p,0).r,dx*slope,dz*slope,texelFetch(waves,p+ivec2(0,size.y),0).r);
  // Round to half precision before storing. Some drivers truncate framebuffer writes.
  surface=vec4(unpackHalf2x16(packHalf2x16(fields.xy)),unpackHalf2x16(packHalf2x16(fields.zw)));
}
