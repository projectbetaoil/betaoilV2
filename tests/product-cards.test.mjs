// การ์ดเลือกชุดแบบปัดในหน้าสินค้า (src/components/product/PackCards.astro + src/lib/pack-cards.ts)
// ปุ่มล่างจอ ราคา และภาพหลัก ต้องตรงกับการ์ดที่เห็นอยู่ตรงกลางเสมอ
// ใช้: npm run build && npm run test:e2e
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const DIST = new URL('../dist/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2' };
const CART = 'betaoil-cart-v2';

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
async function open(t, path, options = PHONE) {
  const ctx = await browser.newContext({ ...options, locale: 'th-TH' });
  t.after(() => ctx.close());
  await ctx.route((u) => !u.href.startsWith(base), (r) => r.abort());
  const page = await ctx.newPage();
  await page.goto(base + path);
  await page.locator('.cd.on').scrollIntoViewIfNeeded();
  return page;
}
const cartOf = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), CART);
const boxesOn = (page) => page.evaluate(() => document.querySelector('.cd.on').dataset.boxes);
// การ์ดที่มีกรอบเด่นต้องอยู่กลางแถวจริง
const centred = (page) => page.evaluate(() => {
  const r = document.querySelector('[data-row]').getBoundingClientRect(), c = document.querySelector('.cd.on').getBoundingClientRect();
  return Math.abs((r.left + r.right) / 2 - (c.left + c.right) / 2) < 3;
});
const waitBoxes = (page, n) => page.waitForFunction((x) => document.querySelector('.cd.on').dataset.boxes === x && new URL(location.href).searchParams.get('pack') === x, String(n));

test('เปิดหน้าสินค้า: การ์ดแรกคือ 1 กล่อง ราคาตรงกับแถบราคา', async (t) => {
  const page = await open(t, '/products/beta-oil/');
  assert.equal(await boxesOn(page), '1');
  assert.equal(await page.locator('.cd.on [data-total]').innerText(), await page.locator('[data-o-price]').innerText());
  assert.equal(await page.getByText('ราคาจากตัวแทน').count(), 0);
});

test('เลื่อนการ์ดแล้ว ราคา ลิงก์ และปุ่มใส่ตะกร้าล่างจอตามใบที่เห็น พร้อมจำนวนชุดของใบนั้น', async (t) => {
  const page = await open(t, '/products/beta-oil/');
  await page.locator('.ar.nx').click();
  await waitBoxes(page, 4);
  await page.waitForFunction(() => document.querySelector('[data-o-price]').textContent === document.querySelector('.cd.on [data-total]').textContent);
  await page.waitForTimeout(400);
  assert.ok(await centred(page));
  await page.locator('.cd.on [data-q="1"]').click();
  await page.locator('[data-bar-cta]').click();
  await page.locator('[data-ph-toast].on').waitFor();
  assert.deepEqual(await cartOf(page), [{ sku: 'beta-oil:4', qty: 2 }]);
  assert.equal(await page.locator('.cd.on output').innerText(), '1');
});

test('ปัดแล้วกดซื้อเลยทันที ได้ชุดที่เห็น ไม่ใช่ชุดก่อนหน้า', async (t) => {
  const page = await open(t, '/products/beta-oil/');
  await page.evaluate(async () => {
    document.querySelectorAll('.sets [data-dot]')[3].click();
    while (document.querySelector('.cd.on').dataset.boxes !== '15') await new Promise(requestAnimationFrame);
    document.querySelector('[data-ph-bar] [data-buy-now]').click();
  });
  await page.waitForURL('**/checkout/');
  assert.deepEqual(await cartOf(page), [{ sku: 'beta-oil:15', qty: 1 }]);
});

test('ใส่ตะกร้าจากการ์ด: เปิดตะกร้าเหมือนหน้าแรก (สินค้าอื่น)', async (t) => {
  const page = await open(t, '/products/beta-care-cream/');
  assert.match(await page.locator('.cd.on [data-sum]').innerText(), /รวม 1 หลอด/);
  await page.locator('.cd.on [data-add]').click();
  assert.deepEqual(await cartOf(page), [{ sku: 'beta-care-cream:1', qty: 1 }]);
  await page.locator('dialog[open], [data-drawer].open, [data-cart-drawer][open]').first().waitFor();
});

