// Exchange rates from open.er-api.com (free, updated once a day, credit link required).
const URL = process.env.RATES_URL || 'https://open.er-api.com/v6/latest/ZMW';
const CURRENCIES = ['USD', 'GBP', 'EUR', 'ZAR', 'CNY', 'BWP', 'TZS', 'MWK', 'KES', 'NGN'];
const MAX_AGE = 6 * 3600 * 1000;
const RETRY_AFTER = 5 * 60 * 1000;
let cache = null;
let lastTry = 0;

module.exports = async function getRates() {
  const now = Date.now();
  const stale = !cache || now - cache.fetchedAt > MAX_AGE;
  if (stale && now - lastTry > RETRY_AFTER) {
    lastTry = now;
    try {
      const res = await fetch(URL, { signal: AbortSignal.timeout(8000) });
      const data = await res.json();
      if (data.result !== 'success' || data.base_code !== 'ZMW') throw new Error('unexpected reply');
      const rates = {};
      for (const c of CURRENCIES) if (data.rates[c] > 0) rates[c] = data.rates[c];
      cache = { rates, updated: new Date(data.time_last_update_unix * 1000).toISOString(), fetchedAt: now };
    } catch (err) {
      console.error('Exchange rates unavailable:', err.message); // keep the last good rates
    }
  }
  return cache ? { rates: cache.rates, updated: cache.updated } : { rates: {}, updated: null };
};
