// Password reset links. Only a scrambled copy of each link is stored.
const crypto = require('crypto');
const pool = require('../config/db');
const mailer = require('./mailer');

const SUBJECT = 'Reset your Gulisani password';
const scramble = (token) => crypto.createHash('sha256').update(token).digest('hex');

// Every link sent in the last hour works until one is used, so it does not matter which email someone opens.
const sendReset = async (user) => {
  const token = crypto.randomBytes(32).toString('hex');
  await pool.query('DELETE FROM password_resets WHERE expires_at < NOW()');
  await pool.query('INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 1 HOUR))', [scramble(token), user.id]);
  return mailer.send(user.email, SUBJECT,
    `Hello ${user.username},\n\nSomeone asked to reset the password for your Gulisani account. Tap this link to choose a new one:\n\n${process.env.SITE_URL || 'https://gulisani.com'}/reset-password?token=${token}\n\nThe link works for one hour. If you did not ask for this, ignore this email and your password stays the same.`);
};

module.exports = { SUBJECT, scramble, sendReset };
