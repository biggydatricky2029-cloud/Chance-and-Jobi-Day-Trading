// One trade idea, drawn as an order ticket.
import { h, outside } from './dom.js';
import { price, money, percent, clock, change, units, count } from './format.js';
import { sizePosition } from './size.js';
import { getPrefs } from './prefs.js';
import { askCoach } from './chat.js';

export const STAMP = {
  trade: { word: 'Trade', says: 'This setup made money after your costs, by more than luck would explain.' },
  paper: { word: 'Practice', says: 'Not proven either way yet. Trade it on paper, not with money.' },
  skip: { word: 'Skip', says: 'This setup lost money after your costs.' },
};

export const move = (x) => {
  const c = change(x);
  return h('span', { class: `move ${c.dir}` }, c.text);
};

const words = (i) => (i.side === 'long' ? { open: 'Buy', openVerb: 'buy', close: 'sell', reach: 'rises to' } : { open: 'Sell short', openVerb: 'sell short', close: 'buy to cover', reach: 'falls to' });

/** Stop, entry, price now and target on one line, drawn to scale. */
function rail(i) {
  const dir = i.side === 'long' ? 1 : -1;
  const goal = i.target ?? i.entry + dir * 2 * Math.abs(i.entry - i.stop);
  const lo = Math.min(i.stop, goal, i.price);
  const hi = Math.max(i.stop, goal, i.price);
  // A price far beyond the levels would squash them, so clamp it to the end of the line.
  const span = Math.abs(goal - i.stop);
  const from = Math.max(lo, Math.min(i.stop, goal) - span * 0.35);
  const to = Math.min(hi, Math.max(i.stop, goal) + span * 0.35);
  const at = (p) => `${(100 * (Math.min(to, Math.max(from, p)) - from)) / (to - from)}%`;
  const width = (a, b) => `${(100 * Math.abs(a - b)) / (to - from)}%`;
  const label = (cls, name, p, align) => h('div', { class: `lvl ${cls} ${align}`, style: { left: at(p) } }, h('span', {}, name), h('b', {}, p === goal && !i.target ? 'none' : price(p)));
  const long = dir === 1;
  const pos = parseFloat(at(i.price));
  return h('div', { class: 'rail', role: 'img', 'aria-label': `Stop ${price(i.stop)}, entry ${price(i.entry)}, price now ${price(i.price)}, ${i.target ? `target ${price(i.target)}` : 'no fixed target'}` },
    h('div', { class: `now ${pos < 15 ? 'start' : pos > 85 ? 'end' : ''}`, style: { left: at(i.price) } }, h('span', {}, 'Now '), h('b', {}, price(i.price))),
    h('div', { class: 'line' },
      h('i', { class: 'seg risk', style: { left: at(Math.min(i.stop, i.entry)), width: width(i.stop, i.entry) } }),
      h('i', { class: `seg gain ${i.target ? '' : 'open'} ${long ? '' : 'flip'}`, style: { left: at(Math.min(goal, i.entry)), width: width(goal, i.entry) } }),
      h('i', { class: 'tick', style: { left: at(i.entry) } }),
      h('i', { class: 'dot', style: { left: at(i.price) } })),
    label('stop', 'Stop', i.stop, long ? 'start' : 'end'),
    label('entry', 'Entry', i.entry, long ? 'start' : 'end'),
    label('goal', 'Target', goal, long ? 'end' : 'start'));
}

function steps(i, size) {
  const w = words(i);
  const many = size ? `${units(size.units)} ${i.asset === 'stock' ? (size.units === 1 ? 'share' : 'shares') : i.symbol}` : i.symbol;
  const list = [
    [`Place a ${w.openVerb} stop order for ${many} at ${price(i.entry)}.`, `It only fills if the price ${w.reach} ${price(i.entry)}. Cancel it if it hasn't filled by ${clock(i.cancelAt)}.`],
    [`The moment it fills, place a ${w.close} stop at ${price(i.stop)}.`, 'This is your exit if you are wrong. Never move it further away.'],
    i.target
      ? [`Add a ${w.close} limit at ${price(i.target)}.`, 'This takes the profit. If your broker offers a "bracket" order, it places all three together.']
      : ['No target on this one.', 'Let it run until the stop or the closing time below.'],
    [`Still in at ${clock(i.exitAt)}? Close it at the market price.`, null],
  ];
  return h('ol', { class: 'steps' }, list.map(([a, b]) => h('li', {}, h('strong', {}, a), b && ` ${b}`)));
}

