import { h, swap, poll, outside } from '../dom.js';
import { getJson } from '../api.js';
import { ago } from '../format.js';
import { events } from './today.js';

const TOPICS = [[null, 'Everything'], ['crypto', 'Crypto'], ['stocks', 'Stocks'], ['market', 'Economy']];

function effect(n) {
  if (!n.tone) return n.read ? h('span', { class: 'effect flat' }, 'Could go either way') : null;
  const up = n.tone === 'up';
  return h('span', { class: `effect ${up ? 'up' : 'down'}` }, up ? '▲ Likely up' : '▼ Likely down', n.read?.strength === 'high' ? ', big' : '');
}

export function story(n) {
  return h('li', {},
    h('div', { class: 'meta' }, h('span', {}, n.source), h('time', { datetime: new Date(n.time).toISOString() }, ago(n.time)), effect(n)),
    h('h3', {}, outside(n.url, n.title)),
    n.read?.why ? h('p', {}, n.read.why) : n.tone ? h('p', { class: 'hint' }, 'Direction guessed from the wording. Read the story before acting on it.') : null,
    n.symbols.length ? h('div', { class: 'syms' }, n.symbols.slice(0, 8).map((s) => h('a', { href: `#/asset/${n.topic === 'crypto' ? 'crypto' : 'stock'}/${encodeURIComponent(s)}`, 'data-k': `${n.id}:${s}` }, s))) : null);
}

export default async function newsView(root, _args, signal) {
  const state = { topic: null, q: '' };
  const chips = h('div', { class: 'chips' });
  const list = h('div');
  const side = h('div');
  let timer;
  root.append(
    h('header', { class: 'page' }, h('h1', {}, 'News')),
    h('div', { class: 'tools' }, chips, h('input', { type: 'search', placeholder: 'Search headlines', 'aria-label': 'Search headlines', oninput: (e) => { clearTimeout(timer); timer = setTimeout(() => { state.q = e.target.value; load(); }, 200); } })),
    h('div', { class: 'split' }, list, side));
  const drawChips = () => swap(chips, TOPICS.map(([id, name]) => h('button', { type: 'button', 'data-k': String(id), 'aria-pressed': String(id === state.topic), onclick: () => { state.topic = id; drawChips(); load(); } }, name)));
  drawChips();

  const load = async () => {
    const q = new URLSearchParams();
    if (state.topic) q.set('topic', state.topic);
    if (state.q) q.set('q', state.q);
    try {
      const d = await getJson(`news?${q}`, signal);
      swap(list, d.items.length ? h('ul', { class: 'stories' }, d.items.map(story)) : h('p', { class: 'notice' }, state.q ? `No headlines mention "${state.q}".` : 'No headlines yet. This page updates by itself.'));
      swap(side, events(d.events), halts(d.halts));
    } catch (err) {
      if (err.name !== 'AbortError') swap(list, h('p', { class: 'notice' }, err.message));
    }
  };
  await poll(60_000, load, signal);
}

function halts(list) {
  if (!list.length) return null;
  return h('section', {},
    h('h2', {}, 'Stocks halted today'),
    h('p', {}, 'You cannot get out during a halt, and prices often jump when trading restarts.'),
    h('ul', { class: 'events' }, list.slice(0, 15).map((x) => h('li', {}, h('time', {}, `${x.time.slice(0, 5)} ET`), h('b', {}, x.symbol), h('span', {}, x.reason, x.resumes ? `, back at ${x.resumes.slice(0, 5)}` : '')))));
}
