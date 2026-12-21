import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import { config, ROOT, hasAi, hasStocks } from './config.js';
import * as market from './market.js';
import * as news from './news.js';
import { detail } from './detail.js';
import { getPlan, scanCrypto, scanStocks, stocksInPlay } from './engine/plan.js';
import { trackRecord, gradeAll } from './engine/tracker.js';
import { refreshStudies } from './engine/studies.js';
import { getSettings, saveSettings, CRYPTO_VENUES } from './settings.js';
import { guides, guide } from './playbook.js';
import { marketStatus, isOpen } from './clock.js';
import { ask, stop, isBusy, ensureAgent } from './ai/agent.js';
import { explain } from './ai/client.js';
import { readNews } from './ai/newsreader.js';

const LOCAL = ['127.0.0.1', '::1', 'localhost'].includes(config.host);
if (!LOCAL && !config.password) {
  console.error('Refusing to start: HOST makes this site reachable by others, so APP_PASSWORD must be set.\nWithout it, anyone who finds the address could spend your AI credit.');
  process.exit(1);
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  next();
});
app.use(express.json({ limit: '64kb' }));

// ---------------------------------------------------------------- password

const sign = (v) => crypto.createHmac('sha256', `desk:${config.password}`).update(v).digest('base64url');
const same = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(a).digest(), crypto.createHash('sha256').update(b).digest());
const cookie = (req) => req.headers.cookie?.match(/(?:^|;\s*)desk=([^;]+)/)?.[1] ?? '';

function signedIn(req) {
  if (!config.password) return true;
  const [expires, sig] = cookie(req).split('.');
  return Boolean(expires && sig) && same(sig, sign(expires)) && Number(expires) > Date.now();
}

const attempts = new Map(); // ip -> { n, until }
app.post('/api/login', (req, res) => {
  const seen = attempts.get(req.ip);
  if (seen && seen.n >= 8 && seen.until > Date.now()) return res.status(429).json({ error: 'Too many tries. Wait 15 minutes.' });
  if (!config.password || !same(String(req.body?.password ?? ''), config.password)) {
    attempts.set(req.ip, { n: (seen?.until > Date.now() ? seen.n : 0) + 1, until: Date.now() + 15 * 60_000 });
    return res.status(401).json({ error: 'That password is not right.' });
  }
  attempts.delete(req.ip);
  const expires = String(Date.now() + 30 * 864e5);
  res.cookie('desk', `${expires}.${sign(expires)}`, { httpOnly: true, sameSite: 'strict', secure: req.secure, maxAge: 30 * 864e5 });
  res.json({ ok: true });
});

let lastVisit = 0;
app.use('/api', (req, res, next) => {
  if (!signedIn(req)) return res.status(401).json({ error: 'Sign in first', signIn: true });
  // Browsers cannot send this header cross-site without permission, so other
  // websites can't make a signed-in browser spend AI credit or change settings.
  if (req.method !== 'GET' && req.get('x-desk') !== '1') return res.status(403).json({ error: 'Bad request' });
  lastVisit = Date.now();
  next();
});

// ---------------------------------------------------------------- data

const INDEXES = ['SPY', 'QQQ', 'IWM'];
const COINS = ['BTC-USD', 'ETH-USD', 'SOL-USD'];

app.get('/api/overview', (req, res) => {
  res.json({
    now: Date.now(),
    status: marketStatus(),
    tickers: [...INDEXES.map((s) => market.stocks.get(s)), ...COINS.map((s) => market.crypto.get(s))].filter(Boolean),
    breadth: market.breadth(),
    counts: { stocks: market.stocks.size, crypto: market.crypto.size },
    connected: { ai: hasAi(), stocks: hasStocks() },
    health: market.health,
  });
});

app.get('/api/plan', (req, res) => res.json(getPlan()));
app.get('/api/record', (req, res) => res.json(trackRecord()));

const text = (v, max = 60) => (typeof v === 'string' ? v.slice(0, max) : undefined);
const number = (v, fallback, max) => {
  const x = Number(v);
  return v !== undefined && Number.isFinite(x) && x >= 0 ? Math.min(x, max) : fallback;
};

app.get('/api/market', (req, res) => {
  const q = req.query;
  res.json(
    market.query({
      asset: q.asset === 'crypto' ? 'crypto' : 'stock',
      q: text(q.q) ?? '',
      sort: text(q.sort),
      dir: q.dir === 'asc' ? 'asc' : 'desc',
      minDollarVolume: number(q.minDollarVolume, 0, 1e15),
      limit: number(q.limit, 50, 200),
      offset: number(q.offset, 0, 1e6),
    }),
  );
});

