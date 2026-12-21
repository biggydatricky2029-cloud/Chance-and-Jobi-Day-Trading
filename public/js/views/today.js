import { h, swap, poll, outside } from '../dom.js';
import { getJson } from '../api.js';
import { price, times, clock, longDate, money, percent, count } from '../format.js';
import { ticket, move, STAMP, recordLine } from '../ticket.js';
import { getPrefs, setPrefs } from '../prefs.js';
import { askCoach } from '../chat.js';

const SKIPS_SHOWN = 2;

export default async function today(root, _args, signal) {
  const call = h('section', { class: 'call' });
  const board = h('div');
  const costNote = h('span');
  root.append(call, accountForm(costNote), board);

  let all = false;
  let plan = null;
  const draw = () => {
    if (!plan) return;
    swap(call,
      h('p', { class: 'when' }, longDate.format(Date.now()), plan.generatedAt ? `, checked ${clock(plan.generatedAt)}` : ''),
      h('h1', {}, plan.call.title),
      h('p', { class: 'lede' }, plan.call.detail),
      h('p', { class: 'hint' }, scanLine(plan)));
    const good = plan.ideas.filter((i) => i.verdict !== 'skip');
    const shown = all ? plan.ideas : good.length ? good : plan.ideas.slice(0, SKIPS_SHOWN);
    const more = plan.ideas.length - shown.length;
    const opening = plan.watchlist.length ? watchlist(plan) : null;
    const openFirst = !good.length && plan.opening?.verdict !== 'skip';
    swap(board,
      plan.stocksConnected ? null : h('p', { class: 'notice' }, h('strong', {}, 'Stocks are not connected yet. '), 'This plan covers crypto only. A free Alpaca key adds every US stock, stock news and the opening trades. ', h('a', { href: '#/settings', 'data-k': 'connect' }, 'Connect stocks')),
      openFirst ? opening : null,
      plan.ideas.length ? h('section', {},
        h('h2', {}, good.length ? 'Ideas, best first' : 'What is forming, and why to skip it'),
        good.length > 1 ? h('p', {}, 'Each size assumes it is your only trade. Pick one or two; your cash will not cover them all.') : null,
        shown.map((i) => ticket(i)),
        more || all ? h('button', { type: 'button', class: 'more', 'data-k': 'more', onclick: () => { all = !all; draw(); } }, all ? 'Show fewer' : `Show ${more} more to skip`) : null) : null,
      openFirst ? null : opening,
      events(plan.events),
      h('p', { class: 'foot' }, 'General information to help you decide for yourself, not advice from a licensed adviser. Most people who day trade lose money. ', h('a', { href: '#/learn/start-here' }, 'See the numbers')));
  };

  document.addEventListener('prefs', draw, { signal });
  getJson('settings', signal).then((s) => swap(costNote, `Crypto costs: ${percent(s.cryptoCost)} in and out on ${s.cryptoVenueName}. `, h('a', { href: '#/settings' }, 'Change')), () => {});
  await poll(20_000, async () => {
    try {
      plan = await getJson('plan', signal);
      draw();
    } catch (err) {
      if (err.name !== 'AbortError' && !plan) swap(board, h('p', { class: 'notice' }, err.message));
    }
  }, signal);
}

function scanLine(p) {
  const s = p.scanned;
  const following = `Following ${s.stocksFollowed ? `${count(s.stocksFollowed)} stocks and ` : ''}${count(s.coinsFollowed)} coins.`;
  const scanned = [s.stock && `${s.stock} stocks`, s.crypto && `${s.crypto} coins`].filter(Boolean).join(' and ');
  return scanned ? `${following} The busiest ${scanned} were checked for setups.` : following;
}

function accountForm(costNote) {
  const p = getPrefs();
  const out = h('output', {});
  const show = () => {
    const { account, riskPercent } = getPrefs();
    out.textContent = account ? `= ${money((account * riskPercent) / 100)} at most lost per trade` : 'to see exact sizes on every idea';
  };
  const read = (e) => {
    const v = Number(e.target.value);
    if (e.target.name === 'account') setPrefs({ account: v > 0 ? v : null });
    else if (v > 0 && v <= 100) setPrefs({ riskPercent: v });
    show();
  };
  show();
  return h('form', { class: 'account', onsubmit: (e) => e.preventDefault() },
    h('label', {}, 'My account ', h('span', { class: 'field' }, '$', h('input', { name: 'account', type: 'number', min: '0', step: 'any', inputmode: 'decimal', value: p.account ? String(p.account) : '', placeholder: '5000', oninput: read }))),
    h('label', {}, 'risking ', h('span', { class: 'field' }, h('input', { name: 'risk', type: 'number', min: '0.1', max: '100', step: '0.1', inputmode: 'decimal', value: String(p.riskPercent), class: 'narrow', oninput: read }), '%')),
    out,
    h('small', {}, costNote));
}

function watchlist(plan) {
  return h('section', {},
    h('h2', {}, 'Watch at the open'),
    h('p', {}, h('strong', {}, `${STAMP[plan.opening.verdict].word}. `), STAMP[plan.opening.verdict].says, ' ', recordLine(plan.opening.record)),
    h('p', {}, 'Let the first five minutes (9:30 to 9:35 ET) finish without trading. If that first bar went up, place a buy stop just above its high. Set the stop-loss below your entry by the distance shown. No fill by the end of the morning means no trade. ', h('a', { href: '#/learn/stock-setups' }, 'Full rules')),
    h('div', { class: 'scroll' }, h('table', {},
      h('thead', {}, h('tr', {}, ['Stock', 'Price', 'Move', 'Volume', 'Stop distance', 'In the news'].map((t, n) => h('th', { class: n && n < 5 ? 'num' : null }, t)))),
      h('tbody', {}, plan.watchlist.map((w) => h('tr', {},
        h('th', { scope: 'row' }, h('a', { href: `#/asset/stock/${encodeURIComponent(w.id)}` }, w.symbol), h('small', {}, w.name)),
        h('td', { class: 'num' }, price(w.price)),
        h('td', { class: 'num' }, move(w.change)),
        h('td', { class: 'num' }, times(w.rvol)),
        h('td', { class: 'num' }, money(w.stopDistance)),
        h('td', { class: 'wide' }, w.news[0] ? outside(w.news[0].url, w.news[0].title) : 'Nothing found')))))));
}

export function events(list) {
  if (!list.length) return null;
  return h('section', {},
    h('h2', {}, 'Reports that can move everything'),
    h('p', {}, 'Avoid opening a trade in the few minutes before one of these.'),
    h('ul', { class: 'events' }, list.map((e) => h('li', {},
      h('time', { datetime: new Date(e.time).toISOString() }, clock(e.time)),
      h('b', {}, e.title),
      h('span', {}, e.impact === 'High' ? 'Big mover' : 'Medium', e.forecast ? `, expected ${e.forecast}` : '', e.previous ? `, last ${e.previous}` : '')))),
    h('button', { type: 'button', class: 'quiet', 'data-k': 'ask-events', onclick: () => askCoach('Which of the scheduled economic reports matter most for day traders, and how should I handle them?') }, 'Ask the coach what these mean'));
}
