// A split mark can ask about any cell, so leave the fade in every cell.
// Only the corner needs the colour, angle, weight and sign of the whole mark.
layout(location=0) out vec4 paint;
layout(location=1) out vec4 pen;
void main(){
  vec2 cell=markOrigin+floor(gl_FragCoord.xy);
  Mark m=markAt(cell);
  paint=vec4(0.,0.,0.,m.gone);
  pen=vec4(0.);
  if(m.gone>=1.||cell!=markKey(cell,m))return;
  vec2 mid=m.corner+m.span*.5;
  pen.xyz=markPen(m,mid);
  paint.rgb=toneOver(mid,m.span).rgb;
}
