const express = require('express');
const pool = require('../config/db');
const catalog = require('../config/catalog.json');
const mailer = require('../lib/mailer');
const payments = require('../lib/payments');
const { getSettings } = require('../lib/settings');
const { ratingsFor } = require('../lib/ratings');
const { requireUser, optionalUser, isAdmin } = require('../middleware/auth');

const router = express.Router();
const MAX_IMAGES = 8;
const PAGE = 24;
const BUMPED = `EXISTS (SELECT 1 FROM bump_subscriptions b WHERE b.listing_id = l.id AND b.status = 'active' AND b.expiry_date > NOW())`;
const CARD = `l.id, l.seller_id, l.title, l.description, l.category, l.subcategory, l.item_condition, l.price, l.price_type,
  l.image_url, l.location, l.area, l.employer, l.work_mode, l.pay_period, l.status, l.created_at, ${BUMPED} AS isBumped,
  (SELECT COUNT(*) FROM listing_images i WHERE i.listing_id = l.id AND i.mime LIKE 'image/%') AS imageCount`;
const card = (l) => ({ ...l, isBumped: !!l.isBumped, description: (l.description || '').slice(0, 200) });
const like = (s) => `%${s.replace(/[\\%_]/g, '\\$&')}%`;
const str = (v) => (typeof v === 'string' ? v.trim() : '');

const PUBLIC = "('active', 'sold')";

// Straight-line distance in km between two [lat, lng] points
const distance = ([a, b], [c, d]) => {
  const r = Math.PI / 180;
  const h = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.sqrt(h)));
};

// Where the buyer is: a town name, or "lat,lng" from their phone
const origin = (near) => {
  if (Object.hasOwn(catalog.coords, near)) return catalog.coords[near];
  const point = near.split(',').map(Number);
  return point.length === 2 && point.every(Number.isFinite) ? point : null;
};

// Categories where sellers say how many they have
const STOCKED = ['fashion', 'electronics', 'furniture'];

// Checks stock. Returns { error } or { value: [{ size, colour, qty }] }.
const checkStock = (input, subcategory, category) => {
  const seen = new Set();
  const value = [];
  for (const row of Array.isArray(input) ? input.slice(0, 200) : []) {
    const size = str(row?.size).slice(0, 20) || null;
    const colour = str(row?.colour).slice(0, 20) || null;
    const qty = Number(row?.qty);
    const key = `${size}|${colour}`.toLowerCase();
    if (!Number.isInteger(qty) || qty < 0 || qty > 9999) return { error: 'Please enter a whole number for each quantity' };
    if (qty > 0 && !seen.has(key)) { seen.add(key); value.push({ size, colour, qty }); }
  }
  if (!value.length) return { error: 'Please say how many you have' };
  if (value.length > 100) return { error: 'That is too many sizes and colours for one ad. Please split it into two ads.' };
  if (catalog.sizes[subcategory] && value.some((v) => !v.size)) return { error: 'Please choose the sizes you have' };
  if (category === 'fashion' && subcategory !== 'Hair & Beauty' && value.some((v) => !v.colour)) return { error: 'Please choose the colours you have' };
  return { value };
};
const readStock = (text) => { try { return JSON.parse(text) || null; } catch { return null; } };

// Checks item details such as brand and storage against the list for that type of item.
const checkSpecs = (input, subcategory) => {
  const value = {};
  for (const f of catalog.specs[subcategory] || []) {
    const given = input && typeof input === 'object' ? input[f.key] : null;
    let v = null;
    if (f.many) { v = f.options.filter((o) => Array.isArray(given) && given.includes(o)); if (!v.length) v = null; }
    else if (f.options) v = f.options.includes(given) ? given : null;
    else v = str(given).slice(0, 60) || null;
    if (f.required && !v) return { error: `Please answer: ${f.label}` };
    if (v) value[f.key] = v;
  }
  return { value };
};

