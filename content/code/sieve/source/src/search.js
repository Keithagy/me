// Where a value is in a sorted list, or where it would go.
export function search(list,value){
  let lo=0,hi=list.length;
  while(lo<hi){
    const mid=lo+hi>>1;
    if(list[mid]<value)lo=mid+1;else hi=mid;
  }
  return lo;
}
