// The address says what is open, so that it can be sent to someone. Opening something is
// one step in the browser's history. Wandering from there adds none, so going back always
// leads to the water.
import type { Journey } from './journey.ts';
import type { Page, Destination } from './pages/page.ts';

interface HistoryEntry {
  page?: number;
  open?: boolean;
  read?: boolean;
}
function state(): HistoryEntry {
  const value: unknown = history.state;
  if (!value || typeof value !== 'object') return {};
  return {
    open: 'open' in value && value.open === true,
    read: 'read' in value && value.read === true,
    ...('page' in value && typeof value.page === 'number' ? { page: value.page } : {}),
  };
}
export const named = (hash: string) => {
  try {
    return decodeURI(hash.slice(1));
  } catch {
    return '';
  }
};

// What a piece was called before, and is called now.
const now = new Map(
  [...document.querySelectorAll<HTMLElement>('article[data-aliases]')].flatMap((a) =>
    a.dataset.aliases!.split(' ').map((old) => [old, a.id]),
  ),
);

export const Address = (journey: Journey, holds: readonly (Page | null)[]) => ({
  // What a name stands for: which thing, and where in it.
  find(name: string, page?: number): [number, Destination] | undefined {
    const [first] = name.split(/[/:]/);
    if (now.has(first)) name = now.get(first)! + name.slice(first.length);
    if (name)
      for (const [i, h] of holds.entries()) {
        const place = h?.find(name, page);
        if (place != null) return [i, place];
      }
    return undefined;
  },
  get now() {
    return { name: named(location.hash), state: state() };
  },
  get opened() {
    return !!state().open;
  },
  set(way: 'push' | 'replace', next: HistoryEntry | null = state()) {
    const h = holds[journey.here];
    if (way === 'replace' && !h && !next?.read) next = null;
    history[way === 'push' ? 'pushState' : 'replaceState'](
      next && { ...next, page: h?.place },
      '',
      h ? '#' + encodeURI(h.name) : location.pathname + location.search,
    );
  },
});
