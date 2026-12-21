# Risk: the part you control
> Position size, stop-losses, daily limits and the arithmetic of staying in the game.

You cannot control whether a trade wins. You can control exactly how much it costs when it loses. That is most of the job.

## The one formula

**Size = dollars you will risk ÷ distance from entry to stop**

Say you have $5,000 and risk 1%, which is $50. You want to buy at $20.00 with a stop at $19.60, 40 cents away.

$50 ÷ $0.40 = **125 shares**, a $2,500 position.

If the stop is hit you lose about $50. The size comes from the stop, never the other way round. The site does this sum for you, fees included.

## Think in R

R is what you risk on a trade. In the example, 1R = $50. Making $100 is +2R. Being stopped out is -1R. Using R lets you compare trades of any size and see your real edge:

**Average R per trade = (win rate × average win) - (loss rate × average loss) - costs**

| Win rate | Average win needed to break even, before costs |
|---|---|
| 30% | 2.33R |
| 40% | 1.5R |
| 50% | 1R |
| 60% | 0.67R |

A 40% win rate can be excellent and a 70% win rate can go broke. Anyone who quotes a win rate without the size of wins and losses is telling you nothing.

## Why small risk matters

Losing streaks are normal. With a 45% win rate, a run of 8 losses in a row somewhere in 200 trades is more likely than not.

| Risk per trade | After 8 straight losses | Gain needed to recover |
|---|---|---|
| 0.5% | down 3.9% | 4.1% |
| 1% | down 7.7% | 8.4% |
| 2% | down 14.9% | 17.5% |
| 5% | down 33.7% | 50.7% |
| 10% | down 57.0% | 132% |

## House rules worth adopting

- **Per trade:** risk 0.25% to 1%. Use the low end until you have 100 graded trades.
- **Per day:** stop at -2R to -3R. Close the platform. The worst days come from trying to win it back.
- **At once:** no more than two or three open trades, and treat coins that move together as one trade. Five long altcoin positions are one big bet on Bitcoin.
- **Stops:** place the stop order the moment you are filled. Move it only in your favour.
- **Never add to a loser.** Averaging down turns a planned small loss into an unplanned large one.
- **Borrowing:** margin multiplies losses exactly as much as gains.

## What a stop cannot do

A stop-loss becomes a market order when it triggers. If price gaps straight past it, on overnight news, after a trading halt or in a fast crypto drop, you are filled at the next available price, which can be far worse. That is one more reason to keep size small and to avoid holding day trades overnight.
