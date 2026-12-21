const US = 'en-US';
const nf = (opt) => new Intl.NumberFormat(US, opt);
const usd = nf({ style: 'currency', currency: 'USD' });
const usd0 = nf({ style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const usd4 = nf({ style: 'currency', currency: 'USD', maximumFractionDigits: 4 });
const compact = nf({ notation: 'compact', maximumFractionDigits: 1 });
const plain = nf({});
const sig = nf({ maximumSignificantDigits: 6 });
const none = (x) => x === null || x === undefined || !Number.isFinite(x);

export function price(x) {
  if (none(x)) return '–';
  const a = Math.abs(x);
  if (a >= 10 || a === 0) return usd.format(x);
  if (a >= 1) return usd4.format(x); // cents are too coarse for a $2 coin
  return `$${x.toFixed(Math.min(12, 3 - Math.floor(Math.log10(a))))}`;
}
export const money = (x) => (none(x) ? '–' : (Math.abs(x) < 100 ? usd : usd0).format(x));
export const big = (x) => (none(x) ? '–' : `$${compact.format(x)}`);
export const count = (x) => plain.format(x);
export const units = (x) => sig.format(x);
export const percent = (x, d = 1) => (none(x) ? '–' : `${(x * 100).toFixed(d)}%`);
export const times = (x) => (none(x) ? '–' : `${x.toFixed(1)}x`);
export const signedR = (x) => (none(x) ? '–' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(2)}R`);

/** ▲ 2.31% / ▼ 0.40%: direction is always shown by the arrow, not just the colour. */
export function change(x) {
  if (none(x)) return { text: '–', dir: 'flat' };
  const v = Math.abs(x * 100);
  const text = `${v.toFixed(v >= 100 ? 0 : 2)}%`;
  if (Number(v.toFixed(2)) === 0) return { text, dir: 'flat' };
  return { text: `${x > 0 ? '▲' : '▼'} ${text}`, dir: x > 0 ? 'up' : 'down' };
}

const clockFmt = new Intl.DateTimeFormat(US, { hour: 'numeric', minute: '2-digit' });
const dayFmt = new Intl.DateTimeFormat(US, { weekday: 'short' });
const dateFmt = new Intl.DateTimeFormat(US, { month: 'short', day: 'numeric' });
export const longDate = new Intl.DateTimeFormat(US, { weekday: 'long', month: 'long', day: 'numeric' });
export const date = (t) => dateFmt.format(t);

/** "3:55 PM", or "Tue 3:55 PM" when it isn't today. Always the reader's own time zone. */
export function clock(t) {
  const d = new Date(t);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return clockFmt.format(d);
  const near = Math.abs(d - now) < 6 * 864e5;
  return `${near ? dayFmt.format(d) : dateFmt.format(d)} ${clockFmt.format(d)}`;
}
export function ago(t) {
  const m = Math.round((Date.now() - t) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 60 * 24) return `${Math.round(m / 60)} hr ago`;
  return `${Math.round(m / 1440)} d ago`;
}
