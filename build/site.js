// Puts the website together: what is in content/, written out as plain pages, and the scene
// in site/ that is laid over the first of them.
import {readFile,writeFile,readdir,stat,copyFile} from 'node:fs/promises';
import {readFileSync,lstatSync,constants} from 'node:fs';
import path from 'node:path';
import {isUtf8} from 'node:buffer';
import esbuild from 'esbuild';
import {read,render,pieces,escape,slugged,short} from './words.js';
import {filesOf,listed,rootOf} from './source.js';
import {recall,remember} from './kept.js';
import {last,asking,hash,filesIn,signAll} from './last.js';
import {sign,within} from './media.js';

export const ROOT=path.join(import.meta.dirname,'..'),CONTENT=path.join(ROOT,'content'),SITE=path.join(ROOT,'site'),DIST=path.join(ROOT,'dist');
// The four things in the water, and what each one holds.
const KINDS=[
  {dir:'photo-essays',name:'Photo essays',keys:['by']},
  {dir:'code',name:'Code',keys:['source','files']},
  {dir:'audiovisual',name:'Audiovisual art',keys:['by']},
  {dir:'about',name:'About me',keys:[]}
];
// How it is all made. If that is something else now, everything is made again.
const HOW=hash(...filesIn(import.meta.dirname).map(f=>readFileSync(path.join(import.meta.dirname,f))),(()=>{try{return readFileSync(path.join(ROOT,'node_modules/.package-lock.json'))}catch{return ''}})());
const MD=/\.md$/i,TYPES={'.jpg':'image/jpeg','.webp':'image/webp','.mp4':'video/mp4','.webm':'video/webm'};

// Shaders are carried as text, without their remarks.
export const shaders={name:'shaders',setup(build){
  build.onLoad({filter:/\.glsl$/},async({path:file})=>({loader:'text',contents:(await readFile(file,'utf8')).replace(/\/\/.*/g,'').replace(/^\s+|[ \t]+$/gm,'')}));
}};
async function script(){
  try{
    const {outputFiles:[{text}]}=await esbuild.build({entryPoints:[path.join(SITE,'js/main.js')],bundle:true,write:false,format:'iife',minify:true,target:'es2023',charset:'utf8',logLevel:'silent',plugins:[shaders]});
    return text;
  }catch(error){
    throw Object.assign(Error((error.errors||[error]).map(e=>e.location?`${e.location.file}:${e.location.line}\n    ${e.text}`:e.text||e.message).join('\n')),{expected:true});
  }
}

// The same again inside a script, for when the page is opened from a folder.
const carry=(src,data)=>`carry(${JSON.stringify(src)},${JSON.stringify(data)})`;
// A file of dist: what is in it, as a name for that, and how it is made.
const text=said=>({id:hash(said),make:to=>writeFile(to,said)});
const copy=(from,id)=>({id,make:to=>copyFile(from,to,constants.COPYFILE_FICLONE)});

