// Photo essays, in the album. It holds one book after another, two pages at a time, or one
// where the window is narrow. A page being turned is part of the picture, so what is on it
// has to be printed first: see `look`. Only the newest essay comes with the landing page.
// The others are sent for as you come near them, and no page is turned to one before it is
// here.
import {TAU,clamp} from '../math.js';
import {LEAF,GAP} from '../things/album.js';
import {make,px,copy,load,distant,title,safe,Arrivals} from './page.js';
import {Book} from './book.js';
import {proof} from './proof.js';

const {min,max,sign,round,ceil,floor,sqrt}=Math;
const PAPER='#e2d3b4',TURN=1.05,HURRY=.40;
const glide=x=>x*x*x*(x*(6*x-15)+10),same=(a,b)=>a[0]===b[0]&&a[1]===b[1],before=(a,b)=>a[0]===b[0]?a[1]<=b[1]:a[0]<b[0];

export function Album(section,host,prints){
  const el=make('div','album'),books=[],articles=[...section.querySelectorAll('article')],heading=section.querySelector('h2').textContent;
  el.tabIndex=-1;
  // On either side of the album lie the last and first photographs of the newest essay.
  const shots=articles[0].querySelectorAll('figure img');
  const loose=[shots.length>1&&shots[shots.length-1],shots[0]].map(img=>{
    if(!img)return;
    const photo=new Image();
    photo.dataset.src=img.getAttribute('src');
    if(img.dataset.print)photo.dataset.print=img.dataset.print;
    return photo;
  });
  if(articles.length>1){
    const contents=make('div','book contents'+(articles.length<5?' few':''),`<header><h3>${heading}</h3></header>`+articles.map(a=>{
      const {cover,shape,pictures:n}=a.dataset,facts=a.querySelector('header p')?.innerHTML||'';
      return `<a href="#${a.id}">${cover?`<img data-src="${cover}" style="--shape:${shape}" alt="">`:''}<b>${safe(title(a))}</b><span>${facts}${n>1?(facts&&', ')+n+' photographs':''}</span></a>`;
    }).join(''));
    const b=new Book({name:heading.toLowerCase().replace(/\W+/g,'-')});
    b.bind(contents);el.append(contents);books.push(b);
  }
  function bind(b){
    const flow=copy(b.article);
    flow.className='book away';
    // So that a place in it can be found again however it is laid out.
    [...flow.children].forEach((n,i)=>{n.dataset.i=i});
    b.bind(flow);el.append(flow);
  }
  for(const article of articles)books.push(new Book({name:article.id,title:title(article),article}));
  const arrivals=Arrivals(el,books,host,bind),{send}=arrivals;

  // Where it is open: [book, opening]. `mark` is the place that was asked for, which stays
  // what it was until a page is turned, however often the window changes.
  let at=[articles.length>1?1:0,0],mark=null,m=null,W=0,H=0;
  const each=()=>m.wide?2:1,composed=k=>books[k].compose(m),openings=k=>ceil(composed(k).pages/each());
  const pagesAt=([k,s])=>m.wide?[[k,2*s],[k,2*s+1]]:[[k,s+1],[k,s]];      // on the left, and on the right
  function beside([k,s],by){
    s+=by;
    if(s<0){if(!books[--k])return null;s=books[k].flow?openings(k)-1:0}
    else if(s>=openings(k)){if(!books[++k])return null;s=0}
    return [k,s];
  }
  function openAt([k,s]){
    mark=null;at=[k,min(s,openings(k)-1)];
    arrange();
  }
  function arrange(){
    const [k,s]=at,b=books[k],n=s*each();
    el.setAttribute('aria-label',(b.title||b.name)+', page '+(n+1)+(b.pages?' of '+b.pages:''));
    // Only what can be seen can be come to by keyboard.
    const open=node=>{const c=b.column(node);return c>=n&&c<n+each()?0:-1};
    for(const i of b.flow.querySelectorAll('.hung img')){i.tabIndex=open(i);i.setAttribute('role','button')}
    for(const a of b.flow.querySelectorAll('a'))a.tabIndex=open(a);
    books.forEach((b,i)=>{if(!b.flow)return;b.flow.classList.toggle('away',i!==k);b.flow.style.transform=i===k&&s?`translateX(${px(-n*m.stride)})`:''});
  }
  const place=()=>mark??books[at[0]].placeAt(at[1]*each());
  const seek=(k,place)=>[k,floor(composed(k).seek(place)/each())];

  // ---- Prints of the pages
  // Those that lie open are printed at once, with whatever pictures there are, and again
  // when the rest have come. Those on either side wait for a free moment.
  const due=new Map(),key=p=>p.join();
  const there=p=>p&&p[1]<composed(p[0]).pages?p:null;
  function spot([k,n]){
    const f=books[k].box,zoom=el.getBoundingClientRect().width/W||1,left=f.left+(n*m.stride-m.margin)*zoom,top=f.top-m.top*zoom;
    return {left,top,right:left+m.pw*zoom,bottom:top+H*zoom};
  }
  const pictures=p=>{const r=spot(p);return [...books[p[0]].flow.querySelectorAll('img')].filter(i=>{const q=i.getBoundingClientRect();return q.right>r.left&&q.left<r.right})};
  let approaching=false;
  // Whoever asks last is first in line, so the picture at the top is asked for last.
  const whole=(p,now=true)=>Promise.all(pictures(p).reverse().map(i=>(approaching?load:distant)(i,now)));
  async function photo(img,i){
    if(!img)return;
    await (approaching?load:distant)(img,true);
    if(img.naturalWidth)prints.photo(i,img);
  }
  function print(p){
    due.delete(key(p));
    prints.lay(key(p),max(0,...pictures(p).map(i=>+i.dataset.lift||0)),(w,h)=>proof(books[p[0]].flow,spot(p),w,h,PAPER));
  }
  function leaf(p,now){
    if(!there(p))return null;
    const k=key(p);
    if(!prints.leaf(k)&&(now||!due.has(k))){
      if(now)print(p);else due.set(k,p);
      const layout=m;
      if(!pictures(p).every(i=>i.complete&&i.naturalWidth))whole(p,!!now).then(()=>{if(m===layout)due.set(k,p)});
    }
    return prints.leaf(k);
  }
  // Fetch originals on the first real step. A direct link may also change books
  // before that step, so refresh the opening spread before leaving it behind.
  function approach(){
    if(approaching)return;
    approaching=true;
    loose.forEach((img,i)=>{if(img?.printed)photo(img,i)});
    const layout=m;
    for(const p of pagesAt(at).filter(there))if(pictures(p).some(i=>i.printed)){
      whole(p).then(()=>{if(m===layout)print(p)});
    }
  }

  // ---- Turning a page
  // `turn` is how far it is from one opening to another, and a finger can hold it anywhere
  // between. Asked again while one is in the air, it hurries, and the next follows.
  let from=null,to=null,turn=1,finger=false,more=0,upright=false,towards=0;
  const rest=()=>{from=to=at;turn=1};
  function go(place){
    approach();
    if(same(place,at))return;
    if(!host.facing()||host.calm()){openAt(place);rest();host.moved();return}
    host.hide();
    from=at;turn=0;openAt(place);to=at;host.moved();
  }
  function landed(){
    const by=sign(more);
    rest();more-=by;
    if(by)step(by);
    if(turn>=1&&host.facing())host.show();
  }
  function step(by){
    if(turn<1&&!finger&&host.facing()){more=clamp(more+by,-3,3);return true}
    const next=beside(at,by);
    if(next)arrivals.reach(next[0],()=>go(beside(at,by)));
    return !!next;
  }

  return {
    el,paged:true,step,books,beside,seek,loose,send,stay:arrivals.stay,
    get at(){return at},set at(to){openAt(to);rest()},get turn(){return turn},get held(){return finger},
    get name(){return books[at[0]].name},
    get place(){return place()},
    // An address is the name of a book, and history adds the place in it.
    find(name,place){const k=books.findIndex(b=>b.name===name);return k<0?null:{k,place}},
    go({k,place}){arrivals.reach(k,()=>go(place&&m?seek(k,place):[k,0]))},
    size(w,h,narrow){
      const was=m&&place(),wide=!narrow,gap=wide?w*GAP/(2*LEAF+GAP):0,pw=wide?(w-gap)/2:w,margin=wide?max(20,pw*.075):20;
      W=w;H=h;
      m={wide,gap,pw,stride:pw+gap,margin,top:margin*.95,high:h-margin*(wide?1.95:2.25),size:max(15.5,min(23,wide?pw/33:17.5))};
      el.style.setProperty('--gap',px(gap));
      openAt(was===null?at:seek(at[0],was));mark=was;
      rest();more=0;finger=false;due.clear();
      const k=min(2,devicePixelRatio||1,sqrt(2.6e6/(pw*h)));
      prints.size(round(pw*k),round(h*k));
    },
    tick(dt,still){
      arrivals.tick(host.facing()&&turn>=1);
      if(finger||turn>=1)return;
      turn=min(1,turn+dt/(still?.01:more?HURRY:TURN));
      if(turn>=1)landed();
    },
    // What the picture needs to know: which leaf is on the left, on the right, and on the two
    // sides of the one being turned, how flat the photographs on each are, and how far round
    // that one is. When there is time, one more page is printed.
    look(idle,walking){
      if(walking||host.here())approach();
      const turning=turn<1&&!same(from,to),on=before(from,to),[a,b]=turning?on?[from,to]:[to,from]:[at,at],[left,under]=pagesAt(a),[over,right]=pagesAt(b);
      const leaves=[left,right,...(turning?[under,over]:[null,null])].map(p=>leaf(p,true));
      if(approaching)arrivals.near(at[0],[1,-1,2,-2]);
      if(!turning&&idle){
        if(approaching)for(const by of [1,-1]){const next=beside(at,by);if(next&&books[next[0]].flow)for(const p of pagesAt(next))leaf(p)}
        const [next]=due.values();
        if(next)print(next);
      }
      return {turning,open:leaves.map(l=>l?l.layer:-1),flat_:leaves.map(l=>l?.lift||0),bend:turning?TAU/2*(on?glide(turn):1-glide(turn)):0};
    },
    // Ready to be seen: the pages that lie open, with all their pictures.
    fetchPhotos(){for(const img of loose)if(img)distant(img)},
    prepare:()=>Promise.all([...loose.map(photo),...pagesAt(at).filter(there).map(p=>whole(p).then(()=>print(p)))]),
    // ---- Under a finger
    get still(){return turn>=1},
    take(by,up){
      if(!step(by))return false;
      finger=!host.calm()&&turn<1;towards=by;upright=up;
      return true;
    },
    drag(dx,dy,width){if(finger)turn=clamp(((upright?-dy:-dx)*towards-9)/(width*.86),0,.97)},
    // Let go of early, it falls back.
    drop(quick){
      if(!finger)return;
      finger=false;
      if(quick&&turn>.02||turn>=.22)return;
      [from,to]=[to,from];turn=1-turn;openAt(to);host.moved();
      if(turn>=1)landed();
    }
  };
}
