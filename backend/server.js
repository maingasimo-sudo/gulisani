const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ quiet: true });

const pool = require('./config/db');
const migrate = require('./config/migrate');
const getRates = require('./lib/rates');
const { getSettings } = require('./lib/settings');
const payments = require('./lib/payments');
const mailer = require('./lib/mailer');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'strict-origin-when-cross-origin' });
  next();
});
// The live site calls its own address, so only local development needs this.
app.use(cors({ origin: ['http://localhost:3000'] }));
app.use(express.json({ limit: '100kb' }));

// Every database-backed request waits for the database to be ready.
let ready;
const prepare = () => {
  ready ||= migrate().catch((err) => {
    console.error('Database not ready:', err.message);
    ready = null; // try again on the next request
    throw err;
  });
  return ready;
};

app.get('/api/health', async (req, res) => {
  try {
    await prepare();
    await pool.query('SELECT 1');
    res.json({ message: 'Gulisani backend is running!', database: 'ok' });
  } catch {
    res.status(503).json({ message: 'Gulisani backend is running!', database: 'unavailable' });
  }
});

app.use('/api', async (req, res, next) => { await prepare(); next(); });
app.get('/api/config', async (req, res) => {
  const { prices, earlyAccess } = await getSettings();
  res.json({ ...(await getRates()), paymentsEnabled: payments.enabled(), emailEnabled: mailer.enabled(),
    supportEmail: process.env.SUPPORT_EMAIL || null, prices, earlyAccess });
});
app.use('/api/auth', require('./routes/auth'));
app.use('/api/listings', require('./routes/listings'));
app.use('/api/images', require('./routes/images'));
app.use('/api/documents', require('./routes/documents'));
app.use('/api/adverts', require('./routes/adverts').router);
app.use('/api/messages', require('./routes/messages'));
app.use('/api/contacts', require('./routes/contacts'));
app.use('/api/payments', require('./routes/payments'));
app.use('/api/users', require('./routes/users'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// The website itself
const build = path.join(__dirname, 'build');
app.use('/static', express.static(path.join(build, 'static'), { immutable: true, maxAge: '1y' }));
app.use('/static', (req, res) => res.status(404).end());
app.use(express.static(build, { index: false }));

const page = () => fs.readFileSync(path.join(build, 'index.html'), 'utf8');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Gives shared ad links a proper title, price and photo on WhatsApp and Facebook.
app.get('/listing/:id', async (req, res) => {
  let html = page();
  res.set('Cache-Control', 'no-cache');
  try {
    const [[l]] = await pool.query("SELECT title, description, price, price_type, pay_period, employer, category, image_url, location FROM listings WHERE id = ? AND status IN ('active', 'sold')", [req.params.id]);
    if (!l) return res.status(404).send(html);
    const site = process.env.SITE_URL || 'https://gulisani.com';
    const price = l.category === 'jobs' && l.price_type === 'contact' ? l.employer || 'Job'
      : { free: 'Free', contact: 'Contact for price' }[l.price_type] || `K${Number(l.price).toLocaleString('en-GB')}${l.pay_period ? ` ${l.pay_period === 'hour' ? 'an' : 'a'} ${l.pay_period}` : ''}`;
    const title = esc(`${l.title} - ${price} | Gulisani`);
    const desc = esc(`${l.location || 'Zambia'}. ${(l.description || '').slice(0, 150)}`);
    const image = l.image_url?.startsWith('/') ? `<meta property="og:image" content="${esc(site + l.image_url)}">` : '';
    html = html.replace(/<title>.*?<\/title>/, () => `<title>${title}</title>`)
      .replace(/<meta name="description"[^>]*>/, () => `<meta name="description" content="${desc}"><meta property="og:title" content="${title}"><meta property="og:description" content="${desc}">${image}`);
  } catch (err) {
    console.error('Share preview failed:', err.message);
  }
  res.send(html);
});
app.use((req, res) => res.set('Cache-Control', 'no-cache').send(page()));

app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'That file is too large' });
  if (err.status >= 400 && err.status < 500) return res.status(err.status).json({ error: 'Bad request' });
  console.error('Server error:', err);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

const PORT = process.env.PORT || 5001;
app.listen(PORT, () => {
  console.log(`Gulisani running on port ${PORT}`);
  prepare().catch(() => {});
});
