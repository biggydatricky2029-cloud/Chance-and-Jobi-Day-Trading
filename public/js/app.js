import { h, swap, poll } from './dom.js';
import { getJson, sendJson } from './api.js';
import { price } from './format.js';
import { move } from './ticket.js';
import { mountChat, openChat, setConnected } from './chat.js';
import today from './views/today.js';
import markets from './views/markets.js';
import asset from './views/asset.js';
import news from './views/news.js';
import record from './views/record.js';
import learn from './views/learn.js';
import settings from './views/settings.js';

const views = { today, markets, asset, news, record, learn, settings };
const titles = { today: 'Today', markets: 'Markets', asset: 'Chart', news: 'News', record: 'Record', learn: 'Playbook', settings: 'Settings' };
const main = document.getElementById('main');

// ---------------------------------------------------------------- pages

let current = null;
async function navigate() {
  const [name = 'today', ...args] = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const view = Object.hasOwn(views, name) ? name : 'today';
  current?.abort();
  current = new AbortController();
  const { signal } = current;
  document.title = `${titles[view]} | Chance & Jobi's Trading Desk`;
  for (const a of document.querySelectorAll('.nav a, .gear')) {
    const on = a.hash === `#/${view === 'asset' ? 'markets' : view}`;
    on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  }
  const root = h('div', { class: `view ${view}` });
  main.replaceChildren(root);
  scrollTo(0, 0);
  const slow = setTimeout(() => root.childElementCount || root.append(h('p', { class: 'hint' }, 'Loading')), 300);
  try {
    await views[view](root, args, signal);
  } catch (err) {
    if (!signal.aborted) root.append(h('p', { class: 'notice' }, err.message, ' ', h('a', { href: '#/today' }, 'Go to Today')));
  } finally {
    clearTimeout(slow);
    if (root.childElementCount > 1 && root.firstElementChild.textContent === 'Loading') root.firstElementChild.remove();
  }
}
addEventListener('hashchange', navigate);

// ---------------------------------------------------------------- market strip

const tape = document.querySelector('.tape');
function drawTape(o) {
  const down = Object.entries(o.health).filter(([, x]) => !x.ok).length;
  swap(tape,
    h('span', { class: `phase ${o.status.phase === 'closed' || o.status.phase === 'after-hours' ? '' : 'live'}` }, o.status.label),
    o.tickers.map((t) => h('a', { href: `#/asset/${t.asset}/${encodeURIComponent(t.id)}`, 'data-k': t.id }, h('b', {}, t.symbol), ' ', price(t.price), ' ', move(t.change))),
    down ? h('a', { href: '#/settings', 'data-k': 'health' }, `${down} data ${down === 1 ? 'feed is' : 'feeds are'} down`) : null);
}

// ---------------------------------------------------------------- search

const form = document.querySelector('.search');
const box = document.getElementById('q');
const results = form.querySelector('.results');
let timer;
const hide = () => { results.hidden = true; };
async function lookUp() {
  const q = box.value.trim();
  if (!q) return hide();
  const ask = (kind) => getJson(`market?${new URLSearchParams({ asset: kind, q, limit: 5 })}`);
  try {
    const [s, c] = await Promise.all([ask('stock'), ask('crypto')]);
    if (box.value.trim() !== q) return undefined;
    const exact = (r) => r.symbol.toLowerCase() === q.toLowerCase();
    const rows = [...s.rows, ...c.rows].sort((a, b) => exact(b) - exact(a)).slice(0, 8);
    swap(results, rows.length
      ? rows.map((r) => h('a', { href: `#/asset/${r.asset}/${encodeURIComponent(r.id)}`, onclick: () => { hide(); box.value = ''; } }, h('b', {}, r.symbol), h('span', {}, r.name), move(r.change)))
      : h('p', {}, `Nothing called "${q}".`));
    results.hidden = false;
  } catch { hide(); }
  return undefined;
}
box.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(lookUp, 150); });
form.addEventListener('submit', async (e) => { e.preventDefault(); clearTimeout(timer); await lookUp(); results.querySelector('a')?.click(); });
form.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') return hide();
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return undefined;
  const items = [box, ...results.querySelectorAll('a')];
  const next = items[items.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1)];
  if (next) { e.preventDefault(); next.focus(); }
  return undefined;
});
form.addEventListener('focusout', (e) => form.contains(e.relatedTarget) || setTimeout(hide, 150));

// ---------------------------------------------------------------- sign in

document.addEventListener('signin', () => {
  if (document.querySelector('.signin')) return;
  current?.abort();
  const error = h('p', { role: 'alert' });
  const password = h('input', { type: 'password', autocomplete: 'current-password', required: true });
  document.body.replaceChildren(h('form', { class: 'signin', onsubmit: async (e) => {
    e.preventDefault();
    try {
      await sendJson('login', { password: password.value });
      location.reload();
    } catch (err) { error.textContent = err.message; }
  } }, h('h1', {}, "Chance & Jobi's Trading Desk"), h('label', {}, 'Password', password), h('button', { type: 'submit' }, 'Sign in'), error));
  password.focus();
});

// ---------------------------------------------------------------- start

mountChat(document.querySelector('.chat'));
document.querySelector('.open-chat').addEventListener('click', openChat);
navigate();
poll(15_000, async () => {
  try {
    const o = await getJson('overview');
    drawTape(o);
    setConnected(o.connected.ai);
  } catch (err) {
    if (err.status !== 401) swap(tape, h('span', {}, err.message));
  }
}, new AbortController().signal);
