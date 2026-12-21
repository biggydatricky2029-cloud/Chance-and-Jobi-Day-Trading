// Position sizing. Used by the browser and by the AI coach, so both give the same answer.

/**
 * How much to buy so that being stopped out costs what you planned, fees included.
 * @param {{account:number, riskPercent:number, entry:number, stop:number, costPct?:number, whole?:boolean}} p
 *   whole: true for stocks (no fractional shares on stop orders at most brokers)
 */
export function sizePosition({ account, riskPercent, entry, stop, costPct = 0, whole = true }) {
  const nums = [account, riskPercent, entry, stop, costPct];
  if (!nums.every(Number.isFinite) || account <= 0 || riskPercent <= 0 || entry <= 0 || stop <= 0 || entry === stop) return null;
  const budget = account * (riskPercent / 100);
  const lossPerUnit = Math.abs(entry - stop) + entry * costPct;
  let units = budget / lossPerUnit;
  // Never size past the cash in the account: no borrowing.
  const affordable = account / entry;
  const capped = units > affordable;
  if (capped) units = affordable;
  units = whole ? Math.floor(units) : Number(units.toPrecision(4));
  // Rounding for display must never push the cost above the account.
  if (!whole && units > affordable) units *= 0.999;
  return {
    units,
    cost: units * entry,
    lossAtStop: units * lossPerUnit,
    fees: units * entry * costPct,
    budget,
    capped,
  };
}
