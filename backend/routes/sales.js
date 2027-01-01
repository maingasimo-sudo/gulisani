// Marking things as sold, and rating the other person afterwards
const express = require('express');
const pool = require('../config/db');
const catalog = require('../config/catalog.json');
const mailer = require('../lib/mailer');
const { requireUser } = require('../middleware/auth');

const router = express.Router();
router.use(requireUser);

const readStock = (text) => { try { return JSON.parse(text) || null; } catch { return null; } };
const same = (row, size, colour) => (row.size || null) === (size || null) && (row.colour || null) === (colour || null);
const describe = (s) => [s.qty > 1 ? `${s.qty} x` : '', [s.size, s.colour].filter(Boolean).join(', ')].filter(Boolean).join(' ');

const inTransaction = async (work) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (err) { await conn.rollback(); throw err; } finally { conn.release(); }
};
const refuse = (status, error) => Object.assign(new Error(error), { refuse: status });
const guard = (handler) => async (req, res) => {
  try { await handler(req, res); } catch (err) {
    if (!err.refuse) throw err;
    res.status(err.refuse).json({ error: err.message });
  }
};

const post = (conn, conversationId, senderId, body, saleId) => Promise.all([
  conn.query('INSERT INTO messages (conversation_id, sender_id, body, sale_id) VALUES (?, ?, ?, ?)', [conversationId, senderId, body, saleId]),
  conn.query('UPDATE conversations SET last_message_at = NOW() WHERE id = ?', [conversationId]),
]);

// The seller marks an ad, or some of its stock, as sold. conversationId is left out when the buyer is not on Gulisani.
router.post('/', guard(async (req, res) => {
  const { listingId, conversationId } = req.body;
  const size = req.body.size || null;
  const colour = req.body.colour || null;
  const qty = Number(req.body.qty ?? 1);
  if (!Number.isInteger(qty) || qty < 1 || qty > 9999) return res.status(400).json({ error: 'Please choose how many you sold' });
  const done = await inTransaction(async (conn) => {
    const [[l]] = await conn.query('SELECT * FROM listings WHERE id = ? FOR UPDATE', [listingId]);
    if (!l || l.seller_id !== req.userId) throw refuse(403, 'This is not your ad');
    if (l.status !== 'active') throw refuse(409, 'This ad is not live, so it cannot be marked as sold');
    if (l.category === 'jobs') throw refuse(400, 'Please mark a job as filled instead');
    let conv = null;
    if (conversationId) {
      [[conv]] = await conn.query('SELECT * FROM conversations WHERE id = ? AND listing_id = ? AND seller_id = ?', [conversationId, l.id, req.userId]);
      if (!conv) throw refuse(404, 'Conversation not found');
    }
    const stock = readStock(l.variants);
    let status = l.category === 'services' ? 'active' : 'sold'; // a service can be done again and again
    let left = null;
    if (stock?.length) {
      const row = stock.find((r) => same(r, size, colour));
      if (!row) throw refuse(400, 'Please choose which one you sold');
      if (row.qty < qty) throw refuse(409, `You only have ${row.qty} of those left`);
      row.qty -= qty;
      const rest = stock.filter((r) => r.qty > 0);
      left = rest.reduce((n, r) => n + r.qty, 0);
      status = left ? 'active' : 'sold';
      await conn.query('UPDATE listings SET variants = ? WHERE id = ?', [JSON.stringify(rest), l.id]);
    }
    await conn.query('UPDATE listings SET status = ? WHERE id = ?', [status, l.id]);
    if (!conv) return { left, status };
    const sale = { conversation_id: conv.id, listing_id: l.id, seller_id: req.userId, buyer_id: conv.buyer_id, size: stock?.length ? size : null, colour: stock?.length ? colour : null, qty: stock?.length ? qty : 1 };
    const [r] = await conn.query('INSERT INTO sales SET ?', [sale]);
    const what = describe(sale);
    await post(conn, conv.id, req.userId, l.category === 'services' ? 'Marked this job as done.' : `Marked as sold to you${what ? `: ${what}` : ''}.`, r.insertId);
    return { left, status, saleId: r.insertId, conv, title: l.title };
  });
  if (done.conv) {
    const [[buyer]] = await pool.query('SELECT email FROM users WHERE id = ? AND deleted_at IS NULL', [done.conv.buyer_id]);
    if (buyer) {
      mailer.send(buyer.email, `How was ${req.user.username}? Rate them on Gulisani`,
        `${req.user.username} marked "${done.title}" as done with you.\n\nIt takes one tap to rate them: ${process.env.SITE_URL || 'https://gulisani.com'}/messages/${done.conv.id}\n\nIf this is a mistake, open the chat and choose "This is wrong".`);
    }
  }
  return res.status(201).json({ saleId: done.saleId || null, left: done.left, status: done.status });
}));

