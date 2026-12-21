// Keeps an up-to-date picture of every stock and coin in memory.
import { hasStocks } from './config.js';
import { singleFlight } from './util.js';
import * as coinbase from './data/coinbase.js';
import * as paprika from './data/coinpaprika.js';
import * as alpaca from './data/alpaca.js';
import { atr } from './engine/indicators.js';
import { et, marketStatus, nextSession, session } from './clock.js';

/** Dollar-pegged and wrapped coins: nothing to day trade. */
const PEGGED = new Set(['USDT', 'USDC', 'DAI', 'PYUSD', 'EURC', 'USDS', 'GUSD', 'PAX', 'USD1', 'RLUSD', 'USDE', 'FDUSD', 'TUSD', 'WBTC', 'CBBTC', 'CBETH', 'LSETH', 'MSOL', 'JITOSOL', 'STETH', 'WSTETH']);

export const crypto = new Map(); // id -> row
export const stocks = new Map(); // symbol -> row
export const health = {}; // feed -> { ok, at, error }

export function mark(feed, error = null) {
  const reason = error && String(error.message ?? error).split('\n')[0].slice(0, 200);
  health[feed] = error ? { ...health[feed], ok: false, error: reason } : { ok: true, at: Date.now(), error: null };
  if (error) console.warn(`[${feed}] ${health[feed].error}`);
}

/** Wrap a refresh so a failing feed is reported on the site instead of crashing it. */
const guarded = (feed, fn) =>
  singleFlight(async () => {
    try {
      await fn();
      mark(feed);
    } catch (err) {
      mark(feed, err);
    }
  });

// ---------------------------------------------------------------- crypto

let products = [];
let coins = [];

export const refreshProducts = guarded('Coinbase products', async () => {
  products = await coinbase.products();
});
export const refreshCoins = guarded('CoinPaprika', async () => {
  coins = await paprika.tickers();
  mergeCrypto();
});

let liveStats = new Map();
export const refreshCoinbase = guarded('Coinbase', async () => {
  liveStats = await coinbase.stats();
  mergeCrypto();
});

/** One list: live Coinbase prices where they exist, CoinPaprika for everything else. */
function mergeCrypto() {
  const bySymbol = new Map();
  for (const c of coins) if (!bySymbol.has(c.symbol)) bySymbol.set(c.symbol, c); // coins arrive in rank order
  const next = new Map();
  const used = new Set();
  for (const p of products) {
    const s = liveStats.get(p.id);
    if (!s) continue;
    const c = bySymbol.get(p.base);
    // Tickers are not unique across crypto. Only treat them as the same coin if the prices agree.
    const same = c && Math.abs(c.price / s.price - 1) < 0.2 ? c : null;
    if (same) used.add(same.id);
    next.set(p.id, {
      asset: 'crypto',
      id: p.id,
      symbol: p.base,
      name: same?.name ?? p.base,
      rank: same?.rank ?? null,
      price: s.price,
      change: s.change,
      change1h: same?.change1h ?? null,
      change7d: same?.change7d ?? null,
      high: s.high,
      low: s.low,
      dollarVolume: s.dollarVolume,
      worldVolume: same?.dollarVolume ?? null,
      rvol: s.rvol,
      marketCap: same?.marketCap ?? null,
      live: true,
      pegged: p.stable || PEGGED.has(p.base),
    });
  }
  for (const c of coins) {
    if (used.has(c.id)) continue;
    next.set(c.id, { asset: 'crypto', ...c, high: null, low: null, worldVolume: c.dollarVolume, rvol: null, live: false, pegged: PEGGED.has(c.symbol) });
  }
  crypto.clear();
  for (const [k, v] of next) crypto.set(k, v);
}

// ---------------------------------------------------------------- stocks

let universe = [];
let dailyDate = null;
const daily = new Map(); // symbol -> { avgVol, atr, high20, low20, close }

export const refreshUniverse = guarded('Alpaca stock list', async () => {
  universe = await alpaca.assets();
});

