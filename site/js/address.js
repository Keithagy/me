// The address says what is open, so that it can be sent to someone. Opening something is
// one step in the browser's history. Wandering from there adds none, so going back always
// leads to the water.
export const named=hash=>{try{return decodeURI(hash.slice(1))}catch{return ''}};

// What a piece was called before, and is called now.
const now=new Map([...document.querySelectorAll('article[data-aliases]')].flatMap(a=>a.dataset.aliases.split(' ').map(old=>[old,a.id])));

export const Address=(journey,holds)=>({
  // What a name stands for: which thing, and where in it.
  find(name,page){
    const [first]=name.split(/[/:]/);
    if(now.has(first))name=now.get(first)+name.slice(first.length);
    if(name)for(const [i,h] of holds.entries()){const place=h?.find(name,page);if(place!=null)return [i,place]}
  },
  get now(){return {name:named(location.hash),state:history.state||{}}},
  get opened(){return !!history.state?.open},
  set(way,state=history.state||{}){
    const h=holds[journey.here];
    if(way==='replace'&&!h&&!state.read)state=null;
    history[way+'State'](state&&{...state,page:h?.place},'',h?'#'+encodeURI(h.name):location.pathname+location.search);
  }
});
