// The trade setups the site knows how to look for.
//
// detect(ctx, i) looks at bars up to and including i and returns an order to
// place for the NEXT bar, or null. It never sees the future.

import { ema, atr, rsi, sma, priorHigh, priorLow, sessionVwap, mean } from './indicators.js';
import { et, session } from '../clock.js';

export const HOUR = 3_600_000;
export const FIVE_MIN = 300_000;

/** Crypto orders wait `wait` hours for a fill and are closed within a day. */
const cryptoTimes = (bar, wait) => ({ cancelAt: bar.t + HOUR * (1 + wait), exitAt: bar.t + HOUR * (1 + wait + 24) });

/** Pre-compute everything the crypto setups need. */
export function cryptoContext(bars) {
  const closes = bars.map((b) => b.c);
  return {
    bars,
    ema20: ema(closes, 20),
    ema50: ema(closes, 50),
    atr: atr(bars, 14),
    rsi: rsi(closes, 14),
    vol20: sma(bars.map((b) => b.v), 20),
  };
}

export const CRYPTO_SETUPS = [
  {
    id: 'crypto-breakout',
    name: '24-hour high breakout',
    playbook: 'crypto-setups',
    side: 'long',
    why: 'Price is pressing the top of its 24-hour range in an uptrend, on more volume than usual.',
    detect({ bars, ema20, ema50, atr, vol20 }, i) {
      const b = bars[i];
      const hi = priorHigh(bars, i + 1, 24);
      if (!(ema20[i] > ema50[i] && b.c > ema20[i])) return null;
      if (hi - b.c > atr[i]) return null;
      if (b.v < vol20[i] * 1.2) return null;
      const entry = hi * 1.0005;
      const stop = entry - 2 * atr[i];
      return { side: 'long', type: 'stop', entry, stop, target: entry + 2 * (entry - stop), ...cryptoTimes(b, 6) };
    },
  },
  {
    id: 'crypto-pullback',
    name: 'Pullback in an uptrend',
    playbook: 'crypto-setups',
    side: 'long',
    why: 'The trend is up, price dipped back to its 20-hour average and buyers stepped in.',
    detect({ bars, ema20, ema50, atr }, i) {
      const b = bars[i];
      if (!(ema20[i] > ema50[i] && ema50[i] > ema50[i - 12])) return null;
      if (!(b.l <= ema20[i] && b.c > ema20[i] && b.c > b.o)) return null;
      const entry = b.h * 1.0005;
      const stop = Math.min(b.l, ema50[i]) - 0.5 * atr[i];
      return { side: 'long', type: 'stop', entry, stop, target: entry + 2 * (entry - stop), ...cryptoTimes(b, 4) };
    },
  },
  {
    id: 'crypto-washout',
    name: 'Washout bounce',
    playbook: 'crypto-setups',
    side: 'long',
    why: 'Price fell unusually far below its average and has printed its first up-hour. Bounces back to the average are common; so are failures.',
    detect({ bars, ema20, atr, rsi }, i) {
      const b = bars[i];
      if (!(b.c < ema20[i] - 2 * atr[i] && Math.min(rsi[i], rsi[i - 1]) < 28 && b.c > b.o)) return null;
      const entry = b.h * 1.0005;
      const stop = Math.min(b.l, bars[i - 1].l) - 0.5 * atr[i];
      if (ema20[i] - entry < 0.8 * (entry - stop)) return null;
      return { side: 'long', type: 'stop', entry, stop, target: ema20[i], ...cryptoTimes(b, 3) };
    },
  },
  {
    id: 'crypto-breakdown',
    name: '24-hour low breakdown (short)',
    playbook: 'crypto-setups',
    side: 'short',
    why: 'Price is leaning on the bottom of its 24-hour range in a downtrend, on more volume than usual.',
    detect({ bars, ema20, ema50, atr, vol20 }, i) {
      const b = bars[i];
      const lo = priorLow(bars, i + 1, 24);
      if (!(ema20[i] < ema50[i] && b.c < ema20[i])) return null;
      if (b.c - lo > atr[i]) return null;
      if (b.v < vol20[i] * 1.2) return null;
      const entry = lo * 0.9995;
      const stop = entry + 2 * atr[i];
      const target = entry - 2 * (stop - entry);
      if (target <= 0) return null;
      return { side: 'short', type: 'stop', entry, stop, target, ...cryptoTimes(b, 6) };
    },
  },
];

// ---------------------------------------------------------------- stocks

