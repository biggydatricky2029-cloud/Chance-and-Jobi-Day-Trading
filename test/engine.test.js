import test from 'node:test';
import assert from 'node:assert/strict';
import { simulate } from '../src/engine/simulate.js';
import { summarize, verdict, costInR, backtest } from '../src/engine/backtest.js';
import { CRYPTO_SETUPS, STOCK_SETUPS, cryptoContext, stockContext, HOUR, FIVE_MIN } from '../src/engine/setups.js';
import { ema, sma, atr, rsi, sessionVwap, priorHigh } from '../src/engine/indicators.js';
import { sizePosition } from '../public/js/size.js';
import { et, session } from '../src/clock.js';

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} is not close to ${b}`);
const bar = (k, o, h, l, c, v = 100) => ({ t: k * HOUR, o, h, l, c, v });
const long = (patch) => ({ side: 'long', type: 'stop', entry: 100, stop: 98, target: 104, cancelAt: 5 * HOUR, exitAt: 20 * HOUR, ...patch });
const run = (bars, order) => simulate([bar(0, 99, 99.5, 98.5, 99), ...bars], 0, order, HOUR);

test('indicators match hand-worked values', () => {
  assert.equal(sma([1, 2, 3, 4], 2).at(-1), 3.5);
  near(ema([1, 1, 1, 1, 10], 4).at(-1), 1 + (10 - 1) * 0.4);
  assert.equal(rsi(Array.from({ length: 20 }, (_, i) => i), 14).at(-1), 100);
  near(atr(Array.from({ length: 20 }, (_, k) => bar(k, 10, 12, 9, 10)), 14).at(-1), 3);
  const v = sessionVwap([bar(0, 0, 12, 9, 9, 1), bar(1, 0, 22, 19, 19, 3)], () => 'one day');
  near(v.at(-1), (10 * 1 + 20 * 3) / 4);
  assert.equal(priorHigh([bar(0, 0, 5, 0, 0), bar(1, 0, 9, 0, 0), bar(2, 0, 7, 0, 0)], 2, 2), 9);
});

test('a breakout that reaches its target pays the planned multiple', () => {
  const res = run([bar(1, 99, 101, 99, 100.5), bar(2, 100.5, 104.5, 100, 104)], long());
  assert.equal(res.status, 'target');
  assert.equal(res.r, 2);
});
test('stop and target in the same bar counts as a loss', () => {
  const res = run([bar(1, 99, 100.5, 99, 100), bar(2, 100, 105, 97, 104)], long());
  assert.equal(res.status, 'stopped');
  assert.equal(res.r, -1);
});
test('a gap through the stop loses more than planned', () => {
  const res = run([bar(1, 99, 100.5, 99, 100), bar(2, 95, 96, 94, 95)], long());
  assert.equal(res.r, -2.5);
});
test('a gap over the entry fills at the worse price', () => {
  assert.equal(run([bar(1, 101, 102, 100.5, 101.5)], long()).fill, 101);
});
test('an order that never triggers expires without a result', () => {
  assert.equal(run([1, 2, 3, 4, 5, 6].map((k) => bar(k, 99, 99.5, 98.5, 99)), long()).status, 'expired');
});
test('no target means closing on time at the market price', () => {
  const res = run([bar(1, 99, 101, 99, 101), bar(2, 101, 103, 101, 103), bar(3, 103, 104, 102, 103)], long({ target: null, exitAt: 3 * HOUR }));
  assert.equal(res.status, 'timed-out');
  assert.equal(res.r, 1.5);
});
test('shorts are the mirror image', () => {
  const res = run([bar(1, 99, 99, 97.5, 98), bar(2, 98, 98.5, 93.5, 94)], { side: 'short', type: 'stop', entry: 98, stop: 100, target: 94, cancelAt: 5 * HOUR, exitAt: 20 * HOUR });
  assert.equal(res.status, 'target');
  assert.equal(res.r, 2);
});
test('a stop on the wrong side of the entry is refused', () => {
  assert.throws(() => run([bar(1, 99, 101, 99, 100)], long({ stop: 101 })), /losing side/);
});

test('costs are charged in units of risk', () => {
  near(costInR(0.016, 0.02), 0.8);
  const s = summarize([{ t: 0, r: 2, riskPct: 0.02 }, { t: 864e5, r: -1, riskPct: 0.02 }], 0.01);
  near(s.grossR, 0.5);
  near(s.avgR, 0);
  assert.equal(s.winRate, 0.5);
});
test('forty trades on one day count as far less evidence than forty days', () => {
  const rs = Array.from({ length: 40 }, (_, i) => (i % 4 ? -1 : 3));
  const spread = summarize(rs.map((r, i) => ({ t: i * 864e5, r, riskPct: 1 })), 0);
  const lumped = summarize(rs.map((r, i) => ({ t: Math.floor(i / 20) * 864e5, r: i < 20 ? 1 : -1, riskPct: 1 })), 0);
  assert.ok(lumped.margin > spread.margin * 1.5);
});
test('verdicts need both enough trades and a clear profit', () => {
  assert.equal(verdict({ n: 500, avgR: 0.3, margin: 0.1 }), 'trade');
  assert.equal(verdict({ n: 500, avgR: 0.05, margin: 0.1 }), 'paper');
  assert.equal(verdict({ n: 500, avgR: -0.02, margin: 0.1 }), 'skip');
  assert.equal(verdict({ n: 20, avgR: 2, margin: 0.1 }), 'paper');
  assert.equal(verdict(null), 'paper');
});

// A wandering price series, the same on every run.
function wander(n, stepMs, start, seed = 7) {
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  let p = 100;
  return Array.from({ length: n }, (_, k) => {
    const o = p;
    p = Math.max(5, p * (1 + (r() - 0.5) * 0.03 + 0.004 * Math.sin(k / 25)));
    return { t: start + k * stepMs, o, h: Math.max(o, p) * (1 + r() * 0.006), l: Math.min(o, p) * (1 - r() * 0.006), c: p, v: 1000 * (0.5 + 2 * r()) };
  });
}

test('crypto setups never use information from the future', () => {
  const bars = wander(700, HOUR, Date.UTC(2026, 0, 1));
  const full = cryptoContext(bars);
  let signals = 0;
  for (const s of CRYPTO_SETUPS) {
    for (let i = 60; i < bars.length; i += 1) {
      const live = s.detect(full, i);
      if (!live) continue;
      signals++;
      assert.deepEqual(s.detect(cryptoContext(bars.slice(0, i + 1)), i), live, `${s.id} at ${i}`);
    }
  }
  assert.ok(signals > 40, `only ${signals} signals, too few to mean anything`);
});

function stockDays(count) {
  const out = [];
  let day = Date.UTC(2026, 2, 2, 12);
  let k = 0;
  while (k < count) {
    const date = new Date(day).toISOString().slice(0, 10);
    const s = session(date);
    if (s) {
      let t = day;
      while (et(t).minutes < s.open) t += FIVE_MIN;
      const busy = k % 3 === 2;
      const bars = wander((s.close - s.open) / 5, FIVE_MIN, t, 11 + k).map((b) => ({ ...b, o: 100 + (b.o - 100) / 6 + (busy ? 3 : 0), h: 100 + (b.h - 100) / 6 + (busy ? 3 : 0), l: 100 + (b.l - 100) / 6 + (busy ? 3 : 0), c: 100 + (b.c - 100) / 6 + (busy ? 3 : 0), v: b.v * (busy ? 150 : 40) }));
      out.push(...bars);
      k++;
    }
    day += 864e5;
  }
  return out;
}

test('stock setups never use information from the future', () => {
  const bars = stockDays(40);
  const full = stockContext(bars);
  assert.equal(full.days.length, 40);
  let signals = 0;
  for (const s of STOCK_SETUPS) {
    for (let i = 60; i < full.bars.length; i++) {
      const live = s.detect(full, i);
      if (!live) continue;
      signals++;
      assert.deepEqual(s.detect(stockContext(full.bars.slice(0, i + 1)), i), live, `${s.id} at ${i}`);
    }
  }
  assert.ok(signals > 5, `only ${signals} signals`);
});

test('every order has its stop on the losing side and finishes the same day', () => {
  const ctx = stockContext(stockDays(40));
  for (const s of STOCK_SETUPS) {
    for (let i = 60; i < ctx.bars.length; i++) {
      const o = s.detect(ctx, i);
      if (!o) continue;
      assert.ok((o.entry - o.stop) * (o.side === 'long' ? 1 : -1) > 0);
      assert.equal(et(o.exitAt).date, et(ctx.bars[i].t).date);
      assert.ok(et(o.exitAt).minutes < session(et(o.exitAt).date).close);
    }
    assert.ok(backtest(s, ctx, FIVE_MIN).every((t) => Number.isFinite(t.r)));
  }
});

test('position size keeps the loss, costs included, inside the limit', () => {
  const s = sizePosition({ account: 10_000, riskPercent: 1, entry: 50, stop: 49, costPct: 0.001, whole: true });
  assert.equal(s.units, 95); // $100 / ($1 + $0.05)
  assert.ok(s.lossAtStop <= 100);
  assert.equal(s.capped, false);
});
test('position size never borrows money', () => {
  const s = sizePosition({ account: 1000, riskPercent: 5, entry: 100, stop: 99.9, whole: true });
  assert.equal(s.capped, true);
  assert.equal(s.units, 10);
  const c = sizePosition({ account: 1000, riskPercent: 5, entry: 3.33333, stop: 3.33, whole: false });
  assert.ok(c.cost <= 1000);
});
test('position size refuses nonsense', () => {
  for (const bad of [{ account: 0 }, { entry: 10, stop: 10 }, { riskPercent: -1 }, { entry: NaN }]) {
    assert.equal(sizePosition({ account: 1000, riskPercent: 1, entry: 10, stop: 9, ...bad }), null);
  }
});
