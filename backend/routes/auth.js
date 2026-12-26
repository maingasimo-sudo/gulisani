const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const pool = require('../config/db');
const mailer = require('../lib/mailer');
const { isAdmin } = require('../middleware/auth');

const router = express.Router();
const siteUrl = () => process.env.SITE_URL || 'https://gulisani.com';
const limit = (max) => rateLimit({
  windowMs: 15 * 60 * 1000, limit: max, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many attempts. Please wait 15 minutes and try again.' },
});

const session = (user) => ({
  token: jwt.sign({ userId: user.id }, process.env.JWT_SECRET, { expiresIn: '30d' }),
  user: { id: user.id, username: user.username, email: user.email, isAdmin: isAdmin(user) },
});

const text = (v) => (typeof v === 'string' ? v.trim() : '');
const badPassword = (p) => typeof p !== 'string' || p.length < 8 || p.length > 72;

router.post('/signup', limit(20), async (req, res) => {
  const username = text(req.body.username);
  const email = text(req.body.email).toLowerCase();
  const phone = text(req.body.phoneNumber);
  const { password } = req.body;
  if (username.length < 2 || username.length > 50) return res.status(400).json({ error: 'Your name must be 2 to 50 characters' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 100) return res.status(400).json({ error: 'Please enter a valid email address' });
  if (badPassword(password)) return res.status(400).json({ error: 'Your password must be at least 8 characters' });
  if (phone && !/^\+?[\d\s-]{9,18}$/.test(phone)) return res.status(400).json({ error: 'Please enter a valid phone number' });
  try {
    const [r] = await pool.query('INSERT INTO users (username, email, password, phone_number) VALUES (?, ?, ?, ?)',
      [username, email, await bcrypt.hash(password, 10), phone || null]);
    res.status(201).json(session({ id: r.insertId, username, email }));
  } catch (err) {
    if (err.code !== 'ER_DUP_ENTRY') throw err;
    const which = /username/.test(err.message) ? 'That name is already taken' : 'That email is already registered. Try logging in.';
    res.status(400).json({ error: which });
  }
});

router.post('/login', limit(20), async (req, res) => {
  const email = text(req.body.email).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const [[user]] = await pool.query('SELECT * FROM users WHERE email = ? AND deleted_at IS NULL', [email]);
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ error: 'Wrong email or password' });
  }
  if (user.suspended_at) return res.status(403).json({ error: 'This account has been suspended.' });
  res.json(session(user));
});

router.post('/forgot', limit(5), async (req, res) => {
  if (!mailer.enabled()) return res.status(503).json({ error: 'Password reset by email is not available yet.' });
  const [[user]] = await pool.query('SELECT id, email FROM users WHERE email = ? AND deleted_at IS NULL', [text(req.body.email).toLowerCase()]);
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    const hash = crypto.createHash('sha256').update(token).digest('hex');
    await pool.query('DELETE FROM password_resets WHERE user_id = ? OR expires_at < NOW()', [user.id]);
    await pool.query('INSERT INTO password_resets VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 1 HOUR))', [hash, user.id]);
    mailer.send(user.email, 'Reset your Gulisani password',
      `Use this link to choose a new password. It works for one hour.\n\n${siteUrl()}/reset-password?token=${token}\n\nIf you did not ask for this, you can ignore this email.`);
  }
  res.json({ message: 'If that email has an account, a reset link is on its way.' });
});

router.post('/reset', limit(10), async (req, res) => {
  if (badPassword(req.body.password)) return res.status(400).json({ error: 'Your password must be at least 8 characters' });
  const hash = crypto.createHash('sha256').update(text(req.body.token)).digest('hex');
  const [[row]] = await pool.query('SELECT user_id FROM password_resets WHERE token_hash = ? AND expires_at > NOW()', [hash]);
  if (!row) return res.status(400).json({ error: 'This link has expired. Please ask for a new one.' });
  await pool.query('UPDATE users SET password = ?, password_changed_at = NOW() WHERE id = ?', [await bcrypt.hash(req.body.password, 10), row.user_id]);
  await pool.query('DELETE FROM password_resets WHERE user_id = ?', [row.user_id]);
  res.json({ message: 'Password changed. You can log in now.' });
});

module.exports = router;
