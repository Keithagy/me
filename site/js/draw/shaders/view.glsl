// Where we stand, what we see, and the hour.
uniform vec3 eye,ahead,over,side; // the eye, the way it looks, and up and to the right from there
uniform float mirror;             // -1 when drawing what the water sees
uniform vec4 grid;                // columns, rows, pixels to a cell, and width over height
uniform float clock,tide;         // seconds, and the tide as an angle
uniform vec3 sky;                 // how much of it is day, night, and afterglow
uniform vec4 sun;                 // where the sun or the moon is on the landing page, how strong, and how large
uniform float fire,sundown;       // how strongly the water gives it back, and where along the bank the sun went down
uniform vec3 lamp;                // the way to it
uniform sampler2D env,pond;
uniform vec4 bay;                 // the corner of the moving water, and one over its size

// The way a point on the page looks out, from the top left.
vec3 look(vec2 at){return normalize(ahead*F+over*(.5-at.y)+side*(at.x-.5)*grid.w);}
vec2 onPage(vec3 P){vec3 r=P-eye;float Z=dot(r,ahead);return vec2(.5+F*dot(r,side)/(Z*grid.w),.5-F*dot(r,over)/Z);}
// Cells of the page crossed for a small step along a surface.
vec2 shift(vec3 P,vec3 along){
  vec3 r=P-eye;float Z=dot(r,ahead);
  return F*grid.y/Z*(vec2(dot(along,side),-dot(along,over))-vec2(dot(r,side),-dot(r,over))/Z*dot(along,ahead));
}
// A direction, as a place on the landing page. Below its frame the page unrolls by angle.
// This is for how things look. Where things are is the chart's business.
vec2 unroll(vec3 dir){
  float a=atan(-dir.y,dir.z)+REST,y=a<FOOT?tan(a):.416667+(a-FOOT)*1.173611;
  return vec2(.5+F*dir.x/(length(dir.yz)*cos(clamp(a,-1.2,FOOT))*grid.w),.5+F*y);
}
// The height of the water at a place, its slope each way, and how glassy it is.
vec4 swell(vec2 xz){return texture(pond,(xz-bay.xy)*bay.zw);}
// The sky as it is over the estuary now, in some direction.
vec3 heaven(vec3 d){float z=max(d.z,.30);return texture(env,vec2(.5+F*d.x/(z*grid.w),(H-.035-F*max(d.y,0.)/z)/H)).rgb;}
// How much of what stands over it still water gives back: nearly all along the surface,
// next to nothing where you look down into it.
float bounce(float down){down=1.-sat(down);return min(.05+1.5*down*down*down,.92);}
// The colours for this hour, out of one for dusk, one for noon and one for night.
vec3 hours(vec3 dusk,vec3 noon,vec3 moon){return mix(mix(dusk,noon,sky.x),moon,sky.y);}
