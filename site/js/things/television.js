// The television: whatever moves or makes a sound.
import {TAU,smooth} from '../math.js';
import {Shape,HOOP,block,rod} from './mesh.js';

const {sin,cos,min,PI}=Math;
export const PANE=[-.072,.205,-.180],VIEW=[.196,.150];       // the middle of the glass, and half its size
export const KNOBS=[[.224,.318],[.224,.236]];                // the next piece, and sound
const MID=.185;                                              // how high the middle of the cabinet is
// The cabinet narrows toward the back: how far it has done so.
const back=z=>smooth(-.04,.18,z);
const EARS=[[-.235,.560,.05],[.205,.575,.04]];

function shape(){
  const s=new Shape(),z=PANE[2],rim=.018,taper=([x,y,z])=>{const k=back(z);return [x*(1-.17*k),MID+(y-MID)*(1-.19*k)-.02*k,z]};
  s.box('CABINET',[0,MID,0],[.312,.225,.180],.016,{open:'z-',bend:taper});
  // Its front, piece by piece, as a joiner would.
  const [x0,x1]=[PANE[0]-VIEW[0]-rim,PANE[0]+VIEW[0]+rim],[y0,y1]=[PANE[1]-VIEW[1]-rim,PANE[1]+VIEW[1]+rim],[l,r,b,t]=[-.296,.296,MID-.209,MID+.209];
  s.front('CABINET',[l,y1],[r,t],z);s.front('CABINET',[l,b],[r,y0],z);
  s.front('CABINET',[l,y0],[x0,y1],z);s.front('CABINET',[x1,y0],[x1+.016,y1],z);
  s.front('PANEL',[x1+.016,.180],[r,y1],z);
  s.plate('SLATS',[x1+.016,y0,z],[r-x1-.016,0,0],[0,.180-y0,0],[0,0,-1]);
  s.front('CABINET',[x0-.012,y0-.012],[x1+.012,y1+.012],z+.003);
  // The glass, and the trim round it.
  s.front('GLASS',[PANE[0]-VIEW[0],PANE[1]-VIEW[1]],[PANE[0]+VIEW[0],PANE[1]+VIEW[1]],z-.0005);
  s.frame('TRIM',PANE,VIEW,.034,z-.001,rim,280);
  for(const [x,y] of KNOBS){
    s.turned('DIAL',[x,y,z],[x,y,z-.024],()=>.027,1,24);
    s.disc('DIAL',[x,y,z-.024],.027);
  }
  s.sheet(['DIAL',HOOP],14,6,TAU*.042,.056,(u,v)=>{const w=TAU*u,a=v*PI/2,m=[cos(w)*cos(a),sin(a),sin(w)*cos(a)];return {l:[m[0]*.042,.404+m[1]*.032,.02+m[2]*.042],m,T:[-sin(w),0,cos(w)],B:[-cos(w)*sin(a),cos(a),-sin(w)*sin(a)]}});
  for(const p of EARS)s.rod('ANTENNA',[0,.425,.02],p,.0046);
  return s;
}

const lean=.03;
export default {
  shape,section:2,
  at:[[.300,.448,.160],[.27,.372,.32]],wide:.64,tall:.60,
  turn:[0,lean,-.05],ride:-.035,under:.80,rises:[.04,.52],hull:[-.32,.32,-.05,.58,-.21,.19],
  float:{r:.24,top:.41,spring:2.7,drag:3.0,slabs:[[0,0,.312,.180,-.04,.41]]},
  fit({w,h,narrow}){
    const [a,b]=VIEW,scale=min(h*(narrow?.42:.60)/(2*b),w*(narrow?.90:.50)/(2*a));
    return {face:{down:lean,mark:[PANE[0],PANE[1],PANE[2]-.001],size:[2*a,2*b],scale,middle:[w*(narrow?.5:.455),h*.50]}};
  },
  solids:()=>[...[[-.110,.070],[.015,.055],[.125,.055]].map(([z,deep])=>{const k=back(z);return block([0,MID-.02*k,z],[.312*(1-.17*k),.225*(1-.19*k),deep])}),...EARS.map(p=>rod([0,.425,.02],p,.016))],
  lamp:{at:[PANE[0],PANE[1],PANE[2]-.01],facing:[0,0,-1],power:.16}
};
