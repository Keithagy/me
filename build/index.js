// `npm run build` makes the website once, in dist. `npm run dev` serves it, and makes it
// again on every save.
import {readFile,stat} from 'node:fs/promises';
import {createReadStream,watch} from 'node:fs';
import {createServer} from 'node:http';
import path from 'node:path';
import {build,CONTENT,SITE,DIST} from './site.js';

async function attempt(){
  const start=performance.now();
  try{
    for(const note of await build())console.log('note  '+note);
    console.log(`Built dist in ${((performance.now()-start)/1000).toFixed(1)} s`);
    return true;
  }catch(error){
    console.error('Not built. dist is as it was.\n\n'+(error.expected?error.message:error.stack).split('\n').map(l=>'  '+l).join('\n')+'\n');
    return false;
  }
}

const TYPES={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',svg:'image/svg+xml',woff2:'font/woff2',jpg:'image/jpeg',webp:'image/webp',mp4:'video/mp4',webm:'video/webm',mp3:'audio/mpeg',m4a:'audio/mp4',txt:'text/plain; charset=utf-8'};
async function serve(port){
  // One build at a time, and whatever was saved last is what is seen.
  const open=new Set();
  let soon,busy=false,again=false;
  async function rebuild(){
    if(busy){again=true;return}
    busy=true;
    do{again=false;if(await attempt()&&!again)for(const page of open)page.write('data: changed\n\n')}while(again);
    busy=false;
  }
  for(const dir of [CONTENT,SITE])watch(dir,{recursive:true},()=>{clearTimeout(soon);soon=setTimeout(rebuild,120)});
  await rebuild();

  async function answer(request,response){
    const name=decodeURIComponent(new URL(request.url,'http://x').pathname);
    if(name==='/changes'){
      response.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'}).write('\n');
      open.add(response);request.on('close',()=>open.delete(response));return;
    }
    const file=path.join(DIST,name.endsWith('/')?name+'index.html':name),about=file.startsWith(DIST+path.sep)&&await stat(file).catch(()=>null);
    if(!about?.isFile()){response.writeHead(404).end();return}
    const headers={'Content-Type':TYPES[path.extname(file).slice(1)]||'application/octet-stream','Cache-Control':'no-store','Accept-Ranges':'bytes'};
    if(file.endsWith('.html')){
      response.writeHead(200,headers).end(await readFile(file,'utf8')+"<script>new EventSource('/changes').onmessage=()=>location.reload()</script>");return;
    }
    // Films and recordings are asked for in parts.
    const [,from,to]=request.headers.range?.match(/bytes=(\d*)-(\d*)/)||[],part=from||to,start=from?+from:to?about.size-to:0,end=from&&to?Math.min(+to,about.size-1):about.size-1;
    if(part)headers['Content-Range']=`bytes ${start}-${end}/${about.size}`;
    response.writeHead(part?206:200,{...headers,'Content-Length':end-start+1});
    createReadStream(file,{start,end}).on('error',()=>response.destroy()).pipe(response);
  }
  const server=createServer((request,response)=>answer(request,response).catch(()=>response.destroy()));
  server.on('listening',()=>console.log(`Open http://localhost:${port}. Save something to see it change.`));
  server.on('error',error=>{if(error.code!=='EADDRINUSE')throw error;server.listen(++port,'127.0.0.1')});
  server.listen(port,'127.0.0.1');
}
if(process.argv.includes('--watch'))await serve(4000);
else process.exitCode=await attempt()?0:1;
