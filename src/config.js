import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const env = (name, fallback = '') => (process.env[name] ?? '').trim() || fallback;
const num = (name, fallback) => {
  const v = Number(env(name, String(fallback)));
  if (!Number.isFinite(v)) throw new Error(`${name} must be a number`);
  return v;
};

export const config = {
  port: num('PORT', 3000),
  host: env('HOST', '127.0.0.1'),
  password: env('APP_PASSWORD'),
  dataDir: path.resolve(ROOT, env('DATA_DIR', 'data')),

  alpaca: {
    key: env('ALPACA_KEY_ID'),
    secret: env('ALPACA_SECRET_KEY'),
    // "free" = real-time prices from the IEX exchange plus the full market 15
    // minutes late. "paid" = Alpaca's Algo Trader Plus, full market in real time.
    plan: env('ALPACA_PLAN', 'free'),
    // Alpaca allows 200 requests a minute on the free plan and far more on the paid one.
    perSecond: num('ALPACA_REQUESTS_PER_SECOND', env('ALPACA_PLAN') === 'paid' ? 50 : 3),
    // Only changed by the tests, which run against a stand-in.
    dataUrl: env('ALPACA_DATA_URL', 'https://data.alpaca.markets'),
    tradingUrl: env('ALPACA_TRADING_URL', 'https://paper-api.alpaca.markets'),
  },

  ai: {
    key: env('ANTHROPIC_API_KEY'),
    model: env('AI_MODEL', 'claude-opus-5-6'),
    // Hard ceiling per conversation, enforced by Anthropic's servers.
    chatBudgetUsd: num('AI_CHAT_BUDGET_USD', 3),
    // How many times a day the site may ask the AI to read headlines for the plan.
    newsReadsPerDay: num('AI_NEWS_READS_PER_DAY', 12),
  },
};

export const hasStocks = () => Boolean(config.alpaca.key && config.alpaca.secret);
export const hasAi = () => Boolean(config.ai.key);
