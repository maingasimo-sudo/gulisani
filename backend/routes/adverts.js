// Paid adverts. Each page shows at most one: the last photo of an ad, or one spot in the search results.
const express = require('express');
const pool = require('../config/db');

const router = express.Router();

router.get('/', async (req, res) => {
  const [[ad]] = await pool.query(
    'SELECT id, advertiser, headline FROM adverts WHERE placement = ? AND ends_at >= CURDATE() ORDER BY RAND() LIMIT 1', [String(req.query.placement)]);
  if (ad) await pool.query('UPDATE adverts SET views = views + 1 WHERE id = ?', [ad.id]);
  res.set('Cache-Control', 'no-store').json({ advert: ad || null });
});

router.get('/:id/image', async (req, res) => {
  const [[ad]] = await pool.query('SELECT mime, data FROM adverts WHERE id = ?', [req.params.id]);
  if (!ad) return res.status(404).end();
  res.set({ 'Content-Type': ad.mime, 'Cache-Control': 'public, max-age=86400' }).send(ad.data);
});

router.get('/:id/go', async (req, res) => {
  const [[ad]] = await pool.query('SELECT link FROM adverts WHERE id = ?', [req.params.id]);
  if (!ad) return res.redirect('/');
  await pool.query('UPDATE adverts SET clicks = clicks + 1 WHERE id = ?', [req.params.id]);
  res.set('Cache-Control', 'no-store').redirect(ad.link);
});

module.exports = { router };