const findSale = async (id, userId, conn = pool, lock = '') => {
  const [[s]] = await conn.query(`SELECT * FROM sales WHERE id = ? AND (seller_id = ? OR buyer_id = ?) ${lock}`, [id, userId, userId]);
  if (!s) throw refuse(404, 'Sale not found');
  if (s.status !== 'done') throw refuse(409, 'This sale was cancelled');
  return s;
};

router.post('/:id/rate', guard(async (req, res) => {
  const s = await findSale(req.params.id, req.userId);
  const ratingSeller = req.userId === s.buyer_id;
  const allowed = catalog.ratings[ratingSeller ? 'seller' : 'buyer'];
  const stars = Number(req.body.stars);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return res.status(400).json({ error: 'Please choose 1 to 5 stars' });
  const tags = allowed.filter((t) => Array.isArray(req.body.tags) && req.body.tags.includes(t));
  try {
    await pool.query('INSERT INTO ratings (sale_id, rater_id, rated_id, stars, tags) VALUES (?, ?, ?, ?, ?)',
      [s.id, req.userId, ratingSeller ? s.seller_id : s.buyer_id, stars, JSON.stringify(tags)]);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'You have already rated this sale' });
    throw err;
  }
  return res.status(201).json({ message: 'Thank you' });
}));

// Tell the team that a rating you were given is unfair
router.post('/:id/report-rating', guard(async (req, res) => {
  const s = await findSale(req.params.id, req.userId);
  const note = typeof req.body.note === 'string' ? req.body.note.trim().slice(0, 300) : '';
  if (!note) return res.status(400).json({ error: 'Please say what is unfair about it' });
  // You can only report a rating you are able to see.
  const [[mine]] = await pool.query(
    `SELECT 1 AS yes FROM sales s WHERE s.id = ? AND (s.created_at < DATE_SUB(NOW(), INTERVAL ? DAY)
      OR EXISTS (SELECT 1 FROM ratings r WHERE r.sale_id = s.id AND r.rater_id = ?))`, [s.id, catalog.ratings.days, req.userId]);
  const [r] = mine ? await pool.query(
    'UPDATE ratings SET reported_at = NOW(), report_note = ? WHERE sale_id = ? AND rated_id = ? AND reported_at IS NULL AND removed_at IS NULL',
    [note, s.id, req.userId]) : [{ affectedRows: 0 }];
  if (!r.affectedRows) return res.status(409).json({ error: 'There is no rating to report, or you have already reported it' });
  mailer.tellOwners('Someone reported an unfair rating', `${req.user.username} says a rating is unfair.\n\n${process.env.SITE_URL || 'https://gulisani.com'}/admin/ratings`);
  return res.status(201).json({ message: 'Thank you. Our team will look at it.' });
}));

// Either person can undo a sale that did not happen, until the buyer has rated it. Its ratings go and the stock comes back.
router.post('/:id/cancel', guard(async (req, res) => {
  await inTransaction(async (conn) => {
    const s = await findSale(req.params.id, req.userId, conn, 'FOR UPDATE');
    const [rated] = await conn.query('SELECT 1 FROM ratings WHERE sale_id = ? AND rater_id = ?', [s.id, s.buyer_id]);
    const [[{ old }]] = await conn.query('SELECT created_at < DATE_SUB(NOW(), INTERVAL ? DAY) AS old FROM sales WHERE id = ?', [catalog.ratings.days, s.id]);
    if (rated.length || old) throw refuse(409, 'It is too late to undo this sale');
    await conn.query("UPDATE sales SET status = 'cancelled' WHERE id = ?", [s.id]);
    await conn.query('DELETE FROM ratings WHERE sale_id = ?', [s.id]);
    const [[l]] = await conn.query('SELECT * FROM listings WHERE id = ? FOR UPDATE', [s.listing_id]);
    const stock = readStock(l.variants);
    if (stock) {
      const row = stock.find((r) => same(r, s.size, s.colour));
      if (row) row.qty += s.qty; else stock.push({ size: s.size, colour: s.colour, qty: s.qty });
      await conn.query('UPDATE listings SET variants = ? WHERE id = ?', [JSON.stringify(stock), l.id]);
    }
    // Only the seller can put the ad back on the site.
    if (req.userId === s.seller_id) await conn.query("UPDATE listings SET status = 'active' WHERE id = ? AND status = 'sold'", [l.id]);
    await post(conn, s.conversation_id, req.userId, req.userId === s.seller_id ? 'Cancelled the sale.' : 'Said this sale did not happen.', null);
  });
  res.json({ message: 'Sale cancelled' });
}));

module.exports = router;
