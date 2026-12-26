// Payments through Flutterwave (cards and Zambian mobile money).
// Nothing is unlocked until Flutterwave itself confirms the money was received.
const pool = require('../config/db');
const { getSettings } = require('./settings');

const API = process.env.FLW_API_URL || 'https://api.flutterwave.com/v3';
const enabled = () => !!process.env.FLW_SECRET_KEY;

const DAYS = { weekly: 7, biweekly: 14, monthly: 30 };
const FEATURES = ['bump', 'contact_reveal', 'early_access'];

const priceOf = async (feature, plan) => {
  if (!FEATURES.includes(feature) || !Object.hasOwn(DAYS, String(plan))) return null;
  return { price: (await getSettings()).prices[feature][plan], days: DAYS[plan] };
};

// Is this buyer's paid access still running?
const accessUntil = async (userId, feature) => {
  const [[row]] = await pool.query(
    `SELECT MAX(expiry_date) AS until FROM buyer_contact_access
     WHERE buyer_id = ? AND feature = ? AND status = 'active' AND expiry_date > NOW()`, [userId, feature]);
  return row.until;
};

const call = async (path, options = {}) => {
  const res = await fetch(API + path, {
    ...options,
    headers: { Authorization: `Bearer ${process.env.FLW_SECRET_KEY}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(20000),
  });
  return res.json();
};

const createCheckout = async ({ txRef, amount, user, title, redirectUrl }) => {
  const data = await call('/payments', {
    method: 'POST',
    body: JSON.stringify({
      tx_ref: txRef, amount, currency: 'ZMW', redirect_url: redirectUrl,
      payment_options: 'mobilemoneyzambia,card',
      customer: { email: user.email, name: user.username },
      customizations: { title: 'Gulisani', description: title },
    }),
  });
  if (data.status !== 'success' || !data.data?.link) throw new Error(data.message || 'Checkout refused');
  return data.data.link;
};

// Marks a payment complete and switches the feature on, exactly once.
const fulfil = async (paymentId) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[p]] = await conn.query('SELECT * FROM payments WHERE id = ? FOR UPDATE', [paymentId]);
    if (p && p.status !== 'completed') {
      const days = DAYS[p.subscription_type];
      await conn.query("UPDATE payments SET status = 'completed', completed_at = NOW() WHERE id = ?", [p.id]);
      if (p.feature === 'bump') {
        await conn.query(
          `INSERT INTO bump_subscriptions (seller_id, listing_id, subscription_type, amount_charged, expiry_date, status)
           SELECT ?, ?, ?, ?, DATE_ADD(COALESCE(MAX(expiry_date), NOW()), INTERVAL ? DAY), 'active'
           FROM bump_subscriptions WHERE listing_id = ? AND status = 'active' AND expiry_date > NOW()`,
          [p.user_id, p.listing_id, p.subscription_type, p.amount, days, p.listing_id]);
        await conn.query('UPDATE listings SET listing_order = NOW() WHERE id = ?', [p.listing_id]);
      } else {
        await conn.query(
          `INSERT INTO buyer_contact_access (buyer_id, feature, subscription_type, amount_charged, expiry_date, status)
           SELECT ?, ?, ?, ?, DATE_ADD(COALESCE(MAX(expiry_date), NOW()), INTERVAL ? DAY), 'active'
           FROM buyer_contact_access WHERE buyer_id = ? AND feature = ? AND status = 'active' AND expiry_date > NOW()`,
          [p.user_id, p.feature, p.subscription_type, p.amount, days, p.user_id, p.feature]);
      }
    }
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

// Asks Flutterwave what really happened to a payment. Returns the stored status.
const confirm = async (txRef) => {
  const [[p]] = await pool.query('SELECT * FROM payments WHERE transaction_ref = ?', [txRef]);
  if (!p) return null;
  if (p.status === 'completed' || !enabled()) return p.status;
  const reply = await call(`/transactions/verify_by_reference?tx_ref=${encodeURIComponent(txRef)}`);
  const t = reply.data;
  if (reply.status === 'success' && t?.status === 'successful' && t.tx_ref === txRef
      && t.currency === 'ZMW' && Number(t.amount) >= Number(p.amount)) {
    await fulfil(p.id);
    return 'completed';
  }
  if (t?.status === 'failed') {
    await pool.query("UPDATE payments SET status = 'failed' WHERE id = ? AND status = 'pending'", [p.id]);
    return 'failed';
  }
  return p.status;
};

module.exports = { enabled, priceOf, accessUntil, createCheckout, confirm };
