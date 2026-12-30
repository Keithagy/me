// Lines like name = value, and nothing else.
export function read(text){
  const found={};
  for(const line of text.split("\n")){
    const [,name,value]=line.match(/^\s*(\w+)\s*=\s*(.*?)\s*$/)||[];
    if(name)found[name]=value;
  }
  return found;
}
