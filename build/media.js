// Pictures, films and recordings, made ready to be published. Slow work is done once for
// each version of a file, however many pages use it, and kept in .cache.
import {readFile,writeFile,mkdir,stat} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {promisify} from 'node:util';
import path from 'node:path';
import sharp from 'sharp';

// Where it is kept. The tests keep theirs elsewhere.
export const cache={dir:path.join(import.meta.dirname,'../.cache')};
const exec=promisify(execFile);
export const run=async(tool,...args)=>(await exec(tool,args,{encoding:'buffer',maxBuffer:Infinity})).stdout;
const smooth=(a,b,v)=>{const x=Math.min(1,Math.max(0,(v-a)/(b-a)));return x*x*(3-2*x)};

// `make` is given a path to write to, without an ending, and returns the ending it chose
// and what else is worth keeping. `recipe` changes whenever `make` does.
const underway=new Map();
function once(source,recipe,make){
  const one=recipe+' '+source;
  if(!underway.has(one))underway.set(one,(async()=>{
    const {size,mtimeMs}=await stat(source),base=path.join(cache.dir,createHash('sha1').update([source,size,mtimeMs,recipe].join()).digest('hex').slice(0,16));
    let made;
    try{made=JSON.parse(await readFile(base+'.json','utf8'))}catch{
      await mkdir(cache.dir,{recursive:true});
      made=await make(base);
      await writeFile(base+'.json',JSON.stringify(made));
    }
    return {base,...made};
  })().finally(()=>underway.delete(one)));
  return underway.get(one);
}
// Encoding takes the whole computer, so it is done one file at a time.
let queue=Promise.resolve();
const inTurn=(source,make)=>base=>queue=queue.catch(()=>{}).then(()=>{console.log('Preparing '+path.basename(source));return make(base)});
const ffmpeg=(...args)=>run('ffmpeg','-v','error','-y',...args),probe=async source=>JSON.parse(await run('ffprobe','-v','error','-show_streams','-show_format','-of','json',source));
const BARE=['-map_metadata','-1','-map_chapters','-1'],FAST=['-movflags','+faststart'],H264=['-c:v','libx264','-pix_fmt','yuv420p'],AAC=['-c:a','aac','-b:a','192k'];

