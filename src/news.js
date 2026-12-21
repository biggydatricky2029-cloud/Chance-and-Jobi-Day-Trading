import { hasStocks } from './config.js';
import * as feeds from './data/feeds.js';
import * as alpaca from './data/alpaca.js';
import { crypto, mark } from './market.js';
import { et } from './clock.js';

let items = [];
export let halts = [];
export let calendar = [];
/** News id -> what the AI made of it. Filled in by ai/newsreader.js */
export const reads = new Map();

// Coin names that are also ordinary words; these need the ticker or full name to match.
const COMMON_WORDS = new Set(['near', 'sky', 'flow', 'gas', 'maker', 'render', 'optimism', 'compound', 'stacks', 'open', 'request', 'home', 'trust', 'pump', 'story', 'magic', 'ripple', 'mask', 'measurable', 'big', 'core', 'the graph', 'zero', 'prime', 'movement', 'official trump', 'just', 'gala', 'safe', 'sign', 'keep', 'function', 'wormhole', 'moonbeam', 'gods', 'ultra', 'usual', 'plume', 'canton', 'monad', 'pearl', 'useless']);
const TICKER_WORDS = new Set(['ONE', 'NOT', 'AI', 'IP', 'GAS', 'ME', 'IO', 'US', 'USD', 'ETF', 'SEC', 'CEO', 'ACT', 'NEAR', 'OPEN', 'HOME', 'TRUST', 'APE', 'KEY', 'NEW', 'FED', 'ALL', 'W', 'G', 'T', 'S', 'A', 'O', 'OP', 'BAN', 'FOR', 'NFT', 'DAO', 'TOP', 'MOVE', 'SIGN', 'SAFE', 'BANK', 'CASH', 'FUN', 'EU', 'UK', 'ECB', 'CPI', 'GDP', 'API', 'RED', 'WIN', 'HIGH', 'NYSE', 'MAY', 'JUST', 'FLOW', 'SKY']);

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Which coins is this headline about? Case-sensitive, so "near" is not NEAR. */
export function tagCoins(text, coins) {
  const hits = [];
  for (const c of coins) {
    const nameOk = c.name.length >= 3 && !COMMON_WORDS.has(c.name.toLowerCase()) && new RegExp(`\\b${esc(c.name)}\\b`).test(text);
    const tickerOk = c.symbol.length >= 3 && !TICKER_WORDS.has(c.symbol) && new RegExp(`(^|[^A-Za-z])${esc(c.symbol)}([^A-Za-z]|$)`).test(text);
    if (nameOk || tickerOk) hits.push(c.symbol);
  }
  return [...new Set(hits)].slice(0, 6);
}

const UP = /\b(beats?|tops? (?:estimates|expectations)|raises? (?:guidance|outlook|forecast|price target)|upgrade[sd]?|approv(?:al|es|ed)|wins?|awarded|buyback|record (?:high|revenue|profit)|surges?|soars?|jumps?|rall(?:y|ies)|acquired by|to be acquired|partnership|inflows?|breakthrough|better[- ]than[- ]expected)\b/i;
const DOWN = /\b(miss(?:es|ed)?|cuts? (?:guidance|outlook|forecast|jobs|price target)|lowers? (?:guidance|outlook|forecast|price target)|downgrade[sd]?|lawsuit|sues?|probe|investigat\w+|recall|(?:public|share|stock) offering|bankrupt\w*|hack(?:ed)?|exploit(?:ed)?|delist\w*|plunges?|tumbles?|slumps?|crash(?:es)?|falls?|drops?|fraud|outflows?|default|layoffs?|weaker[- ]than[- ]expected|reject(?:s|ed))\b/i;

/** First-pass guess from the wording alone. The AI reading replaces it when available. */
export function toneOf(title) {
  const up = UP.test(title);
  const down = DOWN.test(title);
  return up === down ? null : up ? 'up' : 'down';
}

export async function refreshNews() {
  const { items: rss, errors } = await feeds.headlines();
  for (const [source, message] of Object.entries(errors)) mark(source, message);
  for (const s of new Set(rss.map((n) => n.source))) mark(s);

  const coins = [...crypto.values()].filter((c) => c.rank && c.rank <= 300 && !c.pegged);
  for (const n of rss) if (n.topic === 'crypto') n.symbols = tagCoins(`${n.title} ${n.summary}`, coins);

  let wire = [];
  if (hasStocks()) {
    try {
      wire = (await alpaca.news({ limit: 50 })).map(asWireItem);
      mark('Benzinga (via Alpaca)');
    } catch (err) {
      mark('Benzinga (via Alpaca)', err);
    }
  }
  merge([...rss, ...wire]);
}

const asWireItem = (n) => ({ ...n, topic: n.symbols.some((s) => /USD$/.test(s)) ? 'crypto' : 'stocks', symbols: n.symbols.map((s) => s.replace(/USD$/, '')) });

/** Adds new items, drops old and duplicate ones. Exported for tests. */
export function merge(fresh) {
  const byId = new Map(items.map((n) => [n.id, n]));
  for (const n of fresh) byId.set(n.id, { ...n, tone: toneOf(n.title) });
  const cutoff = Date.now() - 3 * 864e5;
  const titles = new Set();
  items = [...byId.values()]
    .filter((n) => n.time > cutoff && n.time <= Date.now() + 3_600_000)
    .sort((a, b) => b.time - a.time)
    .filter((n) => {
      const t = n.title.toLowerCase();
      if (titles.has(t)) return false;
      titles.add(t);
      return true;
    })
    .slice(0, 1500);
  const ids = new Set(items.map((n) => n.id));
  for (const id of reads.keys()) if (!ids.has(id)) reads.delete(id);
}

/** Pull headlines for specific stocks so thinly covered names are not missed. */
export async function fetchFor(symbols) {
  if (!hasStocks() || !symbols.length) return;
  merge((await alpaca.news({ symbols, limit: 50 })).map(asWireItem));
}

export async function refreshHalts() {
  try {
    halts = await feeds.halts();
    mark('Trading halts');
  } catch (err) {
    mark('Trading halts', err);
  }
}

export async function refreshCalendar() {
  try {
    calendar = await feeds.economicCalendar();
    mark('Economic calendar');
  } catch (err) {
    mark('Economic calendar', err);
  }
}

const view = (n) => {
  const read = reads.get(n.id);
  return { ...n, read: read ?? null, tone: read ? read.direction : n.tone };
};

export function latest({ topic, symbol, q, limit = 60 } = {}) {
  const needle = q?.trim().toLowerCase();
  const sym = symbol?.toUpperCase();
  return items
    .filter((n) => (!topic || n.topic === topic) && (!sym || n.symbols.includes(sym)) && (!needle || `${n.title} ${n.summary}`.toLowerCase().includes(needle)))
    .slice(0, limit)
    .map(view);
}

/** Headlines about one asset from the last day and a half, newest first. */
export const forSymbol = (symbol, hours = 36, limit = 8) =>
  latest({ symbol, limit: 40 }).filter((n) => n.time > Date.now() - hours * 3_600_000).slice(0, limit);

/** Is this stock halted, or was it paused for moving too fast, today? */
export function haltStatus(symbol) {
  const [y, m, d] = et().date.split('-');
  const today = halts.filter((h) => h.symbol === symbol && h.date === `${m}/${d}/${y}`);
  return today.length ? { count: today.length, last: today[0], active: !today[0].resumes } : null;
}

export const upcomingEvents = (hours = 24) => calendar.filter((e) => e.time > Date.now() - 900_000 && e.time < Date.now() + hours * 3_600_000);
