const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const pool = require('../config/db');
const { ratingsFor, praiseFor } = require('../lib/ratings');
const { requireUser, isAdmin } = require('../middleware/auth');

const router = express.Router();
const str = (v) => (typeof v === 'string' ? v.trim() : '');

router.get('/profile/me', requireUser, async (req, res) => {
  const [[u]] = await pool.query(
    'SELECT id, username, email, full_name AS fullName, phone_number AS phoneNumber, created_at AS createdAt FROM users WHERE id = ?', [req.userId]);
  res.json({ user: { ...u, isAdmin: isAdmin(req.user), rating: (await ratingsFor([u.id]))[u.id] || null } });
});

router.put('/profile/update', requireUser, async (req, res) => {
  const username = str(req.body.username);
  const phone = str(req.body.phoneNumber);
  if (username.length < 2 || username.length > 50) return res.status(400).json({ error: 'Your name must be 2 to 50 characters' });
  if (phone && !/^\+?[\d\s-]{9,18}$/.test(phone)) return res.status(400).json({ error: 'Please enter a valid phone number' });
  try {
    await pool.query('UPDATE users SET username = ?, phone_number = ? WHERE id = ?', [username, phone || null, req.userId]);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(400).json({ error: 'That name is already taken' });
    throw err;
  }
  res.json({ message: 'Saved' });
});

// Closes the account: ads and photos go, personal details are wiped.
router.post('/profile/delete', requireUser, async (req, res) => {
  const [[u]] = await pool.query('SELECT password FROM users WHERE id = ?', [req.userId]);
  if (!(await bcrypt.compare(String(req.body.password || ''), u.password))) return res.status(400).json({ error: 'Wrong password' });
  const id = req.userId;
  await pool.query("UPDATE listings SET status = 'removed', image_url = NULL WHERE seller_id = ?", [id]);
  await pool.query('DELETE FROM listing_images WHERE user_id = ?', [id]);
  await pool.query('DELETE FROM property_documents WHERE user_id = ?', [id]);
  await pool.query('DELETE FROM favourites WHERE user_id = ?', [id]);
  await pool.query('DELETE FROM password_resets WHERE user_id = ?', [id]);
  await pool.query('DELETE FROM email_log WHERE email = (SELECT email FROM users WHERE id = ?)', [id]);
  await pool.query(
    'UPDATE users SET username = ?, email = ?, password = ?, full_name = NULL, phone_number = NULL, profile_picture = NULL, deleted_at = NOW() WHERE id = ?',
    [`Closed account ${id}`, `closed-${id}-${crypto.randomUUID()}@invalid`, 'closed', id]);
  res.json({ message: 'Account closed' });
});

router.get('/:userId/public', async (req, res) => {
  const [[u]] = await pool.query(
    'SELECT id, username, created_at AS createdAt FROM users WHERE id = ? AND deleted_at IS NULL', [req.params.userId]);
  if (!u) return res.status(404).json({ error: 'Seller not found' });
  res.json({ seller: { ...u, rating: (await ratingsFor([u.id]))[u.id] || null, praise: await praiseFor(u.id) } });
});

module.exports = router;
