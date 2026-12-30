// Markdown, turned into the HTML of one piece of work. README.md says how to write it.
import {readdir} from 'node:fs/promises';
import path from 'node:path';
import {Marked,Parser} from 'marked';
import {mediaOf} from './media.js';
import {quote} from './source.js';

const marked=new Marked();
export const escape=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export const slugged=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'');

// Lines like `title: Low water` between two rules, and nothing else.
const FRONT=/^\uFEFF?---[ \t]*\r?\n((?:[ \t]*(?:[\w-]+[ \t]*:.*)?\r?\n)*)---[ \t]*(?:\r?\n|$)/;
const isDate=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&+new Date(s)&&new Date(s).toISOString().startsWith(s);
export function read(text,allowed,complain){
  const [whole='',top='']=text.match(FRONT)||[],front={},keys=['title','date','density',...allowed];
  for(const line of top.split(/\r?\n/)){
    const [,name,value]=line.match(/^\s*([^:#]+?)\s*:\s*(.*?)\s*$/)||[],key=name?.toLowerCase();
    if(!key)continue;
    if(!keys.includes(key))complain(`“${name}” means nothing here. What can go at the top is ${keys.slice(0,-1).join(', ')} and ${keys.at(-1)}.`,line);
    const said=front[key]=value.replace(/^(['"])(.*)\1$/,'$2');
    if(key==='date'&&!isDate(said))complain(`“${said}” is not a date. Write it like 2026-12-29.`,line);
    if(key==='density'&&!['airy','dense'].includes(said))complain(`“${said}” is not a density. It can be airy or dense, or left out.`,line);
  }
  // Markdown wants <brackets> round a name with a space in it. People do not.
  return {...front,body:text.slice(whole.length).replace(/(!\[[^\]\n]*\]\()([^<>)\n"]*[^<>)\n"\s] [^<>)\n"]*\.\w+)(\s+"[^"\n]*")?\)/g,'$1<$2>$3)')};
}

// `work` is what `read` gave, with the file it came from, its `slug` and how to `complain`.
// `source` is its files, if it is a program. What it mentions is put in `out`: `media`, by
// the address it will have, and `notes` for whoever is writing.
export async function render(work,source,out){
  const html=[],complain=work.complain;
  // Finds, prepares and names a file that is mentioned.
  async function asset({href}){
    let plain=href;
    try{plain=decodeURI(href)}catch{}
    const wanted=path.resolve(path.dirname(work.file),plain),dir=path.dirname(wanted),name=path.basename(wanted),wrong=what=>{complain(`${plain} ${what}`,plain)};
    if(/^[a-z]+:\/\//i.test(href))return wrong('is somewhere else. Save it next to this page and use its name.');
    // Asked of the folder, because a Mac does not mind the wrong capitals and most hosts do.
    const beside=await readdir(dir).catch(()=>[]),same=n=>n.normalize('NFC'),found=[path.basename(href),name].map(wish=>beside.find(n=>same(n)===same(wish))).find(Boolean);
    if(!found){
      const meant=beside.find(n=>same(n).toLowerCase()===same(name).toLowerCase()),others=beside.filter(mediaOf);
      complain(`There is no ${plain}. ${meant?`There is ${meant}.`:others.length?`Next to it there are ${others.join(', ')}.`:''}`,plain);return;
    }
    const media=mediaOf(name);
    if(!media)return wrong('is not a kind of file this can show. Save it as a JPEG, PNG, MP4 or MP3.');
    try{
      const {base,ending,also={},...about}=await media.make(path.join(dir,found)),kept=base+ending;
      let src=`works/${work.slug}/${slugged(path.parse(name).name)||'file'}`;
      while((out.media.get(src+ending)?.kept||kept)!==kept)src+='-';
      const put=(what,tail,carried=true)=>{out.media.set(src+tail,{kept:base+tail,carried});about[what]=src+tail};
      put('src',ending,media.kind!=='sound');
      for(const [what,tail] of Object.entries(also))put(what,tail);
      return {kind:media.kind,...about};
    }catch(error){
      wrong(error.code==='ENOENT'&&/^ff/.test(error.path)?'needs ffmpeg, which is not installed. On a Mac: brew install ffmpeg':`could not be read: ${String(error.stderr?.length?error.stderr:error.message).trim().split('\n')[0]}`);
    }
  }
  // One picture, film or recording, ready to be put in a page.
  async function shown({href,text,title}){
    const made=await asset({href});
    if(!made)return '';
    const {kind,src,width,height}=made,size=`src="${src}" width="${width}" height="${height}" style="--shape:${+(width/height).toFixed(4)}"`;
    if(kind==='sound')return `<audio src="${src}" controls preload="none" aria-label="${escape(text)}" data-loudness="${made.loudness}"></audio>`;
    if(!text)out.notes.push(`${work.near}: say what ${href} shows, between its square brackets, for people who cannot see it.`);
    if(kind==='film')return `<video ${size} poster="${made.poster}" data-glimpse="${made.glimpse}" controls playsinline loop preload="none" aria-label="${escape(text)}"${made.silent?' data-silent':''}></video>`;
    if(title&&!['full','small'].includes(title))complain(`“${title}” is not a size. A picture can be "full" or "small".`,title);
    return `<img ${size} alt="${escape(text)}" loading="lazy"${made.lift?` data-lift="${made.lift}"`:''}>`;
  }
  // A block of code: a program quoted from its own source, or whatever is written there.
  function excerpt({lang='',text}){
    const [,,name,words,from,to]=lang.match(/^(\S*)(?:\s+([^\s:"]+))?(?:\s+"(.+)"|:(\d+)(?:-(\d+))?)?\s*$/)||[],file=name&&source.find(f=>f.name===name||f.name.endsWith('/'+name));
    if(name&&!file&&work.source){complain(`There is no ${name} among the files of this program.`,name);return ''}
    const said=file&&!text.trim()?quote(file,{words,from,to},complain):{text,line:+from||1};
    if(!said)return '';
    const label=file?`<a href="${file.href}" data-file="${escape(file.name)}" data-line="${said.line}">${escape(file.name)}</a>`:name?escape(name):'';
    return `<figure class="excerpt">${label&&`<figcaption>${label}</figcaption>`}<pre data-line="${file?said.line:''}"><code>${escape(said.text.replace(/^\n+|\s+$/g,''))}</code></pre></figure>`;
  }
  const inline=tokens=>Parser.parseInline(tokens);
  async function figure(images,caption){
    const made=(await Promise.all(images.map(shown))).join(''),size=images.map(t=>t.title).find(Boolean);
    if(made)html.push(`<figure${size?` class="${escape(size)}"`:''}>${made}${caption.length?`<figcaption>${inline(caption)}</figcaption>`:''}</figure>`);
  }
  // Pictures side by side in one paragraph are shown together, and the words right under
  // them are their caption.
  async function pictures(token){
    let images=[],caption=[],before=[];
    const blank=parts=>!parts.some(t=>t.raw.trim());
    const keep=async()=>{
      if(images.length)await figure(images,caption);
      else if(!blank(before))html.push(Parser.parse([{...token,tokens:before}]));
      images=[];caption=[];before=[];
    };
    for(const part of token.tokens){
      if(part.type==='image'){if(!images.length||!blank(caption))await keep();caption=[];images.push(part)}
      else if(!images.length)before.push(part);
      else if(caption.length||part.raw.trim())caption.push(part.type==='text'&&!caption.length?{...part,text:part.text.trimStart()}:part);
    }
    await keep();
  }
  for(let token of marked.lexer(work.body)){
    if(token.type==='space'||token.type==='def')continue;
    // Dashes straight under a paragraph make it a heading. Nobody means that.
    const ruled=token.type==='heading'&&/\n-+\s*$/.test(token.raw);
    if(ruled)token={...token,type:'paragraph'};
    const {type}=token;
    if(type==='hr')html.push('<hr>');
    else if(type==='heading'){const h='h'+Math.min(6,Math.max(4,token.depth+2));html.push(`<${h}>${inline(token.tokens)}</${h}>`)}
    else if(type==='code'&&/\bpicture\b/.test(token.lang))html.push(`<figure class="live"><script type="x-shader/x-fragment">\n${token.text}\n</script></figure>`);
    else if(type==='code')html.push(excerpt(token));
    else if(type==='paragraph'&&token.tokens.some(t=>t.type==='image'))await pictures(token);
    else{
      await Promise.all(marked.walkTokens([token],async t=>{
        if(t.type!=='image')return;
        if(mediaOf(t.href)?.kind==='picture')t.href=(await asset(t))?.src||'';
        else complain(`${t.href} is in the middle of something. Put it in a paragraph of its own.`,t.href);
      }));
      html.push(Parser.parse([token]));
    }
    if(ruled)html.push('<hr>');
  }
  if(!html.length)complain('There is nothing in it yet.');
  return html;
}

// The television shows one thing at a time. Each film, drawing or picture is a piece, a
// recording goes with whatever it is beside, and what is written after it is about it.
export function pieces(html){
  const all=[];
  let one;
  for(const block of html){
    const kind=/^<figure[^>]*><audio/.test(block)?'sound':/^<figure( class="(live|full|small)")?>/.test(block)?'seen':null;
    if(!one||kind&&one[kind])all.push(one={shown:[],notes:[]});
    if(kind)one[kind]=true;
    one[kind?'shown':'notes'].push(block);
  }
  return all.map(p=>`<div class="piece">${p.shown.join('\n')}${p.notes.length?`<div class="notes">${p.notes.join('\n')}</div>`:''}</div>`);
}
