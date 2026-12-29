// ตะกร้าเต็ม (ชุดละไม่เกิน 20 · ไม่เกิน 10 รายการ): ทุกปุ่มที่ใส่ตะกร้าต้องบอกตามจริง ไม่บอกว่าใส่แล้ว ไม่พาไปจ่ายเงิน
// ใช้: npm run build && npm run test:e2e
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const DIST = new URL('../dist/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2' };
const CART = 'betaoil-cart-v2', SHOTS = process.env.SHOTS; // โฟลเดอร์เก็บภาพ (ไม่ตั้ง = ไม่ถ่าย)

let server, browser, base;
before(async () => {
  server = createServer(async (req, res) => {
    const path = decodeURIComponent(req.url.split('?')[0]);
    const file = join(DIST, path.endsWith('/') ? `${path}index.html` : path);
    try { const body = await readFile(file); res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }); res.end(body); }
    catch { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const DESK = { viewport: { width: 1440, height: 900 } };
const line = (sku, qty = 1) => ({ sku, qty });
// 10 รายการ ไม่มี beta-oil:1 (ชุดแรกบนหน้าสินค้า) และไม่มีเบต้า ลีฟ (ชุดแนะนำในลิ้นชัก)
const TEN = ['beta-oil:4', 'beta-oil:8', 'beta-oil:15', 'beta-oil:24', 'memora:1', 'memora:4', 'beta-care:1', 'beta-care:4', 'beta-life:1', 'beta-life:4'].map((s) => line(s));
const TWENTY = [line('beta-oil:1', 20)], EIGHTEEN = [line('beta-oil:1', 18)];
const FULL = /ตะกร้าเต็มแล้ว/;

async function open(t, path, { size = PHONE, cart = null, orders = null, locale = 'th-TH' } = {}) {
  const ctx = await browser.newContext({ ...size, locale });
  t.after(() => ctx.close());
  await ctx.route((u) => !u.href.startsWith(base), (r) => r.abort());
  await ctx.addInitScript((seed) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    for (const [k, v] of seed) if (v) localStorage.setItem(k, JSON.stringify(v));
    localStorage.setItem('betaoil-consent-v1', 'granted');
  }, [[CART, cart], ['betaoil-orders-v1', orders]]);
  const page = await ctx.newPage();
  await page.goto(base + path);
  return page;
}
const cartOf = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), CART);
const drawerSays = (page, re) => page.locator('[data-cd-toast].on', { hasText: re }).waitFor({ timeout: 4000 });
const heroSays = (page, re) => page.locator('[data-ph-toast].on', { hasText: re }).waitFor({ timeout: 4000 });
const sent = (page) => page.evaluate(() => (window.dataLayer ?? []).map((a) => [...a]).filter((a) => a[1] === 'add_to_cart').map((a) => a[2]));
const shot = async (page, name) => { if (SHOTS) { await page.waitForTimeout(600); await page.screenshot({ path: join(SHOTS, `${name}.png`), animations: 'disabled' }); } };
/** กด + จนได้ n ชุดบนการ์ดที่เห็นอยู่ */
const setSets = (page, n) => page.evaluate((k) => { const b = document.querySelectorAll('.cd.on [data-q]')[1]; for (let i = 1; i < k; i++) b.click(); }, n);
const tapCard = (page) => page.evaluate(() => document.querySelector('.cd.on [data-add]').click());
const order = (...items) => [{ id: 'BO-24A7K9', at: Date.now(), status: 'delivered', pay: 'cod', province: 'กรุงเทพมหานคร', total: 1, totalText: '฿1', items: items.map(([sku, qty]) => ({ sku, name: 'x', qty, image: 'pack4', lineTotal: 1 })) }];
const again = async (page) => { const b = page.locator('.oc-again'); await b.waitFor(); await b.click(); await page.locator('[data-cart-drawer][open]').waitFor(); };

