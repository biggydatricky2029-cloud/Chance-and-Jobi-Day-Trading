// US market clock. Everything is worked out in New York time.

const fmt = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  hourCycle: 'h23',
  weekday: 'short',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

/** @returns {{date:string, minutes:number, weekday:string}} minutes = since midnight ET */
export function et(ms = Date.now()) {
  const p = Object.fromEntries(fmt.formatToParts(ms).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute), weekday: p.weekday };
}

const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const dow = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
const nth = (y, m, weekday, n) => 1 + ((weekday - dow(y, m, 1) + 7) % 7) + (n - 1) * 7;

function lastMonday(y, m) {
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return last - ((dow(y, m, last) + 6) % 7);
}

function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4;
  const g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30;
  const i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(Date.UTC(y, Math.floor(n / 31) - 1, (n % 31) + 1));
}

function observed(y, m, d, { newYear = false } = {}) {
  const w = dow(y, m, d);
  // The exchanges do not close on Dec 31 when Jan 1 falls on a Saturday.
  if (w === 6) return newYear ? null : new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
  if (w === 0) return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  return iso(y, m, d);
}

const cache = new Map();
function yearCalendar(y) {
  if (cache.has(y)) return cache.get(y);
  const goodFriday = new Date(easter(y).getTime() - 2 * 864e5).toISOString().slice(0, 10);
  const thanksgiving = nth(y, 11, 4, 4);
  const closed = new Map([
    [observed(y, 1, 1, { newYear: true }), "New Year's Day"],
    [iso(y, 1, nth(y, 1, 1, 3)), 'Martin Luther King Jr. Day'],
    [iso(y, 2, nth(y, 2, 1, 3)), "Presidents' Day"],
    [goodFriday, 'Good Friday'],
    [iso(y, 5, lastMonday(y, 5)), 'Memorial Day'],
    [observed(y, 6, 19), 'Juneteenth'],
    [observed(y, 7, 4), 'Independence Day'],
    [iso(y, 9, nth(y, 9, 1, 1)), 'Labor Day'],
    [iso(y, 11, thanksgiving), 'Thanksgiving'],
    [observed(y, 12, 25), 'Christmas'],
  ]);
  closed.delete(null);
  const early = new Set([iso(y, 11, thanksgiving + 1), iso(y, 12, 24), iso(y, 7, 3)].filter((d) => !closed.has(d)));
  const value = { closed, early };
  cache.set(y, value);
  return value;
}

/** Regular session for a calendar date, or null when the market is shut. */
export function session(date) {
  const [y, m, d] = date.split('-').map(Number);
  const w = dow(y, m, d);
  if (w === 0 || w === 6) return null;
  const cal = yearCalendar(y);
  if (cal.closed.has(date)) return null;
  return { date, open: 570, close: cal.early.has(date) ? 780 : 960, early: cal.early.has(date) };
}

export const holidayName = (date) => yearCalendar(Number(date.slice(0, 4))).closed.get(date) ?? null;

export function nextSession(date) {
  let t = Date.parse(`${date}T12:00:00Z`);
  for (;;) {
    t += 864e5;
    const s = session(new Date(t).toISOString().slice(0, 10));
    if (s) return s;
  }
}

export const hhmm = (minutes) => {
  const h = Math.floor(minutes / 60);
  return `${((h + 11) % 12) + 1}:${String(minutes % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};

/** What is the stock market doing right now, in words a person can act on? */
export function marketStatus(ms = Date.now()) {
  const now = et(ms);
  const today = session(now.date);
  const base = { date: now.date, minutes: now.minutes, session: today };
  if (today && now.minutes < today.open) {
    const pre = now.minutes >= 240;
    return { ...base, phase: pre ? 'pre-market' : 'closed', label: `Stocks open at ${hhmm(today.open)} ET`, tradeDate: today.date };
  }
  if (today && now.minutes < today.close) {
    const since = now.minutes - today.open;
    const phase = since < 5 ? 'opening' : since < 90 ? 'morning' : today.close - now.minutes <= 60 ? 'power-hour' : 'midday';
    return { ...base, phase, label: `Stocks open until ${hhmm(today.close)} ET${today.early ? ' (early close)' : ''}`, tradeDate: today.date };
  }
  const next = nextSession(now.date);
  const holiday = holidayName(now.date);
  const day = new Date(`${next.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
  return {
    ...base,
    phase: today && now.minutes < 1200 ? 'after-hours' : 'closed',
    label: `Stocks closed${holiday ? ` for ${holiday}` : ''}. Next open ${day} ${hhmm(next.open)} ET`,
    tradeDate: next.date,
  };
}

export const isOpen = (status) => ['opening', 'morning', 'midday', 'power-hour'].includes(status.phase);
