// A list that forgets its oldest when it is full.
export class Ring{
  constructor(size){this.at=0;this.kept=new Array(size).fill(null)}
  push(v){this.kept[this.at++%this.kept.length]=v}
  all(){return this.kept.map((_,i)=>this.kept[(this.at+i)%this.kept.length]).filter(v=>v!==null)}
}
