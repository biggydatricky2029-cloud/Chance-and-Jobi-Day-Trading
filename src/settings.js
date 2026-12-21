import { readJson, writeJson } from './store.js';

// Cost of getting in AND out, as a share of the position. Entries on these setups
// are "taker" fills; exits are a mix of taker (stops) and maker (targets).
// Starter-tier rates as of December 2026. Fees change: check your own fee page.
export const CRYPTO_VENUES = {
  coinbase: { name: 'Coinbase Advanced', cost: 0.016, note: '0.90% taker / 0.50% maker' },
  kraken: { name: 'Kraken Pro', cost: 0.014, note: '0.80% taker / 0.40% maker' },
  alpaca: { name: 'Alpaca', cost: 0.005, note: '0.25% taker / 0.15% maker, plus slippage' },
  custom: { name: 'Custom', cost: null, note: 'Enter your own round-trip cost' },
};

const DEFAULTS = {
  cryptoVenue: 'coinbase',
  cryptoCustomCost: 0.01,
  stockCost: 0.0006, // no commission, but spread and slippage are real
  shortStocks: false,
  shortCrypto: false,
};

let current = { ...DEFAULTS, ...readJson('settings.json', {}) };

export function getSettings() {
  const venue = CRYPTO_VENUES[current.cryptoVenue];
  return { ...current, cryptoCost: venue.cost ?? current.cryptoCustomCost, cryptoVenueName: venue.name };
}

export function saveSettings(patch) {
  const next = { ...current };
  const cost = (v, name) => {
    const x = Number(v);
    if (!(x >= 0 && x <= 0.1)) throw new RangeError(`${name} must be between 0% and 10%`);
    return x;
  };
  if ('cryptoVenue' in patch) {
    if (!Object.hasOwn(CRYPTO_VENUES, patch.cryptoVenue)) throw new RangeError('Unknown exchange');
    next.cryptoVenue = patch.cryptoVenue;
  }
  if ('cryptoCustomCost' in patch) next.cryptoCustomCost = cost(patch.cryptoCustomCost, 'Crypto cost');
  if ('stockCost' in patch) next.stockCost = cost(patch.stockCost, 'Stock cost');
  if ('shortStocks' in patch) next.shortStocks = patch.shortStocks === true;
  if ('shortCrypto' in patch) next.shortCrypto = patch.shortCrypto === true;
  current = next;
  writeJson('settings.json', current);
  return getSettings();
}
