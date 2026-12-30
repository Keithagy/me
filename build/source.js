// The files of a program, chosen so that nothing private is published by accident: only
// what git keeps, where there is git, and never what looks like a secret, a lock file or
// something no one would read. And quotations from them.
import {readFile,readdir,stat,lstat,realpath} from 'node:fs/promises';
import path from 'node:path';
import {run} from './media.js';

const SKIP=/(^|\/)(\.|node_modules\/|dist\/|vendor\/|__pycache__\/)|(lock|\.lock|-lock\.(json|yaml)|\.min\.\w+|\.map|\.snap)$/i;
const SECRET=/(^|\/)[^/]*(secret|credential|passw|private[-_]?key|id_rsa|\.(pem|key|p12|pfx|keystore))[^/]*$/i;
const LEAK=/-----BEGIN [A-Z ]*PRIVATE KEY|\b(AKIA[0-9A-Z]{16}|gh[pousr]_\w{30,}|sk-[\w-]{30,}|xox[baprs]-[\w-]{10,}|AIza[\w-]{35})/;
// Something called a password, given a value: in quotes, or on a line of its own in a file
// of settings.
const NAMED='["\'`]?[\\w-]*(?:passw(?:or)?d|passphrase|secret|api[_-]?key|access[_-]?key|private[_-]?key|token)[\\w-]*["\'`]?\\s*(?::=|=>|(?::\\s*\\w+\\s*)?=|:)\\s*';
const QUOTED=RegExp(NAMED+'(["\'`])(?!\\1)[^\\n]{5,}?\\1','i'),SETTING=RegExp('^\\s*(?:export\\s+)?'+NAMED+'[^\\s"\'`#$<{]\\S{5,}','im'),SETTINGS=/\.(ya?ml|toml|ini|cfg|conf|properties|env|sh|bash|tfvars)$|(^|\/)[^.]*$/i;
const risky=(name,text)=>QUOTED.test(text)||SETTINGS.test(name)&&SETTING.test(text);
const glob=g=>RegExp('^'+g.trim().replace(/^\.\//,'').replace(/\/$/,'/**').replace(/[.+^${}()|[\]\\]/g,'\\$&').replace(/\*\*\/?|\*|\?/g,m=>({'*':'[^/]*','?':'[^/]'}[m]||'.*'))+'$');
// Folders after the files beside them, as they are usually listed.
const deep=n=>n.split('/').map((part,i,all)=>(i<all.length-1?'1':'0')+part.toLowerCase()).join('/');

// Every file there is, or null if git cannot say which are private.
async function names(root,work){
  try{return (await run('git','-C',root,'ls-files','-z','--cached','--others','--exclude-standard')).toString().split('\0')}
  catch(error){
    // Only where there is no git at all is everything looked at.
    for(let above=root;;above=path.dirname(above)){
      if(await stat(path.join(above,'.git')).catch(()=>null)){work.complain(`git could not say which files of ${work.source} are private: ${String(error.stderr||error.message).trim().split('\n')[0]}`,work.source);return null}
      if(path.dirname(above)===above)break;
    }
    return (await readdir(root,{recursive:true,withFileTypes:true})).filter(f=>f.isFile()).map(f=>path.relative(root,path.join(f.parentPath,f.name)).split(path.sep).join('/'));
  }
}
const shown=(work,name,text)=>({name,text,lines:text.split('\n').length,href:`works/${work.slug}/source/${name.split('/').map(encodeURIComponent).join('/')}.txt`});
// `record` is what was kept of it (kept.js), for when it is not there.
export async function filesOf(work,record,note){
  if(!work.source)return [];
  function gone(why,where){
    if(!record){work.complain(why,where);return []}
    note(`${why} ${record.files?'Its files are shown as they were when it was last built.':'What was quoted from it is shown as it was, without its files.'}`);
    work.root=null;
    return (record.files||[]).map(f=>shown(work,f.name,f.text));
  }
  const root=path.resolve(path.dirname(work.file),work.source.replace(/^~(?=\/|$)/,process.env.HOME||'~'));
  if(!(await stat(root).catch(()=>null))?.isDirectory())return gone(`There is no folder at ${work.source}.`,work.source);
  if(!work.files){work.complain('Say which files go with it, because anyone will be able to read them. Like this: files: src/**, README.md','source');return []}
  work.root=root;
  const all=await names(root,work);
  if(!all)return [];
  const picked=work.files.split(',').map(g=>g.trim()).filter(Boolean),wanted=picked.map(glob),inside=await realpath(root);
  const found=(await Promise.all([...new Set(all)].filter(n=>n&&!SKIP.test(n)&&!SECRET.test(n)&&wanted.some(g=>g.test(n))).map(async name=>{
    // Links are not followed, so nothing outside the folder can come along.
    const from=path.join(root,name),about=await lstat(from).catch(()=>null);
    if(!about?.isFile()||!(await realpath(from)).startsWith(inside+path.sep))return;
    if(about.size>400e3){if(picked.includes(name))work.complain(`${name} is too long to show, at ${Math.round(about.size/1e3)} KB. Leave it out, or quote from it.`,'files');return}
    const body=await readFile(from);
    if(body.includes(0))return;
    const text=body.toString('utf8').replace(/\r\n/g,'\n').replace(/\n$/,''),leaks=LEAK.test(text);
    // A file chosen by its whole name has been looked at. The unmistakable kinds never pass.
    if(leaks||risky(name,text)&&!picked.includes(name)){work.leaked=true;work.complain(`${name} seems to have a password or a key in it, so it will not be published. Take it out${leaks?', or leave the file out':`, or if it is harmless name the file in full: files: ${name}`}.`);return}
    return shown(work,name,text);
  }))).filter(Boolean);
  if(found.length>600)work.complain(`There are ${found.length} files in ${work.source}. Choose some, like this: files: src/**, README.md`,work.source);
  if(!found.length&&!work.leaked)return gone(`There is nothing to show in ${work.source} that matches ${work.files}.`,work.source);
  return found.sort((a,b)=>deep(a.name)<deep(b.name)?-1:1);
}

// A quotation, so that a page and its program can never disagree. The place is some of its
// own words, and the quotation runs from the remark above them to the end of what they
// begin. Or it can be a line, or a few: name:12-30. Gives the text, and where it starts.
export function quote(file,{words,from,to},complain){
  const lines=file.text.split('\n'),depth=l=>l.trim()?l.search(/\S/):Infinity;
  let a=(+from||1)-1,b=+to||(from?a+1:lines.length);
  if(words){
    a=lines.findIndex(l=>l.includes(words));b=a+1;
    if(a<0){complain(`“${words}” is nowhere in ${file.name}.`,words);return null}
    const at=depth(lines[a]);
    while(b<lines.length&&depth(lines[b])>at)b++;
    if(b>a+1&&/^\s*([\])}]|end\b)/.test(lines[b]||''))b++;
    while(a>0&&depth(lines[a-1])===at&&/^\s*(\/\/|#|\*|\/\*)/.test(lines[a-1]))a--;
  }
  const quoted=lines.slice(a,b),edge=Math.min(...quoted.map(depth)),text=quoted.map(l=>l.slice(edge)).join('\n');
  if(!text.trim()){complain(from?`${file.name} has no line ${from}. It has ${file.lines}.`:`${file.name} is empty.`,from?`:${from}`:file.name);return null}
  return {text,line:a+1};
}
// Lines that are quoted by their numbers may have moved since. Where they are now, if there
// is just one such place.
export function moved(file,text){
  const lines=file.text.split('\n'),n=text.split('\n').length,first=text.split('\n')[0].trim();
  const found=lines.flatMap((l,i)=>l.trim()===first&&i+n<=lines.length&&quote(file,{from:i+1,to:i+n},()=>{})?.text===text?[i+1]:[]);
  return found.length===1?{text,line:found[0]}:null;
}
