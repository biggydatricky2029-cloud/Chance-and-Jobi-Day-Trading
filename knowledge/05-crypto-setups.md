# Crypto setups
> Four common crypto setups, tested on a year of real prices, and why fees decide everything.

## What we found when we tested them

We ran four textbook setups over a year of hourly Coinbase prices for 16 major coins, December 2025 to December 2026. Bitcoin roughly halved in that time. Results are the average per trade, in R (1R is the amount risked).

| Setup | Trades | No costs | Alpaca fees (0.5% round trip) | Coinbase starter fees (1.6%) |
|---|---|---|---|---|
| 24-hour high breakout | 1,603 | +0.07R | -0.21R | -0.83R |
| Pullback in an uptrend | 1,773 | -0.10R | -0.40R | -1.04R |
| Washout bounce | 699 | -0.10R | -0.39R | -1.02R |
| 24-hour low breakdown (short) | 1,878 | +0.06R | -0.21R | -0.81R |

**None made money after fees.** We also tried a trend filter, wider stops and letting winners run: 28 versions in all, none profitable after a 0.5% cost on the part of the year held back for checking.

We then asked whether switching to whichever setup had been working lately would help. It did not. What worked over the past 30, 60 or 90 days said nothing about the next day.

The site re-runs this test every week, so the numbers on the Record page may have moved since this was written.

## Fees decide everything

A coin's typical stop on these setups is about 2.7% away. If getting in and out costs 1.6%, you give up well over half of what you risk before price moves at all.

| Where | Starter fee, taker / maker | Rough round trip |
|---|---|---|
| Coinbase Advanced | 0.90% / 0.50% | 1.6% |
| Kraken Pro | 0.80% / 0.40% | 1.4% |
| Alpaca | 0.25% / 0.15% | 0.5% with slippage |

These are December 2026 figures for small accounts in the US and they change often, so check your own fee page. The simple "Buy" button in most apps costs more than the "Advanced" or "Pro" screen of the same company.

**Before anything else, move to the cheapest venue you can, and use limit orders where the setup allows it.**

## The setups

**24-hour high breakout.** Uptrend (20-hour average above 50-hour), price near its 24-hour high, volume 20% above normal. Buy stop just above the high. Stop two hourly ranges (ATR) below. Target twice the risk. Out within a day.

**Pullback in an uptrend.** Price dips to its 20-hour average and closes back above it. Buy stop above that candle. Stop below the low or the 50-hour average.

**Washout bounce.** Price is stretched far below its average, RSI under 28, and prints its first up hour. Buy stop above that hour. Target is the average. Quick in, quick out.

**24-hour low breakdown.** The breakout upside down. Needs a way to short, such as regulated futures.

## Crypto-specific things to know

- **Bitcoin leads.** When it falls hard nearly everything falls with it. Check it first, always.
- **Time of day matters.** Trading is most active when US and European hours overlap. The small hours and weekends are thin, and thin markets have ugly fills.
- **No halts.** Nothing stops a crash. Keep a stop on the exchange, not in your head.
- **Futures and leverage.** Perpetual futures charge a funding fee every few hours, and at 10x a 10% move wipes you out.
- **Coin unlocks.** Scheduled releases of new tokens add supply. Check before trading smaller coins.
- **Custody.** An exchange can fail. Keep there only what you are trading.