// Photographs are written afresh, so that nothing hidden in them is published, such as
// where they were taken. None is larger than a page can show.
const picture=source=>once(source,'picture 3',async base=>{
  const image=sharp(source,{failOn:'error'}),{format,hasAlpha}=await image.metadata(),png=format==='png',ending=png?'.webp':'.jpg';
  image.autoOrient().resize({width:2048,height:2048,fit:'inside',withoutEnlargement:true}).toColourspace('srgb');
  if(hasAlpha)image.flatten({background:'#0a161d'});
  const {width,height}=await (png?image.webp({quality:92}):image.jpeg({quality:90,mozjpeg:true})).toFile(base+ending);
  // Flat grey pictures are lifted a little, so that they can be made out from across the
  // water. How flat: between its darkest and lightest tenths.
  const {data,info}=await sharp(base+ending).resize({width:256,height:256,fit:'inside'}).greyscale().raw().toBuffer({resolveWithObject:true}),tones=data.filter((_,i)=>i%info.channels===0).sort();
  return {ending,width,height,lift:+(1-smooth(15,60,tones[tones.length*.9|0]-tones[tones.length*.1|0])).toFixed(2)};
});
// On the water the two loose prints are only 384 pixels square. Leave room for the
// middle to be cut out of each, and for the same picture to lie open in the album.
export const print=source=>once(source,'print 2',async base=>{
  const photo=sharp(source),{width,height}=await photo.metadata(),edge=Math.max(640,Math.ceil(384*Math.max(width/height,height/width)));
  if(edge>=Math.max(width,height))return {};
  const ending='.print.jpg';
  const {size}=await photo.resize({width:edge,height:edge,fit:'inside'}).jpeg({quality:90,mozjpeg:true}).toFile(base+ending);
  return size<(await stat(source)).size?{ending}:{};
});
// In the contents of the album a photograph is never more than 230 points across. All of
// them are on one page, and must not stand in the way of the essay that is asked for there.
export const cover=source=>once(source,'cover 1',async base=>{
  const photo=sharp(source),{width,height}=await photo.metadata();
  if(Math.max(width,height)<=480)return {};
  await photo.resize({width:480,height:480,fit:'inside'}).jpeg({quality:84,mozjpeg:true}).toFile(base+'.cover.jpg');
  return {ending:'.cover.jpg'};
});
// Films are only encoded again if a browser could not play them, or they are far larger
// than the television. Either way they lose their metadata. With each goes a still, and a
// few small, silent seconds for the television to play until someone comes close.
const film=source=>once(source,'film 4',inTurn(source,async base=>{
  const {streams,format}=await probe(source),video=streams.find(s=>s.codec_type==='video'),silent=!streams.some(s=>s.codec_type==='audio');
  if(!video)throw Error('there is no picture in it');
  const plays=/\.(mp4|m4v|webm)$/i.test(source)&&/^(h264|vp8|vp9|av1)$/.test(video.codec_name)&&video.pix_fmt==='yuv420p'&&video.width<=1920&&format.bit_rate<12e6;
  const webm=plays&&/\.webm$/i.test(source),ending=webm?'.webm':'.mp4',out=base+ending,from=String(Math.max(0,Math.min(format.duration*.2,format.duration-8)));
  await ffmpeg('-i',source,'-map','0:v:0','-map','0:a:0?',...(plays?['-c','copy']:[...H264,'-crf','19','-preset','slow','-vf',"scale='min(1920,iw)':-2",...AAC]),...BARE,...(webm?[]:FAST),out);
  await ffmpeg('-ss',from,'-i',out,'-t','8','-an','-vf','fps=15,scale=320:-2',...H264,'-crf','30',...BARE,...FAST,base+'.glimpse.mp4');
  await ffmpeg('-ss',from,'-i',out,'-frames:v','1','-q:v','3',base+'.poster.jpg');
  const {width,height}=(await probe(out)).streams.find(s=>s.codec_type==='video');
  return {ending,width,height,silent,also:{glimpse:'.glimpse.mp4',poster:'.poster.jpg'}};
}));
// How loud a recording is, thirty times a second, for the picture that goes with it.
const sound=source=>once(source,'sound 2',inTurn(source,async base=>{
  const plays=/\.(mp3|m4a)$/i.test(source),ending=plays?path.extname(source).toLowerCase():'.m4a';
  await ffmpeg('-i',source,...BARE,'-map','0:a:0',...(plays?['-c','copy']:AAC),base+ending);
  const raw=await run('ffmpeg','-v','error','-i',source,'-f','f32le','-ac','1','-ar','24000','-'),wave=new Float32Array(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length)),levels=[];
  for(let i=0;i<wave.length;i+=800)levels.push(Math.sqrt(wave.subarray(i,i+800).reduce((n,v)=>n+v*v,0)/800));
  const most=levels.reduce((a,b)=>Math.max(a,b),0)||1;
  return {ending,loudness:Buffer.from(levels.map(v=>Math.round(v/most*255))).toString('base64')};
}));

// What kind of thing a file is, by its name, and how it is made ready.
const KINDS=[
  {kind:'picture',is:/\.(jpe?g|png|webp|avif|tiff?|gif|svg)$/i,make:picture},
  {kind:'film',is:/\.(mp4|m4v|mov|webm|mkv|avi)$/i,make:film},
  {kind:'sound',is:/\.(mp3|m4a|aac|wav|aiff?|flac|ogg|opus)$/i,make:sound}
];
export const mediaOf=name=>KINDS.find(k=>k.is.test(name));