app.get('/api/asset/:asset/:id', async (req, res) => {
  const row = market.find(req.params.id, req.params.asset === 'crypto' ? 'crypto' : 'stock');
  if (!row) return res.status(404).json({ error: `${text(req.params.id, 20)} is not being followed.` });
  res.json(await detail(row));
});

app.get('/api/news', (req, res) => {
  const topic = ['crypto', 'stocks', 'market'].includes(req.query.topic) ? req.query.topic : undefined;
  res.json({ items: news.latest({ topic, q: text(req.query.q), limit: 100 }), events: news.upcomingEvents(24 * 6), halts: news.halts.slice(0, 40) });
});

app.get('/api/playbook', (req, res) => res.json(guides.map(({ id, title, summary }) => ({ id, title, summary }))));
app.get('/api/playbook/:id', (req, res) => {
  const g = guide(req.params.id);
  if (!g) return res.status(404).json({ error: 'No such guide' });
  res.json(g);
});

app.get('/api/settings', (req, res) => res.json({ ...getSettings(), venues: CRYPTO_VENUES }));
app.put('/api/settings', (req, res) => {
  try {
    res.json({ ...saveSettings(req.body ?? {}), venues: CRYPTO_VENUES });
  } catch (err) {
    if (!(err instanceof RangeError)) throw err;
    res.status(400).json({ error: err.message });
  }
});

// ---------------------------------------------------------------- chat

/** What the coach should know about right now and about the person asking. */
function chatContext(body) {
  const s = getSettings();
  const account = number(body.account, null, 1e9);
  const risk = number(body.riskPercent, null, 100);
  const viewing = text(body.viewing, 20)?.replace(/[^\w.-]/g, '');
  return [
    `Current time: ${new Date().toISOString()} (UTC). ${marketStatus().label}.`,
    `Data connections: crypto on; stocks ${hasStocks() ? 'on' : 'NOT connected'}.`,
    account ? `This user's trading account is $${account} and they risk ${risk ?? 1}% per trade.` : 'This user has not entered an account size. Ask before giving a position size.',
    `Costs used in the plan: crypto ${(s.cryptoCost * 100).toFixed(2)}% round trip (${s.cryptoVenueName}); stocks ${(s.stockCost * 100).toFixed(2)}% round trip. Short selling ideas: stocks ${s.shortStocks ? 'on' : 'off'}, crypto ${s.shortCrypto ? 'on' : 'off'}.`,
    viewing ? `They are looking at the page for ${viewing}.` : '',
  ].filter(Boolean).join('\n');
}

const CHAT_ID = /^[\w-]{8,64}$/;

