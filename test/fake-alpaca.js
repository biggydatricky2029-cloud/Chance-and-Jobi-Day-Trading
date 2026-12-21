// A stand-in for Alpaca that follows its published API: same paths, field names,
// paging and free-plan limits. Prices are invented but repeatable.
import http from 'node:http';
import { et, session } from '../src/clock.js';

const FIVE = 300_000;
const HALF_DAY = 12 * 3_600_000;

function random(text) {
  let a = 2166136261;
  for (const ch of text) a = Math.imul(a ^ ch.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SYMBOLS = {
  SPY: ['SPDR S&P 500 ETF', 612, 50e6], QQQ: ['Invesco QQQ Trust', 540, 35e6], IWM: ['iShares Russell 2000 ETF', 228, 25e6],
  HOTA: ['Hot Alpha Inc. Common Stock', 84, 6e6], HOTB: ['Hot Beta Corp. Common Stock', 41, 9e6], HOTC: ['Hot Gamma Ltd. Common Stock', 152, 4e6],
  HOTD: ['Hot Delta Inc. Common Stock', 63, 7e6], CALM: ['Calm Holdings Common Stock', 75, 5e6], DULL: ['Dull Industries Common Stock', 98, 3e6],
  PENY: ['Penny Mining Common Stock', 1.4, 20e6], THIN: ['Thin Float Inc. Common Stock', 55, 60_000],
};
const isHot = (symbol) => symbol.startsWith('HOT');
// These two pick a direction in the first five minutes, then sit still for 90 minutes: an opening breakout waiting to happen.
const COILED = new Set(['HOTC', 'HOTD']);

/** One regular session of 5-minute bars, plus a few thin pre-market ones. */
function sessionBars(symbol, date, busy) {
  const s = session(date);
  if (!s) return [];
  const r = random(`${symbol}|${date}`);
  const [, base, volume] = SYMBOLS[symbol];
  const day = Date.parse(date) / 864e5;
  const level = (d) => base * (1 + 0.08 * Math.sin(d / 11 + base));
  const heavy = busy || r() < 0.12;
  const open = level(day) * (1 + (r() - 0.5) * (heavy ? 0.06 : 0.01));
  const range = open * (heavy ? 0.05 : 0.025);
  const dayVolume = volume * (0.8 + 0.4 * r()) * (heavy ? 3 : 1);
  const midnight = Date.parse(`${date}T00:00:00Z`);
  let t = midnight + HALF_DAY;
  while (et(t).minutes < s.open) t += FIVE; // finds 9:30 New York time in summer and winter
  const n = (s.close - s.open) / 5;
  const bars = [];
  for (let k = 6; k > 0; k--) bars.push({ t: t - k * FIVE, o: open, h: open * 1.001, l: open * 0.999, c: open, v: Math.round(volume / 5000) });
  let price = open;
  for (let i = 0; i < n; i++) {
    let step = (r() - 0.5) * range * 0.28;
    if (busy && COILED.has(symbol) && i < 18) step = i === 0 ? range * 0.1 : i === 1 ? -range * 0.06 : (r() - 0.5) * range * 0.008;
    const c = Math.max(0.2, price + step);
    const wick = range * (busy && COILED.has(symbol) && i < 18 ? (i ? 0 : 0.01) : 0.05);
    const share = 0.6 + 2.4 * (2 * Math.abs(i / (n - 1) - 0.5)) ** 3;
    bars.push({ t: t + i * FIVE, o: price, h: Math.max(price, c) + r() * wick, l: Math.min(price, c) - r() * wick, c, v: Math.round((dayVolume / n) * share) });
    price = c;
  }
  return bars;
}

const wire = (b) => ({ t: new Date(b.t).toISOString().replace('.000', ''), o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, n: 100, vw: (b.h + b.l + b.c) / 3 });
const regular = (bars) => bars.filter((b) => { const e = et(b.t); const s = session(e.date); return e.minutes >= s.open && e.minutes < s.close; });
function daily(date, bars) {
  const xs = regular(bars);
  if (!xs.length) return null;
  return { t: Date.parse(`${date}T05:00:00Z`), o: xs[0].o, h: Math.max(...xs.map((b) => b.h)), l: Math.min(...xs.map((b) => b.l)), c: xs.at(-1).c, v: xs.reduce((a, b) => a + b.v, 0) };
}

export async function startFakeAlpaca({ key = 'test-key', secret = 'test-secret', pageSize = 10_000 } = {}) {
  const requests = [];
  const range = (symbol, from, to) => {
    const today = et().date;
    const out = [];
    for (let d = Math.floor(from / 864e5); d <= Math.floor(to / 864e5); d++) {
      const date = new Date(d * 864e5).toISOString().slice(0, 10);
      out.push([date, sessionBars(symbol, date, isHot(symbol) && date === today).filter((b) => b.t >= from && b.t <= to && b.t <= Date.now())]);
    }
    return out;
  };

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const q = Object.fromEntries(url.searchParams);
    requests.push(req.url);
    const send = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
    if (req.headers['apca-api-key-id'] !== key || req.headers['apca-api-secret-key'] !== secret) return send(401, { message: 'unauthorized.' });
    const symbols = q.symbols?.split(',') ?? [];

    if (url.pathname === '/v2/assets') {
      return send(200, [
        ...Object.entries(SYMBOLS).map(([symbol, [name]]) => ({ id: symbol, class: 'us_equity', exchange: 'NASDAQ', symbol, name, status: 'active', tradable: true, shortable: true, easy_to_borrow: true, fractionable: true })),
        { id: 'x', class: 'us_equity', exchange: 'OTC', symbol: 'OTCX', name: 'Over The Counter', status: 'active', tradable: true, shortable: false, easy_to_borrow: false },
      ]);
    }
    if (url.pathname === '/v2/stocks/snapshots') {
      if (q.feed === 'sip') return send(403, { message: 'subscription does not permit querying recent SIP data' });
      const asOf = Date.now() - (q.feed === 'delayed_sip' ? 15 * 60_000 : 0);
      const thin = q.feed === 'iex' ? 0.03 : 1;
      const out = {};
      for (const s of symbols) {
        if (!SYMBOLS[s]) continue;
        const days = range(s, asOf - 7 * 864e5, asOf).map(([date, bars]) => [date, bars, daily(date, bars)]).filter((x) => x[2]);
        const last = days.at(-1);
        const price = last[1].filter((b) => b.t <= asOf).at(-1).c;
        const day = (d) => { const b = wire(d[2]); return { ...b, v: Math.round(b.v * thin) }; };
        out[s] = { latestTrade: { t: new Date(asOf).toISOString(), x: 'V', p: price, s: 100, c: ['@'], i: 1, z: 'A' }, latestQuote: { t: new Date(asOf).toISOString(), ap: price * 1.0002, as: 1, bp: price * 0.9998, bs: 1 }, minuteBar: day(last), dailyBar: day(last), prevDailyBar: days.length > 1 ? day(days.at(-2)) : null };
      }
      return send(200, out);
    }
    if (url.pathname === '/v2/stocks/bars') {
      const from = Date.parse(q.start);
      const to = q.end ? Date.parse(q.end) : Date.now();
      if (q.feed === 'sip' && to > Date.now() - 15 * 60_000) return send(403, { message: 'subscription does not permit querying recent SIP data' });
      const rows = [];
      for (const s of symbols) {
        if (!SYMBOLS[s]) continue;
        for (const [date, bars] of range(s, from, to)) {
          if (q.timeframe === '1Day') { const d = daily(date, bars); if (d) rows.push([s, wire(d)]); }
          else for (const b of bars) rows.push([s, wire(q.feed === 'iex' ? { ...b, v: Math.round(b.v * 0.03) } : b)]);
        }
      }
      const at = Number(q.page_token ?? 0);
      const out = {};
      for (const [s, b] of rows.slice(at, at + pageSize)) (out[s] ??= []).push(b);
      return send(200, { bars: out, next_page_token: at + pageSize < rows.length ? String(at + pageSize) : null });
    }
    if (url.pathname === '/v1beta1/news') {
      const now = Date.now();
      const item = (id, headline, list, minutes) => ({ id, headline, summary: '', author: 'Test', created_at: new Date(now - minutes * 60_000).toISOString(), updated_at: new Date(now).toISOString(), url: `https://example.com/${id}`, content: '', symbols: list, source: 'benzinga', images: [] });
      const all = [item(1, 'Hot Alpha beats estimates, raises guidance', ['HOTA'], 95), item(2, 'Hot Beta announces public offering', ['HOTB'], 120), item(3, 'Bitcoin steady ahead of data', ['BTCUSD'], 30)];
      return send(200, { news: all.filter((n) => !symbols.length || n.symbols.some((s) => symbols.includes(s))), next_page_token: null });
    }
    return send(404, { message: 'endpoint not found' });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}`, requests, close: () => server.close() };
}
