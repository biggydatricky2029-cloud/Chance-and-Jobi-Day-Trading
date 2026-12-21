// Builds the day's plan: finds setups forming right now, attaches each setup's
// measured record after your costs, and says plainly what that record supports.
import { hasStocks } from '../config.js';
import { mapLimit, round, roundPrice } from '../util.js';
import * as market from '../market.js';
import * as news from '../news.js';
import { et, isOpen, marketStatus, hhmm } from '../clock.js';
import { getSettings } from '../settings.js';
import { CRYPTO_SETUPS, STOCK_SETUPS, cryptoContext, stockContext, passesStockFilter, HOUR, FIVE_MIN } from './setups.js';
import { simulate } from './simulate.js';
import { costInR, verdict } from './backtest.js';
import { evidence } from './studies.js';
import { track } from './tracker.js';

const state = { crypto: { at: 0, raw: [] }, stock: { at: 0, raw: [] }, scanned: { crypto: 0, stock: 0 }, btcTrendUp: null };

/**
 * Orders still waiting to trigger. Looks back a few bars because an order placed
 * two hours ago can still be good; drops it once price has already traded through.
 */
function waitingOrders(setups, ctx, barMs, lookback, now) {
  const found = [];
  let lastClosed = ctx.bars.length - 1;
  while (lastClosed >= 0 && ctx.bars[lastClosed].t + barMs > now) lastClosed--;
  for (const s of setups) {
    for (let i = lastClosed; i > Math.max(60, lastClosed - lookback); i--) {
      const order = s.detect(ctx, i);
      if (!order || order.cancelAt <= now) continue;
      if (simulate(ctx.bars, i, order, barMs).status === 'waiting') {
        found.push({ setup: s, order, signalAt: ctx.bars[i].t + barMs });
      }
      break; // only the newest signal per setup matters
    }
  }
  return found;
}

const base = (row, f) => ({
  key: `${f.setup.id}:${row.id}:${f.signalAt}`,
  asset: row.asset,
  id: row.id,
  symbol: row.symbol,
  name: row.name,
  setupId: f.setup.id,
  signalAt: f.signalAt,
  ...f.order,
});

/** One symbol failing is normal. Most of them failing means the feed is down, and the last good scan should stand. */
function feedDown(feed, failed, pool) {
  const down = failed.length > pool.length / 2;
  market.mark(feed, down ? failed[0] : null);
  return down;
}

export async function scanCrypto(now = Date.now()) {
  const pool = [...market.crypto.values()]
    .filter((c) => c.live && !c.pegged && c.dollarVolume >= 1_000_000)
    .sort((a, b) => b.dollarVolume - a.dollarVolume)
    .slice(0, 50);
  if (!pool.length) return;
  const failed = [];
  const found = await mapLimit(pool, 6, async (row) => {
    try {
      const bars = await market.coinBars(row.id);
      if (bars.length < 80) return [];
      const ctx = cryptoContext(bars);
      if (row.id === 'BTC-USD') state.btcTrendUp = ctx.ema20.at(-1) > ctx.ema50.at(-1);
      return waitingOrders(CRYPTO_SETUPS, ctx, HOUR, 6, now).map((f) => base(row, f));
    } catch (err) {
      failed.push(err);
      return [];
    }
  });
  if (feedDown('Coinbase candles', failed, pool)) return;
  state.crypto = { at: now, raw: found.flat() };
  state.scanned.crypto = pool.length;
  publish();
}

/** Stocks doing something unusual today, by the liquidity rules in the research. */
export function stocksInPlay(limit = 25) {
  return [...market.stocks.values()]
    .filter((s) => s.atr && s.avgVol && passesStockFilter({ price: s.price, avgVol: s.avgVol, atr: s.atr }))
    .map((s) => ({ ...s, heat: Math.abs(s.change ?? 0) / (s.atr / s.price) + Math.min(s.rvol ?? 0, 10) }))
    .sort((a, b) => b.heat - a.heat)
    .slice(0, limit);
}

export async function scanStocks(now = Date.now()) {
  if (!market.stocksReady()) return;
  const status = marketStatus(now);
  const pool = stocksInPlay();
  if (pool.length) await news.fetchFor(pool.slice(0, 20).map((s) => s.symbol)).catch((err) => market.mark('Benzinga (via Alpaca)', err));
  if (!isOpen(status)) {
    state.stock = { at: now, raw: [] };
    return;
  }
  const failed = [];
  const found = await mapLimit(pool, 3, async (row) => {
    try {
      const ctx = stockContext(await market.stockBars(row.symbol));
      if (ctx.days.at(-1)?.date !== status.date) return [];
      return waitingOrders(STOCK_SETUPS, ctx, FIVE_MIN, 24, now).map((f) => base(row, f));
    } catch (err) {
      failed.push(err);
      return [];
    }
  });
  if (feedDown('Alpaca bars', failed, pool)) return;
  state.stock = { at: now, raw: found.flat() };
  state.scanned.stock = pool.length;
  publish();
}

