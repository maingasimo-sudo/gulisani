// Everything search engines and link previews read: titles, descriptions, structured data and the sitemap.
const fs = require('fs');
const path = require('path');
const pool = require('../config/db');
const catalog = require('../config/catalog.json');

const site = () => process.env.SITE_URL || 'https://gulisani.com';
const template = fs.readFileSync(path.join(__dirname, '..', 'build', 'index.html'), 'utf8');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
const short = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const str = (v) => (typeof v === 'string' ? v : '');
const article = (p) => `${p === 'hour' ? 'an' : 'a'} ${p}`;

const priceText = (l) => {
  if (l.price_type === 'free') return 'Free';
  if (l.price_type === 'contact') return l.category === 'jobs' ? 'Pay not stated' : 'Contact for price';
  return `K${Number(l.price).toLocaleString('en-GB')}${l.pay_period ? ` ${article(l.pay_period)}` : ''}`;
};

// Fills in the page's head, and puts readable content in the page before the app loads.
const render = ({ title, description, url, image, noindex, data, body = '' }) => {
  const head = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}">`,
    noindex ? '<meta name="robots" content="noindex, follow">' : `<link rel="canonical" href="${esc(site() + url)}">`,
    // Proves to Google Search Console that Mainga owns the site. Public, not a secret. Do not remove.
    '<meta name="google-site-verification" content="9OPJHYTJqkggAx7fV7_4k98UeH_wCLZuWjYamU5ABzQ">',
    '<meta property="og:site_name" content="Gulisani">',
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(description)}">`,
    `<meta property="og:url" content="${esc(site() + url)}">`,
    `<meta property="og:image" content="${esc(site() + (image || '/icon-512.png'))}">`,
    data ? `<script type="application/ld+json">${json(data)}</script>` : '',
  ].join('');
  return template
    .replace(/<meta name="description"[^>]*>/, '')
    .replace(/<title>.*?<\/title>/, () => head)
    .replace('<div id="root"></div>', () => `<div id="root">${body && `<main class="wrap">${body}</main>`}</div>`);
};

const links = (rows) => `<ul>${rows.map((l) => `<li><a href="/listing/${l.id}">${esc(l.title)}</a>, ${esc(priceText(l))}, ${esc(l.location)}</li>`).join('')}</ul>`;
const categoryLinks = () => `<ul>${catalog.categories.map((c) => `<li><a href="/browse?category=${c.key}">${esc(c.name)}</a></li>`).join('')}</ul>`;
const LIST = 'SELECT id, title, category, price, price_type, pay_period, location FROM listings l';

const home = async () => {
  const [rows] = await pool.query(`${LIST} WHERE status = 'active' ORDER BY listing_order DESC LIMIT 24`);
  return render({
    title: 'Gulisani | Buy and sell in Zambia', url: '/',
    description: 'Free classified ads across Zambia. Buy and sell cars, phones, furniture and more, find houses to rent, plots and jobs near you.',
    data: { '@context': 'https://schema.org', '@graph': [
      { '@type': 'Organization', '@id': `${site()}/#org`, name: 'Gulisani', url: `${site()}/`, logo: `${site()}/icon-512.png`, email: catalog.contact.email, telephone: catalog.contact.phone,
        address: { '@type': 'PostalAddress', streetAddress: `${catalog.contact.street}, ${catalog.contact.area}`, addressLocality: catalog.contact.city, addressCountry: 'ZM' } },
      { '@type': 'WebSite', name: 'Gulisani', url: `${site()}/`, publisher: { '@id': `${site()}/#org` } }] },
    body: `<h1>Buy and sell anything, anywhere in Zambia</h1>${categoryLinks()}<h2>Latest ads</h2>${links(rows)}`,
  });
};

const heading = (cat, sub, place) => {
  const where = `in ${place || 'Zambia'}`;
  if (cat?.key === 'jobs') return `${sub ? `${sub} jobs` : 'Jobs'} ${where}`;
  if (sub) return `${sub} ${where}`;
  if (cat?.key === 'property') return `Property to rent and for sale ${where}`;
  if (cat?.key === 'services') return `Services ${where}`;
  if (cat?.key === 'other') return `Farming, pets, tools and more for sale ${where}`;
  return cat ? `${cat.name} for sale ${where}` : `Free classified ads ${where}`;
};

const browse = async (q) => {
  const cat = catalog.categories.find((c) => c.key === str(q.category));
  const sub = cat?.subs.includes(q.subcategory) ? q.subcategory : null;
  const province = catalog.provinces.find((p) => p.name === str(q.location));
  const place = province || Object.hasOwn(catalog.coords, str(q.location)) ? q.location : null;
  const where = ["status = 'active'"]; const args = [];
  if (cat) { where.push('category = ?'); args.push(cat.key); }
  if (sub) { where.push('subcategory = ?'); args.push(sub); }
  if (place) { where.push('location IN (?)'); args.push(province ? province.towns : [place]); }
  const [rows] = await pool.query(`${LIST} WHERE ${where.join(' AND ')} ORDER BY listing_order DESC LIMIT 48`, args);
  const h = heading(cat, sub, place);
  const params = new URLSearchParams();
  if (cat) params.set('category', cat.key);
  if (sub) params.set('subcategory', sub);
  if (place) params.set('location', place);
  // Searches, sorts, filters and empty pages are for people, not for Google.
  const extra = Object.keys(q).some((k) => !['category', 'subcategory', 'location'].includes(k));
  return render({
    title: `${h} | Gulisani`, url: `/browse${params.size ? `?${params}` : ''}`, noindex: extra || (!rows.length && !!(sub || place)),
    description: `${h}. See prices in kwacha, photos and message people directly on Gulisani. Posting an ad is free.`,
    body: `<h1>${esc(h)}</h1>${links(rows)}${categoryLinks()}`,
  });
};

