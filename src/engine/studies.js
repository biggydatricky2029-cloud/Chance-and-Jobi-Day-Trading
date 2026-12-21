// Measures every setup on about a year of real prices and keeps the results.
// Crypto results ship with the site (research/crypto.json). Both studies refresh
// themselves weekly in the background.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, hasStocks } from '../config.js';
import { readJson, writeJson } from '../store.js';
import { mapLimit } from '../util.js';
import * as coinbase from '../data/coinbase.js';
import * as alpaca from '../data/alpaca.js';
import { CRYPTO_SETUPS, STOCK_SETUPS, cryptoContext, stockContext, HOUR, FIVE_MIN } from './setups.js';
import { backtest, summarize } from './backtest.js';

const DAY = 864e5;
const WEEK = 7 * DAY;

export const STUDY_COINS = ['BTC', 'ETH', 'SOL', 'XRP', 'ZEC', 'NEAR', 'ADA', 'UNI', 'LTC', 'SUI', 'XLM', 'AAVE', 'LINK', 'DOGE', 'AVAX', 'BCH'];

const pack = (trades) => trades.map((x) => [Math.round(x.t / 60_000), Number(x.r.toFixed(3)), Number(x.riskPct.toFixed(5))]);
const unpack = (rows) => rows.map(([t, r, riskPct]) => ({ t: t * 60_000, r, riskPct }));

export async function studyCrypto({ days = 362, log = () => {} } = {}) {
  const to = Math.floor(Date.now() / HOUR) * HOUR;
  const setups = Object.fromEntries(CRYPTO_SETUPS.map((s) => [s.id, []]));
  const used = [];
  await mapLimit(STUDY_COINS, 4, async (coin) => {
    const bars = await coinbase.candles(`${coin}-USD`, 3600, to - days * DAY, to - 1);
    if (bars.length < 1000) return;
    const ctx = cryptoContext(bars);
    for (const s of CRYPTO_SETUPS) setups[s.id].push(...pack(backtest(s, ctx, HOUR)));
    used.push(coin);
    log(`${coin}: ${bars.length} hourly bars`);
  });
  return { asset: 'crypto', ranAt: Date.now(), from: to - days * DAY, to, symbols: used.sort(), setups };
}

/** @param {string[]} symbols liquid stocks to test on */
export async function studyStocks(symbols, { days = 180, log = () => {} } = {}) {
  const from = Date.now() - days * DAY;
  const setups = Object.fromEntries(STOCK_SETUPS.map((s) => [s.id, []]));
  const used = [];
  await mapLimit(symbols, 3, async (symbol) => {
    // Drop today and anything built from the thin IEX feed.
    const bars = (await alpaca.fiveMinuteBars(symbol, from)).filter((b) => !b.partial && b.t < Date.now() - DAY);
    const ctx = stockContext(bars);
    if (ctx.days.length < 30) return;
    for (const s of STOCK_SETUPS) setups[s.id].push(...pack(backtest(s, ctx, FIVE_MIN)));
    used.push(symbol);
    log(`${symbol}: ${ctx.days.length} sessions`);
  });
  return { asset: 'stocks', ranAt: Date.now(), from, to: Date.now(), symbols: used.sort(), setups };
}

const loaded = {};
export function getStudy(asset) {
  if (asset in loaded) return loaded[asset];
  let study = readJson(`study-${asset}.json`, null);
  const shipped = path.join(ROOT, 'research', `${asset}.json`);
  if (!study && fs.existsSync(shipped)) study = JSON.parse(fs.readFileSync(shipped, 'utf8'));
  return (loaded[asset] = study);
}

/** Record of one setup after the given round-trip cost, or null if never measured. */
export function evidence(setupId, roundTripCost) {
  const asset = setupId.startsWith('crypto') ? 'crypto' : 'stocks';
  const study = getStudy(asset);
  const rows = study?.setups[setupId];
  if (!rows) return null;
  return { ...summarize(unpack(rows), roundTripCost), from: study.from, to: study.to, symbols: study.symbols.length };
}

const stale = (asset) => Date.now() - (getStudy(asset)?.ranAt ?? 0) > WEEK;

export async function refreshStudies(liquidStocks) {
  const jobs = [['crypto', () => studyCrypto()]];
  if (hasStocks()) jobs.push(['stocks', () => studyStocks(liquidStocks())]);
  for (const [asset, run] of jobs) {
    if (!stale(asset)) continue;
    const study = await run();
    if (!study.symbols.length) continue;
    writeJson(`study-${asset}.json`, study);
    loaded[asset] = study;
  }
}