const publish = () => track(getPlan().ideas);

function catalyst(items, side) {
  const strong = items.find((n) => n.tone === 'up' || n.tone === 'down');
  if (!strong) return { ok: null, detail: items.length ? 'Headlines, but no clear direction' : 'No news found for this move' };
  const agrees = (strong.tone === 'up') === (side === 'long');
  return { ok: agrees, detail: `${agrees ? 'Supports' : 'Works against'} the trade: ${strong.read?.why ?? strong.title}` };
}

function checksFor(idea, row, cost, items) {
  const long = idea.side === 'long';
  const risk = Math.abs(idea.entry - idea.stop) / idea.entry;
  const share = costInR(cost, risk);
  const checks = [];
  if (idea.asset === 'crypto') {
    checks.push({
      label: 'With the market',
      ok: state.btcTrendUp === null ? null : state.btcTrendUp === long,
      detail: state.btcTrendUp === null ? 'Bitcoin trend not loaded yet' : `Bitcoin is trending ${state.btcTrendUp ? 'up' : 'down'}`,
    });
    checks.push({ label: 'Unusual volume', ok: row.rvol === null ? null : row.rvol >= 1.2, detail: row.rvol === null ? 'Unknown' : `${round(row.rvol, 1)}x a normal day` });
    checks.push({ label: 'Easy to get out', ok: row.dollarVolume >= 5_000_000, detail: `$${round(row.dollarVolume / 1e6, 1)}M traded in 24h on Coinbase` });
  } else {
    const spy = market.stocks.get('SPY');
    checks.push({
      label: 'With the market',
      ok: spy?.change ? spy.change > 0 === long : null,
      detail: spy?.change ? `S&P 500 (SPY) is ${spy.change > 0 ? 'up' : 'down'} ${round(Math.abs(spy.change) * 100, 1)}%` : 'S&P 500 not loaded yet',
    });
    checks.push({ label: 'Unusual volume', ok: row.rvol === null ? null : row.rvol >= 1.5, detail: row.rvol === null ? 'Too early to say' : `${round(row.rvol, 1)}x normal for this time of day` });
    const halt = news.haltStatus(row.symbol);
    checks.push({ label: 'No halts today', ok: !halt, detail: halt ? `Halted ${halt.count}x today: ${halt.last.reason}` : 'Trading normally' });
  }
  checks.push({ label: 'News agrees', ...catalyst(items, idea.side) });
  checks.push({ label: 'Costs are small', ok: share <= 0.2, detail: `Costs eat ${Math.round(share * 100)}% of what you risk` });
  const event = news.upcomingEvents(2).find((e) => e.impact === 'High');
  if (event) checks.push({ label: 'No big report coming', ok: false, detail: `${event.title} at ${hhmm(et(event.time).minutes)} ET` });
  return checks;
}

const RANK = { trade: 0, paper: 1, skip: 2 };

