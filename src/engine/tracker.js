// Grades every idea the site publishes, including the ones it says to skip.
// This is the only real test of whether the plan deserves your trust.
import { readJson, writeJson } from '../store.js';
import { mapLimit } from '../util.js';
import * as coinbase from '../data/coinbase.js';
import * as alpaca from '../data/alpaca.js';
import { mark } from '../market.js';
import { getSettings } from '../settings.js';
import { simulate, isFinished } from './simulate.js';
import { stockContext, setupById, HOUR, FIVE_MIN } from './setups.js';
import { costInR, summarize } from './backtest.js';

let log = readJson('ideas.json', []);
const isActive = (x) => x.status === 'waiting' || x.status === 'open';

export function track(ideas) {
  const known = new Set(log.map((x) => x.key));
  // One live idea per setup and symbol, so an hourly rescan can't log the same trade six times.
  const busy = new Set(log.filter(isActive).map((x) => `${x.setupId}:${x.id}`));
  let added = 0;
  for (const i of ideas) {
    const slot = `${i.setupId}:${i.id}`;
    if (known.has(i.key) || busy.has(slot)) continue;
    busy.add(slot);
    log.push({
      key: i.key, asset: i.asset, id: i.id, symbol: i.symbol, setupId: i.setupId, side: i.side, type: i.type,
      entry: i.entry, stop: i.stop, target: i.target, cancelAt: i.cancelAt, exitAt: i.exitAt, signalAt: i.signalAt,
      publishedAt: Date.now(), verdict: i.verdict, riskPct: i.riskPct, status: 'waiting',
    });
    added++;
  }
  if (added) save();
}

function save() {
  const cutoff = Date.now() - 400 * 864e5;
  log = log.filter((x) => x.publishedAt > cutoff);
  writeJson('ideas.json', log);
}

/** Replays one published idea on what the market did next. Exported for tests. */
export function grade(idea, bars, barMs, now = Date.now()) {
  // Only bars that started after publication count, and only once they have closed.
  const after = bars.filter((b) => b.t + barMs > idea.publishedAt && b.t + barMs <= now);
  if (!after.length) return idea;
  // The first bar was already under way when the idea went up; simulate() starts from the next one.
  const res = simulate(after, 0, idea, barMs);
  if (res.status === 'waiting' && now > idea.cancelAt + barMs) return { ...idea, status: 'expired' };
  if (!isFinished(res.status)) return { ...idea, status: res.status, fill: res.fill, r: res.r };
  return { ...idea, status: res.status, fill: res.fill, exit: res.exit, r: res.r, closedAt: after[res.endIdx].t + barMs };
}

export async function gradeAll() {
  const active = log.filter(isActive);
  if (!active.length) return;
  const byKey = new Map();
  const failed = [];
  await mapLimit(active, 3, async (idea) => {
    try {
      const crypto = idea.asset === 'crypto';
      const bars = crypto
        ? await coinbase.candles(idea.id, 3600, idea.signalAt - HOUR)
        : stockContext(await alpaca.fiveMinuteBars(idea.symbol, idea.signalAt - FIVE_MIN)).bars;
      byKey.set(idea.key, grade(idea, bars, crypto ? HOUR : FIVE_MIN));
    } catch (err) {
      failed.push(err);
    }
  });
  mark('Grading ideas', failed.length > active.length / 2 ? failed[0] : null);
  log = log.map((x) => byKey.get(x.key) ?? x);
  save();
}

export function trackRecord() {
  const settings = getSettings();
  const costOf = (x) => (x.asset === 'crypto' ? settings.cryptoCost : settings.stockCost);
  const rows = log.map((x) => ({
    ...x,
    setupName: setupById(x.setupId)?.name ?? x.setupId,
    netR: Number.isFinite(x.r) ? x.r - costInR(costOf(x), x.riskPct) : null,
  }));
  const finished = rows.filter((x) => isFinished(x.status)).sort((a, b) => a.closedAt - b.closedAt);
  // Costs are already inside netR here, so summarize() gets zero.
  const stats = (list) => summarize(list.map((x) => ({ t: x.closedAt, r: x.netR, riskPct: 1 })), 0);
  const group = (key) => [...new Set(finished.map((x) => x[key]))].map((k) => ({ key: k, ...stats(finished.filter((x) => x[key] === k)) }));
  let total = 0;
  return {
    since: log[0]?.publishedAt ?? null,
    published: log.length,
    active: rows.filter(isActive).sort((a, b) => b.publishedAt - a.publishedAt),
    neverFilled: rows.filter((x) => x.status === 'expired').length,
    overall: stats(finished),
    byVerdict: group('verdict'),
    bySetup: group('setupName'),
    curve: finished.map((x) => ({ t: x.closedAt, total: (total += x.netR) })),
    recent: finished.slice(-60).reverse(),
  };
}
