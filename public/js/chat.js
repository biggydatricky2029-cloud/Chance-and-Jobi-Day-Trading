import { h, swap } from './dom.js';
import { api, sendJson } from './api.js';
import { getPrefs } from './prefs.js';
import { markdown } from './md.js';

const KEY = 'desk.chat';
const STARTERS = ['What are the best trades right now?', 'Make me a plan for tomorrow, step by step', 'Why is Bitcoin moving today?', 'How do I set a stop-loss? Use my account size'];

const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
let chat = { id: newId(), messages: [] }; // messages: { who: 'you' | 'coach', text, error? }
try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  if (saved?.id && Array.isArray(saved.messages)) chat = saved;
} catch { /* start fresh */ }
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ id: chat.id, messages: chat.messages.slice(-60) }));
  } catch { /* storage full or blocked: the chat still works until the page closes */ }
};

let panel;
let log;
let input;
let send;
let connected = true;
let answering = false;
let opener = null;

export function mountChat(el) {
  panel = el;
  log = h('div', { class: 'log', role: 'log', 'aria-live': 'polite', tabindex: '0', 'aria-label': 'Conversation' });
  input = h('textarea', { rows: 2, maxlength: '8000', placeholder: 'Ask anything about trading', 'aria-label': 'Your question', onkeydown: (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      submit();
    }
  } });
  send = h('button', { type: 'submit' }, 'Send');
  panel.append(
    h('header', {}, h('h2', {}, 'Coach'),
      h('button', { type: 'button', class: 'quiet', onclick: reset }, 'New chat'),
      h('button', { type: 'button', class: 'quiet close', onclick: closeChat }, 'Close')),
    log,
    h('form', { onsubmit: (e) => { e.preventDefault(); answering ? stop() : submit(); } }, input, send));
  panel.addEventListener('keydown', (e) => e.key === 'Escape' && closeChat());
  draw();
}

export function setConnected(on) {
  if (on === connected) return;
  connected = on;
  draw();
}

export function openChat() {
  if (!panel.classList.contains('open')) opener = document.activeElement;
  panel.classList.add('open');
  document.body.classList.add('chat-open');
  input.focus();
}
function closeChat() {
  if (!panel.classList.contains('open')) return;
  panel.classList.remove('open');
  document.body.classList.remove('chat-open');
  opener?.focus?.();
}

/** Used by "Ask the coach" buttons around the site. */
export function askCoach(text) {
  openChat();
  if (!connected) return;
  if (answering) input.value = text;
  else submit(text);
}

function reset() {
  if (answering) stop();
  chat = { id: newId(), messages: [] };
  save();
  draw();
  input.focus();
}

const stop = () => sendJson('chat/stop', { id: chat.id }).catch(() => {});

function bubble(m) {
  if (m.who === 'you') return h('div', { class: 'msg you' }, h('span', { class: 'sr' }, 'You: '), m.text);
  return h('div', { class: `msg coach ${m.error ? 'bad' : ''}` }, m.error ? m.text : markdown(m.text));
}

function draw() {
  if (!log) return;
  input.disabled = !connected;
  send.disabled = !connected;
  if (!connected) {
    swap(log, h('div', { class: 'intro' }, h('p', {}, h('strong', {}, 'The coach is not connected yet.')), h('p', {}, 'It runs on Claude, which needs an Anthropic API key. ', h('a', { href: '#/settings', onclick: closeChat }, 'How to add one')), h('p', {}, 'Everything else on the site works without it. The ', h('a', { href: '#/learn', onclick: closeChat }, 'Playbook'), ' covers the common questions.')));
    return;
  }
  if (!chat.messages.length) {
    swap(log, h('div', { class: 'intro' },
      h('p', {}, "Ask about any stock, coin, headline or strategy. The coach can see live prices, the news and today's plan, and can search the web. It can't place trades."),
      h('div', { class: 'starters' }, STARTERS.map((t) => h('button', { type: 'button', onclick: () => submit(t) }, t)))));
    return;
  }
  swap(log, chat.messages.map(bubble));
  log.scrollTop = log.scrollHeight;
}

async function submit(preset) {
  const text = (preset ?? input.value).trim();
  if (!text || answering || !connected) return;
  if (!preset) input.value = '';
  const mine = chat;
  answering = true;
  send.textContent = 'Stop';
  if (!mine.messages.length) log.replaceChildren();
  const add = (m) => {
    mine.messages.push(m);
    save();
  };
  const pinned = () => log.scrollHeight - log.scrollTop - log.clientHeight < 80;
  const show = (el) => {
    const stick = pinned();
    status.before(el);
    if (stick) log.scrollTop = log.scrollHeight;
  };
  const status = h('p', { class: 'working' }, 'Thinking');
  log.append(status);
  const asked = { who: 'you', text };
  add(asked);
  show(bubble(asked));
  log.scrollTop = log.scrollHeight;

  const live = new Map(); // message id -> { el, text }
  let frame = 0;
  const paint = () => {
    frame = 0;
    const stick = pinned();
    for (const m of live.values()) if (m.dirty) {
      m.el.replaceChildren(markdown(m.text));
      m.dirty = false;
    }
    if (stick) log.scrollTop = log.scrollHeight;
  };
  const part = (id) => {
    if (!live.has(id)) {
      const el = h('div', { class: 'msg coach' });
      live.set(id, { el, text: '', dirty: false });
      show(el);
    }
    return live.get(id);
  };
  const on = (e) => {
    if (mine !== chat) return; // the reader started a new chat
    if (e.type === 'tool') status.textContent = e.text;
    if (e.type === 'start') part(e.id);
    if (e.type === 'delta' || e.type === 'message') {
      const m = part(e.id);
      m.text = e.type === 'delta' ? m.text + e.text : e.text;
      m.dirty = true;
      status.textContent = '';
      frame ||= requestAnimationFrame(paint);
      if (e.type === 'message' && e.text) add({ who: 'coach', text: e.text });
      if (e.type === 'message') status.textContent = 'Thinking';
    }
    if (e.type === 'error') {
      const m = { who: 'coach', text: e.text, error: true };
      add(m);
      show(bubble(m));
    }
  };

  try {
    const { account, riskPercent } = getPrefs();
    const viewing = location.hash.match(/^#\/asset\/\w+\/(.+)$/)?.[1];
    const res = await api('chat', { method: 'POST', body: { id: mine.id, message: text, account: account ?? undefined, riskPercent, viewing: viewing && decodeURIComponent(viewing) } });
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let rest = '';
    let finished = false;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const lines = (rest + value).split('\n');
      rest = lines.pop();
      for (const line of lines) {
        if (!line) continue;
        const e = JSON.parse(line);
        if (e.type === 'done') finished = true;
        on(e);
      }
    }
    if (!finished) on({ type: 'error', text: 'The connection dropped before the answer finished. Ask again.' });
  } catch (err) {
    on({ type: 'error', text: err.status ? err.message : 'The connection dropped before the answer finished. Ask again.' });
  } finally {
    status.remove();
    answering = false;
    send.textContent = 'Send';
  }
}
