import { h, swap, poll } from '../dom.js';
import { getJson } from '../api.js';
import { price, big, times } from '../format.js';
import { move, ticket } from '../ticket.js';
import { story } from './news.js';
import { askCoach } from '../chat.js';
import { candles } from '../chart.js';

export default async function asset(root, [kind, id], signal) {
  const path = `asset/${kind === 'crypto' ? 'crypto' : 'stock'}/${encodeURIComponent(id)}`;
  let d = await getJson(path, signal);
  const { row } = d;
  document.title = `${row.symbol} | Trading Desk`;

  const now = h('p', { class: 'quote' });
  const plot = h('div', { class: 'plot' });
  const readout = h('p', { class: 'readout' });
  const chartBox = h('section', { class: 'chartbox' });
  const ideas = h('div');
  const facts = h('div');
  const news = h('div');
  root.append(
    h('header', { class: 'page asset' },
      h('h1', {}, row.symbol, ' ', h('small', {}, row.name)),
      now,
      h('div', { class: 'acts' },
        h('button', { type: 'button', onclick: () => askCoach(`What is going on with ${row.symbol} (${row.name}) right now? Is there a trade here?`) }, `Ask the coach about ${row.symbol}`))),
    chartBox, ideas,
    h('div', { class: 'split' }, news, facts));

  let chart = null;
  const levelLines = () => {
    const idea = d.ideas[0];
    if (idea) return [{ price: idea.entry, title: 'entry', color: '--accent', strong: true }, { price: idea.stop, title: 'stop', color: '--down', strong: true }, idea.target && { price: idea.target, title: 'target', color: '--up', strong: true }].filter(Boolean);
    return [[d.levels.previousDayHigh, 'yesterday high'], [d.levels.previousDayLow, 'yesterday low'], [d.levels.vwap, 'VWAP']].filter(([p]) => p).map(([p, title]) => ({ price: p, title, color: '--ink-2' }));
  };
  const draw = () => {
    const r = d.row;
    swap(now, h('b', {}, price(r.price)), ' ', move(r.change), h('small', {}, r.asset === 'crypto' ? ' in 24 hours' : ' today'));
    if (d.bars.length) {
      if (!chart) {
        const size = d.barSize === '1 hour' ? 'hour' : 'five minutes';
        swap(chartBox, plot, readout, h('p', { class: 'hint' }, `Each bar is one ${size === 'hour' ? 'hour' : 'five-minute stretch'}. Hollow bars closed higher, solid bars closed lower.${r.asset === 'stock' ? ' The last 15 minutes come from one exchange (IEX), so their volume bars look small.' : ''}`));
        chart = candles(plot, readout, signal);
      }
      chart.update(d.bars, levelLines());
    } else {
      swap(chartBox, h('p', { class: 'notice' }, d.barsError ? `The chart could not load: ${d.barsError}` : `${r.name} does not trade on Coinbase, so there is a price but no chart.`));
    }
    swap(ideas, d.halts ? h('p', { class: 'notice' }, h('strong', {}, `Halted ${d.halts.count === 1 ? 'once' : `${d.halts.count} times`} today. `), `Last reason: ${d.halts.last.reason}.`) : null,
      d.ideas.length ? h('section', {}, h('h2', {}, 'Setup forming'), d.ideas.map((i) => ticket(i, { link: false }))) : null);
    swap(facts, table('Price levels', [
      ["Today's high", price(d.levels.todayHigh)], ["Today's low", price(d.levels.todayLow)],
      ["Yesterday's high", price(d.levels.previousDayHigh)], ["Yesterday's low", price(d.levels.previousDayLow)],
      ["Today's average price (VWAP)", price(d.levels.vwap)],
      d.levels.high20Day && ['20-day high', price(d.levels.high20Day)], d.levels.low20Day && ['20-day low', price(d.levels.low20Day)],
    ]), table('Reading it', [
      ['Trend', d.indicators.trend === 'up' ? '▲ Up' : d.indicators.trend === 'down' ? '▼ Down' : '–'],
      ['RSI (above 70 stretched up, below 30 stretched down)', d.indicators.rsi14 ?? '–'],
      [d.indicators.atrMeaning.replace(/^t/, 'T'), price(d.indicators.atr14)],
      ['Volume vs normal', times(r.rvol)],
      [r.asset === 'crypto' ? 'Traded in 24h on Coinbase' : 'Traded today', r.live === false ? 'Not on Coinbase' : big(r.dollarVolume)],
      r.marketCap && ['Market value', big(r.marketCap)],
    ]), h('p', { class: 'hint' }, h('a', { href: '#/learn/charts' }, 'What these mean')));
    swap(news, h('section', {}, h('h2', {}, `${r.symbol} in the news`), d.news.length ? h('ul', { class: 'stories' }, d.news.map(story)) : h('p', { class: 'hint' }, 'No headlines in the last three days. A move without news behind it fades more often.')));
  };
  draw();
  setTimeout(() => {
    if (signal.aborted) return;
    poll(30_000, async () => {
      try {
        d = await getJson(path, signal);
        draw();
      } catch { /* keep what is on screen; the next try usually works */ }
    }, signal);
  }, 30_000);
}

const table = (title, rows) => h('section', {}, h('h2', {}, title), h('table', { class: 'facts' }, h('tbody', {}, rows.filter(Boolean).map(([k, v]) => h('tr', {}, h('th', { scope: 'row' }, k), h('td', { class: 'num' }, v))))));
