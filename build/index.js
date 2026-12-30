// `npm run build` makes the website once, in dist. `npm run dev` serves it, and makes it
// again on every save.
import {watch} from 'node:fs';
import {serverFor} from './server.js';
import {build,CONTENT,SITE,DIST} from './site.js';

async function attempt(){
  const start=performance.now();
  try{
    for(const note of await build({portable:!process.argv.includes('--web')}))console.log('note  '+note);
    console.log(`Built dist in ${((performance.now()-start)/1000).toFixed(1)} s`);
    return true;
  }catch(error){
    console.error('Not built. dist is as it was.\n\n'+(error.expected?error.message:error.stack).split('\n').map(l=>'  '+l).join('\n')+'\n');
    return false;
  }
}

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
  for(const dir of [CONTENT,SITE])watch(dir,{recursive:true},(_,name)=>{if(/\.kept\.json$/.test(name||''))return;clearTimeout(soon);soon=setTimeout(rebuild,120)});
  await rebuild();

  const server=serverFor(DIST,open);
  server.on('listening',()=>console.log(`Open http://localhost:${port}. Save something to see it change.`));
  server.on('error',error=>{if(error.code!=='EADDRINUSE')throw error;server.listen(++port,'127.0.0.1')});
  server.listen(port,'127.0.0.1');
}
if(process.argv.includes('--watch'))await serve(4000);
else process.exitCode=await attempt()?0:1;
