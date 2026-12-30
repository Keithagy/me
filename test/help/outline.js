// What is on a page, in words: what is said, in what order, and what is shown, with
// nothing about how. It runs in the browser. Two pages that say the same give the same.
export function outline(root){
  const said=[],INLINE=/^(a|abbr|b|bdi|bdo|br|cite|code|del|dfn|em|i|ins|kbd|mark|q|rp|rt|ruby|s|samp|small|span|strong|sub|sup|time|u|var|wbr|img|input)$/,WRAP=/^(div|section|header|tbody|thead)$/;
  const words=s=>s.replace(/[ \t\r\n]+/g,' ');
  const link=a=>{const to=a.getAttribute('href');return /\/source\//.test(to)?'a file':to};
  function line(node){
    if(node.nodeType===3)return words(node.data);
    if(node.nodeType!==1)return '';
    const tag=node.localName,inside=[...node.childNodes].map(line).join('');
    if(tag==='br')return ' / ';
    if(tag==='img')return `[picture “${node.alt}” ${node.getAttribute('width')||'?'} by ${node.getAttribute('height')||'?'}]`;
    if(tag==='input')return node.checked?'[x]':'[ ]';
    if(tag==='a')return `<${inside}>(${link(node)}${node.title?' “'+node.title+'”':''})`;
    const about=['title','lang','dir','datetime'].filter(k=>node.hasAttribute(k)).map(k=>` ${k} “${node.getAttribute(k)}”`).join('');
    if(tag==='span'&&!about||node.closest('header'))return inside;
    return `<${tag}${about}${inside&&' '+inside}>`;
  }
  function walk(node,depth){
    const put=text=>{if(text.trim())said.push('  '.repeat(depth)+text.trim())},tag=node.localName;
    if(tag==='script'){put('drawn in code: '+node.textContent.trim().split('\n').join('\n'+'  '.repeat(depth+1)));return}
    if(tag==='audio')return put(`[recording “${node.ariaLabel}”]`);
    if(tag==='video')return put(`[film “${node.ariaLabel}” ${node.getAttribute('width')} by ${node.getAttribute('height')}${node.hasAttribute('data-silent')?', silent':''}]`);
    if(tag==='pre')return put(`code${node.dataset.line?' from line '+node.dataset.line:''}:\n`+node.textContent.split('\n').map(l=>'  '.repeat(depth+1)+l).join('\n'));
    if(/^h\d$/.test(tag))return put((tag==='h3'?'title: ':'heading '+(tag[1]-3)+': ')+[...node.childNodes].map(line).join(''));
    if(tag==='hr')return put('---');
    if(tag==='tr')return put([...node.cells].map(c=>[...c.childNodes].map(line).join('').trim()).join(' | '));
    if(tag==='nav')return put('files: '+[...node.querySelectorAll('a')].map(a=>a.textContent+' ('+a.dataset.lines+')').join(', '));
    const inner=WRAP.test(tag)?depth:depth+1;
    if(!WRAP.test(tag)){
      const more=tag==='article'?` ${node.id}${node.dataset.aliases?', once '+node.dataset.aliases.split(' ').join(' and '):''}${node.dataset.density?', '+node.dataset.density:''}`:tag==='figure'&&node.className?' '+node.className:tag==='ol'&&node.start!==1?' from '+node.start:'';
      said.push('  '.repeat(depth)+tag+more);
    }
    let run='';
    for(const child of node.childNodes){
      if(child.nodeType===3||child.nodeType===1&&INLINE.test(child.localName))run+=line(child);
      else if(child.nodeType===1){said.push(...run.trim()?['  '.repeat(inner)+run.trim()]:[]);run='';walk(child,inner)}
    }
    if(run.trim())said.push('  '.repeat(inner)+run.trim());
  }
  walk(root,0);
  return said.join('\n')+'\n';
}