function sizeOf(i) {
  const { account, riskPercent } = getPrefs();
  if (!account) return null;
  return sizePosition({ account, riskPercent, entry: i.entry, stop: i.stop, costPct: i.costPct, whole: i.asset === 'stock' });
}

function outcome(i, size) {
  if (!size) return h('p', { class: 'hint' }, 'Enter your account size at the top of Today to see how much to buy.');
  if (!size.units) return h('p', { class: 'hint' }, 'Too big for this account: even one share would risk more than your limit. Leave it.');
  const win = i.target ? size.units * Math.abs(i.target - i.entry) - size.fees : null;
  const box = (name, value, note) => h('div', {}, h('dt', {}, name), h('dd', {}, value, note && h('small', {}, note)));
  return h('dl', { class: 'outcome' },
    box('You put in', money(size.cost), size.capped ? 'all the cash you have' : null),
    box('If the stop hits', `−${money(size.lossAtStop)}`, `includes ${money(size.fees)} in costs`),
    win === null ? box('If it works', 'Open-ended', 'no fixed target') : box('If the target hits', `${win < 0 ? '−' : '+'}${money(Math.abs(win))}`, win < 0 ? 'costs are bigger than the profit' : 'after costs'));
}

export function recordLine(r) {
  if (!r?.n) return 'Not measured yet.';
  const { account, riskPercent } = getPrefs();
  const risk = account ? (account * riskPercent) / 100 : 100;
  const each = Math.abs(r.avgR * risk);
  return `${count(r.n)} tests: won ${percent(r.winRate, 0)} of the time and ${r.avgR >= 0 ? 'made' : 'lost'} ${money(each)} per trade on average, for every ${money(risk)} risked.`;
}

const MARKS = { true: ['✓', 'Yes'], false: ['✕', 'No'], null: ['?', 'Unknown'] };
export function checks(list) {
  return h('ul', { class: 'checks' }, list.map((c) => {
    const [mark, name] = MARKS[c.ok];
    return h('li', { class: `ok-${c.ok}` }, h('span', { class: 'mark', 'aria-hidden': 'true' }, mark), h('span', {}, h('span', { class: 'sr' }, `${name}: `), h('b', {}, c.label), ` ${c.detail}`));
  }));
}

const open = new Set(); // which "order steps" the reader has unfolded; survives refreshes

export function ticket(i, { link = true } = {}) {
  const w = words(i);
  const stamp = STAMP[i.verdict];
  const size = sizeOf(i);
  const body = h('div', {}, outcome(i, size), steps(i, size?.units ? size : null));
  return h('article', { class: `ticket v-${i.verdict}`, 'aria-label': `${i.symbol}, ${i.setup.name}: ${stamp.word}` },
    h('div', { class: 'stub' },
      h('span', { class: 'side' }, w.open),
      link ? h('a', { class: 'sym', href: `#/asset/${i.asset}/${encodeURIComponent(i.id)}`, 'data-k': `sym:${i.key}` }, i.symbol) : h('span', { class: 'sym' }, i.symbol),
      h('span', { class: 'name' }, i.name),
      h('span', { class: 'stamp' }, stamp.word)),
    h('div', { class: 'body' },
      h('h3', {}, i.setup.name),
      h('p', { class: 'why' }, i.setup.why),
      rail(i),
      h('p', { class: 'verdict' }, h('strong', {}, `${stamp.says} `), recordLine(i.record)),
      checks(i.checks),
      i.news.length ? h('p', { class: 'why' }, 'Latest: ', outside(i.news[0].url, i.news[0].title)) : null,
      i.verdict === 'skip'
        ? h('details', { open: open.has(i.key), ontoggle: (e) => (e.target.open ? open.add(i.key) : open.delete(i.key)) }, h('summary', { 'data-k': `steps:${i.key}` }, 'Order steps, if you want to practice it on paper'), body)
        : body,
      h('div', { class: 'acts' },
        h('button', { type: 'button', class: 'quiet', 'data-k': `ask:${i.key}`, onclick: () => askCoach(`Walk me through the ${i.setup.name} idea on ${i.symbol}. What would have to go right, and what could go wrong?`) }, `Ask the coach about ${i.symbol}`))));
}