// Checks an ad. Returns { error } or { value }.
const validate = (b) => {
  const cat = catalog.categories.find((c) => c.key === b.category);
  const v = {
    title: str(b.title), description: str(b.description), category: cat?.key,
    subcategory: cat?.subs.includes(b.subcategory) ? b.subcategory : null,
    item_condition: ['new', 'used'].includes(b.condition) ? b.condition : null,
    price_type: ['fixed', 'negotiable', 'free', 'contact'].includes(b.priceType) ? b.priceType : 'fixed',
    location: str(b.location), area: str(b.area).slice(0, 100) || null,
  };
  const job = v.category === 'jobs';
  Object.assign(v, { employer: null, work_mode: null, address: null, pay_period: null });
  if (job) {
    v.employer = str(b.employer).slice(0, 100);
    v.work_mode = b.workMode;
    v.address = str(b.address).slice(0, 200) || null;
    // Pay is optional. Without it the ad says "Pay not stated".
    v.price_type = Number(b.price) > 0 ? 'fixed' : 'contact';
    v.pay_period = v.price_type === 'fixed' && catalog.payPeriods.includes(b.payPeriod) ? b.payPeriod : null;
  }
  if (v.title.length < 3 || v.title.length > 100) return { error: `The ${job ? 'role' : 'title'} must be 3 to 100 characters` };
  if (job && !v.employer) return { error: 'Please add the employer name' };
  if (job && !catalog.workModes.includes(v.work_mode)) return { error: 'Please choose in-person, hybrid or remote' };
  if (!cat) return { error: 'Please choose a category' };
  if (v.description.length < 10 || v.description.length > 5000) return { error: 'Please write a description of at least 10 characters' };
  if (!catalog.provinces.some((p) => p.towns.includes(v.location))) return { error: 'Please choose a town' };
  v.variants = null;
  const specs = checkSpecs(b.specs, v.subcategory);
  if (specs.error) return { error: specs.error };
  const words = Object.values(specs.value).flat().filter((x) => x !== 'Other');
  v.specs = words.length ? JSON.stringify(specs.value) : null;
  v.spec_text = words.join(' ').slice(0, 1000) || null;
  if (STOCKED.includes(v.category)) {
    const stock = checkStock(b.variants, v.subcategory, v.category);
    if (stock.error) return { error: stock.error };
    v.variants = JSON.stringify(stock.value);
  }
  v.proof_type = null;
  if (v.category === 'property') {
    if (!catalog.proofTypes.includes(b.proofType)) return { error: 'Please choose what proof you have for this property' };
    v.proof_type = b.proofType;
  }
  const noPrice = v.price_type === 'free' || v.price_type === 'contact';
  v.price = noPrice ? 0 : Number(b.price);
  if (!noPrice && !(v.price > 0 && v.price < 1e8)) return { error: 'Please enter a price in kwacha' };
  return { value: v };
};

// Attaches the user's own uploaded photos to the ad, in order.
const saveImages = async (listingId, userId, ids) => {
  const wanted = [...new Set((Array.isArray(ids) ? ids : []).map(Number).filter(Number.isInteger))].slice(0, MAX_IMAGES);
  await pool.query(`DELETE FROM listing_images WHERE listing_id = ?${wanted.length ? ' AND id NOT IN (?)' : ''}`, [listingId, wanted]);
  // PDFs belong on job ads only.
  const [[{ category }]] = await pool.query('SELECT category FROM listings WHERE id = ?', [listingId]);
  let first = null;
  for (const [i, id] of wanted.entries()) {
    const [r] = await pool.query(
      `UPDATE listing_images SET listing_id = ?, position = ? WHERE id = ? AND user_id = ? AND (listing_id IS NULL OR listing_id = ?)
       ${category === 'jobs' ? '' : "AND mime LIKE 'image/%'"}`,
      [listingId, i, id, userId, listingId]);
    if (r.affectedRows && !first) {
      const [[file]] = await pool.query('SELECT mime FROM listing_images WHERE id = ?', [id]);
      if (file.mime.startsWith('image/')) first = `/api/images/${id}`;
    }
  }
  await pool.query('UPDATE listings SET image_url = ? WHERE id = ?', [first, listingId]);
};

// Attaches proof documents to a property ad. Returns how many the ad now has.
const saveDocuments = async (listingId, userId, ids) => {
  const wanted = (Array.isArray(ids) ? ids : []).map(Number).filter(Number.isInteger).slice(0, 5);
  if (wanted.length) {
    await pool.query('UPDATE property_documents SET listing_id = ? WHERE id IN (?) AND user_id = ? AND listing_id IS NULL', [listingId, wanted, userId]);
  }
};
const countDocuments = async (listingId, userId, ids) => {
  const wanted = (Array.isArray(ids) ? ids : []).map(Number).filter(Number.isInteger).slice(0, 5);
  const [[{ n }]] = await pool.query(
    'SELECT COUNT(*) AS n FROM property_documents WHERE user_id = ? AND (listing_id = ? OR (listing_id IS NULL AND id IN (?)))',
    [userId, listingId || 0, wanted.length ? wanted : [0]]);
  return n;
};
const NEEDS_PROOF = 'Please add a photo or PDF of your proof for this property';

