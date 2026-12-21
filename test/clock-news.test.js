import test from 'node:test';
import assert from 'node:assert/strict';
import { et, session, marketStatus, nextSession, isOpen } from '../src/clock.js';
import { tagCoins, toneOf } from '../src/news.js';
import { parseRss } from '../src/data/feeds.js';

const at = (iso) => marketStatus(Date.parse(iso));

test('market hours follow New York time through daylight saving', () => {
  assert.equal(et(Date.parse('2026-07-01T13:30:00Z')).minutes, 570);
  assert.equal(et(Date.parse('2026-12-01T14:30:00Z')).minutes, 570);
});
test('holidays and early closes', () => {
  assert.equal(session('2026-12-25'), null);
  assert.equal(session('2026-04-03'), null); // Good Friday
  assert.equal(session('2026-11-27').close, 780); // day after Thanksgiving
  assert.equal(session('2026-12-24').close, 780);
  assert.equal(session('2026-12-19'), null); // Saturday
  assert.equal(nextSession('2026-12-24').date, '2026-12-28');
});
test('market phases', () => {
  assert.equal(at('2026-12-22T13:00:00Z').phase, 'pre-market');
  assert.equal(at('2026-12-22T14:32:00Z').phase, 'opening');
  assert.equal(at('2026-12-22T15:20:00Z').phase, 'morning');
  assert.equal(at('2026-12-22T20:30:00Z').phase, 'power-hour');
  assert.equal(at('2026-12-22T21:30:00Z').phase, 'after-hours');
  assert.match(at('2026-12-25T15:00:00Z').label, /Christmas.*Monday/);
  assert.equal(isOpen(at('2026-12-25T15:00:00Z')), false);
});

const COINS = [{ symbol: 'BTC', name: 'Bitcoin' }, { symbol: 'NEAR', name: 'NEAR Protocol' }, { symbol: 'SOL', name: 'Solana' }, { symbol: 'LINK', name: 'Chainlink' }, { symbol: 'ONE', name: 'Harmony' }];
test('headlines are matched to the right coins', () => {
  assert.deepEqual(tagCoins('Bitcoin slides as SOL holds near $57', COINS), ['BTC', 'SOL']);
  assert.deepEqual(tagCoins('Traders near a decision on one more link in the chain', COINS), []);
  assert.deepEqual(tagCoins('NEAR Protocol ships upgrade', COINS), ['NEAR']);
});
test('wording only suggests a direction when it is one-sided', () => {
  assert.equal(toneOf('Acme beats estimates and raises guidance'), 'up');
  assert.equal(toneOf('Acme announces public offering'), 'down');
  assert.equal(toneOf('Acme beats estimates but cuts guidance'), null);
  assert.equal(toneOf('Acme to present at conference'), null);
});

test('RSS is read as plain text', () => {
  const xml = '<rss><channel><item><title><![CDATA[Stocks &amp; bonds <b>slip</b>]]></title><link>https://example.com/a?x=1&amp;y=2</link><pubDate>Mon, 21 Dec 2026 12:00:00 GMT</pubDate><description>&lt;p&gt;Text&lt;/p&gt;</description></item></channel></rss>';
  const [item] = parseRss(xml);
  assert.equal(item.title, 'Stocks & bonds slip');
  assert.match(item.link ?? item.url, /x=1&y=2/);
  assert.doesNotMatch(item.summary ?? item.description ?? '', /</);
});
