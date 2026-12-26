// Proof of property (title, lease and so on). Private: only the team can open these.
const express = require('express');
const pool = require('../config/db');
const { requireUser, requireAdmin } = require('../middleware/auth');

const router = express.Router();

const detect = (b) => {
  if (b.subarray(0, 5).toString() === '%PDF-') return 'application/pdf';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return 'image/png';
  return null;
};

router.post('/', requireUser, express.raw({ type: ['image/*', 'application/pdf'], limit: '5mb' }), async (req, res) => {
  const mime = Buffer.isBuffer(req.body) && req.body.length > 12 ? detect(req.body) : null;
  if (!mime) return res.status(400).json({ error: 'Please choose a PDF, JPG or PNG' });
  await pool.query('DELETE FROM property_documents WHERE listing_id IS NULL AND created_at < DATE_SUB(NOW(), INTERVAL 1 DAY)');
  const [[{ waiting }]] = await pool.query('SELECT COUNT(*) AS waiting FROM property_documents WHERE user_id = ? AND listing_id IS NULL', [req.userId]);
  if (waiting >= 15) return res.status(429).json({ error: 'Too many unused documents. Please try again later.' });
  const filename = String(req.query.name || 'document').slice(0, 150);
  const [r] = await pool.query('INSERT INTO property_documents (user_id, filename, mime, data) VALUES (?, ?, ?, ?)', [req.userId, filename, mime, req.body]);
  res.status(201).json({ id: r.insertId, filename });
});

router.get('/:id', requireAdmin, async (req, res) => {
  const [[doc]] = await pool.query('SELECT mime, data FROM property_documents WHERE id = ?', [req.params.id]);
  if (!doc) return res.status(404).json({ error: 'Document not found' });
  res.set({ 'Content-Type': doc.mime, 'Cache-Control': 'private, no-store' }).send(doc.data);
});

module.exports = router;
