// Runs the whole server against a throwaway database called gulisani_test.
// Needs a local MySQL or MariaDB:  TEST_DB_PORT=3307 npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const mysql = require('mysql2/promise');

const db = { host: '127.0.0.1', port: Number(process.env.TEST_DB_PORT || 3306), user: process.env.TEST_DB_USER || 'gulitest', password: process.env.TEST_DB_PASSWORD || 'gulitest' };
Object.assign(process.env, { DB_HOST: db.host, DB_PORT: db.port, DB_USER: db.user, DB_PASSWORD: db.password, DB_NAME: 'gulisani_test',
  PORT: 5055, JWT_SECRET: 'test', ADMIN_EMAILS: 'boss@example.com', FLW_SECRET_KEY: 'k', FLW_WEBHOOK_HASH: 'hook',
  FLW_API_URL: 'http://127.0.0.1:5056', RATES_URL: 'http://127.0.0.1:5056/rates',
  SMTP_HOST: '127.0.0.1', SMTP_PORT: 5057, SMTP_USER: 'support@example.com', SMTP_PASSWORD: 'x' });

const base = 'http://127.0.0.1:5055';
const paid = {}; // what the pretend payment company says about each reference
const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200)]);
let sql;
const mail = []; // everything the pretend mail server received
const mailServer = net.createServer((s) => {
  let data = false; let text = '';
  s.write('220 test\r\n');
  s.on('error', () => {}).on('data', (chunk) => {
    if (data) {
      text += chunk;
      if (text.endsWith('\r\n.\r\n')) { mail.push(text); text = ''; data = false; s.write('250 ok\r\n'); }
      return;
    }
    for (const line of String(chunk).split('\r\n').filter(Boolean)) {
      if (/^EHLO/i.test(line)) s.write('250-test\r\n250 AUTH PLAIN\r\n');
      else if (/^AUTH/i.test(line)) s.write('235 ok\r\n');
      else if (/^DATA/i.test(line)) { data = true; s.write('354 go\r\n'); } else if (/^QUIT/i.test(line)) s.end('221 bye\r\n');
      else s.write('250 ok\r\n');
    }
  });
});
const mailed = async (to, subject) => {
  for (let i = 0; i < 40; i += 1) {
    if (mail.some((m) => m.includes(`To: ${to}`) && m.includes(`Subject: ${subject}`))) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return false;
};

const call = async (method, path, { token, body, raw, type, headers } = {}) => {
  const res = await fetch(base + path, { method, redirect: 'manual', body: raw || (body && JSON.stringify(body)),
    headers: { ...(raw ? { 'Content-Type': type } : { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }), ...headers } });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
};
const join = async (name) => (await call('POST', '/api/auth/signup', { body: { username: name, email: `${name.toLowerCase()}@example.com`, password: 'password1', phoneNumber: '0977123456' } })).data.token;
const ad = (extra) => ({ title: 'Toyota Corolla', description: 'A good clean car', category: 'vehicles', subcategory: 'Cars', price: 90000, priceType: 'fixed', location: 'Ndola', ...extra });
const buy = async (token, body, amount) => {
  const r = await call('POST', '/api/payments/checkout', { token, body });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const ref = new URL(r.data.link).searchParams.get('ref');
  if (amount !== undefined) paid[ref] = { status: 'successful', amount, currency: 'ZMW', tx_ref: ref };
  return ref;
};

test('gulisani', async (t) => {
  sql = await mysql.createConnection({ ...db, multipleStatements: true });
  await sql.query('DROP DATABASE IF EXISTS gulisani_test; CREATE DATABASE gulisani_test; USE gulisani_test');
  await sql.query(fs.readFileSync(`${__dirname}/old-schema.sql`, 'utf8'));
  const provider = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => { b += c; }).on('end', () => {
      res.setHeader('Content-Type', 'application/json');
      if (req.url === '/rates') return res.end(JSON.stringify({ result: 'success', base_code: 'ZMW', time_last_update_unix: 1798243351, rates: { USD: 0.044, GBP: 0.034, EUR: 0.041, ZAR: 0.78 } }));
      if (req.url === '/payments') return res.end(JSON.stringify({ status: 'success', data: { link: `https://pay.test/?ref=${JSON.parse(b).tx_ref}` } }));
      const t1 = paid[new URL(req.url, 'http://x').searchParams.get('tx_ref')];
      return res.end(JSON.stringify(t1 ? { status: 'success', data: t1 } : { status: 'error', data: null }));
    });
  }).listen(5056);
  mailServer.listen(5057);
  require('../server');
  for (let i = 0; i < 40; i += 1) { try { if ((await call('GET', '/api/health')).data.database === 'ok') break; } catch { /* starting */ } await new Promise((r) => setTimeout(r, 250)); }
  t.after(() => { provider.close(); mailServer.close(); sql.end(); setTimeout(() => process.exit(), 200); });

  let [boss, seller, buyer] = [await join('Boss'), await join('Seller'), await join('Buyer')];
  let id; let house; let conv;

  await t.test('old ads survive the upgrade, and upgrading twice is safe', async () => {
    assert.equal((await call('GET', '/api/listings')).data.total, 3);
    await require('../config/migrate')();
    assert.equal((await call('GET', '/api/listings')).data.total, 3);
  });
  await t.test('accounts', async () => {
    assert.ok(seller && buyer && boss);
    assert.equal((await call('POST', '/api/auth/signup', { body: { username: 'Seller2', email: 'SELLER@example.com', password: 'password1' } })).status, 400);
    assert.equal((await call('POST', '/api/auth/login', { body: { email: 'seller@example.com', password: 'nope' } })).status, 401);
    assert.equal((await call('POST', '/api/auth/login', { body: { email: { a: 1 }, password: 'x' } })).status, 401);
    const ok = await call('POST', '/api/auth/login', { body: { email: 'seller@example.com', password: 'password1' } });
    assert.equal(ok.status, 200); assert.equal(ok.data.user.password, undefined);
  });
  await t.test('photos and ads', async () => {
    assert.equal((await call('POST', '/api/images', { token: seller, raw: Buffer.from('<script>alert(1)</script>'), type: 'image/jpeg' })).status, 400);
    const img = (await call('POST', '/api/images', { token: seller, raw: jpg, type: 'image/jpeg' })).data;
    assert.equal((await call('POST', '/api/listings', { body: ad() })).status, 401);
    assert.equal((await call('POST', '/api/listings', { token: seller, body: ad({ price: -1 }) })).status, 400);
    const r = await call('POST', '/api/listings', { token: seller, body: ad({ imageIds: [img.id] }) });
    assert.equal(r.status, 201, JSON.stringify(r.data)); id = r.data.listingId;
    const l = (await call('GET', `/api/listings/${id}`)).data.listing;
    assert.deepEqual(l.images, [img.url]);
    assert.equal(l.password, undefined); assert.equal(l.email, undefined); assert.equal(l.phone_number, undefined);
    assert.equal((await call('GET', img.url)).headers.get('content-type'), 'image/jpeg');
    assert.equal((await call('PUT', `/api/listings/${id}`, { token: buyer, body: ad() })).status, 403);
    assert.equal((await call('PUT', `/api/listings/${id}`, { token: seller, body: ad({ price: 85000, imageIds: [img.id] }) })).status, 200);
  });
  await t.test('search, filters and sorting', async () => {
    const find = async (q) => (await call('GET', `/api/listings?${q}`)).data.listings.map((l) => l.title);
    assert.deepEqual(await find('search=corolla'), ['Toyota Corolla']);
    assert.deepEqual(await find('search=%25'), []);
    assert.deepEqual(await find('location=Copperbelt'), ['Toyota Corolla']);
    assert.deepEqual(await find('maxPrice=100'), ['Zambian Shoes']);
    assert.equal((await find('sort=nearest&near=-14.45,28.45'))[0], 'Ipad A16');
    assert.equal((await find('sort=nearest&near=Livingstone')).at(-1), 'Toyota Corolla');
    assert.equal((await find('sort=price_asc'))[0], 'Zambian Shoes');
    assert.equal((await find('search=ipad&sort='))[0], 'Ipad A16');
    assert.equal((await call('GET', "/api/listings?search=' OR 1=1--&category[]=x&page=-4")).status, 200);
  });
  await t.test('property needs proof and approval', async () => {
    const body = ad({ title: 'House in Woodlands', category: 'property', subcategory: 'Houses to Rent', location: 'Lusaka', proofType: 'Lease or tenancy agreement' });
    assert.equal((await call('POST', '/api/listings', { token: seller, body })).status, 400);
    const doc = (await call('POST', '/api/documents?name=lease.pdf', { token: seller, raw: Buffer.from('%PDF-1.4 test document'), type: 'application/pdf' })).data;
    assert.equal((await call('POST', '/api/listings', { token: buyer, body: { ...body, documentIds: [doc.id] } })).status, 400, "someone else's document");
    const r = await call('POST', '/api/listings', { token: seller, body: { ...body, documentIds: [doc.id] } });
    assert.equal(r.data.status, 'pending'); house = r.data.listingId;
    assert.equal((await call('GET', `/api/listings/${house}`)).status, 404);
    assert.equal((await call('GET', `/api/listings/${house}`, { token: seller })).status, 200);
    assert.equal((await call('PATCH', `/api/listings/${house}/status`, { token: seller, body: { status: 'active' } })).status, 400);
    for (const token of [undefined, seller, buyer]) assert.notEqual((await call('GET', `/api/documents/${doc.id}`, { token })).status, 200);
    assert.equal((await call('GET', `/api/documents/${doc.id}`, { token: boss })).status, 200);
    assert.equal((await call('POST', `/api/admin/listings/${house}/approve`, { token: seller })).status, 403);
    assert.equal((await call('GET', '/api/admin/pending', { token: boss })).data.listings[0].documents.length, 1);
    assert.equal((await call('POST', `/api/admin/listings/${house}/reject`, { token: boss, body: { note: 'Lease is out of date' } })).status, 200);
    assert.equal((await call('PUT', `/api/listings/${house}`, { token: seller, body })).data.status, 'pending');
    assert.equal((await call('POST', `/api/admin/listings/${house}/approve`, { token: boss })).status, 200);
    const pub = (await call('GET', `/api/listings/${house}`)).data.listing;
    assert.equal(pub.status, 'active'); assert.equal(pub.proof_type, undefined);
    assert.equal((await call('PUT', `/api/listings/${house}`, { token: seller, body: { ...body, price: 80000 } })).data.status, 'active', 'price change stays live');
    assert.equal((await call('PUT', `/api/listings/${house}`, { token: seller, body: { ...body, title: 'Mansion' } })).data.status, 'pending', 'other changes are checked again');
    await call('POST', `/api/admin/listings/${house}/approve`, { token: boss });
  });
  await t.test('emails go out for approvals, messages and forgotten passwords', async () => {
    assert.ok(await mailed('boss@example.com', 'A property ad needs your approval'));
    assert.ok(await mailed('seller@example.com', 'Your property ad needs a change'));
    assert.ok(await mailed('seller@example.com', 'Your property ad is live'));
    await call('POST', '/api/auth/forgot', { body: { email: 'buyer@example.com' } });
    assert.ok(await mailed('buyer@example.com', 'Reset your Gulisani password'));
    // Ask again: both links must work until one is used
    await call('POST', '/api/auth/forgot', { body: { email: 'Buyer@Example.com ' } });
    await call('POST', '/api/auth/forgot', { body: { email: 'stranger@example.com' } });
    const tokens = () => mail.filter((m) => m.includes('To: buyer@example.com') && m.includes('reset-password')).map((m) => m.replace(/=\r\n/g, '').match(/token=(?:3D)?([0-9a-f]{64})/)[1]);
    for (let i = 0; i < 40 && tokens().length < 2; i += 1) await new Promise((r) => setTimeout(r, 50));
    assert.equal(tokens().length, 2);
    const [older, newer] = tokens();
    const reset = (token, password) => call('POST', '/api/auth/reset', { body: { token, password } });
    assert.equal((await reset(older, 'short')).status, 400);
    assert.equal((await reset(older, 'password1')).status, 200, 'the first email still works');
    assert.equal((await reset(newer, 'password3')).status, 400, 'and then every link is used up');
    const back = await call('POST', '/api/auth/login', { body: { email: 'buyer@example.com', password: 'password1' } });
    assert.equal(back.status, 200); buyer = back.data.token;
    const logged = (await call('GET', '/api/admin/emails?search=stranger', { token: boss })).data.emails;
    assert.equal(logged[0].result, 'no account');
    assert.equal((await call('GET', '/api/admin/emails', { token: seller })).status, 403);
    assert.ok(!JSON.stringify((await call('GET', '/api/admin/emails', { token: boss })).data).includes('token='), 'links are never shown to the team');
  });
  await t.test('jobs', async () => {
    const pdf = (await call('POST', '/api/images?name=advert.pdf', { token: seller, raw: Buffer.from('%PDF-1.4 job description'), type: 'application/pdf' })).data;
    const job = { title: 'Accounts Assistant', category: 'jobs', subcategory: 'Full Time', description: 'Two years of experience needed', location: 'Lusaka', employer: 'Zed Traders', workMode: 'Hybrid', address: 'Cairo Road', price: 5000, payPeriod: 'month', imageIds: [pdf.id] };
    const post = (extra) => call('POST', '/api/listings', { token: seller, body: { ...job, ...extra } });
    assert.equal((await post({ employer: '' })).status, 400);
    assert.equal((await post({ workMode: 'Moon' })).status, 400);
    const r = await post(); assert.equal(r.status, 201, JSON.stringify(r.data));
    const l = (await call('GET', `/api/listings/${r.data.listingId}`)).data.listing;
    assert.equal(l.employer, 'Zed Traders'); assert.equal(l.work_mode, 'Hybrid'); assert.equal(l.address, 'Cairo Road'); assert.equal(l.pay_period, 'month');
    assert.equal(l.files[0].filename, 'advert.pdf'); assert.deepEqual(l.images, []); assert.equal(l.image_url, null);
    assert.equal((await call('GET', pdf.url)).headers.get('content-type'), 'application/pdf');
    const noPay = await post({ price: '', imageIds: [] }); assert.equal(noPay.status, 201);
    assert.equal((await call('GET', '/api/listings?search=zed+traders')).data.total, 2);
    const pdf2 = (await call('POST', '/api/images?name=x.pdf', { token: seller, raw: Buffer.from('%PDF-1.4 something else'), type: 'application/pdf' })).data;
    const car = (await call('POST', '/api/listings', { token: seller, body: ad({ title: 'Car with pdf', imageIds: [pdf2.id] }) })).data.listingId;
    assert.equal((await call('GET', `/api/listings/${car}`)).data.listing.files.length, 0, 'PDFs are for job ads only');
    for (const x of [r.data.listingId, noPay.data.listingId, car]) await call('DELETE', `/api/listings/${x}`, { token: seller });
  });
  await t.test('clothing stock', async () => {
    const shirt = { title: 'Cotton T-shirts', category: 'fashion', subcategory: "Men's Clothing", description: 'New cotton shirts in bulk', location: 'Lusaka', price: 150, priceType: 'fixed' };
    const post = (variants) => call('POST', '/api/listings', { token: seller, body: { ...shirt, variants } });
    assert.equal((await post()).status, 400);
    assert.equal((await post([{ colour: 'Black', qty: 1 }])).status, 400, 'size needed');
    assert.equal((await post([{ size: 'M', qty: 1 }])).status, 400, 'colour needed');
    assert.equal((await post([{ size: 'M', colour: 'Black', qty: 1.5 }])).status, 400);
    assert.equal((await post([{ size: 'M', colour: 'Black', qty: 0 }])).status, 400);
    const r = await post([{ size: 'M', colour: 'Black', qty: 3, extra: 1 }, { size: 'L', colour: 'Red', qty: 2 }, { size: 'L', colour: 'Black', qty: 0 }]);
    assert.equal(r.status, 201, JSON.stringify(r.data));
    const read = async () => (await call('GET', `/api/listings/${r.data.listingId}`)).data.listing.variants;
    assert.deepEqual(await read(), [{ size: 'M', colour: 'Black', qty: 3 }, { size: 'L', colour: 'Red', qty: 2 }]);
    await call('PUT', `/api/listings/${r.data.listingId}`, { token: seller, body: { ...shirt, variants: [{ size: 'M', colour: 'Black', qty: 1 }] } });
    assert.deepEqual(await read(), [{ size: 'M', colour: 'Black', qty: 1 }]);
    assert.equal((await call('GET', `/api/listings/${id}`)).data.listing.variants, null, 'other ads have none');
    await call('DELETE', `/api/listings/${r.data.listingId}`, { token: seller });
  });
  await t.test('messages stay between the two people', async () => {
    assert.equal((await call('POST', `/api/messages/listing/${id}`, { token: seller, body: { body: 'hi' } })).status, 400);
    conv = (await call('POST', `/api/messages/listing/${id}`, { token: buyer, body: { body: 'Is it available?' } })).data.conversationId;
    assert.equal((await call('GET', '/api/messages/unread', { token: seller })).data.unread, 1);
    assert.equal((await call('GET', `/api/messages/${conv}`, { token: boss })).status, 404);
    assert.equal((await call('POST', `/api/messages/${conv}`, { token: boss, body: { body: 'x' } })).status, 404);
    assert.equal((await call('GET', `/api/messages/${conv}`, { token: seller })).data.messages.length, 1);
    assert.equal((await call('POST', `/api/messages/${conv}`, { token: seller, body: { body: 'Yes' } })).status, 201);
    assert.equal((await call('GET', '/api/messages', { token: buyer })).data.conversations[0].lastMessage, 'Yes');
  });
  await t.test('item details', async () => {
    const tv = (specs, extra) => call('POST', '/api/listings', { token: seller, body: { title: 'Flat screen', category: 'electronics', subcategory: 'TV & Audio', description: 'Good clear picture', location: 'Lusaka', price: 3000, priceType: 'fixed', variants: [{ qty: 2 }], specs, ...extra } });
    assert.equal((await tv({})).status, 400, 'working order is needed');
    assert.equal((await tv({ working: 'Works perfectly' }, { variants: undefined })).status, 400, 'quantity is needed');
    const r = await tv({ working: 'Works perfectly', brand: 'Hisense', includes: ['Remote', 'Made up'], hack: 'x', warranty: 'Forever' });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    assert.deepEqual((await call('GET', `/api/listings/${r.data.listingId}`)).data.listing.specs, { brand: 'Hisense', working: 'Works perfectly', includes: ['Remote'] });
    assert.equal((await call('GET', '/api/listings?search=hisense')).data.total, 1, 'brand can be searched');
    await call('DELETE', `/api/listings/${r.data.listingId}`, { token: seller });
  });
  await t.test('sales and ratings', async () => {
    const other = await join('Other');
    const bag = (await call('POST', '/api/listings', { token: seller, body: { title: 'Leather bags', category: 'fashion', subcategory: 'Bags & Jewellery', description: 'Strong leather bags', location: 'Lusaka', price: 200, priceType: 'fixed', variants: [{ colour: 'Black', qty: 3 }, { colour: 'Red', qty: 1 }] } })).data.listingId;
    const talk = async (token) => (await call('POST', `/api/messages/listing/${bag}`, { token, body: { body: 'I want one' } })).data.conversationId;
    const chat = await talk(buyer); const chat2 = await talk(other);
    const sell = (token, body) => call('POST', '/api/sales', { token, body: { listingId: bag, ...body } });
    const ad = async () => (await call('GET', `/api/listings/${bag}`, { token: seller })).data.listing;
    const thread = async (token, id2 = chat) => (await call('GET', `/api/messages/${id2}`, { token })).data;
    assert.equal((await sell(buyer, { conversationId: chat, colour: 'Black' })).status, 403, 'only the seller');
    assert.equal((await sell(seller, { conversationId: conv, colour: 'Black' })).status, 404, 'a chat about another ad');
    assert.equal((await sell(seller, { conversationId: chat, colour: 'Black', qty: 4 })).status, 409, 'more than in stock');
    assert.equal((await sell(seller, { conversationId: chat, colour: 'Green' })).status, 400);
    const r = await sell(seller, { conversationId: chat, colour: 'Black', qty: 2 });
    assert.equal(r.status, 201, JSON.stringify(r.data)); assert.equal(r.data.left, 2);
    assert.deepEqual((await ad()).variants, [{ size: null, colour: 'Black', qty: 1 }, { size: null, colour: 'Red', qty: 1 }]);
    const sale = r.data.saleId;
    const rate = (token, body, sid = sale) => call('POST', `/api/sales/${sid}/rate`, { token, body });
    assert.equal((await rate(other, { stars: 1 })).status, 404, 'strangers cannot rate');
    assert.equal((await rate(seller, { stars: 6 })).status, 400);
    assert.equal((await rate(seller, { stars: 2 })).status, 201);
    let t1 = await thread(buyer);
    assert.equal(t1.sales[0].theyRated, true); assert.equal(t1.sales[0].theirStars, null, 'hidden until both have rated');
    assert.equal((await ad()).sellerRating, null);
    assert.equal((await rate(buyer, { stars: 5, tags: ['Polite', 'Nonsense'] })).status, 201);
    assert.equal((await rate(buyer, { stars: 1 })).status, 409, 'once only');
    t1 = await thread(buyer);
    assert.equal(t1.sales[0].theirStars, 2); assert.deepEqual(t1.conversation.rating, { stars: 5, count: 1 });
    assert.deepEqual((await thread(seller)).conversation.rating, { stars: 2, count: 1 });
    assert.equal((await call('POST', `/api/sales/${sale}/cancel`, { token: buyer })).status, 409, 'too late once the buyer has rated');
    const wrong = (await sell(seller, { conversationId: chat2, colour: 'Red' })).data.saleId;
    await rate(seller, { stars: 1 }, wrong);
    assert.equal((await call('POST', `/api/sales/${wrong}/cancel`, { token: other })).status, 200, 'a buyer can say it never happened');
    assert.equal((await thread(seller, chat2)).conversation.rating, null, 'and its rating goes');
    assert.equal((await ad()).variants.length, 2, 'and the stock comes back');
    // Reporting and removing an unfair rating
    const flag = (token, note = 'This did not happen') => call('POST', `/api/sales/${sale}/report-rating`, { token, body: { note } });
    assert.equal((await flag(other)).status, 404); assert.equal((await flag(buyer, ' ')).status, 400);
    assert.equal((await flag(buyer)).status, 201); assert.equal((await flag(buyer)).status, 409, 'once');
    assert.ok(await mailed('boss@example.com', 'Someone reported an unfair rating'));
    assert.equal((await call('GET', '/api/admin/ratings', { token: buyer })).status, 403);
    const listed = (await call('GET', '/api/admin/ratings', { token: boss })).data.ratings;
    assert.equal(listed[0].reportNote, 'This did not happen'); assert.equal(listed[0].stars, 2);
    const decide = (d, token = boss) => call('POST', `/api/admin/ratings/${sale}/${listed[0].raterId}/${d}`, { token });
    assert.equal((await decide('remove', seller)).status, 403);
    assert.equal((await decide('remove')).status, 200);
    assert.equal((await thread(seller)).conversation.rating, null, 'a removed rating no longer counts');
    assert.equal((await thread(buyer)).sales[0].theirRemoved, true);
    assert.equal((await rate(seller, { stars: 1 })).status, 409, 'and cannot simply be given again');
    await decide('restore');
    assert.deepEqual((await thread(seller)).conversation.rating, { stars: 2, count: 1 });
    // A second good sale to the same person still counts as one person
    const again = (await sell(seller, { conversationId: chat, colour: 'Red' })).data.saleId;
    await rate(buyer, { stars: 3 }, again); await rate(seller, { stars: 2 }, again);
    const [[me]] = await sql.query("SELECT id FROM users WHERE username = 'Seller'");
    const pub = (await call('GET', `/api/users/${me.id}/public`)).data.seller;
    assert.deepEqual(pub.rating, { stars: 4, count: 1 }); assert.deepEqual(pub.praise, [{ tag: 'Polite', count: 1 }]);
    const last = await Promise.all([sell(seller, { colour: 'Black' }), sell(seller, { colour: 'Black' })]);
    assert.deepEqual(last.map((x) => x.status).sort(), [201, 409], 'the last one cannot be sold twice');
    assert.equal((await ad()).status, 'sold');
    assert.equal((await call('PATCH', `/api/listings/${bag}/status`, { token: seller, body: { status: 'active' } })).status, 400, 'needs stock first');
    assert.ok(await mailed('buyer@example.com', 'How was Seller'));
    await call('DELETE', `/api/listings/${bag}`, { token: seller });
  });
  await t.test('nothing unlocks until the money is confirmed', async () => {
    const contact = () => call('GET', `/api/contacts/listing/${id}/seller-contact`, { token: buyer });
    assert.equal((await contact()).status, 403);
    const unpaid = await buy(buyer, { feature: 'contact_reveal', plan: 'weekly' });
    assert.equal((await call('POST', '/api/payments/confirm', { token: buyer, body: { txRef: unpaid } })).data.status, 'pending');
    const short = await buy(buyer, { feature: 'contact_reveal', plan: 'weekly' }, 1);
    await call('POST', '/api/payments/confirm', { token: buyer, body: { txRef: short } });
    assert.equal((await contact()).status, 403, 'underpaid');
    assert.equal((await call('POST', '/api/payments/webhook', { body: { data: { tx_ref: short } }, headers: { 'verif-hash': 'bad' } })).status, 401);
    const good = await buy(buyer, { feature: 'contact_reveal', plan: 'weekly' }, 75);
    await Promise.all([1, 2, 3].map(() => call('POST', '/api/payments/confirm', { token: buyer, body: { txRef: good } })));
    assert.equal((await contact()).data.sellerContact.phone, '0977123456');
    const [[{ n }]] = await sql.query('SELECT COUNT(*) AS n FROM buyer_contact_access');
    assert.equal(n, 1, 'granted once');
    assert.equal((await call('POST', '/api/payments/checkout', { token: buyer, body: { feature: 'constructor', plan: 'weekly' } })).status, 400);
  });
  await t.test('bump through the webhook', async () => {
    assert.equal((await call('POST', '/api/payments/checkout', { token: buyer, body: { feature: 'bump', plan: 'weekly', listingId: 3 } })).status, 403);
    const ref = await buy(seller, { feature: 'bump', plan: 'monthly', listingId: id }, 150);
    assert.equal((await call('POST', '/api/payments/webhook', { body: { data: { tx_ref: ref } }, headers: { 'verif-hash': 'hook' } })).status, 200);
    const first = (await call('GET', '/api/listings')).data.listings[0];
    assert.equal(first.id, id); assert.equal(first.isBumped, true);
  });
  await t.test('early access', async () => {
    const s = (await call('GET', '/api/admin/settings', { token: boss })).data;
    assert.equal((await call('PUT', '/api/admin/settings', { token: seller, body: s })).status, 403);
    await call('PUT', '/api/admin/settings', { token: boss, body: { ...s, earlyAccess: { hours: 48, scope: 'property' } } });
    const seen = async (token) => { const r = (await call('GET', '/api/listings', { token })).data; return [r.listings.some((l) => l.id === house), r.earlyHidden]; };
    assert.deepEqual(await seen(), [false, 1]);
    assert.deepEqual(await seen(seller), [true, 0], 'sellers see their own');
    assert.deepEqual(await seen(buyer), [false, 1]);
    const ref = await buy(buyer, { feature: 'early_access', plan: 'weekly' }, 30);
    await call('POST', '/api/payments/confirm', { token: buyer, body: { txRef: ref } });
    assert.deepEqual(await seen(buyer), [true, 0]);
    await call('PUT', '/api/admin/settings', { token: boss, body: s });
    assert.deepEqual(await seen(), [true, 0]);
  });
  await t.test('adverts', async () => {
    const q = (o) => new URLSearchParams({ advertiser: 'Shop', headline: 'Sale', link: 'https://shop.example/', placement: 'photos', endsAt: '2099-01-01', ...o });
    assert.equal((await call('POST', `/api/admin/adverts?${q()}`, { token: seller, raw: jpg, type: 'image/jpeg' })).status, 403);
    assert.equal((await call('POST', `/api/admin/adverts?${q({ link: 'javascript:alert(1)' })}`, { token: boss, raw: jpg, type: 'image/jpeg' })).status, 400);
    assert.equal((await call('POST', `/api/admin/adverts?${q()}`, { token: boss, raw: jpg, type: 'image/jpeg' })).status, 201);
    await call('POST', `/api/admin/adverts?${q({ endsAt: '2020-01-01', placement: 'results' })}`, { token: boss, raw: jpg, type: 'image/jpeg' });
    assert.equal((await call('GET', '/api/adverts?placement=results')).data.advert, null, 'ended adverts stop');
    const { advert } = (await call('GET', '/api/adverts?placement=photos')).data;
    assert.equal((await call('GET', `/api/adverts/${advert.id}/go`)).headers.get('location'), 'https://shop.example/');
  });
  await t.test('team, suspension and reports', async () => {
    const users = (await call('GET', '/api/admin/users', { token: boss })).data.users;
    const uid = (n) => users.find((u) => u.username === n).id;
    assert.equal((await call('POST', `/api/listings/${id}/report`, { token: buyer, body: { reason: 'Scam' } })).status, 201);
    assert.equal((await call('GET', '/api/admin/reports', { token: boss })).data.reports.length, 1);
    await call('POST', `/api/admin/listings/${id}/keep`, { token: boss });
    await call('POST', `/api/admin/users/${uid('Buyer')}/role`, { token: boss, body: { role: 'admin' } });
    assert.equal((await call('GET', '/api/admin/overview', { token: buyer })).status, 200);
    assert.equal((await call('POST', `/api/admin/users/${uid('Seller')}/role`, { token: buyer, body: { role: 'admin' } })).status, 403, 'admins cannot appoint admins');
    await call('POST', `/api/admin/users/${uid('Seller')}/suspend`, { token: buyer, body: { suspend: true } });
    assert.equal((await call('GET', '/api/listings/user/my-listings', { token: seller })).status, 401);
    assert.equal((await call('GET', `/api/listings/${id}`)).status, 404);
    await call('POST', `/api/admin/users/${uid('Seller')}/suspend`, { token: buyer, body: { suspend: false } });
    assert.equal((await call('GET', `/api/listings/${id}`)).status, 200);
  });
  await t.test('share previews are safe, and the site opens on any page', async () => {
    await call('PUT', `/api/listings/${id}`, { token: seller, body: ad({ title: '"><script>x</script> $& car' }) });
    const { data } = await call('GET', `/listing/${id}`);
    assert.ok(data.includes('og:title') && !data.includes('<script>x'));
    assert.equal((await call('GET', '/browse')).status, 200);
    assert.equal((await call('GET', '/no-such-page')).status, 404);
    assert.ok((await call('GET', '/contact')).data.includes('<title>Contact us'));
    assert.ok((await call('GET', '/')).data.includes('Kapatamoyo Road'));
    assert.equal((await call('GET', '/listing/99999')).status, 404);
    assert.ok((await call('GET', '/admin')).data.includes('noindex'));
    assert.ok((await call('GET', '/browse?search=x')).data.includes('noindex'));
    const cars = (await call('GET', '/browse?category=vehicles')).data;
    assert.ok(cars.includes('<title>Cars &amp; Vehicles for sale in Zambia | Gulisani</title>') && !cars.includes('noindex') && cars.includes(`/listing/${id}`));
    const map = await call('GET', '/sitemap.xml');
    assert.match(map.headers.get('content-type'), /xml/); assert.ok(map.data.includes(`/listing/${id}<`) && map.data.includes('category=vehicles'));
    const jobId = (await call('POST', '/api/listings', { token: seller, body: { title: 'Driver', category: 'jobs', subcategory: 'Full Time', description: 'Clean licence </script> needed', location: 'Kitwe', employer: 'Zed Traders', workMode: 'In-person', price: 4000, payPeriod: 'month' } })).data.listingId;
    const jobPage = (await call('GET', `/listing/${jobId}`)).data;
    const ld = JSON.parse(jobPage.match(/ld\+json">(.*?)<\/script>/)[1]);
    assert.equal(ld['@type'], 'JobPosting'); assert.equal(ld.baseSalary.value.unitText, 'MONTH'); assert.equal(ld.jobLocation.address.addressCountry, 'ZM');
    assert.equal((await call('GET', '/api/nope')).status, 404);
    assert.equal((await call('GET', '/api/config')).data.rates.USD, 0.044);
  });
  await t.test('closing an account', async () => {
    assert.equal((await call('POST', '/api/users/profile/delete', { token: seller, body: { password: 'bad' } })).status, 400);
    assert.equal((await call('POST', '/api/users/profile/delete', { token: seller, body: { password: 'password1' } })).status, 200);
    assert.equal((await call('GET', '/api/users/profile/me', { token: seller })).status, 401);
    assert.equal((await call('GET', `/api/listings/${id}`)).status, 404);
  });
});
