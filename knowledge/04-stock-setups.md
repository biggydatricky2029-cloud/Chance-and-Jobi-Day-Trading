# Stock setups
> Opening range breakout, VWAP pullback and others: the exact rules, and how good the evidence is.

A setup is a pattern you can describe so precisely that two people would take the same trade. If you cannot write it down, you cannot test it.

## First, pick the right stock

What you trade matters more than how. The research that made the opening range breakout look good found the plain version returned about 3% a year. Limiting it to **stocks in play** did nearly all the work. [1]

A stock is in play when it has:

- **Unusual volume:** at least 1.5 to 2 times normal for that time of day
- **A fresh reason:** earnings, an FDA decision, a takeover, guidance, a big contract
- **Room to move:** a typical daily range (ATR) above $0.50
- **Easy exits:** price over $5 and over 1 million shares a day

## Opening range breakout

*Evidence: promising on paper, disputed after costs.*

1. Wait. Do nothing from 9:30 to 9:35.
2. Look at the first five-minute candle. If it closed up, you may only buy. If it closed down, you may only short.
3. Put a buy stop order at the high of that candle.
4. Stop-loss: 10% of the stock's average daily range (ATR) below the entry.
5. No profit target. Exit at the stop or just before the close.

It wins far less than half the time and relies on a few large winners. Skip one and you may have skipped the month.

**The case for:** the original study reported about 1,600% from 2016 to 2023 on the 20 busiest stocks each day, after commissions. [1] An independent re-run on QuantConnect also found strong results. [2]

**The case against:** the study did not include slippage, and the stop is so tight that a few cents matter. A re-run on index products found the pattern was real before costs and roughly zero after them. [3] Another pre-registered test on Nasdaq futures failed on new data. [4]

## Pullback to VWAP

*Evidence: popular with professionals, thin in published research.*

VWAP is the average price paid today, weighted by volume.

1. By 10:30 the stock is up at least half its normal daily range on heavy volume, and has stayed above VWAP.
2. It drifts back and touches VWAP.
3. A five-minute candle touches VWAP and closes back above it. Buy stop at that candle's high.
4. Stop just below VWAP. Target twice the risk. Out by the close.

## Others you will hear about

| Setup | The idea | Caution |
|---|---|---|
| Gap and go | Buy a stock gapping up on news as it breaks the pre-market high | Fills are poor. Many gaps fade. |
| Gap fade | Bet that a gap with no news closes | Moves without news do tend to reverse [5], but one real story ruins a week of these |
| Red to green | Buy when a stock crosses from down to up on the day | Weak on its own. Needs volume and news. |
| Bull flag | Buy the breakout from a tight pause after a sharp rise | Easy to see afterwards, hard to define beforehand |
| Late-day trend | Trade with the day's direction from 3:30 | Better supported for index funds than for single stocks |
| Low-float runner | Chase a tiny stock up 80% | Halts, dilution and pump-and-dumps. Leave it alone. |

## News makes the difference

Moves backed by news tend to continue. Moves without news tend to reverse. This is one of the better-supported findings in the research [5], and why the site shows news beside every idea.

**Sources:** [1] [Zarattini, Barbon and Aziz, "A Profitable Day Trading Strategy for the U.S. Equity Market"](https://ideas.repec.org/p/chf/rpseri/rp2498.html) and [a close reading of it](https://blog.tradoki.com/posts/opening-range-breakout-stocks-in-play-research). [2] [QuantConnect replication](https://www.quantconnect.com/research/18444/opening-range-breakout-for-stocks-in-play/). [3] [Five-index replication](https://kruegeralgorithms.com/en/research/opening-range-breakout-paper-replication). [4] [Pre-registered Nasdaq test](https://www.quantconnect.com/forum/discussion/21814/opening-range-breakout-on-nasdaq-100-futures-pre-registered-replicated-with-real-orders-failed-out-of-sample). [5] [Tetlock on news and reversals](https://projects.nber.org/confer/2009/MMf09/Tetlock.pdf).