const JOB_TYPES = { 'Full Time': 'FULL_TIME', 'Part Time': 'PART_TIME', 'Fixed Term': 'CONTRACTOR', Temporary: 'TEMPORARY', 'Casual & Piecework': 'PER_DIEM', Internship: 'INTERN', Volunteer: 'VOLUNTEER' };
const structured = (l, images) => {
  if (l.status !== 'active') return null;
  if (l.category === 'jobs' && l.employer) {
    return { '@context': 'https://schema.org', '@type': 'JobPosting', title: l.title, description: esc(l.description).replace(/\n/g, '<br>'),
      datePosted: new Date(l.created_at).toISOString().slice(0, 10), employmentType: JOB_TYPES[l.subcategory],
      identifier: { '@type': 'PropertyValue', name: 'Gulisani', value: String(l.id) },
      hiringOrganization: { '@type': 'Organization', name: l.employer },
      jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', streetAddress: l.address || undefined, addressLocality: l.location,
        addressRegion: catalog.provinces.find((p) => p.towns.includes(l.location))?.name, addressCountry: 'ZM' } },
      ...(l.work_mode === 'Remote' && { jobLocationType: 'TELECOMMUTE', applicantLocationRequirements: { '@type': 'Country', name: 'Zambia' } }),
      ...(l.pay_period && { baseSalary: { '@type': 'MonetaryAmount', currency: 'ZMW', value: { '@type': 'QuantitativeValue', value: Number(l.price), unitText: l.pay_period.toUpperCase() } } }) };
  }
  if (['jobs', 'services', 'property'].includes(l.category) || !images.length || l.price_type === 'contact') return null;
  return { '@context': 'https://schema.org', '@type': 'Product', name: l.title, description: short(l.description, 500), image: images,
    offers: { '@type': 'Offer', url: `${site()}/listing/${l.id}`, price: Number(l.price), priceCurrency: 'ZMW', availability: 'https://schema.org/InStock',
      ...(l.item_condition && { itemCondition: `https://schema.org/${l.item_condition === 'new' ? 'New' : 'Used'}Condition` }) } };
};

// Returns null when the ad is gone, so Google drops it.
const listing = async (id) => {
  const [[l]] = await pool.query("SELECT * FROM listings WHERE id = ? AND status IN ('active', 'sold')", [id]);
  if (!l) return null;
  const [files] = await pool.query("SELECT id FROM listing_images WHERE listing_id = ? AND mime LIKE 'image/%' ORDER BY position", [l.id]);
  const price = l.category === 'jobs' && l.price_type === 'contact' ? l.employer || 'Job' : priceText(l);
  return render({
    title: `${l.title} - ${price} - ${l.location || 'Zambia'} | Gulisani`, url: `/listing/${l.id}`,
    description: short(`${l.employer ? `${l.employer}, ` : ''}${l.area ? `${l.area}, ` : ''}${l.location || 'Zambia'}. ${l.description || ''}`, 160),
    image: l.image_url?.startsWith('/') ? l.image_url : null,
    data: structured(l, files.map((f) => `${site()}/api/images/${f.id}`)),
    body: `<h1>${esc(l.title)}</h1><p>${esc(price)}</p><p>${esc(l.location)}</p><p>${esc(l.description)}</p>${categoryLinks()}`,
  });
};

const INFO = {
  '/contact': ['Contact us | Gulisani', 'How to reach Gulisani in Lusaka by email, phone or post.'],
  '/safety': ['Stay safe when buying and selling | Gulisani', 'How to buy, sell and rent safely in Zambia: meeting in public, checking payments, and checking property before you pay.'],
  '/terms': ['Terms of use | Gulisani', 'The rules for using Gulisani.'],
  '/privacy': ['Privacy notice | Gulisani', 'What Gulisani keeps about you, who can see it, and your choices.'],
};
const PRIVATE = /^\/(seller\/\d+|post|edit\/\d+|my-ads|saved|messages(\/\d+)?|account|payment|admin(\/[a-z]+)?|login|signup|forgot-password|reset-password)\/?$/;

const other = (url) => {
  const info = INFO[url.replace(/\/$/, '')];
  if (info) return { status: 200, html: render({ title: info[0], description: info[1], url }) };
  return { status: PRIVATE.test(url) ? 200 : 404,
    html: render({ title: 'Gulisani | Buy and sell in Zambia', description: 'Free classified ads across Zambia.', url: '/', noindex: true }) };
};

const sitemap = async () => {
  const [ads] = await pool.query("SELECT id, COALESCE(updated_at, created_at) AS changed FROM listings WHERE status = 'active' ORDER BY id DESC LIMIT 40000");
  const [groups] = await pool.query("SELECT category, subcategory, location FROM listings WHERE status = 'active' GROUP BY category, subcategory, location");
  const pages = new Set(['/', '/browse', '/contact', '/safety', '/terms', '/privacy']);
  const add = (p) => pages.add(`/browse?${new URLSearchParams(p)}`);
  for (const g of groups) {
    add({ category: g.category });
    if (g.subcategory) add({ category: g.category, subcategory: g.subcategory });
    if (Object.hasOwn(catalog.coords, String(g.location))) add({ category: g.category, location: g.location });
  }
  const entry = (loc, date) => `<url><loc>${esc(site() + loc)}</loc>${date ? `<lastmod>${new Date(date).toISOString().slice(0, 10)}</lastmod>` : ''}</url>`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[...pages].map((p) => entry(p)).join('')}${ads.map((a) => entry(`/listing/${a.id}`, a.changed)).join('')}</urlset>`;
};

module.exports = { home, browse, listing, other, sitemap };
