// These functions run in the browser. Keep them self-contained. Node strips their types
// before we write them into the document, so neither needs a separate network request.
export function bootstrap() {
  document.documentElement.className = 'scene';
  addEventListener(
    'error',
    () => {
      if (!window.begun) document.documentElement.className = '';
    },
    true,
  );
}
export function reload() {
  new EventSource('/changes').onmessage = () => location.reload();
}
export function inline(fn: () => void) {
  return `<script>(${fn.toString()})();</script>`;
}
