import { h, swap } from '../dom.js';
import { getJson } from '../api.js';
import { count, percent, signedR, clock, date, price } from '../format.js';
import { STAMP } from '../ticket.js';
import { runningTotal } from '../chart.js';

const ENDED = { target: 'Hit target', stopped: 'Stopped out', 'timed-out': 'Closed on time' };

export default async function record(root, _args, signal) {
  const [t, plan] = await Promise.all([getJson('record', signal), getJson('plan', signal)]);
  root.append(h('header', { class: 'page' }, h('h1', {}, 'Record'),
    h('p', { class: 'lede' }, 'Every idea this site publishes is written down before the outcome is known, then graded on what the price did next. Nothing is removed, including the ideas it told you to skip.'),
    h('p', {}, h('b', {}, 'R'), ' is the amount risked on a trade. +2R means it made twice what was risked, −1R means the stop was hit. All results are after your trading costs.')));

  if (!t.overall.n) {
    root.append(h('p', { class: 'notice' }, h('strong', {}, t.published ? `${count(t.published)} published, none finished yet. ` : 'Nothing published yet. '), 'Results appear here once ideas hit their stop, target or time limit, usually within a day. The site has to be running to publish and grade.'));
  } else {
    const o = t.overall;
    root.append(h('dl', { class: 'stats' },
      stat('Average result', signedR(o.avgR), o.margin !== null && Number.isFinite(o.margin) ? `give or take ${o.margin.toFixed(2)}R` : 'too few to judge'),
      stat('Won', percent(o.winRate, 0), `of ${count(o.n)} finished`),
      stat('Never filled', count(t.neverFilled), 'price never reached the entry'),
      stat('Still running', count(t.active.length), t.since ? `since ${date(t.since)}` : null)));
    if (o.n < 100) root.append(h('p', { class: 'hint' }, `${count(o.n)} finished ideas is too few to prove anything. Judge it after 100 or more.`));
    if (t.curve.length > 1) {
      const plot = h('div', { class: 'plot short' });
      const readout = h('p', { class: 'readout' });
      root.append(h('section', { class: 'chartbox' }, h('h2', {}, 'Running total, if you had taken every idea'), plot, readout));
      runningTotal(plot, readout, t.curve, signal);
    }
    root.append(groups('By verdict', t.byVerdict.map((g) => ({ ...g, key: STAMP[g.key].word }))), groups('By setup', t.bySetup));
  }

  root.append(section('How each setup did in testing', ['Setup', 'Tests', 'Won', 'Before costs', 'After costs', 'Verdict'], plan.setups.map((s) => [
    h('span', {}, h('b', {}, s.name), h('small', {}, s.asset === 'crypto' ? 'Crypto' : 'Stocks')),
    s.record?.n ? count(s.record.n) : 'Not yet',
    s.record?.n ? percent(s.record.winRate, 0) : '–',
    s.record?.n ? signedR(s.record.grossR) : '–',
    s.record?.n ? `${signedR(s.record.avgR)} ± ${s.record.margin?.toFixed(2) ?? '?'}` : '–',
    STAMP[s.verdict].word,
  ]), h('p', {}, 'Replayed on about a year of real prices for crypto and the last few months for stocks, always with your own costs taken off. "Trade" needs at least 100 tests and a profit bigger than luck would explain. ', h('a', { href: '#/learn/how-this-site-works' }, 'How the testing works'))));

  if (t.active.length) root.append(section('Running now', ['Idea', 'Published', 'Entry', 'Stop', 'Target', 'State'], t.active.map((x) => [name(x), clock(x.publishedAt), price(x.entry), price(x.stop), x.target ? price(x.target) : 'none', x.status === 'open' ? 'In the trade' : 'Waiting to fill'])));
  if (t.recent.length) root.append(section('Finished', ['Idea', 'Closed', 'Entry', 'Exit', 'How it ended', 'Result'], t.recent.map((x) => [name(x), clock(x.closedAt), price(x.fill), price(x.exit), ENDED[x.status] ?? x.status, signedR(x.netR)])));
}

const stat = (label, value, note) => h('div', {}, h('dt', {}, label), h('dd', {}, value, note && h('small', {}, note)));
const name = (x) => h('span', {}, h('a', { href: `#/asset/${x.asset}/${encodeURIComponent(x.id)}` }, x.symbol), h('small', {}, `${x.setupName}${x.side === 'short' ? ', short' : ''}. ${STAMP[x.verdict].word}`));
const groups = (title, list) => section(title, ['', 'Finished', 'Won', 'Average result'], list.map((g) => [h('b', {}, g.key), count(g.n), percent(g.winRate, 0), signedR(g.avgR)]));

function section(title, head, rows, intro) {
  const el = h('section', {}, h('h2', {}, title), intro);
  const box = h('div', { class: 'scroll' });
  swap(box, h('table', {}, h('thead', {}, h('tr', {}, head.map((t, i) => h('th', { class: i ? 'num' : null }, t)))),
    h('tbody', {}, rows.map((r) => h('tr', {}, r.map((c, i) => h(i ? 'td' : 'th', { class: i ? 'num' : null, scope: i ? null : 'row' }, c)))))));
  el.append(box);
  return el;
}
