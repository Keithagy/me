// Which things are joined, however long the chain between them.
export function groups(n,pairs){
  const up=Array.from({length:n},(_,i)=>i),top=i=>up[i]===i?i:up[i]=top(up[i]);
  for(const [a,b] of pairs)up[top(a)]=top(b);
  return up.map((_,i)=>top(i));
}
