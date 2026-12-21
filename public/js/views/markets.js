import { h, swap, poll } from '../dom.js';
import { getJson } from '../api.js';
import { price, big, times, count } from '../format.js';
import { move } from '../ticket.js';

const PAGE = 50;
const LISTS = [
  { id: 'active', name: 'Most traded', sort: 'dollarVolume', dir: 'desc', liquid: false },
  { id: 'up', name: 'Biggest gains', sort: 'change', dir: 'desc', liquid: true },
  { id: 'down', name: 'Biggest drops', sort: 'change', dir: 'asc', liquid: true },
  { id: 'volume', name: 'Unusual volume', sort: 'rvol', dir: 'desc', liquid: true },
];
const COLS = {
  stock: [['price', 'Price'], ['change', 'Today'], ['gap', 'Gap at open'], ['rvol', 'Volume vs normal'], ['dollarVolume', 'Traded today']],
  crypto: [['price', 'Price'], ['change', '24 hours'], ['change7d', '7 days'], ['rvol', 'Volume vs normal'], ['dollarVolume', 'Traded in 24h'], ['marketCap', 'Market value']],
};
const SORTABLE = new Set(['price', 'change', 'gap', 'rvol', 'dollarVolume', 'marketCap']);
const MIN_LIQUID = { stock: 5_000_000, crypto: 1_000_000 };

export default async function markets(root, [kind], signal) {
  const overview = await getJson('overview', signal);
  const asset = kind === 'crypto' || kind === 'stock' ? kind : overview.connected.stocks ? 'stock' : 'crypto';
  const state = { ...LISTS[0], q: '', offset: 0, all: false };
  const tools = h('div', { class: 'tools' });
  const table = h('div');
  root.append(
    h('header', { class: 'page' }, h('h1', {}, 'Markets'),
      h('div', { class: 'tabs' }, [['stock', 'Stocks'], ['crypto', 'Crypto']].map(([id, name]) => h('a', { href: `#/markets/${id}`, 'aria-current': id === asset ? 'page' : null }, name)))),
    tools, table);

  if (asset === 'stock' && !overview.connected.stocks) {
    table.append(h('p', { class: 'notice' }, h('strong', {}, 'Stocks are not connected yet. '), 'A free Alpaca key adds live prices for every US stock. ', h('a', { href: '#/settings' }, 'Connect stocks')));
    return;
  }

  const load = async () => {
    const q = new URLSearchParams({ asset, q: state.q, sort: state.sort, dir: state.dir, offset: state.offset, limit: PAGE });
    // Tiny, barely traded names swing wildly on a few orders. Leave them out unless asked for.
    if (state.liquid && !state.all && !state.q) q.set('minDollarVolume', MIN_LIQUID[asset]);
    try {
      const data = await getJson(`market?${q}`, signal);
      swap(table, grid(data));
    } catch (err) {
      if (err.name !== 'AbortError') swap(table, h('p', { class: 'notice' }, err.message));
    }
  };
  const set = (patch) => {
    Object.assign(state, { offset: 0 }, patch);
    drawTools();
    load();
  };

  let timer;
  const search = h('input', { type: 'search', placeholder: asset === 'stock' ? 'Filter by ticker or company' : 'Filter by coin', 'aria-label': 'Filter the list', oninput: (e) => { clearTimeout(timer); timer = setTimeout(() => set({ q: e.target.value }), 200); } });
  const chips = h('div', { class: 'chips' });
  const liquid = h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e) => set({ all: e.target.checked }) }), 'Include thinly traded');
  tools.append(chips, search, liquid);
  const drawTools = () => {
    swap(chips, LISTS.map((l) => h('button', { type: 'button', 'data-k': l.id, 'aria-pressed': String(l.id === state.id), onclick: () => set(l) }, l.name)));
    liquid.hidden = !state.liquid;
  };
  drawTools();

  const header = ([key, name]) => {
    if (!SORTABLE.has(key)) return h('th', { class: 'num' }, name);
    const on = state.sort === key;
    return h('th', { class: 'num', 'aria-sort': on ? (state.dir === 'desc' ? 'descending' : 'ascending') : null },
      h('button', { type: 'button', 'data-k': `sort:${key}`, onclick: () => set({ id: null, liquid: ['change', 'rvol', 'gap'].includes(key), sort: key, dir: on && state.dir === 'desc' ? 'asc' : 'desc' }) }, name, on ? (state.dir === 'desc' ? ' ↓' : ' ↑') : ''));
  };
  const cell = (r, key) => {
    if (['change', 'change7d', 'gap'].includes(key)) return move(r[key]);
    if (key === 'price') return price(r.price);
    if (key === 'rvol') return times(r.rvol);
    if (key === 'dollarVolume' && asset === 'crypto') return big(r.worldVolume ?? r.dollarVolume);
    return big(r[key]);
  };
  const grid = ({ total, rows }) => {
    if (!rows.length) return h('p', { class: 'notice' }, state.q ? `Nothing matches "${state.q}".` : 'Prices are still loading. This page updates by itself.');
    const cols = COLS[asset];
    return h('div', {},
      h('div', { class: 'scroll' }, h('table', { class: 'market' },
        h('thead', {}, h('tr', {}, h('th', {}, asset === 'stock' ? 'Stock' : 'Coin'), cols.map(header))),
        h('tbody', {}, rows.map((r) => h('tr', {},
          h('th', { scope: 'row' }, h('a', { href: `#/asset/${asset}/${encodeURIComponent(r.id)}`, 'data-k': `row:${r.id}` }, r.symbol), h('small', {}, r.name)),
          cols.map(([key]) => h('td', { class: 'num' }, cell(r, key)))))))),
      h('div', { class: 'pager' },
        h('button', { type: 'button', 'data-k': 'prev', disabled: !state.offset, onclick: () => { state.offset -= PAGE; load(); } }, 'Previous'),
        h('span', {}, `${count(state.offset + 1)} to ${count(state.offset + rows.length)} of ${count(total)}`),
        h('button', { type: 'button', 'data-k': 'next', disabled: state.offset + PAGE >= total, onclick: () => { state.offset += PAGE; load(); } }, 'Next')));
  };
  await poll(15_000, load, signal);
}
