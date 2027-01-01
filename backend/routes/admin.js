const express = require('express');
const pool = require('../config/db');
const mailer = require('../lib/mailer');
const { sendReset } = require('../lib/resets');
const { getSettings, saveSettings } = require('../lib/settings');
const { requireAdmin, isAdmin, isOwner } = require('../middleware/auth');

const { detect } = require('./images');

const router = express.Router();
router.use(requireAdmin);

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const log = (req, action, target) =>
  pool.query('INSERT INTO admin_log (admin_id, action, target) VALUES (?, ?, ?)', [req.userId, action, String(target).slice(0, 200)]);
const ownerOnly = (req, res, next) => (isOwner(req.user) ? next() : res.status(403).json({ error: 'Only the owner can do this' }));

router.get('/overview', async (req, res) => {
  const [[stats]] = await pool.query(`SELECT
    (SELECT COUNT(*) FROM users WHERE deleted_at IS NULL) AS users,
    (SELECT COUNT(*) FROM users WHERE created_at > DATE_SUB(NOW(), INTERVAL 7 DAY)) AS newUsers,
    (SELECT COUNT(*) FROM listings WHERE status = 'active') AS ads,
    (SELECT COUNT(*) FROM listings WHERE status = 'pending') AS pending,
    (SELECT COUNT(DISTINCT listing_id) FROM reports WHERE status = 'open') AS reports,
    (SELECT COUNT(*) FROM ratings WHERE reported_at IS NOT NULL AND removed_at IS NULL AND report_note IS NOT NULL) AS ratings,
    (SELECT COUNT(*) FROM sales WHERE status = 'done') AS sales,
    (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE status = 'completed') AS revenue,
    (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE status = 'completed' AND completed_at > DATE_SUB(NOW(), INTERVAL 30 DAY)) AS revenue30`);
  const [activity] = await pool.query(
    `SELECT a.id, a.action, a.target, a.created_at, u.username AS admin FROM admin_log a JOIN users u ON u.id = a.admin_id ORDER BY a.id DESC LIMIT 30`);
  res.json({ stats, activity, isOwner: isOwner(req.user) });
});

// Property ads waiting for approval, with their proof
router.get('/pending', async (req, res) => {
  const [rows] = await pool.query(
    `SELECT l.id, l.title, l.description, l.subcategory, l.price, l.price_type, l.location, l.area, l.image_url, l.proof_type, l.created_at,
      u.username AS seller, u.email, u.phone_number AS phone, u.created_at AS sellerSince
     FROM listings l JOIN users u ON u.id = l.seller_id WHERE l.status = 'pending' ORDER BY l.id LIMIT 100`);
  const [docs] = rows.length
    ? await pool.query('SELECT id, listing_id, filename, mime FROM property_documents WHERE listing_id IN (?)', [rows.map((r) => r.id)]) : [[]];
  res.json({ listings: rows.map((r) => ({ ...r, documents: docs.filter((d) => d.listing_id === r.id) })) });
});

router.get('/listings', async (req, res) => {
  const s = str(req.query.search);
  const [rows] = await pool.query(
    `SELECT l.id, l.title, l.status, l.category, l.price, l.price_type, l.location, l.created_at, l.views, u.username AS seller
     FROM listings l JOIN users u ON u.id = l.seller_id
     WHERE (? = '' OR l.title LIKE ? OR u.username LIKE ? OR u.email = ?) ORDER BY l.id DESC LIMIT 100`, [s, `%${s}%`, `%${s}%`, s]);
  res.json({ listings: rows });
});

// approve, reject (with a reason) or remove an ad
router.post('/listings/:id/:decision', async (req, res) => {
  const { id, decision } = req.params;
  const note = str(req.body?.note).slice(0, 500);
  const [[l]] = await pool.query('SELECT l.id, l.title, l.status, u.email FROM listings l JOIN users u ON u.id = l.seller_id WHERE l.id = ?', [id]);
  if (!l) return res.status(404).json({ error: 'Ad not found' });
  const site = process.env.SITE_URL || 'https://gulisani.com';
  if (decision === 'approve' || decision === 'reject') {
    if (l.status !== 'pending') return res.status(409).json({ error: 'Someone has already dealt with this ad' });
    if (decision === 'approve') {
      await pool.query("UPDATE listings SET status = 'active', review_note = NULL, created_at = NOW(), listing_order = NOW() WHERE id = ?", [id]);
      mailer.send(l.email, 'Your property ad is live', `"${l.title}" has been approved and is now live.\n\n${site}/listing/${id}`);
    } else {
      if (!note) return res.status(400).json({ error: 'Please tell the seller why' });
      await pool.query("UPDATE listings SET status = 'rejected', review_note = ? WHERE id = ?", [note, id]);
      mailer.send(l.email, 'Your property ad needs a change', `We could not approve "${l.title}".\n\nReason: ${note}\n\nYou can edit it and send it again: ${site}/my-ads`);
    }
  } else if (decision === 'remove') {
    await pool.query("UPDATE listings SET status = 'removed' WHERE id = ?", [id]);
    await pool.query("UPDATE reports SET status = 'closed' WHERE listing_id = ?", [id]);
  } else if (decision === 'keep') {
    await pool.query("UPDATE reports SET status = 'closed' WHERE listing_id = ?", [id]);
  } else return res.status(400).json({ error: 'Unknown decision' });
  await log(req, { approve: 'Approved ad', reject: 'Rejected ad', remove: 'Removed ad', keep: 'Kept reported ad' }[decision], `#${id} ${l.title}`);
  res.json({ message: 'Done' });
});