app.post('/api/chat', async (req, res) => {
  const { id, message } = req.body ?? {};
  if (!hasAi()) return res.status(503).json({ error: 'The AI coach needs an Anthropic API key. Add ANTHROPIC_API_KEY to the .env file and restart.' });
  if (typeof id !== 'string' || !CHAT_ID.test(id)) return res.status(400).json({ error: 'Bad chat id' });
  if (typeof message !== 'string' || !message.trim() || message.length > 8000) return res.status(400).json({ error: 'Type a question of up to 8,000 characters.' });
  if (isBusy(id)) return res.status(409).json({ error: 'Still answering your last question.' });

  res.set({ 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  const emit = (e) => res.writable && res.write(`${JSON.stringify(e)}\n`);
  const beat = setInterval(() => emit({ type: 'ping' }), 15_000);
  try {
    await ask(id, message.trim(), chatContext(req.body), emit);
  } finally {
    clearInterval(beat);
    emit({ type: 'done' });
    res.end();
  }
});

app.post('/api/chat/stop', async (req, res) => {
  if (typeof req.body?.id === 'string') await stop(req.body.id);
  res.json({ ok: true });
});

// ---------------------------------------------------------------- pages

const pkg = (p) => path.join(ROOT, 'node_modules', p);
app.use('/vendor/charts.js', express.static(pkg('lightweight-charts/dist/lightweight-charts.standalone.production.mjs')));
app.use('/vendor/marked.js', express.static(pkg('marked/lib/marked.esm.js')));
app.use('/vendor/purify.js', express.static(pkg('dompurify/dist/purify.es.mjs')));
app.use('/vendor/plex', express.static(pkg('@fontsource/ibm-plex-sans'), { maxAge: '30d' }));
app.use('/vendor/plex-condensed', express.static(pkg('@fontsource/ibm-plex-sans-condensed'), { maxAge: '30d' }));
app.use(express.static(path.join(ROOT, 'public')));
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.status && err.status < 500) return res.status(err.status).json({ error: 'Bad request' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server. Its log has the details.' });
});

// ---------------------------------------------------------------- schedule

const MIN = 60_000;
/** Run `job` now and then again `gap` after each run finishes. `gap` may be a function. */
function every(gap, job, name) {
  let failing = false;
  const run = async () => {
    try {
      await job();
      if (failing) market.mark(name);
      failing = false;
    } catch (err) {
      market.mark(name, err);
      failing = true;
    }
    setTimeout(run, typeof gap === 'function' ? gap() : gap);
  };
  return run();
}

/** Just after the next hour (or 5-minute bar) closes, so a scan always sees finished bars. */
const untilNext = (size, delay) => () => size - (Date.now() % size) + delay;

/** Lists that change rarely: hourly, but every minute until the first one arrives. */
const hourlyOnce = (loaded) => () => (loaded() ? 60 * MIN : MIN);
const hasLiveCoins = () => [...market.crypto.values()].some((c) => c.live);

async function startCrypto(ready) {
  await every(hourlyOnce(hasLiveCoins), market.refreshProducts, 'Coinbase products');
  await Promise.all([every(15_000, market.refreshCoinbase, 'Coinbase'), every(5 * MIN, market.refreshCoins, 'CoinPaprika')]);
  ready();
  await every(() => (hasLiveCoins() && market.health['Coinbase candles']?.ok !== false ? untilNext(60 * MIN, 20_000)() : MIN / 2), scanCrypto, 'Crypto scan');
}

async function startStocks() {
  if (!hasStocks()) return;
  await every(hourlyOnce(market.stockListLoaded), async () => {
    await market.refreshUniverse();
    await market.refreshDaily();
  }, 'Alpaca stock list');
  const active = () => marketStatus().phase !== 'closed';
  await every(() => (active() ? MIN : 10 * MIN), market.refreshStocks, 'Alpaca prices');
  await every(() => (isOpen(marketStatus()) ? untilNext(5 * MIN, 20_000)() : 10 * MIN), scanStocks, 'Stock scan');
}

app.listen(config.port, config.host, (err) => {
  if (err) {
    console.error(err.code === 'EADDRINUSE' ? `Port ${config.port} is already in use. Set PORT to something else in .env.` : err);
    process.exit(1);
  }
  console.log(`\n  Trading desk running at http://${LOCAL ? 'localhost' : config.host}:${config.port}`);
  console.log(`  Crypto: on   Stocks: ${hasStocks() ? 'on' : 'off (add Alpaca keys)'}   AI coach: ${hasAi() ? 'on' : 'off (add Anthropic key)'}\n`);

  // Headlines are matched to coins by name, so give the coin list a few seconds to arrive.
  const coinsLoaded = new Promise((ready) => {
    startCrypto(ready).catch((e) => market.mark('Coinbase', e));
    setTimeout(ready, 10_000);
  });
  startStocks().catch((e) => market.mark('Alpaca prices', e));
  coinsLoaded.then(() => every(5 * MIN, news.refreshNews, 'News'));
  every(() => (marketStatus().phase === 'closed' ? 15 * MIN : MIN), news.refreshHalts, 'Trading halts');
  every(60 * MIN, news.refreshCalendar, 'Economic calendar');
  setTimeout(() => every(10 * MIN, gradeAll, 'Grading ideas'), 30_000);
  // Re-measuring takes a minute or two of requests, so let the live data load first.
  setTimeout(() => every(6 * 60 * MIN, () => refreshStudies(() => stocksInPlay(80).map((s) => s.symbol)), 'Setup testing'), 3 * MIN);
  if (hasAi()) {
    ensureAgent().then(() => market.mark('AI coach'), (e) => market.mark('AI coach', explain(e)));
    // Only spend AI credit on headlines while someone is actually using the site.
    setTimeout(() => every(10 * MIN, () => (Date.now() - lastVisit < 30 * MIN ? readNews() : undefined), 'AI news reader'), 20_000);
  }
});
