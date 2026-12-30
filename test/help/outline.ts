// What is on a page, in words: what is said, in what order, and what is shown, with
// nothing about how. It runs in the browser. Two pages that say the same give the same.
export function outlines() {
  function outline(root: HTMLElement) {
    const said: string[] = [],
      INLINE =
        /^(a|abbr|b|bdi|bdo|br|cite|code|del|dfn|em|i|ins|kbd|mark|q|rp|rt|ruby|s|samp|small|span|strong|sub|sup|time|u|var|wbr|img|input)$/,
      WRAP = /^(div|section|header|tbody|thead)$/;
    const words = (s: string) => s.replace(/[ \t\r\n]+/g, ' ');
    const link = (a: HTMLAnchorElement) => {
      const to = a.getAttribute('href') ?? '';
      return /\/source\//.test(to) ? 'a file' : to;
    };
    function line(node: Node): string {
      if (node instanceof Text) return words(node.data);
      if (!(node instanceof HTMLElement)) return '';
      const tag = node.localName,
        inside = [...node.childNodes].map(line).join('');
      if (tag === 'br') return ' / ';
      if (node instanceof HTMLImageElement)
        return `[picture “${node.alt}” ${node.getAttribute('width') || '?'} by ${node.getAttribute('height') || '?'}]`;
      if (node instanceof HTMLInputElement) return node.checked ? '[x]' : '[ ]';
      if (node instanceof HTMLAnchorElement)
        return `<${inside}>(${link(node)}${node.title ? ' “' + node.title + '”' : ''})`;
      const about = ['title', 'lang', 'dir', 'datetime']
        .filter((k) => node.hasAttribute(k))
        .map((k) => ` ${k} “${node.getAttribute(k)}”`)
        .join('');
      if ((tag === 'span' && !about) || node.closest('header')) return inside;
      return `<${tag}${about}${inside && ' ' + inside}>`;
    }
    function walk(node: Node, depth: number) {
      if (!(node instanceof HTMLElement)) return;
      const put = (text: string) => {
          if (text.trim()) said.push('  '.repeat(depth) + text.trim());
        },
        tag = node.localName;
      if (tag === 'script') {
        put(
          'drawn in code: ' +
            node.textContent
              .trim()
              .split('\n')
              .join('\n' + '  '.repeat(depth + 1)),
        );
        return;
      }
      if (tag === 'audio') return put(`[recording “${node.ariaLabel}”]`);
      if (tag === 'video')
        return put(
          `[film “${node.ariaLabel}” ${node.getAttribute('width')} by ${node.getAttribute('height')}${node.hasAttribute('data-silent') ? ', silent' : ''}]`,
        );
      if (tag === 'pre')
        return put(
          `code${node.dataset.line ? ' from line ' + node.dataset.line : ''}:\n` +
            node.textContent
              .split('\n')
              .map((l) => '  '.repeat(depth + 1) + l)
              .join('\n'),
        );
      if (/^h\d$/.test(tag))
        return put(
          (tag === 'h3' ? 'title: ' : 'heading ' + (Number(tag[1]) - 3) + ': ') +
            [...node.childNodes].map(line).join(''),
        );
      if (tag === 'hr') return put('---');
      if (node instanceof HTMLTableRowElement)
        return put([...node.cells].map((c) => [...c.childNodes].map(line).join('').trim()).join(' | '));
      if (tag === 'nav')
        return put(
          'files: ' +
            [...node.querySelectorAll('a')]
              .map((a) => a.textContent + ' (' + a.dataset.lines + ')')
              .join(', '),
        );
      const inner = WRAP.test(tag) ? depth : depth + 1;
      if (!WRAP.test(tag)) {
        const more =
          tag === 'article'
            ? ` ${node.id}${node.dataset.aliases ? ', once ' + node.dataset.aliases.split(' ').join(' and ') : ''}${node.dataset.density ? ', ' + node.dataset.density : ''}`
            : tag === 'figure' && node.className
              ? ' ' + node.className
              : node instanceof HTMLOListElement && node.start !== 1
                ? ' from ' + node.start
                : '';
        said.push('  '.repeat(depth) + tag + more);
      }
      let run = '';
      for (const child of node.childNodes) {
        if (child instanceof Text || (child instanceof HTMLElement && INLINE.test(child.localName)))
          run += line(child);
        else if (child instanceof HTMLElement) {
          said.push(...(run.trim() ? ['  '.repeat(inner) + run.trim()] : []));
          run = '';
          walk(child, inner);
        }
      }
      if (run.trim()) said.push('  '.repeat(inner) + run.trim());
    }
    walk(root, 0);
    return said.join('\n') + '\n';
  }
  return Object.fromEntries(
    [...document.querySelectorAll('article')].map((a) => [a.id, outline(a)] as const),
  );
}