router.get('/reports', async (req, res) => {
  const [reports] = await pool.query(
    `SELECT r.id, r.reason, r.details, r.created_at, l.id AS listingId, l.title, l.status, s.username AS seller, u.username AS reporter
     FROM reports r JOIN listings l ON l.id = r.listing_id JOIN users s ON s.id = l.seller_id JOIN users u ON u.id = r.user_id
     WHERE r.status = 'open' ORDER BY r.created_at LIMIT 200`);
  res.json({ reports });
});

router.get('/users', async (req, res) => {
  const s = str(req.query.search);
  const [rows] = await pool.query(
    `SELECT u.id, u.username, u.email, u.phone_number AS phone, u.role, u.suspended_at, u.created_at,
      (SELECT COUNT(*) FROM listings l WHERE l.seller_id = u.id AND l.status = 'active') AS ads
     FROM users u WHERE u.deleted_at IS NULL AND (? = '' OR u.username LIKE ? OR u.email LIKE ?) ORDER BY u.id DESC LIMIT 100`, [s, `%${s}%`, `%${s}%`]);
  res.json({ users: rows.map((u) => ({ ...u, role: isOwner(u) ? 'owner' : u.role })) });
});

const findUser = async (req, res) => {
  const [[u]] = await pool.query('SELECT id, username, email, role FROM users WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
  if (!u) res.status(404).json({ error: 'User not found' });
  return u;
};

router.post('/users/:id/suspend', async (req, res) => {
  const u = await findUser(req, res);
  if (!u) return;
  if (isAdmin(u)) return res.status(400).json({ error: 'Remove their admin role first' });
  const suspend = !!req.body.suspend;
  await pool.query(`UPDATE users SET suspended_at = ${suspend ? 'NOW()' : 'NULL'} WHERE id = ?`, [u.id]);
  await pool.query('UPDATE listings SET status = ? WHERE seller_id = ? AND status = ?',
    suspend ? ['suspended', u.id, 'active'] : ['active', u.id, 'suspended']);
  await log(req, suspend ? 'Suspended user' : 'Restored user', `#${u.id} ${u.username}`);
  res.json({ message: 'Done' });
});

// Helps someone who cannot get in. The link goes to their own email: the team never sees it.
router.post('/users/:id/reset', async (req, res) => {
  const u = await findUser(req, res);
  if (!u) return;
  if (!mailer.enabled()) return res.status(503).json({ error: 'Email is not switched on' });
  const sent = await sendReset(u);
  await log(req, 'Sent password reset', `#${u.id} ${u.username}`);
  return sent ? res.json({ message: 'Sent' }) : res.status(502).json({ error: `The email to ${u.email} could not be sent. The Emails page says why.` });
});

router.get('/emails', async (req, res) => {
  const s = str(req.query.search);
  const [emails] = await pool.query("SELECT id, email, subject, result, detail, created_at FROM email_log WHERE (? = '' OR email LIKE ?) ORDER BY id DESC LIMIT 200", [s, `%${s}%`]);
  res.json({ emails });
});

router.post('/users/:id/role', ownerOnly, async (req, res) => {
  const u = await findUser(req, res);
  if (!u) return;
  const role = req.body.role === 'admin' ? 'admin' : 'user';
  await pool.query('UPDATE users SET role = ? WHERE id = ?', [role, u.id]);
  await log(req, role === 'admin' ? 'Made admin' : 'Removed admin', `#${u.id} ${u.username}`);
  res.json({ message: 'Done' });
});

router.get('/payments', async (req, res) => {
  const [rows] = await pool.query(
    `SELECT p.id, p.feature, p.subscription_type AS plan, p.amount, p.status, p.transaction_ref AS ref, p.created_at, u.username
     FROM payments p JOIN users u ON u.id = p.user_id ORDER BY p.id DESC LIMIT 200`);
  res.json({ payments: rows });
});

// Ratings: reported ones first. The note is cleared once the team has decided.
router.get('/ratings', async (req, res) => {
  const s = str(req.query.search);
  const [rows] = await pool.query(
    `SELECT r.sale_id AS saleId, r.rater_id AS raterId, r.stars, r.tags, r.created_at, r.report_note AS reportNote, r.removed_at AS removedAt,
      a.username AS rater, b.username AS rated, l.title, sa.status AS saleStatus
     FROM ratings r JOIN sales sa ON sa.id = r.sale_id JOIN listings l ON l.id = sa.listing_id
     JOIN users a ON a.id = r.rater_id JOIN users b ON b.id = r.rated_id
     WHERE (? = '' OR a.username LIKE ? OR b.username LIKE ?)
     ORDER BY (r.report_note IS NOT NULL AND r.removed_at IS NULL) DESC, r.created_at DESC LIMIT 200`, [s, `%${s}%`, `%${s}%`]);
  res.json({ ratings: rows.map((r) => ({ ...r, tags: JSON.parse(r.tags) })) });
});

// decision: remove, restore, or keep (dismisses the report)
router.post('/ratings/:saleId/:raterId/:decision', async (req, res) => {
  const { saleId, raterId, decision } = req.params;
  const change = { remove: 'removed_at = NOW()', restore: 'removed_at = NULL, report_note = NULL', keep: 'report_note = NULL' }[decision];
  if (!change) return res.status(400).json({ error: 'Unknown decision' });
  const [[r]] = await pool.query(
    `SELECT r.stars, r.rated_id, r.rater_id, a.username AS rater, b.username AS rated FROM ratings r
     JOIN users a ON a.id = r.rater_id JOIN users b ON b.id = r.rated_id WHERE r.sale_id = ? AND r.rater_id = ?`, [saleId, raterId]);
  if (!r) return res.status(404).json({ error: 'Rating not found' });
  if ([r.rated_id, r.rater_id].includes(req.userId)) return res.status(403).json({ error: 'This rating is about you, so someone else on the team must decide' });
  await pool.query(`UPDATE ratings SET ${change} WHERE sale_id = ? AND rater_id = ?`, [saleId, raterId]);
  await log(req, { remove: 'Removed rating', restore: 'Restored rating', keep: 'Kept reported rating' }[decision], `${r.stars} stars from ${r.rater} to ${r.rated}`);
  return res.json({ message: 'Done' });
});

// Paid adverts
router.get('/adverts', async (req, res) => {
  const [adverts] = await pool.query(
    `SELECT id, advertiser, headline, link, placement, DATE_FORMAT(ends_at, '%Y-%m-%d') AS endsAt, amount_paid AS amountPaid, views, clicks,
      ends_at >= CURDATE() AS live FROM adverts ORDER BY id DESC LIMIT 200`);
  res.json({ adverts: adverts.map((a) => ({ ...a, live: !!a.live })) });
});

router.post('/adverts', express.raw({ type: 'image/*', limit: '3mb' }), async (req, res) => {
  const q = req.query;
  const mime = Buffer.isBuffer(req.body) && req.body.length > 12 ? detect(req.body) : null;
  if (!mime?.startsWith('image/')) return res.status(400).json({ error: 'Please choose a JPG, PNG or WebP picture' });
  const link = URL.canParse(str(q.link)) ? new URL(str(q.link)) : null;
  if (!link || !['http:', 'https:'].includes(link.protocol)) return res.status(400).json({ error: 'The link must start with https://' });
  if (!str(q.advertiser) || !str(q.headline)) return res.status(400).json({ error: 'Please add the advertiser and a headline' });
  if (!['photos', 'results'].includes(q.placement)) return res.status(400).json({ error: 'Please choose where the advert goes' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str(q.endsAt)) || Number.isNaN(Date.parse(q.endsAt))) return res.status(400).json({ error: 'Please choose the last day' });
  await pool.query('INSERT INTO adverts (advertiser, headline, link, placement, mime, data, ends_at, amount_paid) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [str(q.advertiser).slice(0, 100), str(q.headline).slice(0, 80), link.href.slice(0, 500), q.placement, mime, req.body, q.endsAt, Math.max(0, Number(q.amountPaid) || 0)]);
  await log(req, 'Added advert', str(q.advertiser));
  res.status(201).json({ message: 'Added' });
});

router.delete('/adverts/:id', async (req, res) => {
  const [[a]] = await pool.query('SELECT advertiser FROM adverts WHERE id = ?', [req.params.id]);
  if (!a) return res.status(404).json({ error: 'Advert not found' });
  await pool.query('DELETE FROM adverts WHERE id = ?', [req.params.id]);
  await log(req, 'Deleted advert', a.advertiser);
  res.json({ message: 'Deleted' });
});

router.get('/settings', async (req, res) => res.json(await getSettings()));
router.put('/settings', ownerOnly, async (req, res) => {
  if (!(await saveSettings(req.body))) return res.status(400).json({ error: 'Please check the prices. Each must be K1 or more.' });
  await log(req, 'Changed settings', 'Prices and early access');
  res.json({ message: 'Saved' });
});

module.exports = router;
