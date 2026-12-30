// Sound and image, on the television. One long roll: a screen of picture, then what there
// is to say about it, coming up over the picture like the end of a film, then the next
// piece. The picture itself is behind the roll, on the glass.
import {VIEW} from '../things/television.js';
import {trembling} from '../draw/screen.js';
import {make,safe,source,copy,load,title} from './page.js';

const {min,max,abs,exp,sin}=Math,CHANGE=.7;

// ---- Films, and the stills that stand in for them
const films=new Set();
function film(src,video=document.createElement('video')){
  Object.assign(video,{muted:true,loop:true,playsInline:true,frames:0});
  source(src).then(from=>{video.preload='auto';video.src=from},()=>{video.missing=true});
  // It counts its frames, so that each is only drawn once.
  const count=()=>{video.frames++;video.requestVideoFrameCallback?.(count)};
  if(video.requestVideoFrameCallback)video.requestVideoFrameCallback(count);else video.addEventListener('timeupdate',count);
  films.add(video);
  return video;
}
function still(src){const image=new Image();source(src).then(from=>{image.src=from});return image}

export function Television(section,host,prints){
  const el=make('div','set'),roll=make('div','roll'),shows=[];
  roll.tabIndex=0;el.append(roll);
  for(const article of section.querySelectorAll('article')){
    const pieces=[...article.querySelectorAll('.piece')],facts=article.querySelector('header p');
    pieces.forEach((piece,i)=>{
      const [photo,film,sound,draw]=['img','video','audio','script'].map(t=>piece.querySelector('figure>'+t)),size=photo||film,said=piece.querySelector('figcaption'),notes=piece.querySelector('.notes');
      const screen=make('section'),words=make('div','caption',`<b>${safe(title(article))}${pieces.length>1?' '+(i+1):''}</b>`+[facts,said].filter(Boolean).map(n=>` <span>${n.innerHTML}</span>`).join(''));
      screen.append(make('div','screen'));screen.firstChild.append(words);
      if(notes){const n=copy(notes);n.className='notes '+(article.dataset.density||'');for(const img of n.querySelectorAll('img'))load(img);screen.append(n)}
      roll.append(screen);
      const show={name:article.id+(i?'/'+(i+1):''),title:title(article),screen,photo:photo?.getAttribute('src'),film,sound,
        draw:draw?.textContent||(sound&&!size?trembling:undefined),loudness:sound&&Uint8Array.from(atob(sound.dataset.loudness),c=>c.charCodeAt(0))};
      // Nothing is heard until someone asks. A silent film needs asking only where nothing
      // moves unasked.
      const silent=!sound&&film&&'silent' in film.dataset;
      if(sound||film&&(!silent||host.calm())){
        show.ask=silent?'Play':'Listen';
        show.button=Object.assign(make('button','listen'),{type:'button',textContent:show.ask});
        show.button.addEventListener('click',()=>listen(show));
        words.append(' ',show.button);
        sound?.addEventListener('ended',hush);
      }
      shows.push(show);
    });
  }
  // Which piece the roll has come to, and how far its notes have come up over it.
  function now(){
    const y=roll.scrollTop,h=roll.clientHeight||1,n=max(0,shows.findLastIndex(s=>s.screen.offsetTop<=y+h*.5));
    return [n,min(1,max(0,(y-shows[n].screen.offsetTop)/(h*.6)))];
  }
  const go=(n,smooth)=>roll.scrollTo({top:shows[n].screen.offsetTop,behavior:smooth?'smooth':'instant'});

  // ---- What is on. Between two pieces it goes dark.
  let from=0,to=0,turn=1,heard=null,loud=0;
  const on=()=>shows[turn<.5?from:to];
  function hush(){
    if(!heard)return;
    if(heard.sound)heard.sound.pause();else heard.film.muted=true;
    heard.button.textContent=heard.ask;heard=null;
  }
  function listen(show=on()){
    if(!show?.button)return;
    const was=heard;
    hush();
    if(was===show)return;
    heard=show;show.button.textContent='Stop';
    if(!show.sound)show.whole??=film(show.film.getAttribute('src'),show.film);
    const player=show.sound||show.film;
    player.currentTime=0;player.muted=false;
    player.play().catch(()=>{if(heard===show&&player.paused)hush()});
  }
  // What there is to show of a piece. The whole of a film may be large, so until someone
  // comes close there is only a glimpse of it, a few seconds over and over.
  function feed(show,close){
    if(show.photo)return show.still??=still(show.photo);
    if(!show.film)return;
    show.glimpse??=film(show.film.dataset.glimpse);show.still??=still(show.film.getAttribute('poster'));
    if(close)show.whole??=film(show.film.getAttribute('src'),show.film);
    const best=close&&!show.whole.missing?show.whole:show.glimpse;
    return best.frames>1?best:show.still;
  }
  // Only what is on it moves, and only while there is someone to see it.
  function run(seen){
    for(const video of films){
      if(!seen.includes(video)||document.hidden||host.calm()&&heard?.film!==video)video.pause();
      else if(video.paused&&!video.refused)video.play().catch(error=>{video.refused=error.name==='NotAllowedError'});
    }
  }
  return {
    el,shows,scroller:roll,hush,listen,
    rest(){run([])},
    get now(){return now()},get heard(){return heard},
    get name(){return shows[now()[0]]?.name},
    find(name){const n=shows.findIndex(s=>s.name===name);return n<0?null:n},
    go(n){go(n,host.facing()&&!host.calm())},
    // The next one, and after the last the first again.
    channel(by){const n=now()[0]+by;if(shows[n]||by>0)go(shows[n]?n:0,!host.calm())},
    size(w,h){el.style.setProperty('--tall',h+'px')},
    tick(dt,still,time){
      const n=host.here()?now()[0]:to;
      if(turn>=1&&n!==to){from=to;to=n;turn=0;hush();if(host.here())host.moved()}
      turn=min(1,turn+dt/(still?.01:CHANGE));
      if(turn>=1)from=to;
      // The picture breathes a little on its own, and follows the recording when it plays.
      const {sound,loudness}=heard||{},goal=sound?(loudness[min(loudness.length-1,sound.currentTime*30|0)]||0)/255:.20+.08*sin(time*.7)*sin(time*.23);
      loud+=(goal-loud)*(1-exp(-dt*(sound?16:2)));
    },
    // Puts it on the glass, and says how bright that is: dimmer under its notes. `close` is
    // whether the whole of it is wanted, `near` how much of the view it fills, and
    // `reading` how far someone is settled in front of it.
    look({close,near,reading,time}){
      const show=on();
      if(!show)return 0;
      const seen=feed(show,close);
      // What comes next has a still ready, so that changing channel does not wait for it.
      if(host.facing())for(const by of [-1,1])if(shows[to+by])feed(shows[to+by],false);
      run([seen,close?show.whole:show.glimpse]);
      prints.show({name:show.title,draw:show.draw,feed:seen},{shape:VIEW[0]/VIEW[1],near,time,loud});
      return (from===to?1:abs(1-2*turn))*(1-.74*(host.here()?now()[1]:0)*reading);
    }
  };
}
