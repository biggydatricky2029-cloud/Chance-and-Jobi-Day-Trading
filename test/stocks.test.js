// The whole stock side, run against a stand-in for Alpaca at 10:21 on a trading morning.
import test, { after, before, mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startFakeAlpaca } from './fake-alpaca.js';

const NOW = Date.parse('2026-12-22T15:21:00Z');
const realNow = Date.now.bind(Date);
const started = realNow();
let fake;
let market;
let plan;
let tracker;
let studies;
let alpaca;
let detail;
let news;

before(async () => {
  mock.method(Date, 'now', () => NOW + (realNow() - started));
  fake = await startFakeAlpaca({ pageSize: 3000 });
  Object.assign(process.env, {
    ALPACA_KEY_ID: 'test-key', ALPACA_SECRET_KEY: 'test-secret', ALPACA_PLAN: 'free', ALPACA_REQUESTS_PER_SECOND: '200', ALPACA_DATA_URL: fake.url, ALPACA_TRADING_URL: fake.url,
    DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'desk-')),
  });
  market = await import('../src/market.js');
  plan = await import('../src/engine/plan.js');
  tracker = await import('../src/engine/tracker.js');
  studies = await import('../src/engine/studies.js');
  alpaca = await import('../src/data/alpaca.js');
  news = await import('../src/news.js');
  ({ detail } = await import('../src/detail.js'));
  await market.refreshUniverse();
  await market.refreshDaily();
  await market.refreshStocks();
});
after(() => fake.close());

test('follows every listed stock and leaves out over-the-counter ones', () => {
  assert.deepEqual(Object.values(market.health).filter((h) => !h.ok), []);
  assert.equal(market.stocks.size, 11);
  assert.equal(market.stocks.has('OTCX'), false);
});

test('works out change, gap and unusual volume', () => {
  const hot = market.stocks.get('HOTA');
  const calm = market.stocks.get('CALM');
  assert.ok(hot.rvol > 1.8, `busy stock shows ${hot.rvol}x`);
  assert.ok(calm.rvol > 0.4 && calm.rvol < 2.5, `quiet stock shows ${calm.rvol}x`);
  assert.ok(Math.abs(hot.change - (hot.price / hot.prevClose - 1)) < 1e-12);
  assert.ok(Math.abs(hot.gap - (hot.open / hot.prevClose - 1)) < 1e-12);
  assert.ok(hot.atr > 0 && hot.avgVol > 1e6);
});

test('before the open, "today" is measured against the last close', () => {
  const s = { price: 11, time: 0, spread: null, day: { t: Date.parse('2026-12-21T05:00:00Z'), o: 9, h: 10, l: 9, c: 10, v: 100 }, prev: { c: 8 } };
  const row = market.stockRow({ symbol: 'X', name: 'X' }, s, undefined, { date: '2026-12-22', minutes: 500, session: { open: 570, close: 960 } });
  assert.ok(Math.abs(row.change - 0.1) < 1e-12);
  assert.equal(row.gap, null);
});

test('free plan never asks for data it may not have, and stitches the two feeds together', async () => {
  const bars = await alpaca.fiveMinuteBars('HOTA', NOW - 3 * 864e5);
  const times = bars.map((b) => b.t);
  assert.deepEqual(times, [...new Set(times)].sort((a, b) => a - b));
  assert.ok(bars.some((b) => b.partial) && bars.some((b) => !b.partial));
  assert.ok(times.at(-1) > NOW - 6 * 60_000);
  for (let i = 1; i < bars.length; i++) assert.ok(!(bars[i - 1].partial && !bars[i].partial));
});

test('leaves out penny and thinly traded stocks', () => {
  const names = plan.stocksInPlay(100).map((s) => s.symbol);
  assert.ok(names.includes('HOTA'));
  assert.ok(!names.includes('PENY') && !names.includes('THIN'));
});