test('เปิดลิงก์ที่จำชุดไว้ และรีเฟรช ยังเป็นชุดเดิม', async (t) => {
  const page = await open(t, '/products/beta-oil/?pack=8');
  await waitBoxes(page, 8);
  assert.ok(await centred(page));
  await page.reload();
  await waitBoxes(page, 8);
});

test('คอม: กดซื้อเลยใต้รายการได้ชุดที่เลือก และปุ่มจากส่วนอื่นของหน้าพากลับมาที่ชุดเดิม', async (t) => {
  const page = await open(t, '/products/beta-oil/?pack=8', DESK);
  await waitBoxes(page, 8);
  await page.evaluate(() => document.querySelector('[data-goto-buy]').click());
  await waitBoxes(page, 8);
  assert.ok(await centred(page));
  await page.locator('[data-main-cta] [data-buy-now]').click();
  await page.waitForURL('**/checkout/');
  assert.deepEqual(await cartOf(page), [{ sku: 'beta-oil:8', qty: 1 }]);
});

test('คอม: เห็นครบทุกชุดเป็นรายการ กดแถวไหนได้ชุดนั้น จำนวนและยอดรวมตามแผงเดียว', async (t) => {
  const page = await open(t, '/products/beta-oil/', DESK);
  const n = await page.locator('[data-card]').count();
  assert.equal(await page.locator('[data-pick]:visible').count(), n);
  // ไม่มีปุ่มซ้ำในแถว และไม่มีลูกศรหรือจุดของการ์ดปัด
  assert.equal(await page.locator('[data-pack-cards] :is([data-add], [data-q], [data-go], [data-dot]):visible').count(), 0);
  await page.locator('[data-card][data-boxes="4"] [data-pick]').click();
  await waitBoxes(page, 4);
  assert.equal(await page.locator('[data-pick][aria-pressed="true"]').count(), 1);
  await page.locator('[data-step="1"]').click();
  assert.equal(await page.locator('[data-p-qty]').innerText(), '2');
  assert.match(await page.locator('[data-p-line]').innerText(), /รวม 8 กล่อง\s*฿3,580/);
  assert.equal(await page.locator('.cd.on [data-total]').innerText(), '฿1,790'); // แถวคงราคาต่อชุด ไม่คูณจำนวน
  await page.locator('[data-panel-add]').click();
  assert.deepEqual(await cartOf(page), [{ sku: 'beta-oil:4', qty: 2 }]);
  await page.locator('[data-cart-drawer][open], dialog[open], [data-drawer].open').first().waitFor();
  assert.equal(await page.locator('[data-p-qty]').innerText(), '1');
});

test('คอม: เปลี่ยนชุดแล้วจำนวนเริ่มใหม่ที่ 1 หัวใจอันเดียวเก็บชุดที่เลือก และใช้คีย์บอร์ดเลือกได้', async (t) => {
  const page = await open(t, '/products/beta-oil/', DESK);
  await page.locator('[data-step="1"]').click();
  assert.equal(await page.locator('[data-pack-cards] [data-fav]:visible').count(), 0); // ไม่มีหัวใจซ้ำทุกแถว
  await page.locator('[data-card][data-boxes="8"] [data-pick]').focus();
  await page.keyboard.press('Enter');
  await waitBoxes(page, 8);
  assert.equal(await page.locator('[data-p-qty]').innerText(), '1');
  const fav = page.locator('[data-panel-fav]');
  await fav.click();
  assert.equal(await fav.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('betaoil-fav-sets'))), ['beta-oil:8']);
  await page.locator('[data-card][data-boxes="1"] [data-pick]').click();
  assert.equal(await fav.getAttribute('aria-pressed'), 'false');
  assert.equal(await page.locator('[data-p-qty]').innerText(), '1');
});

test('ย่อหน้าต่างจากคอมเป็นจอแคบ: ชุดที่เลือกยังอยู่กลางการ์ดปัด', async (t) => {
  const page = await open(t, '/products/beta-oil/', DESK);
  await page.locator('[data-card][data-boxes="8"] [data-pick]').click();
  await waitBoxes(page, 8);
  await page.setViewportSize({ width: 700, height: 900 });
  await page.waitForTimeout(500);
  assert.equal(await boxesOn(page), '8');
  assert.ok(await centred(page));
  assert.equal(await page.locator('[data-panel-add]').isVisible(), false);
});