/** Average volume, typical range and 20-day high/low for every stock. Once a day. */
export const refreshDaily = guarded('Alpaca daily history', async () => {
  const today = et().date;
  if (dailyDate === today || !universe.length) return;
  const start = new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10);
  const bars = await alpaca.dailyBars(universe.map((a) => a.symbol), start);
  daily.clear();
  for (const [symbol, all] of Object.entries(bars)) {
    const past = all.filter((b) => et(b.t).date < today);
    if (past.length < 15) continue;
    const last20 = past.slice(-20);
    daily.set(symbol, {
      avgVol: last20.reduce((a, b) => a + b.v, 0) / last20.length,
      atr: atr(past, 14).at(-1),
      high20: Math.max(...last20.map((b) => b.h)),
      low20: Math.min(...last20.map((b) => b.l)),
    });
  }
  dailyDate = today;
});

// Rough share of a normal day's volume done by each minute after the open.
// Volume is heavy at the open and close, so "half the day" is not half the volume.
const VOLUME_CURVE = [[0, 0], [5, 0.04], [15, 0.09], [30, 0.15], [60, 0.24], [120, 0.36], [180, 0.45], [240, 0.53], [300, 0.62], [330, 0.68], [360, 0.77], [390, 1]];
export function volumeShare(minutesSinceOpen, sessionMinutes = 390) {
  const m = Math.min(390, Math.max(0, (minutesSinceOpen / sessionMinutes) * 390));
  for (let i = 1; i < VOLUME_CURVE.length; i++) {
    const [x1, y1] = VOLUME_CURVE[i];
    if (m <= x1) {
      const [x0, y0] = VOLUME_CURVE[i - 1];
      return y0 + ((m - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return 1;
}

export const refreshStocks = guarded('Alpaca prices', async () => {
  if (!universe.length) return;
  const snaps = await alpaca.snapshots(universe.map((a) => a.symbol));
  const now = marketStatus();
  for (const a of universe) {
    const s = snaps.get(a.symbol);
    if (!s) continue;
    stocks.set(a.symbol, stockRow(a, s, daily.get(a.symbol), now));
  }
});

/** Turns a raw snapshot into a table row. Exported for tests. */
export function stockRow(a, s, d, now) {
  const barDate = et(s.day.t).date;
  // Before the open, the newest daily bar is still yesterday's.
  const traded = barDate === now.date;
  const prevClose = traded ? s.prev?.c : s.day.c;
  const live = traded && now.session ? volumeShare(now.minutes - alpaca.volumeDelayMinutes() - now.session.open, now.session.close - now.session.open) : 1;
  const volume = s.day.v;
  return {
    asset: 'stock',
    id: a.symbol,
    symbol: a.symbol,
    name: a.name,
    exchange: a.exchange,
    shortable: a.shortable,
    price: s.price,
    time: s.time,
    change: prevClose ? s.price / prevClose - 1 : null,
    prevClose: prevClose ?? null,
    open: traded ? s.day.o : null,
    gap: traded && prevClose ? s.day.o / prevClose - 1 : null,
    high: s.day.h,
    low: s.day.l,
    volume,
    dollarVolume: volume * s.price,
    avgVol: d?.avgVol ?? null,
    atr: d?.atr ?? null,
    high20: d?.high20 ?? null,
    low20: d?.low20 ?? null,
    // Too early in the day the ratio is mostly noise.
    rvol: d?.avgVol && live >= 0.04 ? volume / (d.avgVol * live) : null,
    spread: s.spread,
    live: true,
  };
}

// ---------------------------------------------------------------- bars

const history = new Map(); // `${symbol}:${date}` -> bars up to today's open

/** ~30 sessions of 5-minute bars. History is fetched once a day, then only today's bars. */
export async function stockBars(symbol) {
  const today = et().date;
  const key = `${symbol}:${today}`;
  const dayStart = Date.parse(`${today}T00:00:00Z`);
  if (!history.has(key)) {
    for (const k of history.keys()) if (!k.endsWith(today)) history.delete(k);
    const all = await alpaca.fiveMinuteBars(symbol, Date.now() - 45 * 864e5);
    history.set(key, all.filter((b) => b.t < dayStart));
    return all;
  }
  return [...history.get(key), ...(await alpaca.fiveMinuteBars(symbol, dayStart))];
}

const hourly = new Map(); // product -> bars

/** ~12 days of hourly candles, topped up rather than re-downloaded. */
export async function coinBars(id) {
  const have = hourly.get(id);
  const from = have ? have.at(-2).t : Date.now() - 299 * 3_600_000;
  const fresh = await coinbase.candles(id, 3600, from);
  if (!fresh.length) return have ?? [];
  const merged = have ? [...have.filter((b) => b.t < fresh[0].t), ...fresh].slice(-400) : fresh;
  if (merged.length > 2) hourly.set(id, merged);
  return merged;
}

// ---------------------------------------------------------------- reading it

const SORTS = new Set(['change', 'dollarVolume', 'rvol', 'price', 'symbol', 'marketCap', 'gap']);

/** Search, filter and sort across every stock or coin. */
export function query({ asset = 'stock', q = '', sort = 'dollarVolume', dir = 'desc', minPrice = 0, minDollarVolume = 0, limit = 50, offset = 0 } = {}) {
  const source = asset === 'crypto' ? crypto : stocks;
  const needle = q.trim().toLowerCase();
  let key = SORTS.has(sort) ? sort : 'dollarVolume';
  // Coinbase volume and worldwide volume can't be ranked against each other, so rank coins on worldwide.
  if (asset === 'crypto' && key === 'dollarVolume') key = 'worldVolume';
  const rows = [];
  for (const r of source.values()) {
    if (r.price < minPrice || (r.dollarVolume ?? 0) < minDollarVolume) continue;
    if (needle && !r.symbol.toLowerCase().includes(needle) && !r.name.toLowerCase().includes(needle)) continue;
    rows.push(r);
  }
  const sign = dir === 'asc' ? 1 : -1;
  rows.sort((a, b) => {
    if (needle) {
      const exact = (b.symbol.toLowerCase() === needle) - (a.symbol.toLowerCase() === needle);
      if (exact) return exact;
    }
    if (key === 'symbol') return sign * a.symbol.localeCompare(b.symbol);
    if (a[key] === null || a[key] === undefined) return 1;
    if (b[key] === null || b[key] === undefined) return -1;
    return sign * (a[key] - b[key]);
  });
  return { total: rows.length, rows: rows.slice(offset, offset + limit) };
}

/** Find one asset from whatever a person typed: "btc", "BTC-USD", "nvda". */
export function find(symbol, asset) {
  const s = String(symbol).trim().replace(/^\$/, '');
  const up = s.toUpperCase();
  if (asset !== 'crypto' && stocks.has(up)) return stocks.get(up);
  if (asset !== 'stock') {
    if (crypto.has(s)) return crypto.get(s);
    const pair = up.replace(/[/-]?USD[TC]?$/, '');
    if (crypto.has(`${pair || up}-USD`)) return crypto.get(`${pair || up}-USD`);
    for (const c of crypto.values()) if (c.symbol === up || c.name.toUpperCase() === up) return c;
  }
  return null;
}

export function breadth() {
  let up = 0;
  let down = 0;
  for (const s of stocks.values()) {
    if (!s.change || s.price < 1) continue;
    if (s.change > 0) up++;
    else down++;
  }
  let coinsUp = 0;
  let coinsDown = 0;
  for (const c of crypto.values()) {
    if (!c.live || c.pegged || !c.change) continue;
    if (c.change > 0) coinsUp++;
    else coinsDown++;
  }
  return { up, down, coinsUp, coinsDown };
}

/** Calendar date the next stock trade could happen on. */
export const tradeSession = () => {
  const { tradeDate } = marketStatus();
  return session(tradeDate) ?? nextSession(tradeDate);
};

export const stockListLoaded = () => dailyDate !== null;
export const stocksReady = () => hasStocks() && stocks.size > 0;
