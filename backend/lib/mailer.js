// Email is optional. It switches on when SMTP_HOST, SMTP_USER and SMTP_PASSWORD are set.
const nodemailer = require('nodemailer');
const pool = require('../config/db');

const enabled = () => !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASSWORD);
let transport;

// result: "sent" (the mail server took it), "failed", or "no account". Never stores what the email said.
const record = async (email, subject, result, detail = null) => {
  try {
    await pool.query('DELETE FROM email_log WHERE created_at < DATE_SUB(NOW(), INTERVAL 30 DAY)');
    await pool.query('INSERT INTO email_log (email, subject, result, detail) VALUES (?, ?, ?, ?)',
      [String(email).slice(0, 100), subject.slice(0, 150), result, detail && String(detail).slice(0, 300)]);
  } catch (err) { console.error('Email record failed:', err.message); }
};

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// The same words as the plain version, with links that are easy to tap
const html = (text) => `<div style="font:16px/1.5 Arial,sans-serif;color:#17263C;max-width:560px">
  <p style="font-size:22px;font-weight:bold;color:#1565C0;margin:0 0 16px">Gulisani</p>
  ${text.split('\n\n').map((p) => `<p>${esc(p).replace(/\n/g, '<br>').replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" style="color:#1565C0">${u}</a>`)}</p>`).join('')}
  <p style="font-size:13px;color:#56657A;margin-top:24px">You received this because you have an account on gulisani.com. Need help? Reply to this email.</p></div>`;

const send = async (to, subject, text) => {
  if (!enabled()) return false;
  const port = Number(process.env.SMTP_PORT) || 465;
  transport ||= nodemailer.createTransport({
    host: process.env.SMTP_HOST, port, secure: port === 465, connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 30000,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
  });
  const mail = { from: `Gulisani <${process.env.SMTP_USER}>`, to, subject, text, html: html(text) };
  for (let attempt = 1; ; attempt += 1) {
    try {
      await transport.sendMail(mail);
      await record(to, subject, 'sent');
      return true;
    } catch (err) {
      // Try once more for a passing fault. A 5xx answer means the address or login was refused, so trying again will not help.
      if (attempt < 2 && !(err.responseCode >= 500)) { await new Promise((r) => setTimeout(r, 3000)); continue; }
      console.error('Email failed:', err.message);
      await record(to, subject, 'failed', err.message);
      return false;
    }
  }
};

const tellOwners = (subject, text) => {
  for (const to of (process.env.ADMIN_EMAILS || '').split(',').map((e) => e.trim()).filter(Boolean)) send(to, subject, text);
};

module.exports = { enabled, send, record, tellOwners };
