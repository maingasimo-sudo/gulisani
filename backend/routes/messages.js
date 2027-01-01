const express = require('express');
const pool = require('../config/db');
const mailer = require('../lib/mailer');
const { ratingsFor } = require('../lib/ratings');
const { requireUser } = require('../middleware/auth');

const router = express.Router();
router.use(requireUser);

const readBody = (v) => (typeof v === 'string' ? v.trim().slice(0, 2000) : '');

const addMessage = async (conv, senderId, senderName, body) => {
  const recipientId = senderId === conv.buyer_id ? conv.seller_id : conv.buyer_id;
  const [[{ unread }]] = await pool.query(
    'SELECT COUNT(*) AS unread FROM messages WHERE conversation_id = ? AND sender_id = ? AND is_read = FALSE', [conv.id, senderId]);
  await pool.query('INSERT INTO messages (conversation_id, sender_id, body) VALUES (?, ?, ?)', [conv.id, senderId, body]);
  await pool.query('UPDATE conversations SET last_message_at = NOW() WHERE id = ?', [conv.id]);
  // One email per batch of unread messages, not one per message.
  if (!unread && mailer.enabled()) {
    const [[to]] = await pool.query('SELECT email FROM users WHERE id = ? AND deleted_at IS NULL', [recipientId]);
    if (to) {
      mailer.send(to.email, 'You have a new message on Gulisani',
        `${senderName} sent you a message on Gulisani.\n\nRead and reply: ${process.env.SITE_URL || 'https://gulisani.com'}/messages/${conv.id}`);
    }
  }
};

const findConversation = async (id, userId) => {
  const [[c]] = await pool.query('SELECT * FROM conversations WHERE id = ? AND (buyer_id = ? OR seller_id = ?)', [id, userId, userId]);
  return c;
};

router.get('/unread', async (req, res) => {
  const [[{ unread }]] = await pool.query(
    `SELECT COUNT(*) AS unread FROM messages m JOIN conversations c ON c.id = m.conversation_id
     WHERE (c.buyer_id = ? OR c.seller_id = ?) AND m.sender_id <> ? AND m.is_read = FALSE`, [req.userId, req.userId, req.userId]);
  res.json({ unread });
});

router.get('/', async (req, res) => {
  const [rows] = await pool.query(
    `SELECT c.id, c.listing_id, c.last_message_at, l.title, l.image_url, l.price, l.price_type, l.status, u.id AS otherId, u.username AS otherName, c.seller_id = ? AS selling,
      (SELECT body FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS lastMessage,
      (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id AND m.sender_id <> ? AND m.is_read = FALSE) AS unread
     FROM conversations c JOIN listings l ON l.id = c.listing_id
     JOIN users u ON u.id = IF(c.buyer_id = ?, c.seller_id, c.buyer_id)
     WHERE c.buyer_id = ? OR c.seller_id = ? ORDER BY c.last_message_at DESC LIMIT 200`,
    [req.userId, req.userId, req.userId, req.userId, req.userId]);
  const ratings = await ratingsFor(rows.map((r) => r.otherId));
  res.json({ conversations: rows.map((r) => ({ ...r, selling: !!r.selling, rating: ratings[r.otherId] || null })) });
});

// First message about an ad
router.post('/listing/:listingId', async (req, res) => {
  const body = readBody(req.body.body);
  if (!body) return res.status(400).json({ error: 'Please write a message' });
  const [[l]] = await pool.query("SELECT id, seller_id FROM listings WHERE id = ? AND status = 'active'", [req.params.listingId]);
  if (!l) return res.status(404).json({ error: 'This ad is no longer available' });
  if (l.seller_id === req.userId) return res.status(400).json({ error: 'This is your own ad' });
  await pool.query('INSERT IGNORE INTO conversations (listing_id, buyer_id, seller_id) VALUES (?, ?, ?)', [l.id, req.userId, l.seller_id]);
  const [[conv]] = await pool.query('SELECT * FROM conversations WHERE listing_id = ? AND buyer_id = ?', [l.id, req.userId]);
  await addMessage(conv, req.userId, req.user.username, body);
  res.status(201).json({ conversationId: conv.id });
});

router.get('/:id', async (req, res) => {
  const conv = await findConversation(req.params.id, req.userId);
  if (!conv) return res.status(404).json({ error: 'Conversation not found' });
  await pool.query('UPDATE messages SET is_read = TRUE WHERE conversation_id = ? AND sender_id <> ?', [conv.id, req.userId]);
  const [[info]] = await pool.query(
    `SELECT l.id AS listingId, l.title, l.category, l.image_url, l.price, l.price_type, l.status, l.variants, u.id AS otherId, u.username AS otherName
     FROM listings l JOIN users u ON u.id = ? WHERE l.id = ?`,
    [conv.buyer_id === req.userId ? conv.seller_id : conv.buyer_id, conv.listing_id]);
  const [messages] = await pool.query(
    'SELECT id, sender_id, body, sale_id, created_at FROM messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 300', [conv.id]);
  const selling = conv.seller_id === req.userId;
  const [sales] = await pool.query(
    `SELECT s.id, s.size, s.colour, s.qty, s.status, s.created_at > DATE_SUB(NOW(), INTERVAL 14 DAY) AS recent,
      (SELECT stars FROM ratings r WHERE r.sale_id = s.id AND r.rater_id = ?) AS myStars,
      (SELECT stars FROM ratings r WHERE r.sale_id = s.id AND r.rater_id <> ?) AS theirStars,
      (SELECT removed_at IS NOT NULL FROM ratings r WHERE r.sale_id = s.id AND r.rater_id = ?) AS myRemoved,
      (SELECT removed_at IS NOT NULL FROM ratings r WHERE r.sale_id = s.id AND r.rater_id <> ?) AS theirRemoved,
      (SELECT reported_at IS NOT NULL FROM ratings r WHERE r.sale_id = s.id AND r.rater_id <> ?) AS theirReported,
      EXISTS (SELECT 1 FROM ratings r WHERE r.sale_id = s.id AND r.rater_id = s.buyer_id) AS buyerRated
     FROM sales s WHERE s.conversation_id = ?`, [req.userId, req.userId, req.userId, req.userId, req.userId, conv.id]);
  const ratings = await ratingsFor([info.otherId]);
  let variants = null;
  if (selling) { try { variants = JSON.parse(info.variants); } catch { /* no stock list */ } }
  res.json({
    conversation: { id: conv.id, ...info, variants, selling, rating: ratings[info.otherId] || null },
    messages: messages.reverse(),
    sales: sales.map((s) => ({
      id: s.id, size: s.size, colour: s.colour, qty: s.qty, status: s.status, myStars: s.myStars,
      theyRated: s.theirStars !== null,
      theirStars: s.myStars !== null || !s.recent ? s.theirStars : null, // hidden until you have rated too
      myRemoved: !!s.myRemoved, theirRemoved: !!s.theirRemoved, theirReported: !!s.theirReported,
      canCancel: s.status === 'done' && !s.buyerRated && !!s.recent,
    })),
  });
});

router.post('/:id', async (req, res) => {
  const body = readBody(req.body.body);
  if (!body) return res.status(400).json({ error: 'Please write a message' });
  const conv = await findConversation(req.params.id, req.userId);
  if (!conv) return res.status(404).json({ error: 'Conversation not found' });
  await addMessage(conv, req.userId, req.user.username, body);
  res.status(201).json({ message: 'Sent' });
});

module.exports = router;
