// Plays one order forward through price bars and says what happened.
// The backtest and the live track record both use this, so a published idea is
// graded by exactly the rules it was tested with.
//
// Where a bar is ambiguous we assume the worse outcome:
//  - stop and target inside the same bar  -> the stop was hit first
//  - price gaps through the stop          -> filled at the (worse) open
//  - a breakout entry gaps past the entry -> filled at the (worse) open

/**
 * @typedef {Object} Order
 * @property {'long'|'short'} side
 * @property {'stop'|'limit'|'market'} type  stop = buy a breakout, limit = buy a dip
 * @property {number} entry
 * @property {number} stop
 * @property {number|null} target   null = no fixed target, exit on time
 * @property {number} cancelAt     time (ms) after which an unfilled order is cancelled
 * @property {number} exitAt       time (ms) by which the position is closed no matter what
 */

/**
 * @param {import('./indicators.js').Bar[]} bars
 * @param {number} i  index of the last bar known when the order was placed
 * @param {Order} order
 * @param {number} barMs  length of one bar
 */
export function simulate(bars, i, order, barMs) {
  const dir = order.side === 'long' ? 1 : -1;
  const risk = (order.entry - order.stop) * dir;
  if (!(risk > 0)) throw new Error('stop must be on the losing side of entry');

  let fill = null;
  let fillIdx = -1;

  for (let j = i + 1; j < bars.length; j++) {
    const b = bars[j];
    const better = dir === 1 ? b.h : b.l;
    const worse = dir === 1 ? b.l : b.h;
    let filledThisBar = false;

    if (fill === null) {
      if (b.t >= order.cancelAt) return { status: 'expired', endIdx: j };
      if (order.type === 'market') {
        fill = b.o;
      } else if (order.type === 'stop' && (better - order.entry) * dir >= 0) {
        fill = (b.o - order.entry) * dir > 0 ? b.o : order.entry;
      } else if (order.type === 'limit' && (worse - order.entry) * dir <= 0) {
        fill = (b.o - order.entry) * dir < 0 ? b.o : order.entry;
      } else {
        continue;
      }
      fillIdx = j;
      filledThisBar = true;
    }

    const done = (exit, status) => ({
      status,
      fill,
      exit,
      fillIdx,
      endIdx: j,
      // R = result as a multiple of what was planned to be risked.
      r: ((exit - fill) * dir) / risk,
      riskPct: risk / order.entry,
    });

    // A gap in the data can jump past the exit time; leave at the first price we see.
    if (!filledThisBar && b.t >= order.exitAt) return done(b.o, 'timed-out');

    if ((worse - order.stop) * dir <= 0) {
      const gapped = !filledThisBar && (b.o - order.stop) * dir < 0;
      return done(gapped ? b.o : order.stop, 'stopped');
    }
    // On the entry bar of a breakout or dip we cannot tell whether the target
    // printed before or after our fill, so a same-bar target does not count.
    if (order.target !== null && !filledThisBar && (better - order.target) * dir >= 0) {
      return done((b.o - order.target) * dir > 0 ? b.o : order.target, 'target');
    }
    if (b.t + barMs >= order.exitAt) return done(b.c, 'timed-out');
  }
  const endIdx = bars.length - 1;
  if (fill === null) return { status: 'waiting', endIdx };
  return { status: 'open', fill, fillIdx, endIdx, r: ((bars[endIdx].c - fill) * dir) / risk, riskPct: risk / order.entry };
}

export const isFinished = (status) => ['stopped', 'target', 'timed-out'].includes(status);
