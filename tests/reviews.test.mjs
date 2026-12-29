// รีวิวหลังได้รับสินค้า: เขียนจาก /orders/ แสดงในหน้าสินค้า ร้านซ่อนได้ · ไม่ต่อเน็ต ฐานข้อมูลจำลอง
// ใช้: npm run build && npm run test:e2e · SHOTS=<โฟลเดอร์> = เก็บภาพหน้าจอด้วย
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const DIST = new URL('../dist/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2' };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const TOKEN = '00000000-0000-4000-8000-00000000000a', KEY = '00000000-0000-4000-8000-00000000000b';
const PIC = new URL('../public/images/product/set-4-240.webp', import.meta.url).pathname;
let server, browser, base;
before(async () => {
  server = createServer(async (req, res) => {
    const path = decodeURIComponent(req.url.split('?')[0]);
    const file = join(DIST, path.endsWith('/') ? `${path}index.html` : path);
    try { const body = await readFile(file); res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }); res.end(body); }
    catch { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`; browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

const item = (sku, name) => ({ sku, name, label: name, qty: 1, image: 'pack4', lineTotal: 1790, line_total: 1790 });
const order = (over = {}) => ({ order_no: 'BO-24A7K9', token: TOKEN, status: 'delivered', payment_method: 'cod', payment_status: 'unpaid', province: 'ชลบุรี', subtotal: 1790, shipping_fee: 0, cod_fee: 0, discount: 0, total: 1790, carrier: 'Flash Express', tracking_no: 'TH1',
  created_at: '2026-12-22T10:00:00Z', confirmed_at: '2026-12-22T11:00:00Z', shipped_at: '2026-12-23T10:00:00Z', delivered_at: '2026-12-25T10:00:00Z', cancelled_at: null, can_refund: true, refund_until: '2027-01-01T10:00:00Z', reviews: [], items: [item('beta-oil:4', 'BetaOil 4 กล่อง')], ...over });
const sample = (id, o) => ({ id, rating: 5, tags: [], body: null, name: null, province: 'ชลบุรี', photos: [], at: '2026-12-27T10:00:00Z', ...o });

/** เปิดหน้าโดยตอบแทนฐานข้อมูล · calls = คำสั่งที่หน้าเว็บส่ง */
async function open(t, path, { o = order(), reviews = [], admin = [], photoOk = true, viewport = { width: 390, height: 844 } } = {}) {
  const ctx = await browser.newContext({ viewport, locale: 'th-TH', deviceScaleFactor: process.env.SHOTS ? 2 : 1, colorScheme: 'light' }); t.after(() => ctx.close());
  const calls = [], errors = [];
  await ctx.addInitScript(([row, session]) => {
    const now = Date.now();
    if (!localStorage.getItem('betaoil-orders-v1')) localStorage.setItem('betaoil-orders-v1', JSON.stringify([{ id: row.order_no, at: Date.parse(row.created_at), items: row.items, total: row.total, totalText: '฿1,790', pay: 'cod', province: row.province, status: row.status === 'shipped' ? 'shipped' : 'delivered', token: row.token }]));
    if (session) localStorage.setItem('betaoil-session', JSON.stringify({ access_token: 'x', refresh_token: 'x', expires_at: now + 9e6, email: 'admin@test' }));
  }, [o, path.startsWith('/admin')]);
  const pic = await readFile(PIC);
  await ctx.route(/supabase\.co/, async (route) => {
    const req = route.request(), url = req.url();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const json = (v, status = 200) => route.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(v) });
    if (url.includes('/storage/')) {
      if (req.method() !== 'POST') return route.fulfill({ headers: CORS, contentType: 'image/webp', body: pic });
      calls.push(['upload', url.split('review-photos/')[1]]); return photoOk ? json({}) : json({}, 400);
    }
    const fn = url.split('/rpc/')[1], a = req.postDataJSON() ?? {}; calls.push([fn, a]);
    if (fn === 'track_orders') return json([o]);
    if (fn === 'customer_confirm_received') { o = { ...o, status: 'delivered' }; return json(o); }
    if (fn === 'customer_save_review') { const old = o.reviews.find((r) => r.slug === a.p.slug); o = { ...o, reviews: [...o.reviews.filter((r) => r !== old), { photos: [], status: 'public', note: null, photo_key: KEY, ...old, ...a.p }] }; return json(o); }
    if (fn === 'customer_set_review_photos') { o = { ...o, reviews: o.reviews.map((r) => (r.slug === a.p_slug ? { ...r, photos: a.p_paths } : r)) }; return json(o); }
    if (fn === 'product_reviews') return json({ count: reviews.length, average: reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : null, stars: [5, 4, 3, 2, 1].map((n) => reviews.filter((r) => r.rating === n).length), items: reviews });
    if (fn === 'is_admin') return json(true);
    if (fn === 'admin_list_orders') return json({ orders: [], counts: {} });
    if (fn === 'admin_reviews') return json({ counts: { new: admin.filter((r) => !r.seen).length, public: admin.filter((r) => r.status === 'public').length, hidden: admin.filter((r) => r.status === 'hidden').length }, reviews: admin.filter((r) => !a.p_view || r.status === a.p_view || (a.p_view === 'new' && !r.seen)) });
    if (fn === 'admin_set_review') { admin = admin.map((r) => (r.id === a.p_id ? { ...r, status: a.p_status, shop_note: a.p_note, seen: true } : r)); return json(null); }
    return json(null);
  });
  const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + path);
  const shot = async (name, opt = {}) => { if (process.env.SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, ...opt }); } };
  return { page, calls, errors, shot, sent: (fn) => calls.filter((c) => c[0] === fn).map((c) => c[1]) };
}
const card = '[data-rv]', sheet = '[data-rv-sheet]';

test('กดได้รับสินค้าแล้ว การ์ดรีวิวขึ้น แตะดาว เขียน แนบรูป ส่ง', async (t) => {
  const { page, sent, calls, errors, shot } = await open(t, '/orders/?id=BO-24A7K9', { o: order({ status: 'shipped', delivered_at: null }) });
  await page.waitForSelector('[data-d-recv]:visible');
  assert.equal(await page.isVisible(card), false, 'ยังไม่ได้รับของ ไม่มีรีวิว');
  await page.click('[data-d-recv]'); await page.click('[data-ask-yes]');
  await page.waitForSelector(card); await page.waitForTimeout(100); await shot('1-card');
  await page.click(`${card} .rv-tap button:nth-child(5)`);
  assert.equal(await page.textContent('[data-rv-word]'), 'ดีมาก'); await shot('2-sheet');
  await page.click('.rv-tags button:has-text("ส่งไว")'); await page.click('.rv-tags button:has-text("แพ็กมาดี")');
  await page.fill('#rv-text', 'สั่งวันอังคาร ได้วันศุกร์ กล่องเรียบร้อย แคปซูลเม็ดเล็กทานง่าย');
  await page.setInputFiles('[data-rv-file]', PIC); await page.waitForSelector('.rv-pic img'); await page.fill('#rv-name', 'คุณนก');
  await shot('3-filled'); await page.evaluate(() => { document.querySelector('[data-rv-fields]').scrollTop = 9999; }); await shot('3b-filled-bottom');
  await page.click('[data-rv-go]'); await page.waitForSelector('[data-rv-done]:visible'); await shot('4-done');
  assert.deepEqual(sent('customer_save_review')[0].p, { slug: 'beta-oil', rating: 5, tags: ['fast', 'packed'], body: 'สั่งวันอังคาร ได้วันศุกร์ กล่องเรียบร้อย แคปซูลเม็ดเล็กทานง่าย', name: 'คุณนก' });
  assert.ok(sent('upload')[0].startsWith(`${KEY}/`)); assert.deepEqual(sent('customer_set_review_photos')[0].p_paths, [sent('upload')[0]]);
  assert.ok(!calls.some((c) => c[0] === 'upload' && c[1].includes(TOKEN)), 'ที่อยู่รูปไม่มี token ของออเดอร์');
  const local = await page.evaluate(() => localStorage.getItem('betaoil-orders-v1')); assert.ok(!local.includes('คุณนก') && !local.includes('กล่องเรียบร้อย'), 'ไม่เก็บชื่อหรือข้อความในเครื่อง');
  await page.click('[data-rv-go]'); assert.equal(await page.isVisible(sheet), false);
  await page.waitForSelector(`${card} .rv-edit`); await shot('5-reviewed');
  // แก้ไข: ข้อความและรูปเดิมกลับมา ไม่อัปโหลดซ้ำ
  await page.click('.rv-edit'); await page.waitForFunction(() => document.querySelector('#rv-text').value.includes('วันศุกร์'));
  await page.waitForSelector('.rv-pic img'); await page.fill('#rv-text', 'แก้แล้ว'); await page.click('[data-rv-go]'); await page.waitForSelector('[data-rv-done]:visible');
  assert.equal(sent('customer_save_review')[1].p.name, 'คุณนก'); assert.equal(sent('upload').length, 1); assert.deepEqual(errors, []);
});

test('ต้องมีดาว · ดาวน้อยมีปุ่มแจ้งปัญหา · รูปไม่ผ่านบอกตรงๆ', async (t) => {
  const { page, sent, shot } = await open(t, '/orders/', { photoOk: false });
  await page.waitForSelector('.oc-rv'); await shot('6-list'); await page.click('.oc-rv'); await page.waitForSelector(`${sheet}[open]`);
  await page.click('[data-rv-go]'); assert.match(await page.textContent('[data-rv-err]'), /แตะดาวก่อน/); assert.equal(sent('customer_save_review').length, 0);
  await page.check('[name="rating"][value="2"]', { force: true }); assert.equal(await page.isVisible('[data-rv-help]'), true); await shot('7-low');
  await page.setInputFiles('[data-rv-file]', PIC); await page.waitForSelector('.rv-pic img'); await page.click('[data-rv-go]'); await page.waitForSelector('[data-rv-done]:visible');
  assert.match(await page.textContent('[data-rv-done-s]'), /รูปส่งไม่สำเร็จ/);
});

test('หลายสินค้า: รีวิวเสร็จแล้วชวนรีวิวชิ้นถัดไป', async (t) => {
  const { page, sent } = await open(t, '/orders/?id=BO-24A7K9', { o: order({ items: [item('beta-oil:4', 'BetaOil 4 กล่อง'), item('beta-herb:1', 'Beta Herb')] }) });
  await page.click(`${card} .rv-p:nth-child(1) .rv-tap button:nth-child(4)`); await page.click('[data-rv-go]'); await page.waitForSelector('[data-rv-done]:visible');
  await page.click('[data-rv-go]'); await page.check('[name="rating"][value="5"]', { force: true }); await page.click('[data-rv-go]'); await page.waitForSelector('[data-rv-done]:visible');
  assert.deepEqual(sent('customer_save_review').map((c) => [c.p.slug, c.p.rating]), [['beta-oil', 4], ['beta-herb', 5]]);
});

test('ฐานข้อมูลยังไม่มีระบบรีวิว: ไม่มีปุ่มหรือการ์ด', async (t) => {
  const { page, errors } = await open(t, '/orders/', { o: order({ reviews: undefined }) });
  await page.waitForSelector('.oc-again'); await page.waitForTimeout(300); assert.equal(await page.locator('.oc-rv').count(), 0); assert.deepEqual(errors, []);
});

const shown = [
  sample(3, { rating: 5, tags: ['fast', 'packed'], body: 'สั่งวันอังคาร ได้วันศุกร์ กล่องเรียบร้อย แคปซูลเม็ดเล็กทานง่าย', name: 'คุณนก', photos: [`${KEY}/a.jpg`, `${KEY}/b.jpg`] }),
  sample(2, { rating: 4, tags: ['service'], body: `${process.env.SHOTS ? '' : '<img src=x onerror=alert(1)> '}ถามเรื่องวันส่งทาง LINE ร้านตอบไว`, province: 'เชียงใหม่' }), sample(1, { rating: 3, tags: ['slow'], province: 'ขอนแก่น' })];
for (const [name, viewport] of [['mobile', { width: 390, height: 844 }], ['desktop', { width: 1280, height: 900 }]]) {
  test(`หน้าสินค้า ${name}: รีวิวแสดง ข้อความลูกค้าไม่กลายเป็น HTML`, async (t) => {
    const { page, errors, shot } = await open(t, '/products/beta-oil/#buyer-reviews', { reviews: shown, viewport });
    await page.waitForSelector('.br-list > li'); assert.equal(await page.locator('.br-list > li').count(), 3); assert.equal(await page.textContent('[data-br-avg]'), '4.0');
    assert.equal(await page.locator('.br-body img').count(), 0); await page.waitForSelector('.br-ph img');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'ไม่ล้นจอ');
    await page.waitForTimeout(800); if (process.env.SHOTS) { await page.addStyleTag({ content: 'header.site, .buybar, .chat-fab, [class*=bar]:not([class^=br]) { visibility: hidden !important }' }); await page.locator('.br').screenshot({ path: `${process.env.SHOTS}/8-product-${name}.png` }); }
    await page.click('.br-ph button'); assert.equal(await page.isVisible('.br-view img'), true); await shot(`8b-view-${name}`); assert.deepEqual(errors, []);
  });
}
test('หน้าสินค้าไม่มีรีวิว: ไม่แสดงส่วนนี้', async (t) => {
  const { page, sent } = await open(t, '/products/beta-oil/#buyer-reviews'); await page.waitForFunction(() => true);
  await page.waitForTimeout(500); assert.equal(sent('product_reviews').length, 1); assert.equal(await page.isVisible('.br'), false);
});

test('หลังบ้าน: เห็นรีวิวใหม่ ป้ายคำเรื่องสุขภาพ ซ่อนพร้อมเหตุผล', async (t) => {
  const row = (id, x) => ({ order_no: 'BO-24A7K9', customer_name: 'ลูกค้า สมมติ', product: 'BetaOil', status: 'public', shop_note: null, seen: false, updated_at: `2026-12-27T10:00:0${id}Z`, ...sample(id, x) });
  const { page, sent, errors, shot } = await open(t, '/admin/#reviews', { viewport: { width: 1180, height: 820 }, admin: [row(2, { body: 'ทานแล้วความดันลดลง หายปวดหัว' }), row(1, { ...shown[0], id: 1 })] });
  await page.waitForSelector('.rcard'); assert.equal(await page.textContent('[data-badge-review]'), '2');
  assert.equal(await page.locator('.rcard:nth-child(1) .tag.warn').count(), 1); assert.equal(await page.locator('.rcard:nth-child(2) .tag.warn').count(), 0);
  await page.waitForLoadState('networkidle'); await page.click('.rcard:nth-child(1) button:has-text("ซ่อนรีวิวนี้")'); await page.waitForSelector('.rpics img'); await shot('9-admin');
  await page.click('.rcard:nth-child(1) .rhide button'); await page.waitForFunction(() => document.querySelectorAll('.rcard').length === 1);
  const c = sent('admin_set_review')[0]; assert.equal(c.p_status, 'hidden'); assert.match(c.p_note, /รักษา/); assert.equal(c.p_seen, '2026-12-27T10:00:02Z'); assert.deepEqual(errors, []);
});

test('เครื่องเก่าที่ไม่มี randomUUID และ AbortSignal.timeout: แนบรูปรีวิวได้', async (t) => {
  const { page, sent, errors } = await open(t, '/orders/');
  await page.context().addInitScript(() => { delete Crypto.prototype.randomUUID; delete AbortSignal.timeout; }); await page.reload();
  await page.click('.oc-rv'); await page.waitForSelector(`${sheet}[open]`); await page.check('[name="rating"][value="5"]', { force: true });
  await page.setInputFiles('[data-rv-file]', PIC); await page.waitForSelector('.rv-pic img'); await page.click('[data-rv-go]'); await page.waitForSelector('[data-rv-done]:visible');
  assert.doesNotMatch(await page.textContent('[data-rv-done-s]'), /รูปส่งไม่สำเร็จ/);
  assert.match(sent('upload')[0], new RegExp(`^${KEY}/[0-9a-f-]{36}\\.jpg$`)); assert.deepEqual(errors, []);
});