/** The plan as of now. Cheap: costs and prices are applied to the last scan. */
export function getPlan() {
  const settings = getSettings();
  const now = Date.now();
  const status = marketStatus(now);
  const records = new Map();
  const recordFor = (id, cost) => {
    if (!records.has(id)) records.set(id, evidence(id, cost));
    return records.get(id);
  };

  const ideas = [];
  for (const raw of [...state.stock.raw, ...state.crypto.raw]) {
    if (raw.cancelAt <= now) continue;
    if (raw.side === 'short' && !(raw.asset === 'crypto' ? settings.shortCrypto : settings.shortStocks)) continue;
    const row = (raw.asset === 'crypto' ? market.crypto : market.stocks).get(raw.id);
    if (!row) continue;
    // Price has already gone through the entry since the last scan: too late to join.
    if ((row.price - raw.entry) * (raw.side === 'long' ? 1 : -1) >= 0) continue;
    const cost = raw.asset === 'crypto' ? settings.cryptoCost : settings.stockCost;
    const setup = [...CRYPTO_SETUPS, ...STOCK_SETUPS].find((s) => s.id === raw.setupId);
    const record = recordFor(raw.setupId, cost);
    const items = news.forSymbol(raw.symbol);
    const riskPct = Math.abs(raw.entry - raw.stop) / raw.entry;
    ideas.push({
      ...raw,
      entry: roundPrice(raw.entry),
      stop: roundPrice(raw.stop),
      target: roundPrice(raw.target),
      price: row.price,
      change: row.change,
      setup: { id: setup.id, name: setup.name, why: setup.why, playbook: setup.playbook },
      riskPct,
      costPct: cost,
      costInR: costInR(cost, riskPct),
      record,
      verdict: verdict(record),
      checks: checksFor(raw, row, cost, items),
      news: items.slice(0, 4),
    });
  }
  const passed = (x) => x.checks.filter((c) => c.ok).length;
  ideas.sort((a, b) => RANK[a.verdict] - RANK[b.verdict] || passed(b) - passed(a) || a.costInR - b.costInR);

  const count = (v) => ideas.filter((x) => x.verdict === v).length;
  const watchlist = hasStocks() && !isOpen(status) ? openingWatchlist(status) : [];
  const openingRecord = recordFor('stock-orb', settings.stockCost);
  const opening = watchlist.length ? { verdict: verdict(openingRecord), record: openingRecord } : null;
  return {
    generatedAt: Math.max(state.crypto.at, state.stock.at) || null,
    status,
    call: overall(ideas, count, status, opening),
    counts: { trade: count('trade'), paper: count('paper'), skip: count('skip') },
    ideas: ideas.slice(0, 15),
    watchlist,
    opening,
    scanned: { ...state.scanned, stocksFollowed: market.stocks.size, coinsFollowed: market.crypto.size },
    stocksConnected: hasStocks(),
    events: news.upcomingEvents(30),
    setups: [...CRYPTO_SETUPS, ...STOCK_SETUPS].map((s) => {
      const asset = s.id.startsWith('crypto') ? 'crypto' : 'stock';
      const record = recordFor(s.id, asset === 'crypto' ? settings.cryptoCost : settings.stockCost);
      return { id: s.id, name: s.name, asset, record, verdict: verdict(record) };
    }),
  };
}

function overall(ideas, count, status, opening) {
  const waiting = !state.crypto.at || (hasStocks() && isOpen(status) && !state.stock.at);
  if (!ideas.length && waiting && (market.health.Coinbase?.ok === false || market.health['Coinbase candles']?.ok === false)) return { action: 'loading', title: 'Prices are not coming in', detail: 'Coinbase is not answering, so there is nothing to scan. The site keeps trying. Check your internet connection if this lasts.' };
  if (!ideas.length && waiting) return { action: 'loading', title: 'Scanning the market', detail: 'The first scan takes about a minute.' };
  if (count('trade')) {
    const n = count('trade');
    return { action: 'trade', title: `${n} ${n === 1 ? 'idea' : 'ideas'} passed testing`, detail: 'These setups made money after your costs over the test period, by more than luck would explain. That is no promise for today. Plenty of them still lose, so risk the same small amount on each.' };
  }
  if (opening?.verdict === 'trade') return { action: 'prepare', title: 'Wait for the open', detail: 'The opening range breakout made money after your costs in testing, by more than luck would explain. The stocks to watch are below. Nothing else is worth a trade before then.' };
  if (count('paper') || opening?.verdict === 'paper') return { action: 'paper', title: 'Practice today, keep your money out', detail: 'There are setups to work with, but none has shown yet that it makes money after your costs. Trade them on paper and let the record decide.' };
  if (!ideas.length) return { action: 'wait', title: 'Nothing to trade right now', detail: 'No setup is forming on anything liquid enough to trade. Doing nothing is the plan until one does.' };
  return { action: 'skip', title: 'Stand aside today', detail: 'Every setup on the board has lost money after your costs when tested on real prices. The ideas are listed so you can see why, and so the track record can keep checking.' };
}

/** Before the bell: what to have on screen at 9:30, and the rule for trading it. */
function openingWatchlist(status) {
  return stocksInPlay(40)
    .map((s) => ({ ...s, news: news.forSymbol(s.symbol, 24, 3) }))
    .sort((a, b) => (b.news.length > 0) - (a.news.length > 0) || b.heat - a.heat)
    .slice(0, 10)
    .map((s) => ({ asset: 'stock', id: s.symbol, symbol: s.symbol, name: s.name, price: s.price, change: s.change, rvol: s.rvol, stopDistance: roundPrice(0.1 * s.atr), date: status.tradeDate, news: s.news }));
}
