// npm run backtest            re-measure the crypto setups (about a minute)
// npm run backtest -- stocks  measure the stock setups (needs Alpaca keys)
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, hasStocks } from '../src/config.js';
import { writeJson } from '../src/store.js';
import { studyCrypto, studyStocks } from '../src/engine/studies.js';
import { summarize, verdict } from '../src/engine/backtest.js';
import { setupById } from '../src/engine/setups.js';

const asset = process.argv[2] === 'stocks' ? 'stocks' : 'crypto';
const ship = process.argv.includes('--ship'); // also update the copy stored in the repo

const LIQUID = 'AAPL MSFT NVDA AMZN META GOOGL TSLA AMD AVGO NFLX INTC MU PLTR COIN MSTR HOOD SOFI UBER SHOP SNOW CRWD PANW ORCL CRM ADBE QCOM MRVL SMCI ARM DELL BA GE CAT DE F GM RIVN NIO XOM CVX OXY SLB JPM BAC WFC C GS MS PFE MRNA LLY UNH CVS WMT TGT COST HD LOW NKE SBUX MCD DIS ROKU SNAP PINS RBLX U DKNG CCL DAL UAL AAL ABNB PYPL AFRM UPST MARA RIOT CLSK'.split(' ');

if (asset === 'stocks' && !hasStocks()) {
  console.error('Add ALPACA_KEY_ID and ALPACA_SECRET_KEY to .env first (free at alpaca.markets).');
  process.exit(1);
}
const study = asset === 'stocks' ? await studyStocks(LIQUID, { log: console.log }) : await studyCrypto({ log: console.log });
writeJson(`study-${asset}.json`, study);
if (ship) {
  fs.mkdirSync(path.join(ROOT, 'research'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'research', `${asset}.json`), JSON.stringify(study));
}

const f = (x) => (x === null ? '-' : `${x >= 0 ? '+' : ''}${x.toFixed(2)}R`);
const costs = asset === 'stocks' ? [0, 0.0006, 0.0015] : [0, 0.005, 0.016];
console.log(`\n${study.symbols.length} symbols, ${new Date(study.from).toDateString()} to ${new Date(study.to).toDateString()}\n`);
for (const [id, rows] of Object.entries(study.setups)) {
  const trades = rows.map(([t, r, riskPct]) => ({ t: t * 60_000, r, riskPct }));
  const cells = costs.map((c) => {
    const s = summarize(trades, c);
    return `${(c * 100).toFixed(2)}% cost: ${f(s.avgR)} +/-${s.margin?.toFixed(2)} (${verdict(s)})`;
  });
  console.log(`${setupById(id).name.padEnd(32)} ${String(trades.length).padStart(5)} trades   ${cells.join('   ')}`);
}
