const express = require('express');
const pool = require('../config/db');
const { requireUser } = require('../middleware/auth');
const { accessUntil } = require('../lib/payments');

const router = express.Router();


router.get('/check-access', requireUser, async (req, res) => {
  const until = await accessUntil(req.userId, 'contact_reveal');
  res.json({ hasAccess: !!until, until });
});

router.get('/listing/:listingId/seller-contact', requireUser, async (req, res) => {
  if (!(await accessUntil(req.userId, 'contact_reveal'))) return res.status(403).json({ error: 'You need contact access to see this', requiresPurchase: true });
  const [[c]] = await pool.query(
    `SELECT u.phone_number AS phone, u.email FROM listings l JOIN users u ON u.id = l.seller_id
     WHERE l.id = ? AND l.status = 'active' AND u.deleted_at IS NULL`, [req.params.listingId]);
  if (!c) return res.status(404).json({ error: 'Seller not found' });
  res.json({ sellerContact: c });
});

module.exports = router;
