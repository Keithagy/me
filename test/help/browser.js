// Opens the test website the way someone would, from its folder. The clock is held, so
// that nothing depends on how busy the computer is: time passes when a test says so.
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {chromium} from 'playwright-core';
import {build} from '../../build/site.js';
import {content} from './content.js';

export async function website(){
  const dir=await mkdtemp(path.join(tmpdir(),'in-passing-')),dist=path.join(dir,'dist');
  await build({content:await content(path.join(dir,'content')),dist});
  const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']});
  return {dist,browser,close:async()=>{await browser.close();await rm(dir,{recursive:true})},
    async open({hash='',at='water',plain=false,...options}={}){
      const context=await browser.newContext({viewport:{width:1280,height:800},...options}),page=await context.newPage(),errors=[];
      page.on('pageerror',e=>errors.push(e.stack));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
      if(plain)await page.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...a){return kind==='webgl2'?null:get.call(this,kind,...a)}});
      await page.goto('file://'+dist+'/index.html'+hash);
      const ready=()=>page.waitForFunction(()=>window.begun||!document.documentElement.className);
      const self={page,errors,
        // So many seconds go by. One long enough for any passage, and any page to turn.
        run:(seconds=3.4)=>page.evaluate(async s=>{await new Promise(requestAnimationFrame);estuary.run(s);estuary.look()},seconds),
        async ready(){await ready();if(!plain){await page.evaluate(()=>estuary.hold());await self.run(.1)}},
        async walk(share){await page.evaluate(s=>scrollTo(0,s*(document.documentElement.scrollHeight-innerHeight)),share);await self.run(5)},
        // Where everything is: which thing is open, under what address, and whether its page is there.
        now:()=>page.evaluate(()=>{const {journey:{here,passage},holds}=estuary.site;return {here,moving:!!passage,over:estuary.over,name:holds[here]?.name||'',hash:decodeURI(location.hash)}}),
        // Somewhere on a thing where a mouse can press it.
        spot:i=>page.evaluate(i=>{for(let y=6;y<innerHeight;y+=6)for(let x=6;x<innerWidth;x+=6)if([[0,0],[9,3],[-9,5]].every(([a,b])=>estuary.hand.pick(x+a,y+b,0)===i)&&document.elementFromPoint(x,y)?.localName==='main')return [x,y];return null},i),
        async press(i){const p=await self.spot(i);if(!p)throw Error('There is nowhere to press '+i);await page.mouse.click(...p);await self.run()},
        done:()=>context.close()
      };
      await self.ready();
      if(at==='water'&&!hash&&!plain)await self.walk(1);
      return self;
    }
  };
}
