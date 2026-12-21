// `npm run check`: tests every connection and says in plain words what to fix.
import Anthropic from '@anthropic-ai/sdk';
import { config, hasAi, hasStocks } from '../src/config.js';
import * as coinbase from '../src/data/coinbase.js';
import * as paprika from '../src/data/coinpaprika.js';
import * as feeds from '../src/data/feeds.js';
import * as alpaca from '../src/data/alpaca.js';
import { anthropic, explain } from '../src/ai/client.js';

let broken = 0;
async function check(name, run) {
  try {
    console.log(`  ok    ${name}: ${await run()}`);
  } catch (err) {
    broken++;
    console.log(`  FAIL  ${name}: ${String(err instanceof Anthropic.APIError ? explain(err) : err.message).split('\n')[0]}`);
  }
}

console.log('\nFree feeds (no key needed)');
await Promise.all([
  check('Coinbase prices', async () => `${(await coinbase.stats()).size} coins`),
  check('CoinPaprika', async () => `${(await paprika.tickers()).length} coins`),
  check('News', async () => {
    const { items, errors } = await feeds.headlines();
    if (!items.length) throw new Error(Object.values(errors)[0] ?? 'no headlines');
    const down = Object.keys(errors);
    return `${items.length} headlines${down.length ? ` (not answering right now: ${down.join(', ')})` : ''}`;
  }),
  check('Trading halts', async () => `${(await feeds.halts()).length} listed`),
  check('Economic calendar', async () => `${(await feeds.economicCalendar()).length} reports this week`),
]);

console.log('\nStocks (Alpaca)');
if (!hasStocks()) console.log('  off   Add ALPACA_KEY_ID and ALPACA_SECRET_KEY to .env. See "Connect stocks" in README.md.');
else {
  await check('Stock list', async () => `${(await alpaca.assets()).length} stocks`);
  await check('Prices', async () => {
    const spy = (await alpaca.snapshots(['SPY'])).get('SPY');
    if (!spy) throw new Error('Alpaca answered but sent no price for SPY');
    return `SPY is at $${spy.price}`;
  });
  await check('Stock news', async () => `${(await alpaca.news({ limit: 5 })).length} headlines`);
}

console.log('\nAI coach (Anthropic)');
if (!hasAi()) console.log('  off   Add ANTHROPIC_API_KEY to .env. See "Connect the AI coach" in README.md.');
else {
  // Reads only, so this costs nothing.
  await check('Key and model', async () => (await anthropic().models.retrieve(config.ai.model)).display_name);
  await check('Agent access', async () => {
    await anthropic().beta.agents.list({ limit: 1 });
    return 'allowed';
  });
}

console.log(broken ? `\n${broken} ${broken === 1 ? 'thing needs' : 'things need'} attention.\n` : '\nEverything that is switched on works.\n');
process.exit(broken ? 1 : 0);
