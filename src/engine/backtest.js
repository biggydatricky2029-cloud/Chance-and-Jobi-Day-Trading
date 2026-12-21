import { simulate, isFinished } from './simulate.js';

/**
 * Replays one setup over history, one open trade at a time. Results are before
 * costs; summarize() subtracts them, so changing a fee never means a re-run.
 */
export function backtest(setup, ctx, barMs, from = 60) {
  const trades = [];
  for (let i = from; i < ctx.bars.length - 1; i++) {
    const order = setup.detect(ctx, i);
    if (!order) continue;
    const res = simulate(ctx.bars, i, order, barMs);
    if (isFinished(res.status)) trades.push({ t: ctx.bars[res.fillIdx].t, r: res.r, riskPct: res.riskPct });
    if (res.status !== 'expired') i = res.endIdx;
  }
  return trades;
}

/** Fees and slippage in R. A 1% round trip on a trade risking 2% costs 0.5R. */
export const costInR = (roundTripCost, riskPct) => roundTripCost / riskPct;

/**
 * Average result per trade after costs, with an honest margin of error.
 *
 * Coins (and stocks) move together, so forty breakouts on the same afternoon are
 * closer to one bet than forty. The margin therefore treats each DAY as one
 * observation; ignoring that would make weak results look proven.
 */
export function summarize(trades, roundTripCost) {
  const n = trades.length;
  if (!n) return { n: 0, winRate: null, grossR: null, avgR: null, margin: null };
  const net = trades.map((x) => ({ day: Math.floor(x.t / 864e5), r: x.r - costInR(roundTripCost, x.riskPct) }));
  const avgR = net.reduce((a, x) => a + x.r, 0) / n;
  const byDay = new Map();
  for (const x of net) byDay.set(x.day, (byDay.get(x.day) ?? 0) + x.r - avgR);
  const g = byDay.size;
  const se = g > 1 ? Math.sqrt(([...byDay.values()].reduce((a, x) => a + x * x, 0) * g) / (g - 1)) / n : null;
  return {
    n,
    winRate: net.filter((x) => x.r > 0).length / n,
    grossR: trades.reduce((a, x) => a + x.r, 0) / n,
    avgR,
    margin: se === null ? null : 2 * se, // about 95% confidence
  };
}

export const MIN_TRADES = 100;

/**
 * What the record supports doing.
 *  trade: made money after costs by more than the margin of error
 *  paper: not enough evidence either way; practise it, don't fund it
 *  skip:  lost money after costs
 */
export function verdict(stats) {
  if (!stats || stats.n < MIN_TRADES || stats.margin === null) return 'paper';
  if (stats.avgR - stats.margin > 0) return 'trade';
  return stats.avgR > 0 ? 'paper' : 'skip';
}
