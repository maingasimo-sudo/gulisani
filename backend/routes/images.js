// Photos live in the database, because files saved on the server are lost each time a new version is deployed.
const express = require('express');
const pool = require('../config/db');
const { requireUser } = require('../middleware/auth');

const router = express.Router();

// Trust the file's own first bytes, not what the browser says it is.
const detect = (b) => {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  if (b.subarray(0, 5).toString() === '%PDF-') return 'application/pdf';
  return null;
};

router.post('/', requireUser, express.raw({ type: ['image/*', 'application/pdf'], limit: '5mb' }), async (req, res) => {
  const mime = Buffer.isBuffer(req.body) && req.body.length > 12 ? detect(req.body) : null;
  if (!mime) return res.status(400).json({ error: 'Please choose a PDF, JPG or PNG' });
  await pool.query('DELETE FROM listing_images WHERE listing_id IS NULL AND created_at < DATE_SUB(NOW(), INTERVAL 1 DAY)');
  const [[{ waiting }]] = await pool.query('SELECT COUNT(*) AS waiting FROM listing_images WHERE user_id = ? AND listing_id IS NULL', [req.userId]);
  if (waiting >= 40) return res.status(429).json({ error: 'Too many unused photos. Please try again later.' });
  const [r] = await pool.query('INSERT INTO listing_images (user_id, mime, data, filename) VALUES (?, ?, ?, ?)',
    [req.userId, mime, req.body, String(req.query.name || 'file').slice(0, 150)]);
  res.status(201).json({ id: r.insertId, url: `/api/images/${r.insertId}`, mime, filename: String(req.query.name || 'file').slice(0, 150) });
});

router.get('/:id', async (req, res) => {
  const [[img]] = await pool.query('SELECT mime, data FROM listing_images WHERE id = ?', [req.params.id]);
  if (!img) return res.status(404).end();
  res.set({ 'Content-Type': img.mime, 'Cache-Control': 'public, max-age=31536000, immutable' }).send(img.data);
});

module.exports = router;
module.exports.detect = detect;