// Gives what there is to say about it. What was done is put in `did`: how many `pieces` there
// are, which of them were `made`, which files it `wrote` and which are `gone`, and the
// `programs` that were written about.
export async function build({content=CONTENT,dist=DIST,portable=true}={},did={}){
  const problems=[],notes=[],taken=new Map();
  // What belongs to the website itself, which no piece of work can be called.
  const kept=new Set(['works','all',...KINDS.map(k=>k.dir),...(await readdir(SITE,{withFileTypes:true})).filter(f=>f.isDirectory()).map(f=>f.name)]);
  // A browser reading from a folder has to be told which file is meant.
  const index=portable?'index.html':'',frame=await readFile(path.join(SITE,'page.html'),'utf8');
  // Every address in it is from the landing page, so that a piece is the same in either.
  const plain=(title,back,works)=>Object.entries({home:'../'+index,title,back,works}).reduce((page,[k,v])=>page.replace(`<!-- ${k} -->`,()=>v),frame);
  const near=file=>path.relative(path.dirname(content),file);
  // What every piece is called now, by that and by whatever it was called before.
  const names=new Map(KINDS.map(k=>[k.dir,k.dir]));
  // Everything of one kind, the newest first. A name that starts with _ is a draft.
  async function entries({dir,keys}){
    const folder=path.join(content,dir),found=[];
    for(const entry of await readdir(folder,{withFileTypes:true}).catch(()=>[])){
      if(/^[._]/.test(entry.name))continue;
      let file=path.join(folder,entry.name),bytes;
      const wrong=what=>problems.push(`${near(file)}\n    ${what}`),about=entry.isSymbolicLink()?await stat(file).catch(()=>null):entry;
      if(!about){wrong('is a link to something that is not there.');continue}
      const own=about.isDirectory();
      if(own){
        const inside=(await readdir(file)).filter(n=>MD.test(n)&&!/^[._]/.test(n)),one=inside.find(n=>n.toLowerCase()==='index.md')||inside.length===1&&inside[0];
        if(!one){wrong('It needs a file called index.md.');continue}
        file=path.join(file,one);
      }else if(!MD.test(file)){
        if(/\.(markdown|mdown|mdx|txt|rtf|docx?|pages|html?)$/i.test(file))notes.push(`${near(file)} is left out. If it is a piece of writing, its name has to end in .md.`);
        continue;
      }
      try{bytes=await readFile(file)}catch(error){wrong(`could not be read: ${error.message.replace(/^\w+: |, .*/g,'')}.`);continue}
      const name=(own?entry.name:entry.name.replace(MD,'')).replace(/^\d{1,3}[-_. ]+/,''),slug=slugged(name),text=bytes.toString('utf8').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
      const complain=(what,where)=>{const at=where?text.indexOf(where):-1;problems.push(`${near(file)}${at<0?'':':'+text.slice(0,at).split('\n').length}\n    ${what}`)};
      if(!isUtf8(bytes))complain('is not saved as UTF-8, so some of its letters would be lost. Save it again as UTF-8.');
      if(!slug)complain('needs a letter or a number in its name, because that is its address.');
      else if(kept.has(slug))complain(`cannot be called ${slug}, because that is part of the website. Rename it.`);
      if(short(slug)!==slug)complain('has too long a name to be an address. Shorten it.');
      if(slug&&taken.has(slug))complain(`has the same name as ${near(taken.get(slug))}. Rename one of them.`);
      taken.set(slug,file);
      found.push({file,near:near(file),slug,own,text,order:entry.name,complain,title:name.replace(/[-_]+/g,' ').replace(/^./,c=>c.toUpperCase()),...read(text,keys,complain)});
    }
    return found.sort((a,b)=>(b.date||'').localeCompare(a.date||'')||a.order.localeCompare(b.order,'en',{numeric:true}));
  }
  // All of a piece, and what the landing page says of it. Only the newest of each kind is
  // there in full. Each has a page of its own, and the scene sends for that when someone is
  // near it, so what comes first stays small however many there are. Letters are all there.
  async function article(work,dir,first,ask){
    const out={ask,media:new Map(),notes:[]},files=new Map(),say=what=>out.notes.push(`${work.near}: ${what}`);
    const put=(src,said)=>{files.set(src,text(said+'\n'));if(portable)files.set(src+'.js',text(carry(src,said)))};
    const record=work.source?await recall(work,ask):null,source=await filesOf(work,record,say,ask);
    const html=await render(work,source,out,{album:dir==='photo-essays',open:first,record}),list=[];
    if(source.length){
      list.push(`<nav class="files" aria-label="Files of ${escape(work.title)}"><ul>${source.map(f=>`<li><a href="${f.href}" data-lines="${f.lines}">${escape(f.name)}</a></li>`).join('')}</ul></nav>`);
      say(source.length>1?`${source.length} files of source go with it, from ${source[0].name} to ${source.at(-1).name}. Anyone will be able to read them.`:`${source[0].name} goes with it. Anyone will be able to read it.`);
    }
    for(const [src,{kept,carried}] of out.media){
      const id=path.basename(kept),type=TYPES[path.extname(src)];
      files.set(src,copy(kept,id));
      if(!portable||!carried)continue;
      if((await stat(kept)).size>60e6)out.notes.push(`${src} is large. If dist is opened from a folder, the television will only show a glimpse of it.`);
      else files.set(src+'.js',{id:hash(carry(src,`data:${type};base64,${id}`)),make:async to=>writeFile(to,carry(src,`data:${type};base64,${(await readFile(kept)).toString('base64')}`))});
    }
    for(const f of source)put(decodeURIComponent(f.href),f.text);
    const facts=[work.by&&`<span>${escape(work.by)}</span>`,work.date&&`<time datetime="${work.date}">${work.date.slice(0,4)}</time>`].filter(Boolean).join(' ');
    // A letter needs no title.
    const head=dir==='about'?[]:[`<header><h3>${escape(work.title)}</h3>${facts&&`<p>${facts}</p>`}</header>`];
    const open=more=>`<article id="${work.slug}"${work.aliases.length?` data-aliases="${work.aliases.join(' ')}"`:''}${work.density?` data-density="${work.density}"`:''}${more}>`;
    const all=more=>[open(more),...head,...(dir==='audiovisual'?pieces(html):html),...list,'</article>'].join('\n'),whole=all('');
    const made=more=>({whole,...more,notes:out.notes,files,keep:work.source&&(()=>remember(work,source,work.quotes||new Map()))});
    if(dir==='about')return made({brief:whole});
    // What the contents of the album say about an essay.
    const {cover}=work,pictures=html.filter(b=>b.startsWith('<figure')).flatMap(b=>b.match(/<img /g)||[]).length,at=`${work.slug}/${index}`;
    const about=dir!=='photo-essays'?'':` data-pictures="${pictures}"`+(cover?` data-cover="${cover.src}" data-shape="${cover.shape}"`:'');
    put(work.slug+'/index.html',plain(escape(work.title),'#'+work.slug,`<section>\n${whole}\n</section>`));
    return made({brief:first?all(about):[open(`${about} data-from="${at}"`),`<header><h3><a href="${at}">${escape(work.title)}</a></h3>${facts&&`<p>${facts}</p>`}</header>`,'</article>'].join('\n'),left:!first});
  }
  const everything=await Promise.all(KINDS.map(entries)),old=new Map(),kinds=KINDS.map(k=>k.dir).join(', ').replace(/, (?=\S+$)/,' and ');
  // Without a word it would look as if it had been published.
  for(const f of await readdir(content,{withFileTypes:true}).catch(()=>[]))if(!/^[._]/.test(f.name)&&!KINDS.some(k=>k.dir===f.name)){
    const inside=f.isDirectory()?(await readdir(path.join(content,f.name),{recursive:true})).filter(n=>MD.test(n)&&n.split(path.sep).length<3):[f.name];
    if(inside.some(n=>MD.test(n)))notes.push(`${near(path.join(content,f.name))} is left out, because it is in none of ${kinds}.`);
  }
  if(!everything.flat().length&&!problems.length)problems.push(`${near(content)}\n    There is nothing in it to make a website of. Writing goes in the folders ${kinds}.${notes.map(n=>' '+n).join('')}`);
  for(const work of everything.flat())names.set(work.slug,work.slug);
  for(const [i,works] of everything.entries())for(const work of works)for(const name of new Set(work.aliases)){
    if(name===work.slug)continue;
    if(short(name)!==name)work.complain(`has a name in its aliases that is too long to be an address, ${name.slice(0,40)}…`,'aliases');
    else if(names.has(name)||kept.has(name))work.complain(`cannot also be called ${name}, because ${kept.has(name)?'that is part of the website':'something else is'}.`,'aliases');
    else{names.set(name,work.slug);old.set(name,{work,to:i===3?`${index}#${work.slug}`:`${work.slug}/${index}`})}
  }
  const programs=everything.flat().filter(w=>w.source),listing=listed(programs.map(rootOf)),before=await last(dist),now=new Map();
  // It is waited for further on, unless something else goes wrong first.
  listing.catch(()=>{});
  // Everything that can be asked while something is made.
  const ask={file:sign,link:file=>sign(file,lstatSync),folder:signAll,name:name=>names.get(name)||names.get(slugged(name)),program:null};
  // What is called this, as it was left the last time, or else made again.
  async function step(name,key,make){
    let one=before.same(name,key,ask);
    if(!one){
      const {asked,...asks}=asking(ask),{files,...made}=await make(asks);
      one={...made,key,files,asked};
    }
    now.set(name,one);
    return one;
  }
  const [,,,...sections]=await Promise.all([
    step('/style',HOW,async ask=>{
      const file=path.join(SITE,'style.css');
      ask.file(file);
      return {files:new Map([['style.css',text((await esbuild.transform(await readFile(file,'utf8'),{loader:'css',minify:true,charset:'utf8'})).code)]])};
    }),
    step('/script',HOW,async ask=>{ask.folder(path.join(SITE,'js'));return {files:new Map([['site.js',text(await script())]])}}),
    // The fonts, and whatever else is there as it is.
    step('/rest',HOW,async ask=>{
      ask.folder(SITE);
      const rest=filesIn(SITE).filter(f=>!/^(js[\\/]|(index\.html|page\.html|style\.css)$)/.test(f)&&!f.split(path.sep).some(n=>/^\.|\.md$/.test(n)));
      return {files:new Map(await Promise.all(rest.map(async f=>[f.split(path.sep).join('/'),copy(path.join(SITE,f),await within(path.join(SITE,f)))])))};
    }),
    ...KINDS.map(async(kind,i)=>{
      const works=everything[i];
      if(!works.length)return;
      // The others can be looked at while git is still busy.
      if(works.some(w=>w.source))ask.program=await listing;
      const made=await Promise.all(works.map((w,j)=>step(w.slug,hash(HOW,frame,portable,w.file,w.own,w.text,j===0),ask=>article(w,kind.dir,j===0,ask))));
      const section=how=>`<section data-thing="${i}">\n<h2>${kind.name}</h2>\n${made.map(m=>m[how]).join('\n')}\n</section>`;
      return {brief:section('brief'),whole:section('whole'),left:made.some(m=>m.left)};
    })
  ]);
  if(problems.length)throw Object.assign(Error([...new Set(problems)].sort((a,b)=>a.localeCompare(b,'en',{numeric:true})).join('\n')),{expected:true});

  // Every file there is to be in dist. Those of a piece that was left alone are there.
  const wanted=new Map([...now.values()].flatMap(one=>one.files?[...one.files]:one.outs.map(([to,id])=>[to,{id}])));
  const there=sections.filter(Boolean),some=there.some(s=>s.left),landing=await readFile(path.join(SITE,'index.html'),'utf8');
  if(some)wanted.set('all/index.html',text(plain(landing.match(/<title>(.*)<\/title>/)[1],'./'+index,there.map(s=>s.whole).join('\n'))));
  // An address that was given out once goes on to where the piece is now.
  for(const [name,{work,to}] of old)wanted.set(name+'/index.html',text(`<!doctype html>\n<html lang="en">\n<meta charset="utf-8">\n<title>${escape(work.title)}</title>\n<link rel="canonical" href="../${to}">\n<meta http-equiv="refresh" content="0; url=../${to}">\n<a href="../${to}">${escape(work.title)}</a>\n</html>\n`));
  wanted.set('index.html',text(landing.replace('<!-- works -->',()=>there.map(s=>s.brief).join('\n')+(some?`\n<footer><a href="all/${index}">Everything on one page</a></footer>`:''))));
  for(const work of everything.flat())notes.push(...now.get(work.slug).notes);
  // Whatever had a page the last time and has none now was renamed or taken away.
  const here=new Set([...wanted.keys()].map(f=>f.split('/')[0]));
  for(const f of await readdir(dist,{withFileTypes:true}).catch(()=>[]))if(f.isDirectory()&&!kept.has(f.name)&&!here.has(f.name)&&await stat(path.join(dist,f.name,'index.html')).catch(()=>null))
    notes.push(`There is no ${f.name} any more, so links to it lead nowhere. If it has another name now, write this at the top of it: aliases: ${f.name}`);
  const made=[...now].filter(([,one])=>one.files);
  Object.assign(did,{pieces:everything.flat().length,made:made.map(([name])=>name).filter(n=>!n.startsWith('/')),programs:programs.map(w=>({root:rootOf(w),files:w.files})),...await before.put(wanted)});
  for(const [name,one] of made){
    if(one.keep)await one.keep().catch(error=>{notes.push(`${taken.get(name)&&near(taken.get(name))}: what it shows of its program could not be kept beside it: ${error.message}`);now.delete(name)});
    const {keep,files,asked,...rest}=one;
    if(now.has(name))now.set(name,{...rest,asked:asked(),outs:[...files].map(([to,{id}])=>[to,id])});
  }
  if(made.length||did.wrote.length||did.gone.length)await before.keep(now);
  return notes;
}
