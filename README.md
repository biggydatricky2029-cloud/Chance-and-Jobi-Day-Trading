# Chance & Jobi's Trading Desk

A private website that follows US stocks and crypto, reads the news around them, and turns it into one plan for the day. An AI coach answers your questions and can see everything the site sees.

- **Today:** what to trade, practice or skip, with the exact entry, stop, target and size for your account
- **Markets:** about 2,000 coins, plus every US-listed stock and ETF that Alpaca offers
- **News:** headlines marked likely up or likely down, trading halts, and the economic reports that move everything
- **Record:** every idea the site has published, graded against real prices
- **Playbook:** 13 guides drawn from studies, current rules and the classic trading books
- **Coach:** ask it anything about trading

## Read this first

Most people who day trade lose money. This site cannot change that, and it will not pretend to.

Before a setup gets a "Trade" stamp, it has to have made money on past prices **after your fees**, by more than luck would explain. We tested four popular crypto setups on a year of prices. All four lost money at normal Coinbase fees. So with crypto alone, the plan will usually say **"Stand aside today."** That is the site working, not a fault.

It gives general information, not advice from a licensed adviser. It cannot place trades.

## Start it

You need [Node.js](https://nodejs.org) version 20.12 or newer (the "LTS" download). Open a terminal in this folder, then run these one at a time.

```bash
npm install
```

```bash
npm start
```

Open <http://localhost:3000>. Crypto, news, the plan, the record and the playbook all work right away with no accounts or keys. The first scan takes about a minute.

Leave the terminal window open while you use the site. Press Ctrl+C to stop it. Ideas are only found and logged while it is running.

## Make the .env file

Keys for stocks and the coach go in a file called `.env` in this folder. Make it once by copying the example.

On a Mac:

```bash
cp .env.example .env
```

```bash
open -e .env
```

On Windows:

```bash
copy .env.example .env
```

```bash
notepad .env
```

Keys are like passwords. Do not post them, email them, or paste them into a chat. Git is set to ignore `.env`, so it will not be uploaded.

### Connect stocks

Free. No deposit needed.

1. Make an account at [alpaca.markets](https://alpaca.markets).
2. Switch to the **paper trading** account and generate API keys.
3. Put both values in `.env` as `ALPACA_KEY_ID` and `ALPACA_SECRET_KEY`.
4. Stop the site and start it again.

A few minutes after the first start with keys, the site begins testing its stock setups on about six months of prices. Until that finishes, stock ideas are stamped "Practice."

The free plan gives live prices from one exchange (IEX) and full-market volume 15 minutes late. That is fine for learning. If you pay for Alpaca's Algo Trader Plus, set `ALPACA_PLAN=paid`.

### Connect the AI coach

Billed by use.

1. Sign up at [platform.claude.com](https://platform.claude.com), add a little credit, and create an API key.
2. Put it in `.env` as `ANTHROPIC_API_KEY`.
3. Stop the site and start it again.

What it costs:

- **Chat:** you pay for the text the AI reads and writes, $10 per 1,000 web searches, and $0.08 per hour while it is working. Each conversation stops at $3. Change that with `AI_CHAT_BUDGET_USD`.
- **Reading headlines:** at most 12 times a day, and only while someone has the site open. Change that with `AI_NEWS_READS_PER_DAY`, or set it to 0. The site then judges headlines by their wording.

Set a monthly spending limit in the Anthropic console too.

Conversations run on Anthropic's servers and are kept there until deleted. Do not type account numbers or passwords into the chat.

### Check that it works

```bash
npm run check
```

This tests every connection and says what to fix.

## Use it from your phone or share it

By default only the computer running the site can open it. To reach it from other devices, set both of these in `.env`:

```
HOST=0.0.0.0
APP_PASSWORD=pick-something-long
```

The site will not start on a public address without a password. Anyone with the password can use your AI credit.

On your home network, open `http://<your computer's IP address>:3000`. To put it on the internet, use a host that runs Node, gives you HTTPS, and keeps files between restarts. Set the same values there as environment variables and point `DATA_DIR` at the permanent disk. Never expose it without HTTPS, because the password would travel in the open.

Keep it private. The free data feeds are for personal use, and offering trade recommendations to the public can require registering as an investment adviser.

## Limits worth knowing

- "Every coin" means the 2,000 or so largest. Prices for coins not traded on Coinbase are up to five minutes old.
- Setups are only looked for in the busiest names: up to 50 coins each hour, and 25 stocks every five minutes while the market is open.
- The checks on each ticket (volume, news, market direction) only put ideas in order. They have not been shown to predict winners.
- Past-price tests use coins and stocks that are popular today, which flatters the results a little. Trust the Record page more.
- Prices can be late or wrong. Check your broker's screen before you act.

## For developers

Node, Express and plain JavaScript, with no build step. Data is stored as JSON in `data/`.

| Folder | What is in it |
| --- | --- |
| `src/data` | One file per data source |
| `src/engine` | Setups, simulator, backtest, daily plan, grading |
| `src/ai` | The coach (Claude Managed Agents), its tools, the headline reader |
| `knowledge` | The playbook. The coach reads these files too |
| `public` | The website |
| `research` | Shipped crypto test results |

`npm test` runs the tests against stand-ins for Alpaca and Anthropic, so it needs no keys and costs nothing. `npm run backtest` re-measures the crypto setups. `npm run backtest -- stocks` measures the stock setups.
