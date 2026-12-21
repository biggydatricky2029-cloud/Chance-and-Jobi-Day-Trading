export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class HttpError extends Error {
  constructor(status, url, body) {
    super(`${status} from ${new URL(url).host}${body ? `: ${body.slice(0, 160)}` : ''}`);
    this.status = status;
  }
}

/** Spaces calls out so we stay under a provider's rate limit. */
export class RateLimiter {
  constructor(perSecond) {
    this.gap = 1000 / perSecond;
    this.next = 0;
  }
  async wait() {
    const now = Date.now();
    const at = Math.max(now, this.next);
    this.next = at + this.gap;
    if (at > now) await sleep(at - now);
  }
}

/** GET with a timeout and a few patient retries on 429 / 5xx / network errors. */
export async function get(url, { headers = {}, as = 'json', limiter, tries = 4, timeoutMs = 20_000 } = {}) {
  let last;
  for (let k = 0; k < tries; k++) {
    if (limiter) await limiter.wait();
    try {
      const res = await fetch(url, {
        headers: { 'user-agent': 'day-trading-desk/1.0', ...headers },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) return as === 'json' ? await res.json() : await res.text();
      last = new HttpError(res.status, url, await res.text().catch(() => ''));
      if (res.status !== 429 && res.status < 500) throw last;
    } catch (err) {
      if (err instanceof HttpError && err.status !== 429 && err.status < 500) throw err;
      last = err;
    }
    if (k < tries - 1) await sleep(600 * 2 ** k);
  }
  throw last;
}

export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}

/** Runs one copy of an async job at a time; concurrent callers share the result. */
export function singleFlight(fn) {
  let running = null;
  return (...args) => (running ??= fn(...args).finally(() => (running = null)));
}

export const round = (x, digits = 2) => (x === null || x === undefined || !Number.isFinite(x) ? null : Number(x.toFixed(digits)));

/** Enough decimals to trade on: 45012.35, 3.1416, 0.00001234 */
export function roundPrice(p) {
  if (p === null || p === undefined || !Number.isFinite(p)) return null;
  const a = Math.abs(p);
  if (a >= 1000) return round(p, 2);
  if (a >= 1) return round(p, a >= 100 ? 2 : 4);
  return Number(p.toPrecision(4));
}
