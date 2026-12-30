// What the four kinds of page have in common. Each file here makes one kind out of its
// section of the page, as ordinary HTML styled in style.css, and gives back:
//   el, scroller      what is laid over the thing, and the part of it that scrolls
//   name, find(name)  the address of what is open, and the place an address stands for
//   go(place)         opens it there
//   step(by)          one page on, or back, where there are pages. Says whether there was one.
//   size(w,h,narrow)  how large it is
//   tick(dt,still)    whatever moves by itself
//   print()           prints it onto its thing, where that is not done for each page
// It is given a `host` to ask and tell:
//   here()            whether someone has come to it, or is on the way
//   facing()          whether they are standing in front of it, still
//   calm()            whether they have asked for less motion
//   hide(), show()    takes the page off its print, to move the print, and puts it back
//   moved()           what is open has changed
//   changed()         it looks different, and should be printed again
export const make=(tag,name='',html='')=>Object.assign(document.createElement(tag),{className:name,innerHTML:html});
export const px=v=>v.toFixed(2)+'px';
export const safe=s=>s.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
export const title=article=>article.querySelector('h3')?.textContent||article.id;

// WebGL may not read a file next to a page that was opened from a folder, so there each one
// arrives inside a script instead, which hands it over by calling `carry`.
const waiting=new Map();
window.carry=(src,data)=>waiting.get(src)?.done(data);
export function source(src){
  if(location.protocol!=='file:')return Promise.resolve(src);
  if(!waiting.has(src)){
    const one={},script=Object.assign(document.createElement('script'),{src:src+'.js'});
    one.here=new Promise((done,fail)=>{one.done=done;script.onerror=()=>fail(Error('Could not read '+src))}).finally(()=>{waiting.delete(src);script.remove()});
    waiting.set(src,one);document.head.append(script);
  }
  return waiting.get(src).here;
}
// A copy to lay out. Its pictures wait until they are nearly in sight.
export function copy(el){
  const c=el.cloneNode(true);
  c.removeAttribute('id');
  for(const n of c.querySelectorAll('[id]'))n.removeAttribute('id');
  for(const n of c.querySelectorAll('img')){n.dataset.src=n.getAttribute('src');n.removeAttribute('src');n.removeAttribute('loading')}
  return c;
}
export const load=img=>img.ready??=source(img.dataset.src).then(src=>{img.src=src;return img.decode()}).catch(()=>{});
