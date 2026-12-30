// Keeps a number between two others.
export function clamp(v,lo,hi){
  return Math.min(hi,Math.max(lo,v));
}