test('scans the market, and publishes what it finds', async () => {
  const { saveSettings } = await import('../src/settings.js');
  saveSettings({ shortStocks: true });
  await plan.scanStocks();
  const p = plan.getPlan();
  assert.deepEqual(Object.entries(market.health).filter(([, h]) => !h.ok), []);
  assert.ok(p.scanned.stock >= 5);
  assert.ok(p.ideas.length > 0, 'expected at least one stock idea from this data');
  for (const i of p.ideas) {
    const dir = i.side === 'long' ? 1 : -1;
    assert.ok((i.entry - i.price) * dir > 0, 'an idea must not have triggered already');
    assert.ok((i.entry - i.stop) * dir > 0);
    assert.equal(i.verdict, 'paper', 'never measured, so never "trade"');
    assert.ok(i.checks.length >= 4);
  }
  assert.equal(tracker.trackRecord().published, p.ideas.length);
});

test('an idea is graded only on prices after it was published', () => {
  const HOUR = 3_600_000;
  const idea = { side: 'long', type: 'stop', entry: 100, stop: 98, target: 104, publishedAt: 10.5 * HOUR, cancelAt: 20 * HOUR, exitAt: 40 * HOUR, status: 'waiting' };
  const bar = (k, h, l, c, o = c) => ({ t: k * HOUR, o, h, l, c, v: 1 });
  // Price already ran to 105 before publication; afterwards it only fills and stops out.
  const bars = [bar(8, 105, 99, 104), bar(9, 105, 99, 99), bar(10, 99, 98.5, 99), bar(11, 101, 99, 100.5, 99.5), bar(12, 100.5, 97, 97.5, 100)];
  const res = tracker.grade(idea, bars, HOUR, 30 * HOUR);
  assert.equal(res.status, 'stopped');
  assert.equal(res.r, -1);
});

test('tests the stock setups on history and turns that into a verdict', async () => {
  const study = await studies.studyStocks(['HOTA', 'HOTB', 'CALM'], { days: 120 });
  assert.deepEqual(study.symbols, ['CALM', 'HOTA', 'HOTB']);
  assert.ok(study.setups['stock-orb'].length > 5);
  for (const [minute, r, risk] of study.setups['stock-orb']) assert.ok(minute > 0 && Number.isFinite(r) && risk > 0);
});

test('detail page data and stock news', async () => {
  await news.fetchFor(['HOTA']);
  const d = await detail(market.stocks.get('HOTA'));
  assert.equal(d.barSize, '5 minutes');
  assert.ok(d.bars.length > 100);
  assert.ok(d.levels.vwap > d.levels.todayLow && d.levels.vwap < d.levels.todayHigh);
  assert.equal(d.news[0].title, 'Hot Alpha beats estimates, raises guidance');
  assert.equal(d.news[0].tone, 'up');
});

test('a wrong key is reported in plain words, not a crash', async () => {
  const { config } = await import('../src/config.js');
  config.alpaca.key = 'wrong';
  await market.refreshStocks();
  config.alpaca.key = 'test-key';
  assert.equal(market.health['Alpaca prices'].ok, false);
  assert.match(market.health['Alpaca prices'].error, /rejected the keys/);
});

// Last, because it moves the clock forward and the clock must never run backwards.
test('grades every published idea once the market has closed', async () => {
  const before = tracker.trackRecord();
  assert.ok(before.published > 0);
  assert.equal(before.overall.n, 0);
  mock.method(Date, 'now', () => Date.parse('2026-12-23T01:00:00Z') + (realNow() - started));
  await tracker.gradeAll();
  const later = tracker.trackRecord();
  assert.equal(later.active.length, 0, 'nothing may still be running after the close');
  assert.equal(later.overall.n + later.neverFilled, before.published);
  assert.ok(later.overall.n > 0, 'expected at least one to have filled');
  assert.equal(later.curve.length, later.overall.n);
});
