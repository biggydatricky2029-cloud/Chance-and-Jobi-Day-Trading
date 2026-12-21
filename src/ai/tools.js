// What the AI coach can look up. All of it is read-only: it cannot place trades.
import { z } from 'zod';
import * as market from '../market.js';
import * as news from '../news.js';
import { detail } from '../detail.js';
import { getPlan } from '../engine/plan.js';
import { trackRecord } from '../engine/tracker.js';
import { getSettings } from '../settings.js';
import { guides, guide } from '../playbook.js';
import { marketStatus } from '../clock.js';
import { round, roundPrice } from '../util.js';
import { sizePosition } from '../../public/js/size.js';

const pct = (x) => (x === null || x === undefined ? null : round(x * 100, 2));
const when = (t) => new Date(t).toISOString();
const headline = (n) => ({ time: when(n.time), source: n.source, title: n.title, summary: n.summary || undefined, about: n.symbols, likelyEffect: n.tone ?? 'unclear', why: n.read?.why, url: n.url });
const brief = (r) => ({
  symbol: r.symbol, name: r.name, asset: r.asset, price: r.price, changePct: pct(r.change), dollarVolume: Math.round(r.dollarVolume ?? 0),
  timesNormalVolume: round(r.rvol, 1), gapPct: pct(r.gap), change7dPct: pct(r.change7d), marketCap: r.marketCap ?? undefined, id: r.id,
});
const record = (r) => r && { trades: r.n, winRatePct: round(r.winRate * 100, 0), averageR_beforeCosts: round(r.grossR, 2), averageR_afterCosts: round(r.avgR, 2), marginOfErrorR: round(r.margin, 2) };
const idea = (i) => ({
  symbol: i.symbol, asset: i.asset, setup: i.setup.name, why: i.setup.why, verdict: i.verdict, side: i.side, currentPrice: i.price,
  orderType: i.type === 'stop' ? `${i.side === 'long' ? 'buy' : 'sell short'} stop` : i.type,
  entry: i.entry, stopLoss: i.stop, target: i.target ?? 'none: exit at the time below', cancelIfNotFilledBy: when(i.cancelAt), closeNoLaterThan: when(i.exitAt),
  riskPct: pct(i.riskPct), costsAsShareOfRiskPct: Math.round(i.costInR * 100), measuredRecord: record(i.record) ?? 'not measured yet',
  checks: i.checks.map((c) => `${c.ok === null ? 'unknown' : c.ok ? 'pass' : 'fail'}: ${c.label} (${c.detail})`), news: i.news.map((n) => n.title),
});

const tool = (name, description, schema, run) => ({ name, description, schema, run });

