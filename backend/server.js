const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config({ quiet: true });

const pool = require('./config/db');
const migrate = require('./config/migrate');
const getRates = require('./lib/rates');
const { getSettings } = require('./lib/settings');
const payments = require('./lib/payments');
const mailer = require('./lib/mailer');
const seo = require('./lib/seo');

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

// Shows a visitor the address we see for them, to check that limits are counted per person
app.get('/api/whoami', (req, res) => res.set('Cache-Control', 'no-store').json({ ip: req.ip, chain: req.headers['x-forwarded-for'] || null }));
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
app.use('/api/sales', require('./routes/sales'));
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

// Pages, with what search engines and WhatsApp previews need already in them
const show = (make) => async (req, res) => {
  res.set('Cache-Control', 'no-cache');
  try {
    await prepare();
    const html = await make(req);
    if (html) return res.send(html);
    return res.status(404).send(seo.other('/gone').html);
  } catch (err) {
    console.error('Page details unavailable:', err.message);
    return res.status(503).send(seo.other('/').html); // the site still opens and explains the problem
  }
};
app.get('/sitemap.xml', async (req, res) => { await prepare(); res.type('application/xml').send(await seo.sitemap()); });
app.get('/', show(() => seo.home()));
app.get('/browse', show((req) => seo.browse(req.query)));
app.get('/listing/:id', show((req) => seo.listing(req.params.id)));
app.use((req, res) => { const { status, html } = seo.other(req.path); res.status(status).set('Cache-Control', 'no-cache').send(html); });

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
