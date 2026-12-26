// Email is optional. It switches on when SMTP_HOST, SMTP_USER and SMTP_PASSWORD are set.
const nodemailer = require('nodemailer');

const enabled = () => !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASSWORD);
let transport;

const send = async (to, subject, text) => {
  if (!enabled()) return false;
  const port = Number(process.env.SMTP_PORT) || 465;
  transport ||= nodemailer.createTransport({
    host: process.env.SMTP_HOST, port, secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
  });
  try {
    await transport.sendMail({ from: `Gulisani <${process.env.SMTP_USER}>`, to, subject, text });
    return true;
  } catch (err) {
    console.error('Email failed:', err.message);
    return false;
  }
};

const tellOwners = (subject, text) => {
  for (const to of (process.env.ADMIN_EMAILS || '').split(',').map((e) => e.trim()).filter(Boolean)) send(to, subject, text);
};

module.exports = { enabled, send, tellOwners };
