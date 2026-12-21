// What the site does when a feed stops answering. The network is replaced by a stand-in.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'desk-'));
process.env.ALPACA_KEY_ID = '';
process.env.ALPACA_SECRET_KEY = '';
const realFetch = globalThis.fetch;
after(() => { globalThis.fetch = realFetch; });

const market = await import('../src/market.js');
const { getPlan, scanCrypto } = await import('../src/engine/plan.js');

test('says prices are missing instead of "nothing to trade" when Coinbase is down', async () => {
  assert.equal(getPlan().call.title, 'Scanning the market');
  globalThis.fetch = async () => { throw new TypeError('fetch failed'); };
  await market.refreshCoinbase(); // reports the problem, does not throw
  assert.equal(market.health.Coinbase.ok, false);
  await scanCrypto();
  const { call, scanned } = getPlan();
  assert.equal(call.title, 'Prices are not coming in');
  assert.ok(!scanned.crypto);
});

test('one coin failing is not an outage, most of them failing is', async () => {
  for (let i = 0; i < 4; i++) market.crypto.set(`T${i}-USD`, { asset: 'crypto', id: `T${i}-USD`, symbol: `T${i}`, name: `Test ${i}`, live: true, pegged: false, price: 10, dollarVolume: 5e6 });
  await scanCrypto();
  assert.equal(market.health['Coinbase candles'].ok, false);
  assert.equal(getPlan().call.title, 'Prices are not coming in');

  const flat = Array.from({ length: 200 }, (_, i) => [Math.floor(Date.now() / 36e5) * 3600 - (i + 1) * 3600, 9.9, 10.1, 10, 10, 1000]);
  globalThis.fetch = async (url) => (String(url).includes('T0-USD') ? Promise.reject(new TypeError('fetch failed')) : new Response(JSON.stringify(flat), { status: 200 }));
  await scanCrypto();
  assert.equal(market.health['Coinbase candles'].ok, true);
  assert.equal(getPlan().call.title, 'Nothing to trade right now');
});
