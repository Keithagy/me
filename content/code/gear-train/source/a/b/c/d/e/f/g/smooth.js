// Each value, as the middle of those round it.
export function smooth(list,by=2){
  return list.map((_,i)=>{
    const near=list.slice(Math.max(0,i-by),i+by+1);
    return near.reduce((a,b)=>a+b,0)/near.length;
  });
}
