// First, once for every patch of water: its light, and how a mark on it should lie.
layout(location=0) out vec4 color;
layout(location=1) out vec4 pen;
uniform vec4 sheet;               // the corner of this sheet in the chart, and the size of one patch
void main(){
  vec2 g=sheet.xy+gl_FragCoord.xy*sheet.zw;
  float q=sheet.z<1.||sheet.w<1.?hash(g*8.,31):fract(course(floor(g)).w);
  Sea o=sea(g,q);
  color=vec4(o.rgb,o.contrast);pen=vec4(o.angle,o.weight,o.glint,1.);
}
