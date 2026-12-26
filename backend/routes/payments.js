const express = require('express');
const crypto = require('crypto');
const pool = require('../config/db');
const payments = require('../lib/payments');
const { requireUser } = require('../middleware/auth');

const router = express.Router();

router.post('/checkout', requireUser, async (req, res) => {
  const { feature, plan, listingId } = req.body;
  const chosen = await payments.priceOf(feature, plan);
  if (!chosen) return res.status(400).json({ error: 'Please choose a plan' });
  if (!payments.enabled()) return res.status(503).json({ error: 'Payments are coming soon.' });
  if (feature === 'bump') {
    const [[l]] = await pool.query("SELECT seller_id FROM listings WHERE id = ? AND status = 'active'", [listingId]);
    if (!l || l.seller_id !== req.userId) return res.status(403).json({ error: 'You can only bump your own live ads' });
  }
  const txRef = `GUL-${crypto.randomUUID()}`;
  await pool.query(
    `INSERT INTO payments (user_id, user_type, feature, amount, currency, subscription_type, payment_method, status, transaction_ref, listing_id)
     VALUES (?, ?, ?, ?, 'ZMW', ?, 'flutterwave', 'pending', ?, ?)`,
    [req.userId, feature === 'bump' ? 'seller' : 'buyer', feature, chosen.price, plan, txRef, listingId || null]);
  try {
    const link = await payments.createCheckout({
      txRef, amount: chosen.price, user: req.user,
      title: `${{ bump: 'Bump an ad', contact_reveal: 'Seller contacts', early_access: 'Early access to new ads' }[feature]} for ${chosen.days} days`,
      redirectUrl: `${process.env.SITE_URL || 'https://gulisani.com'}/payment`,
    });
    res.status(201).json({ link });
  } catch (err) {
    console.error('Checkout error:', err.message);
    await pool.query("UPDATE payments SET status = 'failed' WHERE transaction_ref = ?", [txRef]);
    res.status(502).json({ error: 'We could not start the payment. Please try again.' });
  }
});

// Called by the page the buyer lands on after paying
router.post('/confirm', requireUser, async (req, res) => {
  const [[p]] = await pool.query('SELECT user_id, feature, listing_id FROM payments WHERE transaction_ref = ?', [String(req.body.txRef || '')]);
  if (!p || p.user_id !== req.userId) return res.status(404).json({ error: 'Payment not found' });
  res.json({ status: await payments.confirm(String(req.body.txRef)), feature: p.feature, listingId: p.listing_id });
});

// Called by Flutterwave itself. The message is only a nudge: confirm() always checks with Flutterwave.
router.post('/webhook', async (req, res) => {
  const secret = process.env.FLW_WEBHOOK_HASH;
  const sent = String(req.headers['verif-hash'] || '');
  const digest = (s) => crypto.createHash('sha256').update(s).digest();
  if (!secret || !crypto.timingSafeEqual(digest(secret), digest(sent))) return res.status(401).end();
  const txRef = req.body?.data?.tx_ref || req.body?.txRef;
  if (txRef) await payments.confirm(String(txRef));
  res.status(200).end();
});

module.exports = router;
