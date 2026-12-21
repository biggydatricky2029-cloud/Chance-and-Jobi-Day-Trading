import { h, swap, poll, outside } from '../dom.js';
import { getJson, sendJson } from '../api.js';
import { percent, ago } from '../format.js';

export default async function settings(root, _args, signal) {
  const [s, first] = await Promise.all([getJson('settings', signal), getJson('overview', signal)]);
  const status = h('p', { class: 'hint', role: 'status' });
  const save = async (patch) => {
    try {
      Object.assign(s, await sendJson('settings', patch, 'PUT'));
      status.textContent = 'Saved. The plan now uses these costs.';
    } catch (err) {
      status.textContent = err.message;
    }
    drawVenues();
  };

  const venues = h('div', { class: 'choices' });
  const custom = h('label', {}, 'Total cost to buy and sell ', h('span', { class: 'field' }, h('input', { type: 'number', min: '0', max: '10', step: '0.01', class: 'narrow', value: String(+(s.cryptoCustomCost * 100).toFixed(3)), onchange: (e) => save({ cryptoCustomCost: Number(e.target.value) / 100 }) }), '%'));
  const drawVenues = () => {
    swap(venues, Object.entries(s.venues).map(([id, v]) => h('label', { class: 'choice' },
      h('input', { type: 'radio', name: 'venue', 'data-k': id, checked: s.cryptoVenue === id, onchange: () => save({ cryptoVenue: id }) }),
      h('span', {}, h('b', {}, v.name), h('small', {}, v.cost === null ? v.note : `${percent(v.cost)} in and out (${v.note})`)))));
    custom.hidden = s.cryptoVenue !== 'custom';
  };
  drawVenues();

  const feeds = h('div');
  root.append(
    h('header', { class: 'page' }, h('h1', {}, 'Settings')),
    connect(first.connected),
    h('section', {},
      h('h2', {}, 'What trading costs you'),
      h('p', {}, 'Costs decide whether a day-trading setup can work, so every verdict on this site is calculated after them. Starter rates from December 2026. Check your own fee page, since they drop as you trade more.'),
      h('h3', {}, 'Crypto'), venues, custom,
      h('h3', {}, 'Stocks'),
      h('label', {}, 'Spread and slippage, in and out ', h('span', { class: 'field' }, h('input', { type: 'number', min: '0', max: '10', step: '0.01', class: 'narrow', value: String(+(s.stockCost * 100).toFixed(3)), onchange: (e) => save({ stockCost: Number(e.target.value) / 100 }) }), '%')),
      status),
    h('section', {},
      h('h2', {}, 'Short selling'),
      h('p', {}, 'Shorting profits when a price falls, and the loss has no upper limit. It needs a margin account for stocks, and most US crypto exchanges do not offer it. Off is right for beginners.'),
      toggle('Include short ideas on stocks', s.shortStocks, (v) => save({ shortStocks: v })),
      toggle('Include short ideas on crypto', s.shortCrypto, (v) => save({ shortCrypto: v }))),
    h('section', {}, h('h2', {}, 'Data feeds'), feeds));

  const drawFeeds = ({ health }) => swap(feeds, h('table', { class: 'facts' }, h('tbody', {}, Object.entries(health).sort(([a], [b]) => a.localeCompare(b)).map(([name, x]) => h('tr', {}, h('th', { scope: 'row' }, name), h('td', {}, x.ok ? `✓ Working, ${ago(x.at)}` : `✕ ${x.error}`))))));
  drawFeeds(first);
  await poll(15_000, async () => { try { drawFeeds(await getJson('overview', signal)); } catch { /* shown elsewhere */ } }, signal);
}

const toggle = (name, on, change) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: on, onchange: (e) => change(e.target.checked) }), name);

function connect({ stocks, ai }) {
  const env = (lines) => h('pre', {}, h('code', {}, lines));
  const stockSteps = h('div', {},
    h('ol', {},
      h('li', {}, 'Make a free account at ', outside('https://alpaca.markets', 'alpaca.markets'), '. You do not need to deposit money.'),
      h('li', {}, 'Switch to the paper trading account and choose "Generate" under API Keys.'),
      h('li', {}, 'Open the .env file in this site\'s folder (the README shows how to make it) and paste in both values:', env('ALPACA_KEY_ID=your key\nALPACA_SECRET_KEY=your secret')),
      h('li', {}, 'Stop the site and start it again.')));
  const aiSteps = h('div', {},
    h('ol', {},
      h('li', {}, 'Sign up at ', outside('https://platform.claude.com', 'platform.claude.com'), ' and add a little credit. Chats are billed by use.'),
      h('li', {}, 'Create an API key there.'),
      h('li', {}, 'Put it in the same .env file:', env('ANTHROPIC_API_KEY=your key')),
      h('li', {}, 'Stop the site and start it again.')));
  const card = (name, on, onText, steps) => h('div', { class: 'conn' }, h('h3', {}, name), on ? h('p', {}, `✓ ${onText}`) : h('div', {}, h('p', {}, '✕ Not connected'), steps));
  return h('section', {}, h('h2', {}, 'Connections'), h('p', {}, 'Keys are like passwords. They stay in the .env file on the computer running this site. Never paste them into the chat or send them to anyone.'),
    h('div', { class: 'conns' },
      card('Stocks', stocks, 'Connected through Alpaca.', stockSteps),
      card('AI coach', ai, 'Connected through Anthropic.', aiSteps)));
}
