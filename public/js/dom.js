// Tiny DOM helper. Text is always inserted as text, so headlines can't inject HTML.
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') Object.assign(el.style, v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...flat(kids));
  return el;
}
const flat = (kids) => kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false && k !== '');

/** Replace a container's contents without losing keyboard focus on a `data-k` element. */
export function swap(el, ...kids) {
  const key = el.contains(document.activeElement) ? document.activeElement.closest('[data-k]')?.dataset.k : null;
  el.replaceChildren(...flat(kids));
  if (key) el.querySelector(`[data-k="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
}

/** Outside links: only http(s), opened in a new tab without giving that page access to ours. */
export function outside(url, ...kids) {
  const ok = /^https?:\/\//i.test(url ?? '');
  return ok ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, ...kids) : h('span', {}, ...kids);
}

/** Run now, then every `ms` while the tab is visible, until `signal` aborts. */
export function poll(ms, fn, signal) {
  const tick = () => document.visibilityState === 'visible' && fn();
  const id = setInterval(tick, ms);
  document.addEventListener('visibilitychange', tick, { signal });
  signal.addEventListener('abort', () => clearInterval(id));
  return fn();
}
