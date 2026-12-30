// [1,1,1,2] is three ones and a two.
export function runs(list){
  const out=[];
  for(const v of list)if(out.at(-1)?.[0]===v)out.at(-1)[1]++;else out.push([v,1]);
  return out;
}
