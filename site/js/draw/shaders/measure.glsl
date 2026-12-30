// The eye can tip down but never turns left or right. The size and splitting
// threshold of every mark therefore depend only on the row of its centre.
// Rows can be one or two cells deep, so take a reading at each half cell.
uniform vec3 stood,stoodAhead;
layout(location=0) out vec4 scale;
layout(location=1) out vec4 split;
float measureRow(float row,out vec4 size,out vec2 level){
  float Zh;
  vec3 M=spot(vec2(0.,row),Zh);
  float Z=max(dot(M-eye,ahead),.03),m=max(Zh/Z,.05);
  vec2 cell=vec2(m,eye.y*m*m);
  // The size of a mark is settled mostly from where you stand on the water, not from
  // wherever a passage has taken you. So on the way to a thing the marks round it grow as it
  // does, and the two are never sheets that slide over each other. A little does depend on
  // how near you are, or up close a mark would be as large as a plate.
  float Zs=max(dot(M-stood,stoodAhead),.85);m=max(Zh/Zs,.05);
  vec2 own=pow(vec2(m,stood.y*m*m),vec2(.62))*pow(cell,vec2(.38));
  float far=pow(Zs,.62)*pow(Z,.38);
  vec2 more=log2(own/(W(far)/W(Zh)));
  vec2 want=vec2(W(far),max(1.,W(far)/2.1));
  size=vec4(cell,want*cell/own);level=log2(want/own);
  return max(max(more.x,more.y),-more.y-.35)-.62;
}
void main(){
  float row=floor(gl_FragCoord.x)*.5;
  vec2 level;
  float edge=measureRow(row,scale,level);
  // If all marks that could meet this row agree about splitting, there is no
  // need to search for them again at every pixel. Hash varies by at most .25
  // either way and the soft part is .09 wide. Check every possible centre
  // within one original half span, half a new mark and one more half span.
  // For larger regions just use the per-mark test in print.glsl.
  float reach=4.+exp2(ceil(level.y));
  float state=reach<=12.&&abs(edge)>.34?sign(edge):0.;
  vec4 unused;vec2 ignore;
  for(float d=1.;d<=12.;d++){
    if(state==0.||d>ceil(reach))break;
    if(measureRow(row-d*.5,unused,ignore)*state<=.34||measureRow(row+d*.5,unused,ignore)*state<=.34)state=0.;
  }
  split=vec4(level,edge,state);
}
