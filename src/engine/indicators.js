// Technical indicators. Every function takes plain arrays, returns an array
// aligned to the input, and only ever looks backwards. That last part matters:
// the same code runs live and in the backtest, so peeking ahead would make the
// backtest lie.

/** @typedef {{t:number,o:number,h:number,l:number,c:number,v:number}} Bar */

export function ema(values, period) {
  const out = new Array(values.length).fill(null);
  const k = 2 / (period + 1);
  let prev = null;
  let seed = 0;
  for (let i = 0; i < values.length; i++) {
    if (i < period) {
      seed += values[i];
      if (i === period - 1) out[i] = prev = seed / period;
      continue;
    }
    out[i] = prev = values[i] * k + prev * (1 - k);
  }
  return out;
}

export function sma(values, period) {
  const out = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

/** Average True Range, Wilder smoothing. */
export function atr(bars, period = 14) {
  const out = new Array(bars.length).fill(null);
  let prev = null;
  let seed = 0;
  for (let i = 1; i < bars.length; i++) {
    const { h, l } = bars[i];
    const pc = bars[i - 1].c;
    const tr = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
    if (i <= period) {
      seed += tr;
      if (i === period) out[i] = prev = seed / period;
      continue;
    }
    out[i] = prev = (prev * (period - 1) + tr) / period;
  }
  return out;
}

/** Relative Strength Index, Wilder smoothing. */
export function rsi(values, period = 14) {
  const out = new Array(values.length).fill(null);
  let gain = 0;
  let loss = 0;
  for (let i = 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    const g = Math.max(d, 0);
    const s = Math.max(-d, 0);
    if (i <= period) {
      gain += g / period;
      loss += s / period;
    } else {
      gain = (gain * (period - 1) + g) / period;
      loss = (loss * (period - 1) + s) / period;
    }
    if (i >= period) out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  }
  return out;
}

/** VWAP that restarts whenever `sessionKey(bar)` changes. */
export function sessionVwap(bars, sessionKey) {
  const out = new Array(bars.length).fill(null);
  let key = null;
  let pv = 0;
  let vol = 0;
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    const k = sessionKey(b);
    if (k !== key) {
      key = k;
      pv = 0;
      vol = 0;
    }
    pv += ((b.h + b.l + b.c) / 3) * b.v;
    vol += b.v;
    out[i] = vol > 0 ? pv / vol : b.c;
  }
  return out;
}

/** Highest high of the `period` bars BEFORE bar i (bar i excluded). */
export function priorHigh(bars, i, period) {
  if (i < period) return null;
  let hi = -Infinity;
  for (let j = i - period; j < i; j++) hi = Math.max(hi, bars[j].h);
  return hi;
}

/** Lowest low of the `period` bars BEFORE bar i (bar i excluded). */
export function priorLow(bars, i, period) {
  if (i < period) return null;
  let lo = Infinity;
  for (let j = i - period; j < i; j++) lo = Math.min(lo, bars[j].l);
  return lo;
}

export const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
