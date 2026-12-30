// Programs, on the laptop: a list of them and of the files of the one that is open, and
// beside it what there is to say about it, or one of its files.
import {Live} from '../draw/screen.js';
import {make,safe,source,copy,load,title} from './page.js';
import {listing} from './listing.js';
import {proofOf} from './proof.js';

const files=n=>`<button class="tofiles">${n}</button>`;
async function words(src){
  if(location.protocol==='file:')return source(src);
  const r=await fetch(src);
  if(!r.ok)throw Error(src+' '+r.status);
  return (await r.text()).replace(/\n$/,'');
}

export function Desk(section,host,prints){
  const works=[...section.querySelectorAll('article')].map(a=>({name:a.id,title:title(a),article:a,density:a.dataset.density||'',
    files:[...a.querySelectorAll('nav.files a')].map(f=>({name:f.textContent,src:decodeURI(f.getAttribute('href')),lines:+f.dataset.lines}))}));
  const el=make('div','desk'),rail=make('nav','rail'),doc=make('div','doc'),were=new Map();
  rail.setAttribute('aria-label','Programs and their files');
  doc.tabIndex=el.tabIndex=-1;el.append(rail,doc);
  // On a narrow window, or beside airy writing, the files come after it and all of it scrolls as one.
  const box=()=>getComputedStyle(doc).overflowY==='visible'?el:doc;
  let work=works[0],file='',lives=[],asked=0;
  const key=()=>work.name+(file&&'/'+file),here=on=>on?' aria-current="page"':'';

  function shelf(){
    // Folders are named once, above the first file in them.
    const list=w=>'<ul>'+w.files.map((f,i)=>{
      const parts=f.name.split('/'),leaf=parts.pop(),above=(w.files[i-1]?.name||'').split('/').slice(0,-1),fresh=parts.findIndex((p,k)=>p!==above[k]);
      return (fresh<0?[]:parts.slice(fresh)).map((p,k)=>`<li class="folder" style="--deep:${fresh+k}">${safe(p)}/</li>`).join('')
        +`<li style="--deep:${parts.length}"><a href="#${encodeURI(w.name+'/'+f.name)}"${here(f.name===file)}>${safe(leaf)}</a><small>${f.lines}</small></li>`;
    }).join('')+'</ul>';
    rail.innerHTML='<ul>'+works.map(w=>`<li><a href="#${w.name}"${here(w===work&&!file)}>${safe(w.title)}</a>${w===work&&w.files.length?list(w):''}</li>`).join('')+'</ul>';
    const now=rail.querySelector('[aria-current]'),y=now?.offsetTop;
    if(y<rail.scrollTop||y>rail.scrollTop+rail.clientHeight-40)rail.scrollTop=y-rail.clientHeight*.4;
  }
  function about(){
    const page=copy(work.article);
    page.className='writing '+work.density;
    page.querySelector('nav.files')?.remove();
    for(const f of page.querySelectorAll('figure.excerpt')){
      const pre=f.querySelector('pre'),label=f.querySelector('figcaption'),name=label?.textContent||'x.js',from=+pre.dataset.line||0;
      label?.querySelector('a')?.setAttribute('href','#'+encodeURI(work.name+'/'+name)+':'+from);
      pre.replaceWith(listing(pre.textContent,name,from));
    }
    if(work.density==='dense')page.replaceChildren(...pairs([...page.children]));
    if(work.files.length)page.querySelector('header').insertAdjacentHTML('beforeend',files(work.files.length+' files'));
    const next=works[works.indexOf(work)+1];
    if(next)page.append(make('p','next',`<a href="#${next.name}">${safe(next.title)}</a>`));
    return page;
  }
  // Side by side: what is said, and the code or the picture it is about.
  function pairs(blocks){
    const out=[];
    let pair=null;
    for(const n of blocks){
      if(/^(header|h[1-6]|hr)$/.test(n.localName)){out.push(n);pair=null;continue}
      const shown=n.localName==='figure';
      if(!pair||!shown&&pair.lastChild.firstChild&&pair.firstChild.firstChild)out.push(pair=make('div','pair','<div></div><div></div>'));
      pair.children[+shown].append(n);
    }
    for(const p of out)if(p.className==='pair'&&!p.lastChild.firstChild)p.classList.add('alone');
    return out;
  }
  function open(line){
    for(const l of lives)l.stop();
    lives=[];
    const turn=++asked,back=were.get(key())||0;
    shelf();
    el.classList.toggle('alone',!file&&work.density==='airy');
    if(!file){
      doc.replaceChildren(about());
      for(const img of doc.querySelectorAll('img'))load(img).then(host.changed);
      for(const f of doc.querySelectorAll('figure.live')){const live=Live(f.querySelector('script').textContent,work.title,host.changed);f.replaceChildren(live.el);lives.push(live)}
      box().scrollTop=back;host.changed();
      return;
    }
    doc.replaceChildren(make('div','file',`<p class="path"><a href="#${work.name}">${safe(work.title)}</a> / ${safe(file)} ${files('Files')}</p>`));
    box().scrollTop=0;
    const page=doc.firstChild;
    words(work.files.find(f=>f.name===file).src).then(text=>{
      if(turn!==asked)return;
      const list=listing(text,file);
      page.append(list);
      const at=line&&list.line(line);
      if(at){at.classList.add('here');at.scrollIntoView({block:'center'})}else box().scrollTop=back;
      host.changed();
    },()=>{if(turn===asked)page.append(make('p','','This file did not arrive.'))});
  }
  el.addEventListener('click',e=>{if(e.target.matches('.tofiles'))rail.scrollIntoView({behavior:host.calm()?'instant':'smooth'})});
  let still;
  for(const n of [doc,rail,el])n.addEventListener('scroll',()=>{if(n===box())were.set(key(),n.scrollTop);clearTimeout(still);still=setTimeout(host.changed,160)},{passive:true});
  return {
    el,get scroller(){return box()},get name(){return key()},
    size(w,h,narrow){el.classList.toggle('narrow',narrow);if(!doc.firstChild)open()},
    // A program, or one of its files, or a line of one: name/file:line.
    find(name){
      const [,path,line]=name.match(/^(.*?)(?::(\d+))?$/),w=works.find(w=>path===w.name||path.startsWith(w.name+'/'));
      if(!w)return null;
      const f=path.slice(w.name.length+1);
      return f&&w.files.some(q=>q.name===f)?{work:w,file:f,line:+line||0}:{work:w,file:'',line:0};
    },
    go(to){if(to.work!==work||to.file!==file||to.line){({work,file}=to);open(to.line)}},
    live(on){for(const l of lives)l.run(on)},
    print(){const sheet=proofOf(el);if(sheet)prints.sheet('screenPrint',sheet)}
  };
}