describe('ตะกร้าเต็ม', { concurrency: 4 }, () => {
for (const [where, path] of [['หน้าแรก', '/'], ['หน้าสินค้า', '/products/beta-oil/']])
  for (const [why, cart] of [['ชุดเดิมครบ 20', TWENTY], ['ครบ 10 รายการ', TEN]])
    test(`ปุ่มในการ์ดชุด ${where}: ${why}`, async (t) => {
      const page = await open(t, path, { cart, size: path === '/' ? DESK : PHONE });
      const at = path === '/' ? '[data-card][data-sku="beta-oil:1"]' : '.cd.on';
      await page.evaluate((s) => document.querySelector(`${s} [data-add]`).click(), at);
      assert.match(await page.textContent(`${at} [data-add-label]`), FULL);
      await drawerSays(page, FULL);
      assert.deepEqual(await cartOf(page), cart);
      assert.deepEqual(await sent(page), []);
      if (cart === TEN && path !== '/') await shot(page, 'full-product-card-390');
    });

test('ปุ่มในการ์ดชุด: ขอ 5 เข้า 2 บอกจำนวนที่มีจริง', async (t) => {
  const page = await open(t, '/products/beta-oil/', { cart: EIGHTEEN });
  await setSets(page, 5); await tapCard(page);
  assert.doesNotMatch(await page.textContent('.cd.on [data-add-label]'), /✓/);
  await drawerSays(page, /ใส่ได้ 2 ชุด.*มีชุดนี้ 20 ชุด/);
  assert.deepEqual(await cartOf(page), TWENTY);
  const got = await sent(page);
  if (got.length) assert.deepEqual([got.length, got[0].items[0].quantity, got[0].value], [1, 2, got[0].items[0].price * 2]);
  await shot(page, 'partial-product-card-390');
});

for (const [why, cart, says] of [['ชุดเดิมครบ 20', TWENTY, FULL], ['ครบ 10 รายการ', TEN, FULL], ['เข้าบางส่วน', EIGHTEEN, /ใส่ได้ 2 ชุด.*มีชุดนี้ 20 ชุด/]]) {
  test(`แถบล่างจอ ปุ่มใส่ตะกร้า: ${why}`, async (t) => {
    const page = await open(t, '/products/beta-oil/', { cart });
    if (cart === EIGHTEEN) await setSets(page, 5);
    await page.evaluate(() => document.querySelector('[data-bar-cta]').click());
    await heroSays(page, says);
    assert.notEqual(await page.getAttribute('[data-bar-cta]', 'data-state'), 'done');
    assert.doesNotMatch(await page.textContent('[data-toast-text]'), /อัปเดตตะกร้าแล้ว/);
    assert.deepEqual(await cartOf(page), cart === EIGHTEEN ? TWENTY : cart);
    const box = await page.locator('[data-toast-text]').evaluate((e) => ({ cut: e.scrollWidth > e.clientWidth, right: e.parentElement.getBoundingClientRect().right }));
    assert.equal(box.cut, false, 'ข้อความถูกตัด'); assert.ok(box.right <= 390);
    await page.waitForFunction(() => document.querySelector('[data-bar-cta]').dataset.state === 'idle');
  });
  test(`ซื้อเลย: ${why} ไม่พาไปจ่ายเงิน`, async (t) => {
    const page = await open(t, '/products/beta-oil/', { cart });
    if (cart === EIGHTEEN) await setSets(page, 5);
    await page.evaluate(() => document.querySelector('.b-now').click());
    await heroSays(page, says);
    await page.waitForTimeout(300);
    assert.equal(new URL(page.url()).pathname, '/products/beta-oil/');
    if (cart !== TWENTY) await shot(page, `${cart === TEN ? 'full' : 'partial'}-buy-now-390`);
  });
}

test('ปุ่มเพิ่มในลิ้นชัก: ครบ 10 รายการ', async (t) => {
  const page = await open(t, '/products/', { cart: TEN });
  await page.evaluate(() => dispatchEvent(new CustomEvent('cart:open')));
  await page.locator('[data-cd-add]:visible').click();
  await drawerSays(page, FULL);
  assert.deepEqual(await cartOf(page), TEN);
  await shot(page, 'full-drawer-390');
});

test('ซื้ออีกครั้ง: ไม่เข้าเลย · เข้าบางรายการ · เข้าบางส่วน · ของเลิกขาย', async (t) => {
  let page = await open(t, '/orders/', { cart: TEN, orders: order(['beta-oil:1', 1]) });
  await again(page); await drawerSays(page, FULL);
  assert.deepEqual(await cartOf(page), TEN);
  await shot(page, 'full-again-390');
  page = await open(t, '/orders/', { cart: TEN.slice(0, 9), orders: order(['beta-oil:1', 1], ['beta-liv-pro-plus:1', 1]) });
  await again(page); await drawerSays(page, /บางรายการไม่ได้ใส่/);
  assert.equal((await cartOf(page)).length, 10);
  await shot(page, 'some-again-390');
  page = await open(t, '/orders/', { cart: EIGHTEEN, orders: order(['beta-oil:1', 5]) });
  await again(page); await drawerSays(page, /มีชุดนี้ 20 ชุด/);
  page = await open(t, '/orders/', { orders: order(['beta-oil:1', 1], ['gone:1', 1]) });
  await again(page); await drawerSays(page, /บางรายการไม่ได้ใส่/);
  assert.deepEqual(await cartOf(page), [line('beta-oil:1')]);
});

test('หน้าอังกฤษ: ไม่มีภาษาไทยในข้อความตะกร้าเต็ม', async (t) => {
  for (const [cart, n, re] of [[TEN, 1, /^Your cart is full/], [EIGHTEEN, 5, /^2 sets added\. .*20 sets/]]) {
    const page = await open(t, '/en/products/beta-oil/', { cart, locale: 'en-US' });
    await setSets(page, n);
    await page.evaluate(() => document.querySelector('.b-now').click());
    await heroSays(page, re);
    assert.doesNotMatch(await page.textContent('[data-toast-text]'), /[ก-๙]/);
  }
});

test('ซื้อปกติเหมือนเดิมทุกปุ่ม', async (t) => {
  let page = await open(t, '/products/beta-oil/');
  await setSets(page, 2); await tapCard(page);
  assert.equal(await page.textContent('.cd.on [data-add-label]'), 'ใส่แล้ว ✓');
  await page.locator('[data-cart-drawer][open]').waitFor(); await page.waitForTimeout(400);
  assert.equal(await page.locator('[data-cd-toast].on').count(), 0);
  assert.deepEqual(await cartOf(page), [line('beta-oil:1', 2)]);
  const got = await sent(page); if (got.length) assert.deepEqual([got.length, got[0].items[0].quantity], [1, 2]);
  await page.locator('[data-cd-add="beta-liv-pro-plus:1"]').click(); await drawerSays(page, /^เพิ่มลงตะกร้าแล้ว$/);

  page = await open(t, '/products/beta-oil/');
  await page.evaluate(() => document.querySelector('[data-bar-cta]').click());
  await heroSays(page, /อัปเดตตะกร้าแล้ว .+ × 1/);
  assert.equal(await page.getAttribute('[data-bar-cta]', 'data-state'), 'done');
  await page.evaluate(() => document.querySelector('.b-now').click()); await page.waitForURL('**/checkout/');
  assert.deepEqual(await cartOf(page), [line('beta-oil:1', 2)]);

  page = await open(t, '/orders/', { orders: order(['beta-oil:4', 1], ['memora:4', 2]) });
  await again(page); await page.waitForTimeout(400);
  assert.equal(await page.locator('[data-cd-toast].on').count(), 0);
  assert.deepEqual(await cartOf(page), [line('beta-oil:4'), line('memora:4', 2)]);
});
});
