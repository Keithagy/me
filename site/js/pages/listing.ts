// A piece of source, with numbered lines and a few colours: what is said about it, what is
// in quotes, what is a number, what does something. It knows no language well, and all of
// them a little.
import { make, safe } from './page.ts';

const WORDS =
  /^(abstract|and|as|assert|async|await|break|case|catch|class|const|continue|def|default|defer|del|do|elif|else|enum|except|export|extends|extern|finally|fn|for|from|func|function|global|go|goto|if|impl|import|in|include|instanceof|interface|is|lambda|let|loop|match|mod|module|mut|namespace|new|not|null|or|package|pass|private|protected|pub|public|raise|return|select|self|static|struct|super|switch|template|this|throw|trait|try|type|typedef|typeof|union|unsafe|use|using|var|void|where|while|with|yield|true|false|None|True|False|nil|uniform|varying|attribute|layout|vec[234]|mat[34]|float|int|uint|bool|char|double|long|short|unsigned|string|str)$/;
const HASHED =
    /\.(py|sh|bash|zsh|rb|ya?ml|toml|conf|pl|r|jl|mk|gitignore|cfg)$|(^|\/)(Makefile|Dockerfile)$/i,
  PLAIN = /\.(md|txt|csv)$/i,
  MARKED = /\.(html?|svg|xml|css|json)$/i;

function coloured(text: string, name: string) {
  const lines: string[][] = [[]],
    put = (piece: string, kind?: string) =>
      piece.split('\n').forEach((part, i) => {
        if (i) lines.push([]);
        if (part) lines.at(-1)!.push(kind ? `<${kind}>${safe(part)}</${kind}>` : safe(part));
      });
  const done = () => lines.map((l) => l.join(''));
  if (PLAIN.test(name)) {
    put(text);
    return done();
  }
  const note = HASHED.test(name)
    ? '"""[\\s\\S]*?"""|#[^\\n]*'
    : MARKED.test(name)
      ? '<!--[\\s\\S]*?-->|\\/\\*[\\s\\S]*?\\*\\/'
      : '\\/\\*[\\s\\S]*?\\*\\/|\\/\\/[^\\n]*|<!--[\\s\\S]*?-->';
  const token = RegExp(
    `(${note})|(\`(?:\\\\[\\s\\S]|[^\\\\\`])*\`|"(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])*')|\\b(\\d[\\w.]*|\\.\\d+)|([A-Za-z_$][\\w$]*)(\\s*\\()?`,
    'g',
  );
  let end = 0;
  for (const m of text.matchAll(token)) {
    const [, said, quoted, number, word, call] = m;
    put(text.slice(end, m.index));
    end = m.index + m[0].length;
    if (said) put(said, 'i');
    else if (quoted) put(quoted, quoted.includes('\n') ? '' : 'q');
    else if (number) put(number, 'u');
    else {
      put(word, WORDS.test(word) ? 'b' : call ? 's' : '');
      if (call) put(call);
    }
  }
  put(text.slice(end));
  return done();
}
// In bunches of lines, so that a long file costs no more than a short one. `from` is the
// number of the first line, or 0 for none.
const BUNCH = 40;
export function listing(text: string, name: string, from = 1) {
  const lines = coloured(text, name),
    el = make('div', 'listing'),
    write = (b: HTMLElement) => {
      const i = Number(b.dataset.from);
      b.innerHTML = lines
        .slice(i, i + BUNCH)
        .map((l, k) => {
          const deep = l.match(/^ */)![0].length;
          return `<div data-n="${from + i + k}">${from ? `<small>${from + i + k}</small>` : ''}<code style="--in:${deep}">${l.slice(deep) || ' '}</code></div>`;
        })
        .join('');
    };
  // The longest are only written out where you are.
  const near =
    lines.length > 3000 &&
    new IntersectionObserver(
      (all) => {
        for (const { target: b, isIntersecting } of all)
          if (!isIntersecting) b.textContent = '';
          else if (!b.firstChild && b instanceof HTMLElement) write(b);
      },
      { rootMargin: '1200px' },
    );
  for (let i = 0; i < lines.length; i += BUNCH) {
    const b = make('div', 'bunch');
    b.style.setProperty('--n', String(Math.min(BUNCH, lines.length - i)));
    b.dataset.from = String(i);
    if (near) {
      b.classList.add('held-open');
      near.observe(b);
    } else write(b);
    el.append(b);
  }
  // The line with this number, written out if it is not yet.
  const line = (n: number) => {
    const b = el.children[Math.floor((n - from) / BUNCH)];
    if (b instanceof HTMLElement && !b.firstChild) write(b);
    return el.querySelector(`[data-n="${n}"]`);
  };
  return Object.assign(el, { line });
}
