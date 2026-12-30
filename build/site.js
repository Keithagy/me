// Puts the website together: everything in content/, written out as one page, and the
// scene in site/ that is laid over it.
import {readFile,writeFile,readdir,mkdir,rm,cp,stat,copyFile} from 'node:fs/promises';
import path from 'node:path';
import esbuild from 'esbuild';
import {read,render,pieces,escape,slugged} from './words.js';
import {filesOf} from './source.js';

export const ROOT=path.join(import.meta.dirname,'..'),CONTENT=path.join(ROOT,'content'),SITE=path.join(ROOT,'site'),DIST=path.join(ROOT,'dist');
// The four things in the water, and what each one holds.
const KINDS=[
  {dir:'photo-essays',name:'Photo essays',keys:['by']},
  {dir:'code',name:'Code',keys:['source','files']},
  {dir:'audiovisual',name:'Audiovisual art',keys:['by']},
  {dir:'about',name:'About me',keys:[]}
];
const TYPES={'.jpg':'image/jpeg','.webp':'image/webp','.mp4':'video/mp4','.webm':'video/webm'};

// Shaders are carried as text, without their remarks.
const shaders={name:'shaders',setup(build){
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

export async function build({content=CONTENT,dist=DIST}={}){
  const problems=[],out={media:new Map(),notes:[]},texts=new Map(),taken=new Map(KINDS.map(k=>[k.dir,content]));
  const near=file=>path.relative(path.dirname(content),file);
  // Everything of one kind, the newest first. A name that starts with _ is a draft.
  async function entries({dir,keys}){
    const folder=path.join(content,dir),found=[];
    for(const entry of await readdir(folder,{withFileTypes:true}).catch(()=>[])){
      if(/^[._]/.test(entry.name))continue;
      let file=path.join(folder,entry.name);
      if(entry.isDirectory()){
        const inside=(await readdir(file)).filter(n=>n.endsWith('.md')&&!n.startsWith('_')),one=inside.includes('index.md')?'index.md':inside.length===1&&inside[0];
        if(!one){problems.push(`${near(file)}\n    It needs a file called index.md.`);continue}
        file=path.join(file,one);
      }else if(!file.endsWith('.md'))continue;
      const name=path.parse(entry.name).name.replace(/^\d{1,3}[-_. ]+/,''),slug=slugged(name)||'untitled',text=await readFile(file,'utf8');
      const complain=(what,where)=>{const at=where?text.indexOf(where):-1;problems.push(`${near(file)}${at<0?'':':'+text.slice(0,at).split('\n').length}\n    ${what}`)};
      if(taken.has(slug))complain(`has the same name as ${near(taken.get(slug))}. Rename one of them.`);
      taken.set(slug,file);
      found.push({file,near:near(file),slug,order:entry.name,complain,title:name.replace(/[-_]+/g,' ').replace(/^./,c=>c.toUpperCase()),...read(text,keys,complain)});
    }
    return found.sort((a,b)=>(b.date||'').localeCompare(a.date||'')||a.order.localeCompare(b.order,'en',{numeric:true}));
  }
  async function article(work,dir){
    const source=await filesOf(work),html=await render(work,source,out),list=[];
    if(source.length){
      for(const f of source)texts.set(decodeURIComponent(f.href),f.text);
      list.push(`<nav class="files" aria-label="Files of ${escape(work.title)}"><ul>${source.map(f=>`<li><a href="${f.href}" data-lines="${f.lines}">${escape(f.name)}</a></li>`).join('')}</ul></nav>`);
      out.notes.push(`${work.near}: ${source.length} files of source go with it, from ${source[0].name} to ${source.at(-1).name}. Anyone will be able to read them.`);
    }
    const facts=[work.by&&`<span>${escape(work.by)}</span>`,work.date&&`<time datetime="${work.date}">${work.date.slice(0,4)}</time>`].filter(Boolean).join(' ');
    // A letter needs no title.
    const head=dir==='about'?[]:[`<header><h3>${escape(work.title)}</h3>${facts&&`<p>${facts}</p>`}</header>`];
    return [`<article id="${work.slug}"${work.density?` data-density="${work.density}"`:''}>`,...head,...(dir==='audiovisual'?pieces(html):html),...list,'</article>'].join('\n');
  }
  const [code,...sections]=await Promise.all([script(),...KINDS.map(async(kind,i)=>{
    const works=await entries(kind);
    return works.length?`<section data-thing="${i}">\n<h2>${kind.name}</h2>\n${(await Promise.all(works.map(w=>article(w,kind.dir)))).join('\n')}\n</section>`:'';
  })]);
  if(problems.length)throw Object.assign(Error([...new Set(problems)].join('\n')),{expected:true});

  // Nothing is touched until everything has worked.
  const page=(await readFile(path.join(SITE,'index.html'),'utf8')).replace('<!-- works -->',()=>sections.filter(Boolean).join('\n'));
  await rm(dist,{recursive:true,force:true});
  await cp(SITE,dist,{recursive:true,filter:from=>from!==path.join(SITE,'js')&&!/^\.|\.md$/.test(path.basename(from))});
  await Promise.all([writeFile(path.join(dist,'index.html'),page),writeFile(path.join(dist,'site.js'),code)]);
  const put=async(src,f)=>{const to=path.join(dist,src);await mkdir(path.dirname(to),{recursive:true});await f(to)};
  // The same again inside a script, for when the page is opened from a folder.
  const carry=(to,src,data)=>writeFile(to+'.js',`carry(${JSON.stringify(src)},${JSON.stringify(data)})`);
  await Promise.all([...[...out.media].map(([src,{kept,carried}])=>put(src,async to=>{
    await copyFile(kept,to);
    if(!carried)return;
    if((await stat(kept)).size>60e6)out.notes.push(`${src} is large. If dist is opened from a folder, the television will only show a glimpse of it.`);
    else await carry(to,src,`data:${TYPES[path.extname(src)]};base64,${(await readFile(kept)).toString('base64')}`);
  })),...[...texts].map(([src,text])=>put(src,async to=>{await writeFile(to,text+'\n');await carry(to,src,text)}))]);
  return out.notes;
}
