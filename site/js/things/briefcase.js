// The briefcase: a letter about whoever made all this. It lies on its back with the handle
// toward us, and opens away from us. Inside is what one carries: paper, and something to
// write with.
import {Shape,block} from './mesh.js';

const {sin,cos,min,max,abs,PI}=Math;
export const CASE=[.365,.240,.092],SEAM=.016;   // half its width, half its depth, the top of its lid, and where it opens
const FOOT=-.085,TRAY=-.034,PAPER=-.012;        // its underside, its floor, and the height of the letter

function shape(){
  const s=new Shape(),[W,D,top]=CASE,r=.016,a=W-r,b=D-r;
  // Half of the case: a shell, and the lining inside it.
  const half=(leather,lining,y0,y1,floor,open)=>{
    const upward=open==='y+',lip=upward?y1:y0,lo=min(lip,floor),hi=max(lip,floor);
    s.box(leather,[0,(y0+y1)/2,0],[W,(y1-y0)/2,D],r,{open});
    s.plate(lining,[-a,floor,-b],[2*a,0,0],[0,0,2*b],[0,upward?1:-1,0]);
    for(const e of [-1,1]){
      s.plate(lining,[-a,lo,e*b],[2*a,0,0],[0,hi-lo,0],[0,0,-e]);
      s.plate(lining,[e*a,lo,-b],[0,0,2*b],[0,hi-lo,0],[-e,0,0]);
    }
  };
  half('LEATHER','LINING',FOOT,SEAM-.0003,TRAY,'y+');half('LID','LIDLINING',SEAM+.0003,top,top-.014,'y-');
  s.plate('LIDLINING',[-a+.03,top-.019,.012],[2*a-.06,0,0],[0,0,b-.030],[0,-1,0]);   // a pocket in the lid
  for(const e of [-1,1]){
    // The latches are half on the lid. The hinges are at the back.
    s.box('BRASS',[e*.205,SEAM-.020,-D-.005],[.030,.014,.006],.002);
    s.box('LATCH',[e*.205,SEAM+.008,-D-.007],[.018,.020,.006],.002);
    s.turned('BRASS',[e*.21-.035,SEAM,D-.003],[e*.21+.035,SEAM,D-.003],()=>.0185,1,12);
    s.box('BRASS',[e*.094,SEAM-.020,-D-.006],[.015,.013,.008],.002);
  }
  s.turned('LEATHER',[.012-W,SEAM,D-.003],[W-.012,SEAM,D-.003],()=>.0165,1,12);
  const handle=u=>{const w=PI*u,k=sin(w)**.6;return [-.094*cos(w),SEAM-.020-.004*k,-D-.010-.070*k]};
  for(let i=0;i<14;i++)s.turned('DARK',handle(i/14),handle((i+1)/14),()=>.0135,1,10);
  // Loose paper under the letter, a few envelopes, and a pen.
  const loose=(x,z,w,d,y,t)=>{const c=cos(t),n=sin(t),U=[w*c,0,w*n],V=[-d*n,0,d*c];s.plate('PAPER',[x-(U[0]+V[0])/2,PAPER+y,z-(U[2]+V[2])/2],U,V,[0,1,0])};
  loose(-.020,.006,.300,.395,-.0060,.035);loose(.016,-.004,.300,.395,-.0045,-.028);
  loose(.262,.040,.235,.118,-.012,1.50);loose(.258,.028,.235,.118,-.008,1.63);loose(.264,.034,.235,.118,-.004,1.555);
  s.turned('DARK',[-.262,-.012,-.130],[-.236,-.012,.075],u=>.0072-.0012*abs(u-.5),1,10);
  s.turned('BRASS',[-.2625,-.012,-.134],[-.2655,-.012,-.158],u=>.0058*(1-u*.82),1,10);
  s.turned('BRASS',[-.2445,-.0045,.010],[-.2370,-.0045,.070],()=>.0018,1,6);
  // Two sheets of the letter, as squares, to be stretched. The one on top goes to the back.
  for(const part of ['NEXT','LETTER'])s.sheet([part],24,1,1,1,(u,v)=>({l:[u-.5,PAPER-(part==='NEXT'?.0012:0),v-.5],m:[0,1,0],T:[1,0,0],B:[0,0,1]}));
  return s;
}
const lidAt=t=>{const h=(CASE[2]-SEAM)/2,c=cos(t),n=sin(t);return block([0,SEAM+h*c+CASE[1]*n,CASE[1]+h*n-CASE[1]*c],[CASE[0],h,CASE[1]],t)};

const lean=-.10;
export default {
  shape,section:3,cased:true,
  at:[[.835,.660,.205],[.72,.845,.44]],wide:.73,tall:.20,
  turn:[0,lean,-.030],ride:.050,under:.42,rises:[.12,.64],hull:[-.365,.365,-.085,.10,-.33,.24],
  float:{r:.24,top:.10,spring:3.3,drag:3.5,slabs:[[0,0,.365,.240,-.085,.092]]},
  fit({w,h,narrow}){
    // An ordinary upright sheet.
    const H=h*(narrow?.74:.76),W=min(w*(narrow?.88:.60),H/1.28),k=H/W,across=min(.315,.405/k),letter=[across,across*k];
    return {letter,face:{down:PI/2+lean,mark:[0,PAPER,0],size:letter,scale:W/across,middle:[w/2,h*(narrow?.55:.565)]}};
  },
  solids:(_,near,ajar)=>[block([0,(SEAM+FOOT)/2,0],[CASE[0],(SEAM-FOOT)/2,CASE[1]]),block([0,-.006,-CASE[1]-.04],[.11,.018,.045]),lidAt(ajar)]
};