export const tools = [
  tool('get_plan', "Today's trade plan: the overall call, every setup forming now with exact entry, stop, target and expiry, each setup's measured record after costs, and the opening watchlist. Call this whenever the user asks what to trade, for the best trades, or for a plan.", z.object({}), () => {
    const p = getPlan();
    return {
      updated: p.generatedAt && when(p.generatedAt), market: p.status.label, call: p.call, ideas: p.ideas.map(idea),
      openingSetup: p.opening && { name: 'Opening range breakout', verdict: p.opening.verdict, record: record(p.opening.record) ?? 'not measured yet' },
      openingWatchlist: p.watchlist.map((w) => ({ symbol: w.symbol, name: w.name, price: w.price, changePct: pct(w.change), stopDistance: w.stopDistance, news: w.news.map((n) => n.title) })),
      scanned: p.scanned, stocksConnected: p.stocksConnected, scheduledReports: p.events.map((e) => ({ ...e, time: when(e.time) })),
      allSetups: p.setups.map((s) => ({ name: s.name, asset: s.asset, verdict: s.verdict, record: record(s.record) ?? 'not measured yet' })),
    };
  }),
  tool('get_market', 'Snapshot of the whole market: whether stocks are open, index ETFs, how many stocks and coins are up or down, Bitcoin and Ether, scheduled economic reports, and which data feeds are down.', z.object({}), () => ({
    now: when(Date.now()), stocks: marketStatus().label,
    indexes: ['SPY', 'QQQ', 'IWM', 'DIA'].map((s) => market.stocks.get(s)).filter(Boolean).map(brief),
    leaders: ['BTC-USD', 'ETH-USD', 'SOL-USD'].map((s) => market.crypto.get(s)).filter(Boolean).map(brief),
    breadth: market.breadth(), scheduledReports: news.upcomingEvents(48).map((e) => ({ ...e, time: when(e.time) })),
    brokenFeeds: Object.entries(market.health).filter(([, h]) => !h.ok).map(([k, h]) => `${k}: ${h.error}`),
    following: { stocks: market.stocks.size, coins: market.crypto.size },
  })),
  tool('scan_market', 'Rank or search every stock or coin the site follows. Use it to find movers, most active names, unusual volume, or a ticker from a company name.', z.object({
    asset: z.enum(['stock', 'crypto']),
    sort: z.enum(['change', 'dollarVolume', 'rvol', 'gap', 'marketCap', 'price']).describe('rvol = volume compared with normal'),
    dir: z.enum(['desc', 'asc']).describe('asc with sort=change gives the biggest losers'),
    search: z.string().optional().describe('part of a ticker or name'),
    min_price: z.number().optional(),
    min_dollar_volume: z.number().optional().describe('use at least 5000000 when looking for something tradeable'),
    limit: z.number().int().min(1).max(40).optional(),
  }), (a) => {
    const r = market.query({ asset: a.asset, sort: a.sort, dir: a.dir, q: a.search ?? '', minPrice: a.min_price ?? 0, minDollarVolume: a.min_dollar_volume ?? 0, limit: a.limit ?? 15 });
    return { matches: r.total, rows: r.rows.map(brief) };
  }),
  tool('get_asset', 'Live detail on one stock or coin: price, key levels, trend, RSI, typical move, volume, halts, recent headlines and any setup forming.', z.object({
    symbol: z.string().describe('ticker such as NVDA or BTC'),
    asset: z.enum(['stock', 'crypto']).optional().describe('set this when a ticker exists as both'),
  }), async (a) => {
    const row = market.find(a.symbol, a.asset);
    if (!row) return { error: `No stock or coin called "${a.symbol}" is being followed.${market.stocks.size ? '' : ' Stocks are not connected yet, so only crypto can be looked up.'}` };
    const d = await detail(row);
    return { ...brief(row), levels: d.levels, indicators: d.indicators, haltsToday: d.halts, news: d.news.map(headline), setupsForming: d.ideas.map(idea), chartError: d.barsError ?? undefined, note: row.live ? undefined : 'Not traded on Coinbase, so there is a price but no chart data.' };
  }),
  tool('get_news', 'Headlines from the last three days with their likely effect on price. Filter by symbol, topic or words.', z.object({
    symbol: z.string().optional(),
    topic: z.enum(['crypto', 'stocks', 'market']).optional().describe('market = economy, Fed and broad market'),
    search: z.string().optional(),
  }), async (a) => {
    if (a.symbol) await news.fetchFor([a.symbol.toUpperCase()]).catch(() => {});
    return { headlines: news.latest({ symbol: a.symbol, topic: a.topic, q: a.search, limit: 25 }).map(headline) };
  }),
  tool('size_position', 'Work out how many shares or coins to buy so that being stopped out loses only the planned amount, costs included. Always use this instead of doing the arithmetic yourself.', z.object({
    asset: z.enum(['stock', 'crypto']),
    account: z.number().positive().describe('account size in dollars'),
    risk_percent: z.number().positive().max(100).describe('share of the account to risk, e.g. 0.5'),
    entry: z.number().positive(),
    stop: z.number().positive(),
  }), (a) => {
    const s = getSettings();
    const r = sizePosition({ account: a.account, riskPercent: a.risk_percent, entry: a.entry, stop: a.stop, costPct: a.asset === 'crypto' ? s.cryptoCost : s.stockCost, whole: a.asset === 'stock' });
    return r ? { units: r.units, positionValue: round(r.cost), lossIfStopped: round(r.lossAtStop), ofWhichCosts: round(r.fees), limitedByAccountSize: r.capped, entry: roundPrice(a.entry), stop: roundPrice(a.stop) } : { error: 'Entry and stop must be different positive prices.' };
  }),
  tool('get_track_record', "How this site's own published ideas have actually turned out, graded automatically. Use when asked whether the plan works or can be trusted.", z.object({}), () => {
    const t = trackRecord();
    const s = (x) => ({ ...record(x), group: x.key });
    return { since: t.since && when(t.since), published: t.published, neverFilled: t.neverFilled, stillActive: t.active.length, finished: t.overall.n, overall: t.overall.n ? record(t.overall) : 'no finished ideas yet', byVerdict: t.byVerdict.map(s), bySetup: t.bySetup.map(s) };
  }),
  tool('read_playbook', `Read one of the site's researched guides. Topics:\n${guides.map((g) => `- ${g.id}: ${g.summary}`).join('\n')}`, z.object({
    topic: z.enum(guides.map((g) => g.id)),
  }), (a) => guide(a.topic).body),
];

const LABELS = {
  get_plan: "Reading today's plan", get_market: 'Checking the market', scan_market: 'Scanning the market', get_asset: 'Looking up', get_news: 'Reading the news',
  size_position: 'Working out position size', get_track_record: 'Checking the track record', read_playbook: 'Opening the playbook', web_search: 'Searching the web', web_fetch: 'Reading a web page',
};
export const label = (name, input) => `${LABELS[name] ?? name}${input?.symbol ? ` ${String(input.symbol).toUpperCase()}` : ''}`;

export async function runTool(name, input) {
  const t = tools.find((x) => x.name === name);
  if (!t) throw new Error(`Unknown tool ${name}`);
  const args = t.schema.safeParse(input ?? {});
  if (!args.success) throw new Error(`Invalid input: ${z.prettifyError(args.error)}`);
  const out = await t.run(args.data);
  return typeof out === 'string' ? out : JSON.stringify(out);
}
