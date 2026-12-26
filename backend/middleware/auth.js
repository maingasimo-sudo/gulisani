const jwt = require('jsonwebtoken');
const pool = require('../config/db');

const readToken = (req) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return null;
  try { return jwt.verify(token, process.env.JWT_SECRET); } catch { return null; }
};

const loadUser = async (req) => {
  const decoded = readToken(req);
  if (!decoded) return null;
  const [[user]] = await pool.query(
    `SELECT id, email, username, role, UNIX_TIMESTAMP(password_changed_at) AS changed
     FROM users WHERE id = ? AND deleted_at IS NULL AND suspended_at IS NULL`, [decoded.userId]);
  // Changing a password signs out every older session.
  if (!user || (user.changed && decoded.iat < user.changed)) return null;
  return user;
};

// The user must be signed in.
const requireUser = async (req, res, next) => {
  const user = await loadUser(req);
  if (!user) return res.status(401).json({ error: 'Please log in to continue' });
  req.userId = user.id;
  req.user = user;
  next();
};

// Works signed in or out.
const optionalUser = async (req, res, next) => {
  req.user = await loadUser(req);
  req.userId = req.user?.id || null;
  next();
};

// Owners are named in ADMIN_EMAILS. They can appoint admins from the admin page.
const isOwner = (user) => (process.env.ADMIN_EMAILS || '').toLowerCase().split(',')
  .map((e) => e.trim()).filter(Boolean).includes(user.email.toLowerCase());
const isAdmin = (user) => !!user && (user.role === 'admin' || isOwner(user));

const requireAdmin = [requireUser, (req, res, next) =>
  isAdmin(req.user) ? next() : res.status(403).json({ error: 'Not allowed' })];

module.exports = { requireUser, optionalUser, requireAdmin, isAdmin, isOwner };
