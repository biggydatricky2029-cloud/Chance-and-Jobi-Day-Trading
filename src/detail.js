// Everything the site knows about one stock or coin, for the detail page and the AI coach.
import * as market from './market.js';
import * as news from './news.js';
import { ema, rsi, atr, sessionVwap } from './engine/indicators.js';
import { et, session } from './clock.js';
import { getPlan } from './engine/plan.js';
import { round, roundPrice } from './util.js';

const utcDay = (t) => new Date(t).toISOString().slice(0, 10);

export async function bars(row) {
  if (!row.live) return [];
  return row.asset === 'crypto' ? market.coinBars(row.id) : market.stockBars(row.symbol);
}

export async function detail(row) {
  let list = [];
  let barsError = null;
  try {
    list = await bars(row);
  } catch (err) {
    barsError = err.message;
  }
  const crypto = row.asset === 'crypto';
  const dayOf = crypto ? (b) => utcDay(b.t) : (b) => et(b.t).date;
  // Stock levels use regular hours only; pre-market prints are thin and misleading.
  const regular = crypto ? list : list.filter((b) => { const e = et(b.t); const s = session(e.date); return s && e.minutes >= s.open && e.minutes < s.close; });
  const closes = regular.map((b) => b.c);
  const days = [...new Set(regular.map(dayOf))];
  const span = (d) => {
    const xs = regular.filter((b) => dayOf(b) === d);
    return xs.length ? { high: Math.max(...xs.map((b) => b.h)), low: Math.min(...xs.map((b) => b.l)) } : null;
  };
  const prev = days.length > 1 ? span(days.at(-2)) : null;
  const today = days.length ? span(days.at(-1)) : null;
  const last = (xs) => xs.at(-1) ?? null;
  const e20 = last(ema(closes, 20));
  const e50 = last(ema(closes, 50));
  return {
    row,
    bars: list.slice(crypto ? -300 : -400).map((b) => [b.t, b.o, b.h, b.l, b.c, b.v]),
    barsError,
    barSize: crypto ? '1 hour' : '5 minutes',
    levels: {
      todayHigh: roundPrice(today?.high),
      todayLow: roundPrice(today?.low),
      previousDayHigh: roundPrice(prev?.high),
      previousDayLow: roundPrice(prev?.low),
      vwap: roundPrice(last(sessionVwap(regular, dayOf))),
      high20Day: roundPrice(row.high20),
      low20Day: roundPrice(row.low20),
    },
    indicators: {
      ema20: roundPrice(e20),
      ema50: roundPrice(e50),
      trend: e20 && e50 ? (e20 > e50 ? 'up' : 'down') : null,
      rsi14: round(last(rsi(closes, 14)), 0),
      atr14: roundPrice(crypto ? last(atr(regular, 14)) : row.atr),
      atrMeaning: crypto ? 'typical move in one hour' : 'typical move in one day',
    },
    news: news.forSymbol(row.symbol, 72, 10),
    halts: crypto ? null : news.haltStatus(row.symbol),
    ideas: getPlan().ideas.filter((i) => i.id === row.id),
  };
}
