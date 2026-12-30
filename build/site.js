// Puts the website together: what is in content/, written out as plain pages, and the scene
// in site/ that is laid over the first of them.
import {readFile,writeFile,readdir,mkdir,rename,rm,cp,stat,copyFile} from 'node:fs/promises';
import path from 'node:path';
import {isUtf8} from 'node:buffer';
import esbuild from 'esbuild';
import {read,render,pieces,escape,slugged,short} from './words.js';
import {filesOf} from './source.js';
import {recall,remember} from './kept.js';

export const ROOT=path.join(import.meta.dirname,'..'),CONTENT=path.join(ROOT,'content'),SITE=path.join(ROOT,'site'),DIST=path.join(ROOT,'dist');
// The four things in the water, and what each one holds.
const KINDS=[
  {dir:'photo-essays',name:'Photo essays',keys:['by']},
  {dir:'code',name:'Code',keys:['source','files']},
  {dir:'audiovisual',name:'Audiovisual art',keys:['by']},
  {dir:'about',name:'About me',keys:[]}
];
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

export async function build({content=CONTENT,dist=DIST,portable=true}={}){
  const problems=[],out={media:new Map(),notes:[],kept:[]},texts=new Map(),taken=new Map();
  // What belongs to the website itself, which no piece of work can be called.
  const kept=new Set(['works','all',...KINDS.map(k=>k.dir),...(await readdir(SITE,{withFileTypes:true})).filter(f=>f.isDirectory()).map(f=>f.name)]);
  // A browser reading from a folder has to be told which file is meant.
  const index=portable?'index.html':'',frame=await readFile(path.join(SITE,'page.html'),'utf8');
  // Every address in it is from the landing page, so that a piece is the same in either.
  const plain=(title,back,works)=>Object.entries({home:'../'+index,title,back,works}).reduce((page,[k,v])=>page.replace(`<!-- ${k} -->`,()=>v),frame);
  const near=file=>path.relative(path.dirname(content),file);
  // What every piece is called now, by that and by whatever it was called before.
  const names=new Map(KINDS.map(k=>[k.dir,k.dir]));
  out.find=name=>names.get(name)||names.get(slugged(name));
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
        if(/\.(markdown|mdown|mdx|txt|rtf|docx?|pages|html?)$/i.test(file))out.notes.push(`${near(file)} is left out. If it is a piece of writing, its name has to end in .md.`);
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
      found.push({file,near:near(file),slug,own,order:entry.name,complain,title:name.replace(/[-_]+/g,' ').replace(/^./,c=>c.toUpperCase()),...read(text,keys,complain)});
    }
    return found.sort((a,b)=>(b.date||'').localeCompare(a.date||'')||a.order.localeCompare(b.order,'en',{numeric:true}));
  }
  // All of a piece, and what the landing page says of it. Only the newest of each kind is
  // there in full. Each has a page of its own, and the scene sends for that when someone is
  // near it, so what comes first stays small however many there are. Letters are all there.
  async function article(work,dir,first){
    const record=work.source?await recall(work):null,source=await filesOf(work,record,what=>out.notes.push(`${work.near}: ${what}`));
    const html=await render(work,source,out,{album:dir==='photo-essays',open:first,record}),list=[];
    if(work.source)out.kept.push([work,source,work.quotes||new Map()]);
    if(source.length){
      for(const f of source)texts.set(decodeURIComponent(f.href),f.text);
      list.push(`<nav class="files" aria-label="Files of ${escape(work.title)}"><ul>${source.map(f=>`<li><a href="${f.href}" data-lines="${f.lines}">${escape(f.name)}</a></li>`).join('')}</ul></nav>`);
      out.notes.push(`${work.near}: ${source.length>1?`${source.length} files of source go with it, from ${source[0].name} to ${source.at(-1).name}. Anyone will be able to read them.`:`${source[0].name} goes with it. Anyone will be able to read it.`}`);
    }
    const facts=[work.by&&`<span>${escape(work.by)}</span>`,work.date&&`<time datetime="${work.date}">${work.date.slice(0,4)}</time>`].filter(Boolean).join(' ');
    // A letter needs no title.
    const head=dir==='about'?[]:[`<header><h3>${escape(work.title)}</h3>${facts&&`<p>${facts}</p>`}</header>`];
    const open=more=>`<article id="${work.slug}"${work.aliases.length?` data-aliases="${work.aliases.join(' ')}"`:''}${work.density?` data-density="${work.density}"`:''}${more}>`;
    const whole=more=>[open(more),...head,...(dir==='audiovisual'?pieces(html):html),...list,'</article>'].join('\n');
    if(dir==='about')return {whole:whole(''),brief:whole('')};
    // What the contents of the album say about an essay.
    const {cover}=work,pictures=html.filter(b=>b.startsWith('<figure')).flatMap(b=>b.match(/<img /g)||[]).length,at=`${work.slug}/${index}`;
    const about=dir!=='photo-essays'?'':` data-pictures="${pictures}"`+(cover?` data-cover="${cover.src}" data-shape="${cover.shape}"`:'');
    texts.set(work.slug+'/index.html',plain(escape(work.title),'#'+work.slug,`<section>\n${whole('')}\n</section>`));
    return {whole:whole(''),brief:first?whole(about):[open(`${about} data-from="${at}"`),`<header><h3><a href="${at}">${escape(work.title)}</a></h3>${facts&&`<p>${facts}</p>`}</header>`,'</article>'].join('\n'),left:!first};
  }
  const css=readFile(path.join(SITE,'style.css'),'utf8').then(text=>esbuild.transform(text,{loader:'css',minify:true,charset:'utf8'}));
  const everything=await Promise.all(KINDS.map(entries)),old=new Map(),kinds=KINDS.map(k=>k.dir).join(', ').replace(/, (?=\S+$)/,' and ');
  // Without a word it would look as if it had been published.
  for(const f of await readdir(content,{withFileTypes:true}).catch(()=>[]))if(!/^[._]/.test(f.name)&&!KINDS.some(k=>k.dir===f.name)){
    const inside=f.isDirectory()?(await readdir(path.join(content,f.name),{recursive:true})).filter(n=>MD.test(n)&&n.split(path.sep).length<3):[f.name];
    if(inside.some(n=>MD.test(n)))out.notes.push(`${near(path.join(content,f.name))} is left out, because it is in none of ${kinds}.`);
  }
  if(!everything.flat().length&&!problems.length)problems.push(`${near(content)}\n    There is nothing in it to make a website of. Writing goes in the folders ${kinds}.${out.notes.map(n=>' '+n).join('')}`);
  for(const work of everything.flat())names.set(work.slug,work.slug);
  for(const [i,works] of everything.entries())for(const work of works)for(const name of new Set(work.aliases)){
    if(name===work.slug)continue;
    if(short(name)!==name)work.complain(`has a name in its aliases that is too long to be an address, ${name.slice(0,40)}…`,'aliases');
    else if(names.has(name)||kept.has(name))work.complain(`cannot also be called ${name}, because ${kept.has(name)?'that is part of the website':'something else is'}.`,'aliases');
    else{names.set(name,work.slug);old.set(name,{work,to:i===3?`${index}#${work.slug}`:`${work.slug}/${index}`})}
  }
  const [style,code,...sections]=await Promise.all([css,script(),...KINDS.map(async(kind,i)=>{
    const works=everything[i];
    if(!works.length)return;
    const made=await Promise.all(works.map((w,j)=>article(w,kind.dir,j===0))),section=how=>`<section data-thing="${i}">\n<h2>${kind.name}</h2>\n${made.map(m=>m[how]).join('\n')}\n</section>`;
    return {brief:section('brief'),whole:section('whole'),left:made.some(m=>m.left)};
  })]);
  if(problems.length)throw Object.assign(Error([...new Set(problems)].join('\n')),{expected:true});

  const there=sections.filter(Boolean),some=there.some(s=>s.left),landing=await readFile(path.join(SITE,'index.html'),'utf8');
  const page=landing.replace('<!-- works -->',()=>there.map(s=>s.brief).join('\n')+(some?`\n<footer><a href="all/${index}">Everything on one page</a></footer>`:''));
  // Whatever had a page the last time and has none now was renamed or taken away.
  const here=new Set([...texts.keys()].map(f=>f.split('/')[0]));
  for(const f of await readdir(dist,{withFileTypes:true}).catch(()=>[]))if(f.isDirectory()&&!kept.has(f.name)&&!here.has(f.name)&&!old.has(f.name)&&await stat(path.join(dist,f.name,'index.html')).catch(()=>null))
    out.notes.push(`There is no ${f.name} any more, so links to it lead nowhere. If it has another name now, write this at the top of it: aliases: ${f.name}`);
  // It is all made beside what there was, which is not touched until everything has worked.
  const making=path.join(path.dirname(dist),'.dist-'+process.pid);
  await rm(making,{recursive:true,force:true});
  try{await write(making)}catch(error){await rm(making,{recursive:true,force:true});throw error}
  await rm(dist,{recursive:true,force:true});
  await rename(making,dist);
  const asked=new Map();
  await Promise.all(out.kept.map(k=>remember(...k,asked).catch(error=>out.notes.push(`${k[0].near}: what it shows of its program could not be kept beside it: ${error.message}`))));
  return out.notes;

  async function write(dist){
    const generated=new Set(['js','index.html','page.html','style.css']);
    await cp(SITE,dist,{recursive:true,filter:from=>!generated.has(path.relative(SITE,from))&&!/^\.|\.md$/.test(path.basename(from))});
    await Promise.all([writeFile(path.join(dist,'index.html'),page),writeFile(path.join(dist,'site.js'),code),writeFile(path.join(dist,'style.css'),style.code)]);
    const put=async(src,f)=>{const to=path.join(dist,src);await mkdir(path.dirname(to),{recursive:true});await f(to)};
    if(some)await put('all/index.html',to=>writeFile(to,plain(landing.match(/<title>(.*)<\/title>/)[1],'./'+index,there.map(s=>s.whole).join('\n'))));
    // An address that was given out once goes on to where the piece is now.
    for(const [name,{work,to}] of old)await put(name+'/index.html',f=>writeFile(f,`<!doctype html>\n<html lang="en">\n<meta charset="utf-8">\n<title>${escape(work.title)}</title>\n<link rel="canonical" href="../${to}">\n<meta http-equiv="refresh" content="0; url=../${to}">\n<a href="../${to}">${escape(work.title)}</a>\n</html>\n`));
    // The same again inside a script, for when the page is opened from a folder.
    const carry=(to,src,data)=>writeFile(to+'.js',`carry(${JSON.stringify(src)},${JSON.stringify(data)})`);
    await Promise.all([...[...out.media].map(([src,{kept,carried}])=>put(src,async to=>{
      await copyFile(kept,to);
      if(!portable||!carried)return;
      if((await stat(kept)).size>60e6)out.notes.push(`${src} is large. If dist is opened from a folder, the television will only show a glimpse of it.`);
      else await carry(to,src,`data:${TYPES[path.extname(src)]};base64,${(await readFile(kept)).toString('base64')}`);
    })),...[...texts].map(([src,text])=>put(src,async to=>{await writeFile(to,text+'\n');if(portable)await carry(to,src,text)}))]);
  }
}
