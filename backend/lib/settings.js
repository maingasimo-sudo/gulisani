// Choices the owner makes on the admin page. Stored in the database, with these as the starting point.
const pool = require('../config/db');

const DEFAULTS = {
  prices: {
    bump: { weekly: 50, biweekly: 80, monthly: 150 },
    contact_reveal: { weekly: 75, biweekly: 120, monthly: 200 },
    early_access: { weekly: 30, biweekly: 50, monthly: 90 },
  },
  // hours: 0 means off. scope: "property" or "all".
  earlyAccess: { hours: 0, scope: 'property' },
};

const getSettings = async () => {
  const [rows] = await pool.query('SELECT name, value FROM settings');
  const saved = Object.fromEntries(rows.map((r) => [r.name, JSON.parse(r.value)]));
  return { ...DEFAULTS, ...saved };
};

const saveSettings = async ({ prices, earlyAccess }) => {
  const clean = { prices: {}, earlyAccess: { hours: Number(earlyAccess?.hours), scope: earlyAccess?.scope } };
  if (![0, 24, 48].includes(clean.earlyAccess.hours) || !['property', 'all'].includes(clean.earlyAccess.scope)) return false;
  for (const [feature, plans] of Object.entries(DEFAULTS.prices)) {
    clean.prices[feature] = {};
    for (const plan of Object.keys(plans)) {
      const price = Number(prices?.[feature]?.[plan]);
      if (!(price >= 1 && price <= 100000)) return false;
      clean.prices[feature][plan] = Math.round(price * 100) / 100;
    }
  }
  for (const [name, value] of Object.entries(clean)) await pool.query('REPLACE INTO settings (name, value) VALUES (?, ?)', [name, JSON.stringify(value)]);
  return true;
};

module.exports = { getSettings, saveSettings };