/** Keep only regular-hours bars and group them into sessions. */
export function stockContext(allBars) {
  const bars = [];
  const meta = [];
  const days = [];
  for (const b of allBars) {
    const { date, minutes } = et(b.t);
    const s = session(date);
    if (!s || minutes < s.open || minutes >= s.close) continue;
    let day = days.at(-1);
    if (day?.date !== date) {
      day = { date, session: s, first: bars.length, o: b.o, h: b.h, l: b.l, c: b.c, v: 0, openVol: minutes === s.open ? b.v : null };
      days.push(day);
    }
    day.h = Math.max(day.h, b.h);
    day.l = Math.min(day.l, b.l);
    day.c = b.c;
    day.v += b.v;
    bars.push(b);
    meta.push({ day: days.length - 1, minutes });
  }
  // Daily figures as they stood BEFORE each session opened.
  const dailyAtr = atr(days, 14);
  days.forEach((d, k) => {
    d.atr = k > 0 ? dailyAtr[k - 1] : null;
    d.prevClose = k > 0 ? days[k - 1].c : null;
    const past = days.slice(Math.max(0, k - 14), k);
    d.avgVol = past.length >= 14 ? mean(past.map((x) => x.v)) : null;
    const opens = past.map((x) => x.openVol).filter((v) => v > 0);
    d.openRvol = opens.length >= 10 && d.openVol ? d.openVol / mean(opens) : null;
  });
  return { bars, meta, days, vwap: sessionVwap(bars, (b) => et(b.t).date) };
}

const closeOf = (bar, minutes, s) => bar.t + (s.close - minutes) * 60_000;

/** The liquidity filter from the opening-range research: tradeable, active, and moves enough. */
export const passesStockFilter = ({ price, avgVol, atr }) => price > 5 && avgVol >= 1_000_000 && atr > 0.5;

export const STOCK_SETUPS = [
  {
    id: 'stock-orb',
    name: 'Opening range breakout',
    playbook: 'stock-setups',
    why: 'The stock is trading far more volume than usual at the open, and the first five minutes picked a direction.',
    detect({ bars, meta, days }, i) {
      const { day, minutes } = meta[i];
      const d = days[day];
      if (minutes !== d.session.open || !d.atr || !(d.openRvol >= 1.5)) return null;
      if (!passesStockFilter({ price: d.o, avgVol: d.avgVol, atr: d.atr })) return null;
      const b = bars[i];
      if (b.c === b.o) return null;
      const side = b.c > b.o ? 'long' : 'short';
      const entry = side === 'long' ? b.h : b.l;
      const risk = 0.1 * d.atr;
      const close = closeOf(b, minutes, d.session);
      return {
        side,
        type: 'stop',
        entry,
        stop: side === 'long' ? entry - risk : entry + risk,
        target: null,
        cancelAt: b.t + 2 * HOUR,
        exitAt: close - FIVE_MIN,
      };
    },
  },
  {
    id: 'stock-vwap',
    name: 'Pullback to VWAP',
    playbook: 'stock-setups',
    why: 'The stock is up (or down) strongly on heavy volume, drifted back to its average price of the day, and held.',
    detect({ bars, meta, days, vwap }, i) {
      const { day, minutes } = meta[i];
      const d = days[day];
      const since = minutes - d.session.open;
      if (since < 60 || d.session.close - minutes < 90 || !d.atr || !(d.openRvol >= 1.5)) return null;
      if (!passesStockFilter({ price: d.o, avgVol: d.avgVol, atr: d.atr })) return null;
      const b = bars[i];
      const w = vwap[i];
      const move = b.c - d.prevClose;
      const side = move > 0 ? 'long' : 'short';
      const dir = side === 'long' ? 1 : -1;
      if (Math.abs(move) < 0.5 * d.atr) return null;
      // The last half hour must have been on the right side of VWAP until this touch.
      for (let j = Math.max(d.first, i - 6); j < i; j++) if ((bars[j].c - vwap[j]) * dir <= 0) return null;
      const near = side === 'long' ? b.l : b.h;
      if ((near - w) * dir > 0.05 * d.atr) return null;
      if ((b.c - w) * dir <= 0 || (b.c - b.o) * dir <= 0) return null;
      const entry = side === 'long' ? b.h : b.l;
      const stop = (side === 'long' ? Math.min(b.l, w) : Math.max(b.h, w)) - dir * 0.05 * d.atr;
      return {
        side,
        type: 'stop',
        entry,
        stop,
        target: entry + 2 * (entry - stop),
        cancelAt: b.t + 7 * FIVE_MIN,
        exitAt: closeOf(b, minutes, d.session) - FIVE_MIN,
      };
    },
  },
];

export const ALL_SETUPS = [...CRYPTO_SETUPS, ...STOCK_SETUPS];
export const setupById = (id) => ALL_SETUPS.find((s) => s.id === id);