const ownListing = async (req, res) => {
  const [[l]] = await pool.query("SELECT * FROM listings WHERE id = ? AND status <> 'removed'", [req.params.id]);
  if (!l) { res.status(404).json({ error: 'Ad not found' }); return null; }
  if (l.seller_id !== req.userId) { res.status(403).json({ error: 'This is not your ad' }); return null; }
  return l;
};

// SEARCH
router.get('/', optionalUser, async (req, res) => {
  const q = req.query;
  const where = ["l.status = 'active'"];
  const args = [];
  const add = (sql, ...a) => { where.push(sql); args.push(...a); };
  for (const word of str(q.search).split(/\s+/).filter(Boolean).slice(0, 6)) {
    add('(l.title LIKE ? OR l.description LIKE ? OR l.subcategory LIKE ? OR l.employer LIKE ? OR l.spec_text LIKE ?)', ...Array(5).fill(like(word)));
  }
  if (str(q.category)) add('l.category = ?', str(q.category));
  if (str(q.subcategory)) add('l.subcategory = ?', str(q.subcategory));
  if (str(q.location)) {
    const province = catalog.provinces.find((p) => p.name === str(q.location));
    if (province) add('l.location IN (?)', province.towns); else add('l.location = ?', str(q.location));
  }
  if (['new', 'used'].includes(q.condition)) add('l.item_condition = ?', q.condition);
  if (Number(q.minPrice) > 0) add('l.price >= ?', Number(q.minPrice));
  if (Number(q.maxPrice) > 0) add("l.price <= ? AND l.price_type <> 'contact'", Number(q.maxPrice));
  if (str(q.photos) === '1') add('l.image_url IS NOT NULL');
  if (Number(q.seller) > 0) add('l.seller_id = ?', Number(q.seller));

  // New ads can be kept for early-access members for a day or two. Bumped ads are always open to everyone.
  let earlyHidden = 0;
  const { earlyAccess } = await getSettings();
  if (earlyAccess.hours > 0 && payments.enabled() && !isAdmin(req.user)
      && !(req.userId && await payments.accessUntil(req.userId, 'early_access'))) {
    const fresh = `(l.created_at > DATE_SUB(NOW(), INTERVAL ? HOUR) AND l.seller_id <> ? AND NOT ${BUMPED}
      ${earlyAccess.scope === 'property' ? "AND l.category = 'property'" : ''})`;
    const freshArgs = [earlyAccess.hours, req.userId || 0];
    [[{ n: earlyHidden }]] = await pool.query(`SELECT COUNT(*) AS n FROM listings l WHERE ${where.join(' AND ')} AND ${fresh}`, [...args, ...freshArgs]);
    add(`NOT ${fresh}`, ...freshArgs);
  }

  const from = origin(str(q.near));
  const words = str(q.search);
  let order = 'isBumped DESC, l.listing_order DESC';
  const orderArgs = [];
  if (q.sort === 'nearest' && from) {
    const towns = Object.keys(catalog.coords).sort((a, b) => distance(from, catalog.coords[a]) - distance(from, catalog.coords[b]));
    order = 'FIELD(l.location, ?) = 0, FIELD(l.location, ?), l.created_at DESC';
    orderArgs.push(towns, towns);
  } else if (q.sort === 'newest') order = 'l.created_at DESC';
  else if (q.sort === 'price_asc') order = "l.price_type = 'contact', l.price ASC";
  else if (q.sort === 'price_desc') order = 'l.price DESC';
  else if (words) {
    // Most relevant: whole phrase in the title, then words in the title, then the description
    const each = words.split(/\s+/).slice(0, 6);
    order = `isBumped DESC, ((l.title LIKE ?) * 10 + ${each.map(() => '(l.title LIKE ?) * 3').join(' + ')}) DESC, l.listing_order DESC`;
    orderArgs.push(like(words), ...each.map(like));
  }
  const page = Math.min(Math.max(parseInt(q.page, 10) || 1, 1), 1000);
  const filter = where.join(' AND ');
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM listings l WHERE ${filter}`, args);
  const [rows] = await pool.query(
    `SELECT ${CARD} FROM listings l WHERE ${filter} ORDER BY ${order}, l.id DESC LIMIT ? OFFSET ?`,
    [...args, ...orderArgs, PAGE, (page - 1) * PAGE]);
  const withDistance = (l) => (from && catalog.coords[l.location] ? { ...l, distance: distance(from, catalog.coords[l.location]) } : l);
  res.json({ listings: rows.map(card).map(withDistance), total, earlyHidden, page, pages: Math.max(1, Math.ceil(total / PAGE)) });
});

router.get('/user/my-listings', requireUser, async (req, res) => {
  const [rows] = await pool.query(
    `SELECT ${CARD}, l.views, l.review_note, l.variants, (SELECT MAX(expiry_date) FROM bump_subscriptions b WHERE b.listing_id = l.id AND b.status = 'active' AND b.expiry_date > NOW()) AS bumpExpiry
     FROM listings l WHERE l.seller_id = ? AND l.status <> 'removed' ORDER BY l.created_at DESC`, [req.userId]);
  res.json({ listings: rows.map(card).map((l) => ({ ...l, variants: readStock(l.variants) })) });
});

router.get('/user/favourites', requireUser, async (req, res) => {
  const [rows] = await pool.query(
    `SELECT ${CARD} FROM favourites f JOIN listings l ON l.id = f.listing_id
     WHERE f.user_id = ? AND l.status IN ${PUBLIC} ORDER BY f.created_at DESC`, [req.userId]);
  res.json({ listings: rows.map(card) });
});

router.get('/:id', optionalUser, async (req, res) => {
  const [[l]] = await pool.query(
    `SELECT l.*, ${BUMPED} AS isBumped, u.username AS sellerName, u.created_at AS sellerSince, (u.phone_number IS NOT NULL) AS sellerHasPhone,
      (SELECT COUNT(*) FROM listings x WHERE x.seller_id = l.seller_id AND x.status = 'active') AS sellerAds
     FROM listings l JOIN users u ON u.id = l.seller_id WHERE l.id = ? AND l.status <> 'removed'`, [req.params.id]);
  if (l) l.sellerRating = (await ratingsFor([l.seller_id]))[l.seller_id] || null;
  const mine = l && (l.seller_id === req.userId || isAdmin(req.user));
  if (!l || (!['active', 'sold'].includes(l.status) && !mine)) return res.status(404).json({ error: 'Ad not found' });
  if (!mine) { delete l.proof_type; delete l.review_note; }
  const [files] = await pool.query('SELECT id, mime, filename FROM listing_images WHERE listing_id = ? ORDER BY position', [l.id]);
  const images = files.filter((f) => f.mime.startsWith('image/'));
  let isFavourite = false;
  if (req.userId) {
    const [f] = await pool.query('SELECT 1 FROM favourites WHERE user_id = ? AND listing_id = ?', [req.userId, l.id]);
    isFavourite = f.length > 0;
  }
  if (req.userId !== l.seller_id) {
    // Keep updated_at as it is: a view is not an edit.
    await pool.query('UPDATE listings SET views = views + 1, updated_at = updated_at WHERE id = ?', [l.id]);
  }
  res.json({ listing: { ...l, variants: readStock(l.variants), specs: readStock(l.specs), spec_text: undefined, isBumped: !!l.isBumped, sellerHasPhone: !!l.sellerHasPhone, isFavourite,
    files: files.map((f) => ({ ...f, url: `/api/images/${f.id}` })),
    images: images.length ? images.map((i) => `/api/images/${i.id}`) : (l.image_url ? [l.image_url] : []) } });
});

router.post('/', requireUser, async (req, res) => {
  const { error, value: v } = validate(req.body);
  if (error) return res.status(400).json({ error });
  const property = v.category === 'property';
  if (property && !(await countDocuments(null, req.userId, req.body.documentIds))) return res.status(400).json({ error: NEEDS_PROOF });
  const [[{ recent }]] = await pool.query(
    'SELECT COUNT(*) AS recent FROM listings WHERE seller_id = ? AND created_at > DATE_SUB(NOW(), INTERVAL 1 DAY)', [req.userId]);
  if (recent >= 30) return res.status(429).json({ error: 'You have posted 30 ads today. Please try again tomorrow.' });
  const [r] = await pool.query('INSERT INTO listings SET ?, listing_order = NOW()', [{ ...v, seller_id: req.userId, status: property ? 'pending' : 'active' }]);
  await saveImages(r.insertId, req.userId, req.body.imageIds);
  if (property) {
    await saveDocuments(r.insertId, req.userId, req.body.documentIds);
    mailer.tellOwners('A property ad needs your approval', `"${v.title}" is waiting for approval.\n\n${process.env.SITE_URL || 'https://gulisani.com'}/admin/property`);
  }
  res.status(201).json({ listingId: r.insertId, status: property ? 'pending' : 'active' });
});

router.put('/:id', requireUser, async (req, res) => {
  const l = await ownListing(req, res);
  if (!l) return;
  const { error, value } = validate(req.body);
  if (error) return res.status(400).json({ error });
  // A property ad goes back to the team when anything except its price changes.
  let status = l.status;
  if (value.category === 'property') {
    if (!(await countDocuments(l.id, req.userId, req.body.documentIds))) return res.status(400).json({ error: NEEDS_PROOF });
    const [current] = await pool.query('SELECT id FROM listing_images WHERE listing_id = ? ORDER BY position', [l.id]);
    const samePhotos = JSON.stringify(current.map((i) => i.id)) === JSON.stringify((req.body.imageIds || []).map(Number));
    const same = Object.keys(value).every((k) => ['price', 'price_type'].includes(k) || (value[k] ?? null) === (l[k] ?? null));
    if (l.status === 'rejected' || !same || !samePhotos || req.body.documentIds?.length) status = 'pending';
    await saveDocuments(l.id, req.userId, req.body.documentIds);
  } else if (l.category === 'property') {
    return res.status(400).json({ error: 'A property ad cannot be moved to another category. Please post a new ad.' });
  }
  await pool.query('UPDATE listings SET ?, updated_at = NOW() WHERE id = ?', [{ ...value, status }, l.id]);
  await saveImages(l.id, req.userId, req.body.imageIds);
  res.json({ listingId: l.id, status });
});

router.patch('/:id/status', requireUser, async (req, res) => {
  const l = await ownListing(req, res);
  if (!l) return;
  if (!['active', 'sold'].includes(req.body.status)) return res.status(400).json({ error: 'Unknown status' });
  if (!['active', 'sold'].includes(l.status)) return res.status(400).json({ error: 'This ad is still waiting for approval' });
  if (req.body.status === 'active' && STOCKED.includes(l.category) && !readStock(l.variants)?.length) return res.status(400).json({ error: 'You have none left. Choose Edit to add more, then make it live again.' });
  await pool.query('UPDATE listings SET status = ? WHERE id = ?', [req.body.status, l.id]);
  res.json({ status: req.body.status });
});

router.delete('/:id', requireUser, async (req, res) => {
  const l = await ownListing(req, res);
  if (!l) return;
  await pool.query("UPDATE listings SET status = 'removed', image_url = NULL WHERE id = ?", [l.id]);
  await pool.query('DELETE FROM listing_images WHERE listing_id = ?', [l.id]);
  await pool.query('DELETE FROM property_documents WHERE listing_id = ?', [l.id]);
  res.json({ message: 'Ad deleted' });
});

router.put('/:id/favourite', requireUser, async (req, res) => {
  const [[l]] = await pool.query("SELECT id FROM listings WHERE id = ? AND status IN ('active', 'sold')", [req.params.id]);
  if (!l) return res.status(404).json({ error: 'Ad not found' });
  await pool.query('INSERT IGNORE INTO favourites (user_id, listing_id) VALUES (?, ?)', [req.userId, l.id]);
  res.json({ isFavourite: true });
});

router.delete('/:id/favourite', requireUser, async (req, res) => {
  await pool.query('DELETE FROM favourites WHERE user_id = ? AND listing_id = ?', [req.userId, req.params.id]);
  res.json({ isFavourite: false });
});

router.post('/:id/report', requireUser, async (req, res) => {
  const reason = str(req.body.reason).slice(0, 60);
  if (!reason) return res.status(400).json({ error: 'Please choose a reason' });
  const [[l]] = await pool.query("SELECT id FROM listings WHERE id = ? AND status IN ('active', 'sold')", [req.params.id]);
  if (!l) return res.status(404).json({ error: 'Ad not found' });
  const [dup] = await pool.query("SELECT 1 FROM reports WHERE listing_id = ? AND user_id = ? AND status = 'open'", [l.id, req.userId]);
  if (!dup.length) {
    await pool.query('INSERT INTO reports (listing_id, user_id, reason, details) VALUES (?, ?, ?, ?)',
      [l.id, req.userId, reason, str(req.body.details).slice(0, 1000)]);
  }
  res.status(201).json({ message: 'Thank you. We will look at this ad.' });
});

module.exports = router;
