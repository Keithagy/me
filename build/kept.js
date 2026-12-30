// What a piece showed of its program when that was last there. A program can be moved,
// rewritten or lost years after it was written about, and the piece is not to change or
// break because of it. It lies beside the writing, and belongs with it.
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {run} from './media.js';

const place=(work,slug)=>path.join(path.dirname(work.file),work.own?'.kept.json':`.${slug}.kept.json`);
const lines=text=>text.split('\n'),text=lines=>lines.join('\n');
const repository=dir=>run('git','-C',dir,'rev-parse','--show-toplevel').then(b=>b.toString().trim(),()=>null);

// Gives the quotations, by how they are written, and the files, or null if there is nothing.
export async function recall(work){
  // Under another name if the piece had one.
  for(const slug of [work.slug,...work.aliases]){
    const file=place(work,slug),said=await readFile(file,'utf8').catch(()=>null);
    if(said===null)continue;
    try{
      const {quotes,files}=JSON.parse(said);
      return {quotes:new Map(Object.entries(quotes).map(([k,q])=>[k,{name:q.name,line:q.line,text:text(q.text)}])),files:files&&Object.entries(files).map(([name,l])=>({name,text:text(l)}))};
    }catch{work.complain(`${path.basename(file)}, beside it, cannot be read. Bring back an earlier version of it. If the program is still there it can also be deleted.`);return null}
  }
  return null;
}
// Files that lie in the same repository as the writing come along with it anyway. `asked` is
// what git has said already, by folder.
export async function remember(work,files,quotes,asked){
  const within=dir=>{if(!asked.has(dir))asked.set(dir,repository(dir));return asked.get(dir)};
  const root=work.root,apart=root?await Promise.all([root,path.dirname(work.file)].map(within)).then(([a,b])=>!a||a!==b):true;
  const all=pairs=>Object.fromEntries(pairs),keep={
    'what this is':`What ${path.basename(work.file)} shows of its program. It is used if the program moves, changes or is lost. Keep it with the writing.`,
    quotes:all([...quotes].map(([k,q])=>[k,{name:q.name,line:q.line,text:lines(q.text)}])),
    ...(apart&&files.length?{files:all(files.map(f=>[f.name,lines(f.text)]))}:{})
  };
  const file=place(work,work.slug),said=JSON.stringify(keep,null,1)+'\n';
  if(await readFile(file,'utf8').catch(()=>null)!==said)await writeFile(file,said);
}
