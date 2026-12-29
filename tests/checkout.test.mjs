// ทดสอบการสั่งซื้อบนหน้าเว็บที่ build แล้ว (dist/) ด้วยเบราว์เซอร์จริง
// ใช้: npm run build && npm run test:e2e
// ฐานข้อมูลเป็นตัวจำลองทั้งหมด: ไม่มีคำขอไหนออกไปถึงระบบจริง (คำขอนอกเครื่องถูกดักไว้)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const DIST = new URL('../dist/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary' };
const SKU = 'beta-oil:1', PRICE = 690;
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

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: CORS, body: JSON.stringify(body) });
const receipt = (p, { unit = PRICE, ship = 0, cod = 0 } = {}) => {
  const items = p.items.map((i) => ({ sku: i.sku, label: i.sku, qty: i.qty, unit_price: unit, line_total: unit * i.qty }));
  const subtotal = items.reduce((n, i) => n + i.line_total, 0);
  return { order_no: p.order_no, token: '00000000-0000-4000-8000-000000000001', status: 'new', payment_method: p.payment_method, subtotal, shipping_fee: ship, cod_fee: cod, discount: 0, total: subtotal + ship + cod, items };
};

/** เปิดหน้าโดยให้ onOrder ตอบแทนฐานข้อมูล · calls = คำสั่งซื้อทุกครั้งที่หน้าเว็บส่ง */
async function open(t, path, onOrder, cart = [{ sku: SKU, qty: 1 }]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'th-TH' });
  t.after(() => ctx.close());
  const calls = [];
  await ctx.route((u) => !u.href.startsWith(base), (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (req.url().endsWith('/rpc/place_order')) { const { p } = JSON.parse(req.postData()); calls.push(p); return onOrder(route, p, calls.length); }
    return req.url().includes('/rest/v1/') ? json(route, []) : route.abort();
  });
  await ctx.addInitScript(([k, v]) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); if (v) localStorage.setItem(k, v); } }, [CART, cart && JSON.stringify(cart)]);
  const page = await ctx.newPage();
  await page.goto(base + path);
  return { page, calls };
}
const fill = (page, address = '99/1 ถนนทดสอบ') => page.evaluate((addr) => {
  const f = document.querySelector('[data-co-form]');
  const set = (n, v) => {
    const el = f.elements.namedItem(n);
    if (el.tagName === 'SELECT' && ![...el.options].some((o) => o.value === v)) el.add(new Option(v, v));
    el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  for (const [n, v] of Object.entries({ name: 'ทดสอบ ระบบ', phone: '0812345678', postcode: '10310', province: 'กรุงเทพมหานคร', district: 'ห้วยขวาง', subdistrict: 'ห้วยขวาง', address: addr })) set(n, v);
  const c = f.elements.namedItem('pdpa'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true }));
}, address);
const submit = (page) => page.evaluate(() => document.querySelector('[data-co-form]').requestSubmit());
const placed = (page) => page.locator('[data-co-done].placed').waitFor();
const failed = (page) => page.locator('[data-form-err]:not([hidden])').waitFor();
const text = (page, sel) => page.locator(sel).textContent();
const cartOf = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), CART);

test('กดใส่ตะกร้าแล้วเปลี่ยนหน้าทันที สินค้าไม่หาย', async (t) => {
  const { page } = await open(t, '/products/beta-oil/', (r) => json(r, {}), null);
  await page.evaluate(() => { document.querySelector('[data-bar-cta]').click(); location.href = '/cart/'; });
  await page.waitForURL('**/cart/');
  assert.equal((await cartOf(page)).length, 1);
});

test('กดยืนยันรัวๆ ส่งคำสั่งซื้อครั้งเดียว', async (t) => {
  const { page, calls } = await open(t, '/checkout/', async (r, p) => { await new Promise((z) => setTimeout(z, 800)); return json(r, receipt(p)); });
  await fill(page);
  for (let i = 0; i < 4; i++) await submit(page);
  await placed(page);
  assert.equal(calls.length, 1);
  assert.deepEqual(await cartOf(page), []);
  assert.equal(await page.locator('[data-r-diff]').isVisible(), false);
});

test('เน็ตหลุดแล้วส่งใหม่ (แม้รีเฟรชหน้า) ใช้กุญแจเดิม ไม่ได้ออเดอร์ซ้ำ', async (t) => {
  const { page, calls } = await open(t, '/checkout/', (r, p, n) => (n === 1 ? r.abort('connectionreset') : json(r, receipt(p))));
  await fill(page); await submit(page); await failed(page);
  await page.reload(); await fill(page); await submit(page); await placed(page);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].idempotency_key, calls[1].idempotency_key);
  assert.equal(calls[0].order_no, calls[1].order_no);
});

test('ออเดอร์เข้าแล้วแต่ลูกค้าแก้ที่อยู่: ไม่ขึ้นว่าสำเร็จ และให้เลือกแก้ทาง LINE หรือสั่งแยก', async (t) => {
  const { page, calls } = await open(t, '/checkout/', (r, p, n) => (n === 1 ? r.abort('connectionreset') : n === 2 ? json(r, { code: 'P0001', message: 'already_placed' }, 400) : json(r, receipt(p))));
  await fill(page); await submit(page); await failed(page);
  await fill(page, '555 ที่อยู่ใหม่'); await submit(page);
  await page.getByText('คำสั่งซื้อรอบก่อนเข้าระบบร้านแล้ว').waitFor();
  assert.equal(await page.locator('[data-co-done]').isVisible(), false);

  await page.getByRole('button', { name: 'ส่งข้อมูลใหม่ให้ร้านแก้ทาง LINE' }).click();
  const href = decodeURIComponent(await page.locator('[data-line-go]').getAttribute('href'));
  assert.match(href, new RegExp(`ขอแก้ไขคำสั่งซื้อ ${calls[0].order_no}`));
  assert.match(href, /555 ที่อยู่ใหม่/);

  await page.locator('[data-co-edit]').click();
  await submit(page);
  await page.waitForFunction(() => document.querySelector('[data-co-done].placed'));
  assert.equal(calls.length, 3);
});

test('เลือกสั่งเป็นออเดอร์ใหม่ = เลขและกุญแจใหม่', async (t) => {
  const { page, calls } = await open(t, '/checkout/', (r, p, n) => (n === 1 ? json(r, { code: 'P0001', message: 'already_placed' }, 400) : json(r, receipt(p))));
  await fill(page); await submit(page); await failed(page);
  await page.getByRole('button', { name: 'สั่งเป็นออเดอร์ใหม่อีก 1 รายการ' }).click();
  await placed(page);
  assert.notEqual(calls[0].idempotency_key, calls[1].idempotency_key);
  assert.notEqual(calls[0].order_no, calls[1].order_no);
});

test('ยอดของร้านไม่ตรงกับหน้าเว็บ: แสดงยอดของร้านและบอกลูกค้า', async (t) => {
  const { page } = await open(t, '/checkout/', (r, p) => json(r, receipt(p, { unit: 790, ship: 50, cod: 20 })), [{ sku: SKU, qty: 2 }]);
  await fill(page); await submit(page); await placed(page);
  assert.match(await text(page, '[data-r-total]'), /1,650/);
  assert.match(await text(page, '[data-r-ship]'), /50/);
  assert.match(await text(page, '[data-r-camt]'), /20/);
  assert.match(await text(page, '[data-review-items]'), /1,580/);
  assert.equal(await page.locator('[data-r-diff]').isVisible(), true);
  assert.match(await text(page, '[data-r-diff]'), /1,650.*1,380/);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('betaoil-orders-v1'))[0]);
  assert.equal(saved.total, 1650);
  assert.equal(saved.items[0].lineTotal, 1580);
});

test('ระบบล่มแล้วส่งทาง LINE: กุญแจเดิม และล้างตะกร้าเมื่อระบบรับออเดอร์แล้ว', async (t) => {
  const { page, calls } = await open(t, '/checkout/', (r, p, n) => (n === 1 ? json(r, { message: 'x' }, 503) : json(r, receipt(p))));
  await fill(page); await submit(page); await failed(page);
  await page.getByRole('button', { name: 'หรือส่งคำสั่งซื้อทาง LINE แทน' }).click();
  await page.evaluate(() => { const a = document.querySelector('[data-line-go]'); a.addEventListener('click', (e) => e.preventDefault()); a.click(); });
  await page.waitForFunction((k) => JSON.parse(localStorage.getItem(k) || '[]').length === 0, CART);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].idempotency_key, calls[1].idempotency_key);
  assert.equal(await page.locator('[data-co-edit]').isVisible(), false);
  assert.equal(await page.locator('[data-co-done]').isVisible(), true);
});

test('ส่งทาง LINE แล้วระบบยังล่ม: ตะกร้ายังอยู่ กลับมากดยืนยันใหม่ใช้กุญแจเดิม', async (t) => {
  const { page, calls } = await open(t, '/checkout/', (r, p, n) => (n <= 2 ? json(r, { message: 'x' }, 503) : json(r, receipt(p))));
  await fill(page); await submit(page); await failed(page);
  await page.getByRole('button', { name: 'หรือส่งคำสั่งซื้อทาง LINE แทน' }).click();
  await page.evaluate(() => { const a = document.querySelector('[data-line-go]'); a.addEventListener('click', (e) => e.preventDefault()); a.click(); });
  await page.waitForTimeout(500);
  assert.equal((await cartOf(page)).length, 1);
  await page.locator('[data-co-edit]').click();
  await submit(page); await placed(page);
  assert.equal(new Set(calls.map((c) => c.idempotency_key)).size, 1);
});

test('ตะกร้าไม่มีแถวค่าจัดส่ง และหน้าจัดส่งไม่มีช่องอีเมล/ปักหมุด', async (t) => {
  const { page } = await open(t, '/checkout/', (r, p) => json(r, receipt(p)));
  assert.equal(await page.locator('[name=email], [data-am-open], [data-am-sheet]').count(), 0);
  assert.equal(await page.getByText('ไม่ต้องสมัครสมาชิก กรอกแค่ข้อมูลสำหรับส่งของ').count(), 0);
  await page.goto(`${base}/products/beta-oil/`);
  await page.evaluate(() => document.querySelector('[data-cart-open]').click());
  await page.locator('[data-sum-total]').waitFor();
  assert.equal(await page.locator('[data-sum-ship-row]').isVisible(), false);
  for (const path of ['/cart/', '/checkout/']) {
    await page.goto(base + path);
    assert.equal(await text(page, '[data-s-ship]'), 'ส่งฟรี');
  }
});

const typeZip = async (page, zip) => { await page.locator('#f-dist-btn').waitFor(); await page.locator('#f-zip').fill(''); await page.locator('#f-zip').pressSequentially(zip); };
const names = (page) => page.locator('[data-pk-list] button[data-v]').evaluateAll((b) => b.map((x) => x.dataset.v));
const val = (page, n) => page.locator(`[name=${n}]`).inputValue();

test('รหัสไปรษณีย์กรองเขตและแขวง และกดดูทั้งหมดได้', async (t) => {
  const { page } = await open(t, '/checkout/', (r, p) => json(r, receipt(p)));
  await typeZip(page, '10310');
  assert.equal(await val(page, 'province'), 'กรุงเทพมหานคร');
  await page.locator('#f-dist-btn').click();
  assert.deepEqual(await names(page), ['วังทองหลาง', 'ห้วยขวาง']);
  await page.locator('[data-pk-list] [data-all]').click();
  assert.equal((await names(page)).length, 50);
  await page.locator('[data-pk-close]').click();
  await page.locator('#f-dist-btn').click();
  await page.locator('[data-pk-list] button', { hasText: 'ห้วยขวาง' }).click();
  assert.deepEqual(await names(page), ['บางกะปิ', 'สามเสนนอก', 'ห้วยขวาง']);
  await page.locator('[data-pk-list] button', { hasText: 'บางกะปิ' }).click();
  assert.equal(await val(page, 'subdistrict'), 'บางกะปิ');
  assert.equal(await val(page, 'postcode'), '10310');
});

test('รหัสที่มีอำเภอเดียวเลือกให้เลย และเปลี่ยนรหัสแล้วอำเภอเดิมไม่ค้าง', async (t) => {
  const { page } = await open(t, '/checkout/', (r, p) => json(r, receipt(p)));
  await typeZip(page, '50200');
  await page.waitForFunction(() => document.querySelector('[name=district]').value === 'เมืองเชียงใหม่');
  await typeZip(page, '10310');
  await page.waitForFunction(() => document.querySelector('[name=province]').value === 'กรุงเทพมหานคร' && !document.querySelector('[name=district]').value);
});

test('รหัสคาบเกี่ยว 2 จังหวัด: เลือกอำเภอแล้วจังหวัดเปลี่ยนตาม · รหัสที่ไม่รู้จักเลือกเองได้ทั้งจังหวัด', async (t) => {
  const { page } = await open(t, '/checkout/', (r, p) => json(r, receipt(p)));
  await typeZip(page, '13240');
  assert.equal(await val(page, 'province'), 'พระนครศรีอยุธยา');
  await page.locator('#f-dist-btn').click();
  await page.locator('[data-pk-list] button[data-p="ลพบุรี"]').first().click();
  assert.equal(await val(page, 'province'), 'ลพบุรี');
  await page.locator('[data-pk-close]').click();
  await typeZip(page, '10999');
  assert.equal(await val(page, 'province'), 'กรุงเทพมหานคร');
  await page.locator('#f-dist-btn').click();
  assert.equal((await names(page)).length, 50);
});

test('นโยบายความเป็นส่วนตัวเปิดเป็น popup: ข้อความตรงกับหน้า /privacy/ ไม่ล้างฟอร์มและไม่ติ๊กยินยอมแทน', async (t) => {
  const { page } = await open(t, '/checkout/', (r, p) => json(r, receipt(p)));
  await page.locator('[name=name]').fill('สมหญิง ใจดี'); await page.locator('[name=note]').fill('โทรก่อนส่ง');
  const sheet = page.locator('[data-pv-sheet]'), state = () => page.evaluate(() => ['name', 'note'].map((n) => document.querySelector(`#co-form [name=${n}]`).value).concat(document.querySelector('[name=pdpa]').checked, location.pathname));
  const words = (sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.textContent.trim()), sel);
  for (const ticked of [false, true]) {
    if (ticked) await page.locator('[name=pdpa]').check();
    for (const close of [() => sheet.locator('.ps-x').click(), () => sheet.locator('.pv-ft button').click(), () => page.keyboard.press('Escape'), () => page.mouse.click(10, 10)]) {
      await page.locator('[data-pv-open]').click();
      assert.equal(await sheet.isVisible(), true);
      await close();
      await sheet.waitFor({ state: 'hidden' });
      assert.deepEqual(await state(), ['สมหญิง ใจดี', 'โทรก่อนส่ง', ticked, '/checkout/']);
    }
  }
  assert.equal(page.context().pages().length, 1);
  const shown = await words('[data-pv-body] :is(h2, p, li)');
  await page.goto(`${base}/privacy/`);
  assert.ok(shown.length > 15);
  assert.deepEqual(shown, (await words('.prose :is(h2, p, li)')).filter((w) => shown.includes(w)));
  assert.equal(await page.locator('.prose h2').count(), 6);
});

test('ที่อยู่: บ้านเลขที่ล้วนสั่งซื้อได้ ช่องว่างเท่านั้นที่ไม่ผ่าน', async (t) => {
  for (const addr of ['56', '7', '56/1']) {
    const { page, calls } = await open(t, '/checkout/', (r, p) => json(r, receipt(p)));
    await fill(page, '   '); await submit(page);
    await page.locator('#e-addr', { hasText: 'กรุณากรอกบ้านเลขที่' }).waitFor();
    assert.equal(calls.length, 0);
    await fill(page, addr); await submit(page);
    await placed(page);
    assert.equal(calls[0].customer.address, addr);
  }
});

test('ปุ่มเลือกซื้อต่อในตะกร้าเห็นครบทุกขนาดจอ รวม iPhone ที่แถบ Safari กินที่', async (t) => {
  const { page } = await open(t, '/products/beta-oil/', (r) => json(r, {}));
  await page.evaluate(() => document.querySelector('[data-cart-open]').click());
  for (const [width, height] of [[320, 568], [375, 553], [375, 667], [390, 664], [393, 660], [430, 740], [360, 800], [412, 915]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(400);
    const [more, body] = await page.evaluate(() => ['.cd-more', '.cd-body'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { h: r.height, bottom: r.bottom }; }));
    assert.ok(more.h >= 36 && more.bottom <= height, `${width}x${height}: ปุ่มไม่ครบ ${JSON.stringify(more)}`);
    assert.ok(body.h >= 150, `${width}x${height}: เหลือที่ให้รายการสินค้าแค่ ${body.h}px`);
  }
});

test('หน้าสถานะ: รอยืนยันออเดอร์ แล้วเปลี่ยนเป็นยืนยันออเดอร์แล้ว ทั้งไทยและอังกฤษ', async (t) => {
  const { page } = await open(t, '/orders/', (r) => json(r, {}));
  const id = 'BO-24A7K9', step = '[data-d-tl] li:nth-child(2)';
  for (const [path, wait, done] of [['/orders/', 'รอยืนยันออเดอร์', 'ยืนยันออเดอร์แล้ว'], ['/en/orders/', 'Waiting for order confirmation', 'Order confirmed']]) {
    for (const status of ['placed', 'confirmed', 'packed', 'shipped', 'delivered']) {
      await page.evaluate((o) => localStorage.setItem('betaoil-orders-v1', JSON.stringify([o])), { id, at: Date.now(), status, pay: 'promptpay', province: 'กรุงเทพมหานคร', total: 690, totalText: '฿690', items: [] });
      await page.goto(`${base}${path}?id=${id}`); await page.locator(step).waitFor();
      assert.equal(await text(page, step), status === 'placed' ? wait : done);
      if (status === 'placed') assert.equal(await text(page, '[data-r-h]'), wait);
    }
  }
});

test('แนบสลิป: ส่งรูปเข้าโฟลเดอร์ของออเดอร์แล้วผูกกับออเดอร์ · ล้มแล้วลองใหม่ได้', async (t) => {
  const token = '00000000-0000-4000-8000-000000000001', id = 'BO-24A7K9';
  const { page } = await open(t, '/orders/', (r) => json(r, {}));
  const sent = []; let down = true;
  await page.route(/storage\/v1\/object\/payment-slips|rpc\/attach_slip/, (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (down) return route.abort();
    sent.push(req.url().includes('/storage/') ? { path: req.url().split('payment-slips/')[1], type: req.headers()['content-type'] } : JSON.parse(req.postData()));
    return json(route, {});
  });
  const show = async (o) => {
    await page.evaluate((x) => localStorage.setItem('betaoil-orders-v1', JSON.stringify([x])), { id, at: Date.now(), status: 'placed', pay: 'promptpay', province: 'กรุงเทพมหานคร', token, total: 690, totalText: '฿690', items: [], ...o });
    await page.goto(`${base}/orders/?id=${id}`); await page.locator('[data-d-id]').waitFor();
  };
  await show({ pay: 'cod' });
  assert.equal(await page.locator('[data-sl]').isVisible(), false);
  await show({});
  const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 30; c.height = 40; return c.toDataURL('image/png').split(',')[1]; });
  const pick = (buffer) => page.locator('[data-sl-file]').setInputFiles({ name: 'slip.png', mimeType: 'image/png', buffer });
  await pick(Buffer.from('not an image'));
  await page.locator('[data-sl-msg].bad', { hasText: 'เปิดรูปนี้ไม่ได้' }).waitFor();
  await pick(Buffer.from(png, 'base64'));
  await page.locator('[data-sl-msg].bad', { hasText: 'ส่งสลิปไม่สำเร็จ' }).waitFor();
  down = false;
  await pick(Buffer.from(png, 'base64'));
  await page.locator('[data-sl].sent').waitFor();
  assert.equal(sent.length, 2);
  assert.match(sent[0].path, new RegExp(`^${token}/[0-9a-f-]{36}\\.jpg$`)); assert.equal(sent[0].type, 'image/jpeg');
  assert.deepEqual(sent[1], { p_token: token, p_path: sent[0].path });
});

test('หน้าคำสั่งซื้อที่เปิดค้างไว้ตามสถานะจากร้านเอง', async (t) => {
  const token = '00000000-0000-4000-8000-000000000001', id = 'BO-24A7K9';
  const { page } = await open(t, '/orders/', (r) => json(r, {}));
  const row = { order_no: id, token, status: 'new', payment_method: 'promptpay', payment_status: 'unpaid', total: 690, province: 'กรุงเทพมหานคร', created_at: '2026-12-28T08:00:00Z', items: [] };
  let asked = 0;
  await page.route('**/rpc/track_orders', (r) => { if (r.request().method() === 'POST') asked++; return json(r, [row]); });
  await page.evaluate((o) => localStorage.setItem('betaoil-orders-v1', JSON.stringify([o])), { id, at: Date.now(), status: 'placed', pay: 'promptpay', province: 'กรุงเทพมหานคร', token, total: 690, totalText: '฿690', items: [] });
  await page.clock.install();
  await page.goto(`${base}/orders/?id=${id}`);
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('betaoil-orders-v1'))[0].syncedAt);
  assert.equal(await text(page, '[data-d-pay]'), 'พร้อมเพย์ / โอนเงิน');

  // ไม่มีอะไรเปลี่ยน: ไม่วาดหน้าใหม่
  await page.evaluate(() => { window.draws = 0; addEventListener('order:show', () => window.draws++); });
  const next = async () => { const n = asked; await page.clock.runFor(15000); while (asked === n) await new Promise((r) => setTimeout(r, 20)); };
  await next(); await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => window.draws), 0);

  Object.assign(row, { status: 'shipped', payment_status: 'paid', tracking_no: 'TH123', carrier: 'Flash Express' });
  await next();
  await page.locator('[data-r-h]', { hasText: 'กำลังเดินทางไปหาคุณ' }).waitFor();
  assert.equal(await text(page, '[data-d-pay]'), 'พร้อมเพย์ / โอนเงิน · ชำระแล้ว');
  assert.equal(await text(page, '[data-r-s]'), 'Flash Express TH123');
  assert.equal(await text(page, '[data-d-tl] li:last-child'), 'ได้รับสินค้า');

  // จบแล้ว: เลิกถามร้าน
  row.status = 'delivered';
  await next();
  await page.locator('[data-r-h]', { hasText: 'ได้รับสินค้าแล้ว' }).waitFor();
  const n = asked; await page.clock.runFor(60000);
  assert.equal(asked, n);
});

test('เปิดหน้าไว้ตอนยังไม่มีออเดอร์ แล้วสั่งจากอีกแท็บ สถานะตามร้านเอง', async (t) => {
  const { page } = await open(t, '/orders/', (r) => json(r, {}), null);
  const id = 'BO-24A7K9', token = '00000000-0000-4000-8000-000000000001';
  await page.route('**/rpc/track_orders', (r) => json(r, [{ order_no: id, token, status: 'packing', payment_method: 'cod', payment_status: 'unpaid', total: 690, province: 'กรุงเทพมหานคร', created_at: '2026-12-28T08:00:00Z', items: [] }]));
  await page.clock.install();
  await page.reload();
  const other = await page.context().newPage();
  await other.goto(`${base}/faq/`);
  await other.evaluate((o) => localStorage.setItem('betaoil-orders-v1', JSON.stringify([o])), { id, at: Date.now(), status: 'placed', pay: 'cod', province: 'กรุงเทพมหานคร', token, total: 690, totalText: '฿690', items: [] });
  await page.locator('[data-o-items] .chip', { hasText: 'รอยืนยัน' }).waitFor();
  await page.clock.runFor(15000);
  await page.locator('[data-o-items] .chip', { hasText: 'กำลังแพ็ก' }).waitFor({ timeout: 5000 });
});

test('ได้รับสินค้าแล้ว: ถามยืนยัน บอกร้าน แล้วชวนสั่งต่อ', async (t) => {
  const { page } = await open(t, '/orders/', (r) => json(r, {}), null);
  const id = 'BO-24A7K9', token = '00000000-0000-4000-8000-000000000001';
  const row = { order_no: id, token, status: 'shipped', payment_method: 'cod', payment_status: 'unpaid', total: 1790, province: 'กรุงเทพมหานคร', created_at: '2026-12-28T08:00:00Z', items: [{ sku: 'beta-oil:4', label: 'x', qty: 1, line_total: 1790 }] };
  await page.route('**/rpc/track_orders', (r) => json(r, [row]));
  let down = true; const sent = [];
  await page.route('**/rpc/customer_confirm_received', (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    if (down) return r.abort();
    sent.push(JSON.parse(r.request().postData()));
    Object.assign(row, { status: 'delivered', can_refund: true, delivered_at: '2026-12-28T09:00:00Z' });
    return json(r, row);
  });
  await page.evaluate((o) => localStorage.setItem('betaoil-orders-v1', JSON.stringify([o])), { id, at: Date.now(), status: 'shipped', pay: 'cod', province: 'กรุงเทพมหานคร', token, total: 1790, totalText: '฿1,790', items: [{ sku: 'beta-oil:4', name: 'BetaOil', qty: 1, image: 'pack4', lineTotal: 1790 }] });
  await page.goto(`${base}/orders/?id=${id}`);
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('betaoil-orders-v1'))[0].status);
  const see = (s) => page.locator(s).isVisible();

  // ยังไม่ได้รับ = ไม่เปลี่ยนอะไร · เน็ตหลุด = บอกแล้วลองใหม่ได้
  await page.locator('[data-d-recv]').click();
  await page.locator('[data-ask-no]').click();
  assert.equal(await see('[data-ask]'), false); assert.equal(await saved(), 'shipped');
  await page.locator('[data-d-recv]').click(); await page.locator('[data-ask-yes]').click();
  await page.locator('[data-ask-err]', { hasText: 'บันทึกไม่สำเร็จ' }).waitFor();
  assert.equal(await saved(), 'shipped');
  down = false;
  await page.locator('[data-ask-yes]').click();
  await page.locator('[data-r-h]', { hasText: 'ได้รับสินค้าแล้ว' }).waitFor();
  assert.deepEqual(sent, [{ p_order_no: id, p_token: token }]);
  assert.equal(await see('[data-d-recv]'), false);
  assert.equal(await see('[data-oh-open="refund"]'), true);
  assert.equal(await page.getByText('ลบออกจากเครื่องนี้').count(), 0);

  // แท็บได้รับแล้ว: สินค้าอื่นแทนช่องค้นหา · แท็บกำลังดำเนินการ (ว่าง) ยังค้นด้วยเบอร์ได้
  await page.locator('[data-o-back]').click();
  assert.equal(await see('[data-look]'), false);
  const slugs = await page.locator('[data-more] li:visible').evaluateAll((l) => l.map((x) => x.dataset.slug));
  assert.equal(slugs.length, 6); assert.ok(!slugs.includes('beta-oil'));
  await page.locator('[data-tab="open"]').click();
  assert.equal(await see('[data-look]'), true); assert.equal(await see('[data-more]'), false);
  await page.locator('[data-tab="done"]').click();

  // ซื้ออีกครั้ง: ชุดเดิมลงตะกร้า
  await page.locator('.oc-again').click();
  assert.deepEqual(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), CART), [{ sku: 'beta-oil:4', qty: 1 }]);
});

test('ติดตามด้วยเบอร์โทร: เห็นสถานะ ไม่พบ และค้นถี่เกินไป', async (t) => {
  const { page } = await open(t, '/orders/', (r) => json(r, {}), null);
  let reply = (r) => json(r, [{ hint: 'BO-••••K9', status: 'shipped', courier_status: 'out_for_delivery', created_at: '2026-12-28T08:00:00Z', updated_at: '2026-12-28T09:00:00Z' }]);
  const asked = [];
  await page.route('**/rpc/track_by_phone', (r) => { if (r.request().method() === 'POST') asked.push(JSON.parse(r.request().postData())); return reply(r); });
  const search = async (tel) => { await page.fill('#lk-tel', tel); await page.locator('[data-look] button[type=submit]').click(); };
  assert.equal(await page.locator('[data-look] input').count(), 1);
  await search('0812');
  await page.locator('#lk-tel-e', { hasText: 'เบอร์โทรไม่ถูกต้อง' }).waitFor();
  await search('0812345678');
  await page.locator('[data-look-out] li', { hasText: 'BO-••••K9' }).waitFor();
  assert.match(await text(page, '[data-look-out]'), /กำลังจัดส่ง.*กำลังนำจ่ายถึงคุณ/);
  assert.deepEqual(asked, [{ p_phone: '0812345678' }]);
  assert.equal(await page.evaluate(() => localStorage.getItem('betaoil-orders-v1')), null);
  reply = (r) => json(r, []);
  await search('0812345679');
  await page.locator('[data-look-out]', { hasText: 'ไม่พบคำสั่งซื้อ' }).waitFor();
  reply = (r) => json(r, { message: 'too_many_requests' }, 400);
  await search('0812345679');
  await page.locator('#lk-tel-e', { hasText: 'รอ 10 นาที' }).waitFor();
});

test('ชุดแนะนำในตะกร้า: เปลี่ยน BetaOil เป็นชุดใหญ่ขึ้น ไม่ใช่เพิ่มอีกชุด และเลิกทำได้', async (t) => {
  const show = async (cart) => {
    const { page } = await open(t, '/products/beta-oil/', (r) => json(r, {}), cart);
    await page.evaluate(() => document.querySelector('[data-cart-open]').click());
    await page.locator('.cd.in').waitFor();
    return page;
  };
  const page = await show([{ sku: 'beta-oil:1', qty: 1 }]);
  assert.equal(await page.locator('.cd [data-promo]').count(), 0);
  const seen = [];
  for (const [name, pay] of [['เปลี่ยนเป็น 4 กล่อง', '1,100'], ['เปลี่ยนเป็น 8 กล่อง', '1,500'], ['เปลี่ยนเป็น 15 กล่อง', '2,400'], ['เปลี่ยนเป็น 24 กล่อง', '2,600']]) {
    assert.equal(await text(page, '[data-up-name]'), name);
    assert.equal(await text(page, '[data-up-pay]'), `จ่ายเพิ่ม ฿${pay}`);
    assert.equal(await page.locator('[data-cd-add="beta-oil:4"]').isVisible(), false);
    await page.locator('[data-up-go]').click();
    seen.push(await cartOf(page));
    assert.equal(await text(page, '[data-cd-toast] span'), `${name}แล้ว`);
  }
  assert.deepEqual(seen, [4, 8, 15, 24].map((n) => [{ sku: `beta-oil:${n}`, qty: 1 }]));
  assert.equal(await page.locator('[data-up]').isVisible(), false);
  await page.getByRole('button', { name: 'เลิกทำ' }).click();
  assert.deepEqual(await cartOf(page), [{ sku: 'beta-oil:15', qty: 1 }]);

  // หลายแถว/หลายชิ้น: รวมเป็นชุดเดียว บอกส่วนที่ถูกลงให้ตรง และไม่แตะสินค้าอื่น
  const three = await show([{ sku: 'beta-life:1', qty: 2 }, { sku: 'beta-oil:1', qty: 3 }]);
  assert.equal(await text(three, '[data-up-pay]'), 'ถูกลง ฿280');
  await three.locator('[data-up-go]').click();
  assert.deepEqual(await cartOf(three), [{ sku: 'beta-life:1', qty: 2 }, { sku: 'beta-oil:4', qty: 1 }]);

  const other = await show([{ sku: 'beta-life:1', qty: 1 }]);
  assert.equal(await other.locator('[data-up]').isVisible(), false);
  await other.locator('[data-cd-add="beta-oil:4"]').click();
  assert.deepEqual((await cartOf(other)).map((l) => l.sku), ['beta-life:1', 'beta-oil:4']);

  // เบต้า ลีฟ 1 กล่อง: เพิ่มเป็นสินค้าใหม่ ไม่แทน BetaOil และไม่ชวนซ้ำเมื่อมีแล้ว
  const leaf = other.locator('[data-sku="beta-liv-pro-plus:1"]:has([data-cd-add])');
  assert.match(await leaf.textContent(), /฿690/);
  await leaf.locator('[data-cd-add]').click();
  assert.deepEqual((await cartOf(other)).map((l) => l.sku), ['beta-life:1', 'beta-oil:4', 'beta-liv-pro-plus:1']);
  assert.equal(await leaf.isVisible(), false);
  const four = await show([{ sku: 'beta-liv-pro-plus:4', qty: 1 }]);
  assert.equal(await four.locator('[data-cd-add="beta-liv-pro-plus:1"]').isVisible(), false);
});

// ---------- วางที่อยู่ทั้งก้อน ----------
const WHOLE = 'สมชาย ใจดี\n081-234-5678\n56/1 หมู่ 2 ซอยสุขใจ\nต.สุเทพ อ.เมือง จ.เชียงใหม่ 50200';
const FIELDS = ['name', 'phone', 'address', 'subdistrict', 'district', 'province', 'postcode'];
const SPLIT = ['สมชาย ใจดี', '0812345678', '56/1 หมู่ 2 ซอยสุขใจ', 'สุเทพ', 'เมืองเชียงใหม่', 'เชียงใหม่', '50200'];
const all = (page) => Promise.all(FIELDS.map((n) => val(page, n)));
const splitShown = (page) => page.locator('[data-split]').waitFor({ state: 'visible' });
test('วางที่อยู่ทั้งก้อนในช่องบ้านเลขที่: แยกลงทุกช่อง และเอาข้อความเดิมกลับได้', async (t) => {
  const { page } = await open(t, '/checkout/', (r) => json(r, {}));
  await page.locator('#f-dist-btn').waitFor();
  await page.locator('#f-addr').fill(WHOLE); await splitShown(page);
  assert.deepEqual(await all(page), SPLIT);
  await page.locator('[data-split-undo]').click();
  assert.deepEqual(await all(page), ['', '', WHOLE, '', '', '', '']);
});
test('วางในช่องชื่อ: แยกลงทุกช่องเหมือนกัน', async (t) => {
  const { page } = await open(t, '/checkout/', (r) => json(r, {}));
  await page.locator('#f-dist-btn').waitFor();
  await page.locator('#f-name').evaluate((el, text) => { const d = new DataTransfer(); d.setData('text/plain', text); el.focus(); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); document.execCommand('insertText', false, text.replace(/\n/g, ' ')); }, WHOLE);
  await splitShown(page);
  assert.deepEqual(await all(page), SPLIT);
});
test('ชื่อที่กรอกไว้แล้วไม่ถูกทับ และที่อยู่ที่ไม่มีตำบลให้แตะเลือก', async (t) => {
  const { page } = await open(t, '/checkout/', (r) => json(r, {}));
  await page.locator('#f-dist-btn').waitFor(); await page.locator('#f-name').fill('มาลี');
  await page.locator('#f-addr').fill('สมชาย ใจดี 88 ซอย 3 เขตห้วยขวาง กรุงเทพฯ 10310'); await splitShown(page);
  assert.deepEqual(await all(page), ['มาลี', '', 'สมชาย ใจดี 88 ซอย 3', '', 'ห้วยขวาง', 'กรุงเทพมหานคร', '10310']);
});
test('พิมพ์บ้านเลขที่เองทีละตัว หรือวางแค่บ้านเลขที่: ไม่ยุ่งกับช่องอื่น', async (t) => {
  const { page } = await open(t, '/checkout/', (r) => json(r, {}));
  await page.locator('#f-dist-btn').waitFor();
  await page.locator('#f-addr').fill('56/1 หมู่ 2 ซอยสุขใจ'); await page.waitForTimeout(300);
  assert.deepEqual(await all(page), ['', '', '56/1 หมู่ 2 ซอยสุขใจ', '', '', '', '']);
  assert.equal(await page.locator('[data-split]').isVisible(), false);
});

// ---------- จ่ายบัตรในเว็บ ----------
const PAY_URL = 'https://pay.example/link';
/** เปิดหน้าสั่งซื้อที่สวิตช์บัตรเป็น on · pay(do) = คำตอบของ chat-pay */
async function openCard(t, on, pay) {
  let row; const asked = [];
  const o = await open(t, '/checkout/', (r, p) => { row = p; return json(r, receipt(p)); });
  const ctx = o.page.context();
  await ctx.route('**/rpc/checkout_config', (r) => (r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: CORS }) : json(r, { card_enabled: on })));
  await ctx.route('**/rpc/track_orders', (r) => json(r, row ? [{ order_no: row.order_no, token: receipt(row).token, status: 'new', payment_method: 'card', payment_status: asked.at(-1)?.paid ? 'paid' : 'unpaid', total: 690, province: 'กรุงเทพมหานคร', created_at: new Date().toISOString(), items: [] }] : []));
  await ctx.route('**/functions/v1/chat-pay', (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    const b = JSON.parse(r.request().postData()); const a = pay(b.do);
    asked.push({ ...b, paid: a.state === 'paid' }); return json(r, { total: 690, until: null, sent: a.state !== 'ready', ...a });
  });
  await ctx.route(`${PAY_URL}**`, (r) => r.fulfill({ contentType: 'text/html', body: '<title>pay</title>' }));
  await o.page.reload();
  return { ...o, asked };
}
const pickCard = (page) => page.evaluate(() => { const r = document.querySelector('input[name=pay][value=card]'); r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); });

/** สั่งซื้อแล้ว popup จ่ายเงินขึ้นทับ (ทดสอบใน pay-dialog.test.mjs): ปิดก่อน แล้วใช้กล่องเดิม */
const closePay = async (page) => { await page.locator('[data-pd-x]').click(); await page.locator('[data-pd]').waitFor({ state: 'hidden' }); };

test('บัตร: สวิตช์ปิดเลือกไม่ได้ และวิธีอื่นส่งเหมือนเดิม', async (t) => {
  const { page, calls, asked } = await openCard(t, false, () => ({ state: 'ready' }));
  await fill(page); await submit(page); await placed(page);
  assert.equal(await page.locator('input[name=pay][value=card]').isDisabled(), true);
  assert.equal(calls[0].payment_method, 'promptpay'); assert.equal(calls[0].channel, 'web'); assert.equal(asked.length, 0);
});

test('บัตร: สั่งแล้วไปหน้าสถานะ แตะจ่าย เปิดแท็บใหม่ กลับมาเช็กผล เห็นว่าได้รับเงินแล้ว', async (t) => {
  let money = false, link = false, said = false;
  const { page, calls, asked } = await openCard(t, true, (what) => { if (what === 'card') { link = true; return { state: 'waiting', url: PAY_URL }; } if (what === 'said') said = true; return { state: money ? 'paid' : said ? 'checking' : link ? 'waiting' : 'ready' }; });
  await page.locator('input[name=pay][value=card]:enabled').waitFor();
  await fill(page); await pickCard(page); await submit(page); await closePay(page);
  await page.waitForURL(/\/orders\/\?id=BO-/);
  assert.equal(calls[0].payment_method, 'card'); assert.equal(calls[0].channel, 'web');
  assert.deepEqual(await cartOf(page), []);
  const go = page.locator('[data-cpay-go]', { hasText: 'ไปหน้าชำระเงิน' }); await go.waitFor();
  const [tab] = await Promise.all([page.context().waitForEvent('page'), go.click()]);
  await tab.waitForURL(PAY_URL);
  assert.equal(await tab.evaluate(() => window.opener), null);
  assert.deepEqual(Object.keys(asked.find((x) => x.do === 'card')).sort(), ['do', 'order_no', 'paid', 'token'], 'the browser never sends an amount');
  await tab.close();
  await page.locator('[data-cpay-said]').click();
  await page.locator('[data-cpay-h]', { hasText: 'ร้านกำลังเช็ก' }).waitFor();
  await page.locator('[data-cpay-s]', { hasText: 'อย่าจ่ายซ้ำ' }).waitFor();
  assert.equal(await page.locator('[data-cpay-go]').isVisible(), false, 'no way to pay twice');
  money = true; // หน้าถามต่อเอง
  await page.locator('[data-cpay-h]', { hasText: 'ได้รับเงินแล้ว' }).waitFor();
  assert.equal(await page.locator('[data-cpay-go]').isVisible(), false);
  await page.locator('[data-d-pay]', { hasText: 'บัตรเครดิต / จ่ายออนไลน์ · ชำระแล้ว' }).waitFor();
});

test('บัตร: ลิงก์ใช้ไม่ได้แล้วสั่งใหม่ได้ ของเดิมกลับเข้าตะกร้า · จ่ายแล้วไม่ให้สั่งซ้ำ', async (t) => {
  let state = 'again';
  const { page } = await openCard(t, true, () => ({ state }));
  await page.locator('input[name=pay][value=card]:enabled').waitFor();
  await fill(page); await pickCard(page); await submit(page); await closePay(page);
  const again = page.locator('[data-cpay-go]', { hasText: 'สั่งใหม่' }); await again.waitFor();
  const url = page.url();
  await again.click(); await page.locator('[data-cpay-m]', { hasText: 'อีกครั้งเพื่อไปหน้าสั่งซื้อ' }).waitFor(); assert.equal(page.url(), url, 'the answer alone never leaves the page');
  await page.waitForTimeout(1050); await again.click(); await page.waitForURL('**/checkout/');
  assert.deepEqual((await cartOf(page)).map((l) => [l.sku, l.qty]), [[SKU, 1]]);
  await page.goto(url); await again.waitFor(); state = 'paid'; await again.click();
  await page.locator('[data-cpay-h]', { hasText: 'ได้รับเงินแล้ว' }).waitFor();
  assert.match(page.url(), /orders/);
});

test('บัตร: สั่งใหม่ได้จำนวนเท่าออเดอร์เดิม และบอกก่อนถ้าตะกร้ามีของอื่น · จ่ายแล้วแต่ลิงก์หมดอายุ กดบอกร้านได้', async (t) => {
  let said = false;
  const { page } = await openCard(t, true, (what) => { if (what === 'said') said = true; return { state: said ? 'checking' : 'again' }; });
  await page.locator('input[name=pay][value=card]:enabled').waitFor();
  await fill(page); await pickCard(page); await submit(page); await closePay(page);
  const again = page.locator('[data-cpay-go]', { hasText: 'สั่งใหม่' }); await again.waitFor();
  const url = page.url();
  await page.evaluate(([sku]) => localStorage.setItem('betaoil-cart-v2', JSON.stringify([{ sku: 'beta-oil:4', qty: 2 }, { sku, qty: 5 }])), [SKU]);
  await page.reload(); await again.waitFor(); await again.click();
  await page.locator('[data-cpay-m]', { hasText: 'ในตะกร้ามีสินค้าอื่น' }).waitFor();
  assert.equal(page.url(), url); await page.waitForTimeout(1050);
  await again.click(); await page.waitForURL('**/checkout/');
  assert.deepEqual((await cartOf(page)).map((l) => [l.sku, l.qty]), [[SKU, 1], ['beta-oil:4', 2]]);
  await page.goto(url);
  const told = page.locator('[data-cpay-said]', { hasText: 'จ่ายไปแล้ว แจ้งร้าน' }); await told.waitFor();
  assert.equal(await told.evaluate((e) => e.classList.contains('btn')), false, 'a small link, not a second button');
  await told.click();
  await page.locator('[data-cpay-h]', { hasText: 'ร้านกำลังเช็ก' }).waitFor();
  assert.equal(await again.isVisible(), false); assert.equal(await page.locator('[data-cpay-said]').isVisible(), false);
});

test('บัตร: เปิดหน้าตอนถามผลไม่ได้ = กำลังเช็กผล ไม่มีปุ่มจ่าย · เน็ตกลับแล้วขึ้นผลจริงเอง', async (t) => {
  let link = false;
  const { page } = await openCard(t, true, (what) => { if (what === 'card') { link = true; return { state: 'waiting', url: PAY_URL }; } return { state: link ? 'waiting' : 'ready' }; });
  await page.locator('input[name=pay][value=card]:enabled').waitFor();
  await fill(page); await pickCard(page); await submit(page); await closePay(page);
  const go = page.locator('[data-cpay-go]'); await go.filter({ hasText: 'ไปหน้าชำระเงิน' }).waitFor();
  const [tab] = await Promise.all([page.context().waitForEvent('page'), go.click()]); await tab.waitForURL(PAY_URL); await tab.close();
  await page.locator('[data-cpay-said]', { hasText: 'จ่ายแล้ว แจ้งร้าน' }).waitFor();
  let down = 'net';
  await page.context().route('**/functions/v1/chat-pay', (r) => (down === 'net' ? r.abort() : down ? r.fulfill({ status: 500, headers: CORS, body: '{}' }) : r.fallback()));
  for (const how of ['net', '500']) {
    down = how; await page.reload();
    await page.locator('[data-cpay-h]', { hasText: 'กำลังเช็กผล' }).waitFor();
    assert.match(await page.locator('[data-cpay-s]').textContent(), /อย่าจ่ายซ้ำ/);
    assert.equal(await go.isVisible(), false, how); assert.equal(await page.locator('[data-cpay-said]').isVisible(), false, how);
  }
  down = ''; await page.evaluate(() => dispatchEvent(new Event('online')));
  await page.locator('[data-cpay-h]', { hasText: 'รอผลการชำระเงิน' }).waitFor({ timeout: 2500 });
  down = 'net'; await page.reload(); await page.locator('[data-cpay-h]', { hasText: 'กำลังเช็กผล' }).waitFor();
  down = ''; await page.locator('[data-cpay-h]', { hasText: 'รอผลการชำระเงิน' }).waitFor(); // ไม่มีสัญญาณเน็ตกลับ ก็ถามเอง
});

test('บัตร: คำตอบเก่าที่มาถึงทีหลัง ไม่ทับ "ร้านกำลังเช็ก"', async (t) => {
  const { page } = await openCard(t, true, (what) => ({ state: what === 'said' ? 'checking' : 'waiting' }));
  await page.locator('input[name=pay][value=card]:enabled').waitFor();
  await fill(page); await pickCard(page); await submit(page); await closePay(page);
  const said = page.locator('[data-cpay-said]'); await said.waitFor();
  let release; const held = new Promise((z) => { release = z; }); let seen; const asking = new Promise((z) => { seen = z; });
  await page.context().route('**/functions/v1/chat-pay', async (r) => { if (JSON.parse(r.request().postData() ?? '{}').do === 'status' && seen) { const s = seen; seen = null; s(); await held; } return r.fallback(); });
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await asking;
  await said.click();
  const h = page.locator('[data-cpay-h]', { hasText: 'ร้านกำลังเช็ก' }); await h.waitFor();
  const late = page.waitForResponse('**/functions/v1/chat-pay'); release(); await late; await page.waitForTimeout(200);
  assert.equal(await h.isVisible(), true); assert.equal(await page.locator('[data-cpay-go]').isVisible(), false);
});

test('บัตร: ยอดเกิน 100,000 บาท เลือกจ่ายออนไลน์ไม่ได้ ลดจำนวนแล้วเลือกได้', async (t) => {
  const { page } = await openCard(t, true, () => ({ state: 'ready' }));
  await page.locator('input[name=pay][value=card]:enabled').waitFor();
  await page.evaluate((k) => localStorage.setItem(k, JSON.stringify([{ sku: 'beta-oil:24', qty: 20 }])), CART);
  await page.reload();
  await page.locator('[data-card-note]', { hasText: 'ไม่เกิน ฿100,000' }).waitFor({ state: 'attached' });
  assert.equal(await page.locator('input[name=pay][value=card]').isDisabled(), true);
  await page.evaluate((k) => localStorage.setItem(k, JSON.stringify([{ sku: 'beta-oil:24', qty: 1 }])), CART);
  await page.reload(); await page.locator('input[name=pay][value=card]:enabled').waitFor();
});

/** หน้าออเดอร์ที่ร้านเป็นคนบอกสถานะ · row() = แถวจาก track_orders · pay() = คำตอบของ chat-pay */
async function openOrder(t, row, pay, path = '/orders/') {
  const o = await openCard(t, true, pay); const ctx = o.page.context(); const no = 'BO-24A7K9';
  await ctx.route('**/rpc/track_orders', (r) => (r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: CORS }) : json(r, [{ order_no: no, token: '00000000-0000-4000-8000-000000000001', status: 'new', payment_method: 'card', payment_status: 'unpaid', total: 1790, province: 'กรุงเทพมหานคร', created_at: new Date().toISOString(), items: [], ...row() }])));
  await o.page.evaluate((id) => localStorage.setItem('betaoil-orders-v1', JSON.stringify([{ id, at: Date.now(), items: [], total: 1790, totalText: '฿1,790', pay: 'card', province: 'กรุงเทพมหานคร', status: 'placed', token: '00000000-0000-4000-8000-000000000001' }])), no);
  await o.page.goto(`${new URL(o.page.url()).origin}${path}?id=${no}`);
  return o;
}

test('บัตร: เซิร์ฟเวอร์ตอบว่าไม่รู้ผล = กำลังเช็กผล ไม่มีปุ่มจ่ายหรือสั่งใหม่ จนได้คำตอบจริง · เน็ตหลุดระหว่างรอก็เช่นกัน', async (t) => {
  let state = 'waiting';
  const { page } = await openOrder(t, () => ({}), () => ({ state, sent: true }));
  const h = page.locator('[data-cpay-h]'), go = page.locator('[data-cpay-go]'), said = page.locator('[data-cpay-said]');
  const poll = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await go.waitFor();
  for (const next of ['waiting', 'again']) {
    state = 'unknown'; await page.reload(); await h.filter({ hasText: 'กำลังเช็กผล' }).waitFor();
    assert.equal(await go.isVisible(), false); assert.equal(await said.isVisible(), false);
    state = next; await poll(); await go.waitFor();
  }
  state = 'waiting'; await page.reload(); await go.waitFor();
  let down = true; await page.context().route('**/functions/v1/chat-pay', (r) => (down ? r.abort() : r.fallback()));
  await poll(); await h.filter({ hasText: 'กำลังเช็กผล' }).waitFor(); assert.equal(await go.isVisible(), false, 'lost while waiting');
  down = false; await page.evaluate(() => dispatchEvent(new Event('online'))); await go.waitFor();
});

test('บัตร: เปิดลิงก์แล้วปุ่มยกเลิกหายทันที ไม่ต้องรีเฟรช', async (t) => {
  let link = false;
  const { page } = await openOrder(t, () => ({ can_cancel: true }), (what) => { if (what === 'card') { link = true; return { state: 'waiting', sent: true, url: PAY_URL }; } return { state: link ? 'waiting' : 'ready', sent: link }; });
  const cancel = page.locator('[data-oh-open="cancel"]'); await cancel.waitFor();
  const [tab] = await Promise.all([page.context().waitForEvent('page'), page.locator('[data-cpay-go]').click()]); await tab.waitForURL(PAY_URL);
  await cancel.waitFor({ state: 'hidden', timeout: 2000 }); await tab.close();
});

test('บัตร: ยกเลิกแล้วบอกเรื่องเงินตามจริง ทั้งไทยและอังกฤษ · ใบโอนและปลายทางข้อความเดิม', async (t) => {
  let row = {}; const at = new Date().toISOString();
  const { page } = await openOrder(t, () => ({ status: 'cancelled', ...row }), () => ({ state: 'cancelled', sent: true }));
  const card = page.locator('[data-oh-card]'); const url = page.url();
  for (const [r, th, en] of [
    [{ cancelled_by: 'admin' }, 'ถ้าจ่ายเงินไปแล้ว ทักร้านได้เลย', 'If you have already paid'],
    [{ cancelled_by: 'admin', payment_status: 'paid', refund_status: 'requested', refund_requested_at: at }, 'ส่งคำขอคืนเงินแล้ว', 'Refund requested'],
    [{ cancelled_by: 'admin', payment_status: 'refunded', refund_status: 'refunded', refund_requested_at: at }, 'คืนเงินเรียบร้อยแล้ว', 'Refunded'],
    [{ cancelled_by: 'admin', payment_status: 'refunded' }, 'ร้านคืนเงินให้แล้ว', 'has refunded'],
    [{ cancelled_by: 'customer' }, 'ไม่มีการเก็บเงิน', 'No payment was taken'],
    [{ cancelled_by: 'admin', payment_method: 'promptpay' }, 'ไม่มีการเก็บเงิน', 'No payment was taken'],
    [{ cancelled_by: 'admin', payment_method: 'cod' }, 'ไม่มีการเก็บเงิน', 'No payment was taken'],
  ]) {
    row = r;
    for (const [u, text] of [[url, th], [url.replace('/orders/', '/en/orders/'), en]]) {
      await page.goto(u); await card.filter({ hasText: text }).waitFor();
      if (!/เก็บเงิน/.test(th)) assert.doesNotMatch(await card.textContent(), /ไม่มีการเก็บเงิน|No payment was taken/);
    }
  }
});

test('บัตร: ยอดคืนเงินคือยอดที่ร้านได้รับจริง ไม่รู้ยอด = ไม่บอกตัวเลข', async (t) => {
  let received = 1700;
  const { page } = await openOrder(t, () => ({ status: 'cancelled', cancelled_by: 'admin', payment_status: 'paid', refund_status: 'requested', refund_requested_at: new Date().toISOString() }), () => ({ state: 'cancelled', sent: true, received }));
  const card = page.locator('[data-oh-card]');
  await card.filter({ hasText: 'ยอดคืน ฿1,700' }).waitFor();
  received = null; await page.reload(); await card.filter({ hasText: 'ร้านกำลังเช็กยอดเงินกับ Payso' }).waitFor();
  assert.doesNotMatch(await card.textContent(), /฿/);
});

test('บัตร: แตะสั่งใหม่ตอนเพิ่งเช็กไป = กำลังเช็กผล ได้ผลใหม่แล้วให้แตะอีกครั้ง ไม่พาไปเอง · เงินเพิ่งเข้า = ไม่มีปุ่มสั่งใหม่', async (t) => {
  for (const [next, want] of [['again', 'checkout'], ['paid', 'stay']]) {
    let n = 0; const { page } = await openOrder(t, () => ({ items: [{ sku: 'beta-oil:4', label: 'x', qty: 1, unit_price: 1, line_total: 1 }] }), () => { n++; return { state: n === 1 ? 'again' : n === 2 ? 'unknown' : next, sent: true }; });
    const go = page.locator('[data-cpay-go]', { hasText: 'สั่งใหม่' }), h = page.locator('[data-cpay-h]');
    await page.evaluate((k) => localStorage.setItem(k, '[]'), CART); n = 0; await page.reload(); await go.waitFor(); await go.click(); // ตะกร้าว่าง = ไม่มีคำเตือนของอื่นในตะกร้า
    await h.filter({ hasText: 'กำลังเช็กผล' }).waitFor(); assert.equal(await go.isVisible(), false);
    if (want === 'checkout') { await page.locator('[data-cpay-m]', { hasText: 'อีกครั้งเพื่อไปหน้าสั่งซื้อ' }).waitFor({ timeout: 12000 }); assert.match(page.url(), /\/orders\//); await page.waitForTimeout(1050); await go.click(); await page.waitForURL(/\/checkout\//); }
    else { await h.filter({ hasText: 'ได้รับเงินแล้ว' }).waitFor({ timeout: 12000 }); assert.match(page.url(), /\/orders\//); }
  }
});

test('บัตร: ร้านกำลังตรวจสอบเงิน = ไม่ขึ้นว่าชำระแล้ว', async (t) => {
  let state = 'review'; const { page } = await openOrder(t, () => ({ payment_status: 'paid' }), () => ({ state, sent: true }));
  await page.locator('[data-cpay-h]', { hasText: 'ตรวจสอบ' }).waitFor(); const pay = page.locator('[data-d-pay]');
  await page.waitForFunction(() => !/ชำระแล้ว/.test(document.querySelector('[data-d-pay]').textContent));
  state = 'paid'; await page.reload(); await pay.filter({ hasText: 'ชำระแล้ว' }).waitFor();
});

test('บัตร: ยังไม่รู้ว่าเงินเข้าร้าน = ไม่บอกกำหนดวันคืนเงิน · รู้ยอดแล้วบอกตามปกติ', async (t) => {
  let received = null, status = 'requested';
  const { page } = await openOrder(t, () => ({ status: 'cancelled', cancelled_by: 'admin', payment_status: 'paid', refund_status: status, refund_requested_at: new Date().toISOString() }), () => ({ state: 'cancelled', sent: true, received }));
  const card = page.locator('[data-oh-card]'), th = page.url();
  for (const [u, wait, days] of [[th, 'ร้านกำลังเช็กยอดเงินกับ Payso', /วันทำการ|ภายใน/], [th.replace('/orders/', '/en/orders/'), 'The store is checking the amount with Payso.', /business days|within/]]) {
    for (status of ['requested', 'approved']) {
      received = null; await page.goto(u); await card.filter({ hasText: wait }).waitFor(); assert.doesNotMatch(await card.textContent(), days, status);
      received = 1700; await page.reload(); await card.filter({ hasText: '฿1,700' }).waitFor(); assert.match(await card.textContent(), days, status);
    }
  }
});

test('บัตร: ส่งของแล้ว กล่องเงินขึ้นแค่ว่าชำระเงินแล้ว ไม่บอกว่าจะเตรียมสินค้า', async (t) => {
  let status = 'confirmed'; const { page } = await openOrder(t, () => ({ status, payment_status: 'paid' }), () => ({ state: 'paid', sent: true }));
  const box = page.locator('[data-cpay]'); await box.filter({ hasText: 'ร้านจะเตรียมสินค้าให้' }).waitFor();
  for (status of ['shipped', 'delivered']) { await page.reload(); await box.filter({ hasText: 'ชำระเงินแล้ว' }).waitFor(); assert.equal((await box.innerText()).trim(), 'ชำระเงินแล้ว', status); }
});

test('ไม่มีช่องโค้ดส่วนลดในหน้าตะกร้าและหน้าชำระเงิน และโค้ดเก่าที่ค้างในเครื่องไม่ถูกส่งไปกับออเดอร์', async (t) => {
  const { page, calls } = await open(t, '/cart/', (r, p) => json(r, receipt(p)));
  assert.equal(await page.getByText('โค้ดส่วนลด').count(), 0);
  await page.evaluate(() => localStorage.setItem('betaoil-promo-v1', '{"code":"OLD10"}'));
  await page.goto(`${base}/checkout/`);
  assert.equal(await page.getByText('โค้ดส่วนลด').count(), 0);
  await fill(page); await submit(page); await placed(page);
  assert.equal(calls[0].promo_code, null);
});

// ---------- 1 รอบสั่งซื้อ: ทุกอย่างหลังกดยืนยันตรงกับที่กด (#2327) ----------
const PEND = 'betaoil-pending-order-v1', FOUR = 'beta-oil:4';
const gate = () => { let go; const until = new Promise((r) => { go = r; }); return { go, until }; };
const until = async (ok, what) => { for (let i = 0; i < 200; i++) { if (await ok()) return; await new Promise((r) => setTimeout(r, 25)); } assert.fail(`รอไม่ถึง: ${what}`); };
const ordersOf = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('betaoil-orders-v1') || '[]'));
const brief = (list) => list.map((l) => [l.sku, l.qty]);
// เปิดจากหน้าเดิม: แท็บใหม่ได้ sessionStorage ชุดเดียวกัน open() จึงไม่ใส่ตะกร้าเริ่มต้นทับ
const tabOf = async (page, path) => { const [tab] = await Promise.all([page.context().waitForEvent('page'), page.evaluate((u) => { window.open(u); }, base + path)]); await tab.waitForLoadState(); return tab; };
const addFour = async (page) => { const tab = await tabOf(page, '/products/beta-oil/?pack=4'); await tab.evaluate(() => document.querySelector('[data-bar-cta]').click()); await until(async () => (await cartOf(tab)).some((l) => l.sku === FOUR), 'ใส่ตะกร้า'); await tab.close(); };
const press = async (page, sku, act) => { const tab = await tabOf(page, '/cart/'); const b = tab.locator(`li[data-sku="${sku}"] [data-act=${act}]:visible`); const was = JSON.stringify(await cartOf(tab)); await b.click(); await until(async () => JSON.stringify(await cartOf(tab)) !== was, act); await tab.close(); };
const pick = (page, way) => page.evaluate((w) => { const r = document.querySelector(`input[name=pay][value=${w}]`); r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); }, way);
const comeBack = (page) => page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
/** เครื่องเก่า: iOS ต่ำกว่า 15.4 ไม่มี randomUUID · ต่ำกว่า 16 ไม่มี AbortSignal.timeout */
const oldPhone = (page) => page.context().addInitScript(() => { delete Crypto.prototype.randomUUID; delete AbortSignal.timeout; });
const goLine = async (page) => {
  await page.getByRole('button', { name: 'หรือส่งคำสั่งซื้อทาง LINE แทน' }).click();
  await page.evaluate(() => { const a = document.querySelector('[data-line-go]'); a.addEventListener('click', (e) => e.preventDefault()); a.click(); });
};

test('ระหว่างรอ เพิ่มสินค้าอื่นและสินค้าเดิมอีก 1: เหลือในตะกร้าเฉพาะที่เพิ่ม ออเดอร์ในเครื่องตรงกับที่ส่ง', async (t) => {
  const g = gate();
  const { page, calls } = await open(t, '/checkout/', async (r, p) => { await g.until; return json(r, receipt(p)); });
  await fill(page); await submit(page); await until(() => calls.length === 1, 'ส่งคำสั่งซื้อ');
  await addFour(page); await press(page, SKU, 'inc');
  g.go(); await placed(page);
  assert.deepEqual(brief(await cartOf(page)), [[SKU, 1], [FOUR, 1]]);
  assert.deepEqual(brief((await ordersOf(page))[0].items), brief(calls[0].items));
  assert.deepEqual(brief(calls[0].items), [[SKU, 1]]);
});

test('ระหว่างรอ ลบสินค้าที่สั่งแล้วเพิ่มสินค้าเดิมใหม่ หรือลดจำนวน: ไม่หักของที่ลูกค้าแก้เอง', async (t) => {
  const start = async (qty) => {
    const g = gate();
    const o = await open(t, '/checkout/', async (r, p) => { await g.until; return json(r, receipt(p)); }, [{ sku: FOUR, qty }]);
    await fill(o.page); await submit(o.page); await until(() => o.calls.length === 1, 'ส่งคำสั่งซื้อ');
    return { ...o, g };
  };
  const a = await start(1);
  await press(a.page, FOUR, 'del'); await addFour(a.page);
  a.g.go(); await placed(a.page);
  assert.deepEqual(brief(await cartOf(a.page)), [[FOUR, 1]], 'ของที่เพิ่มใหม่ยังอยู่');
  assert.deepEqual(brief((await ordersOf(a.page))[0].items), [[FOUR, 1]]);

  const b = await start(3);
  await press(b.page, FOUR, 'dec');
  b.g.go(); await placed(b.page);
  assert.deepEqual(brief(await cartOf(b.page)), [[FOUR, 2]], 'จำนวนที่แก้เองไม่ถูกหัก');
});

test('ระหว่างรอ สลับวิธีจ่าย: ไปหน้าตามที่กดยืนยัน', async (t) => {
  for (const [sent, then] of [['card', 'cod'], ['cod', 'card']]) {
    const g = gate();
    const { page } = await openCard(t, true, () => ({ state: 'ready' }));
    const got = [];
    await page.context().route('**/rpc/place_order', async (r) => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS }); const { p } = JSON.parse(r.request().postData()); got.push(p); await g.until; return json(r, receipt(p)); });
    await page.locator('input[name=pay][value=card]:enabled').waitFor();
    await fill(page); await pick(page, sent); await submit(page); await until(() => got.length === 1, 'ส่งคำสั่งซื้อ');
    await pick(page, then); g.go();
    if (sent === 'card') await page.waitForURL(/\/orders\/\?id=BO-/); else { await placed(page); assert.match(await text(page, '[data-r-pay]'), /เก็บเงินปลายทาง/); assert.match(page.url(), /checkout/); }
    assert.equal(got[0].payment_method, sent);
    assert.equal((await ordersOf(page))[0].pay, sent);
  }
});

test('ระหว่างรอ แก้ที่อยู่และตะกร้า: หน้าสำเร็จและค่าที่ส่งวัดผลตรงกับที่ส่ง', async (t) => {
  const g = gate(), logs = [];
  const { page, calls } = await open(t, '/checkout/', async (r, p) => { await g.until; return json(r, receipt(p)); }, [{ sku: SKU, qty: 2 }]);
  page.on('console', async (m) => { if (m.text().startsWith('[track]')) logs.push(await Promise.all(m.args().slice(1).map((a) => a.jsonValue()))); });
  await page.evaluate(() => localStorage.setItem('trackDebug', '1'));
  await fill(page); await submit(page); await until(() => calls.length === 1, 'ส่งคำสั่งซื้อ');
  await fill(page, '555 ที่อยู่ใหม่'); await addFour(page);
  g.go(); await placed(page);
  assert.match(await text(page, '[data-r-addr]'), /99\/1 ถนนทดสอบ/);
  assert.match(await text(page, '[data-rv-sum]'), /2 ชุด.*1,380/);
  assert.equal(await page.locator('[data-review-items] li').count(), 1);
  assert.equal(await page.locator('[data-r-diff]').isVisible(), false);
  await until(() => logs.some(([n]) => n === 'order_placed'), 'วัดผล');
  const [, sent] = logs.find(([n]) => n === 'order_placed');
  assert.equal(sent.cart_items, 2); assert.equal(sent.value, 1380);
  assert.deepEqual(sent.items.map((i) => i.quantity), [2]);
});

test('ทาง LINE: เพิ่มของระหว่างส่งเบื้องหลัง ของใหม่ยังอยู่ · ผลสำเร็จมา 2 ครั้ง หักครั้งเดียว', async (t) => {
  const g = gate();
  const { page, calls } = await open(t, '/checkout/', async (r, p, n) => { if (n === 1) return json(r, { message: 'x' }, 503); await g.until; return json(r, receipt(p)); });
  await fill(page); await submit(page); await failed(page);
  await goLine(page); await page.evaluate(() => document.querySelector('[data-line-go]').click());
  await until(() => calls.length === 3, 'ส่งเบื้องหลัง 2 ครั้ง');
  await addFour(page); await press(page, SKU, 'inc');
  g.go();
  await until(async () => (await ordersOf(page))[0]?.token, 'ได้ใบรับ'); await page.waitForTimeout(300);
  assert.equal(new Set(calls.map((c) => c.idempotency_key)).size, 1);
  assert.deepEqual(brief(await cartOf(page)), [[SKU, 1], [FOUR, 1]]);
  assert.deepEqual(brief((await ordersOf(page))[0].items), [[SKU, 1]]);
});

test('กลับมาหน้าที่เบราว์เซอร์พักไว้: ใช้กุญแจที่ค้างในแท็บ และอ่านตะกร้าใหม่', async (t) => {
  const { page, calls } = await open(t, '/checkout/', (r, p) => json(r, receipt(p)));
  const left = { id: 'BO-24A7K9', key: '00000000-0000-4000-8000-0000000000aa' };
  await page.evaluate(([k, v]) => sessionStorage.setItem(k, JSON.stringify(v)), [PEND, left]);
  await comeBack(page); await fill(page); await submit(page); await placed(page);
  assert.equal(calls[0].idempotency_key, left.key); assert.equal(calls[0].order_no, left.id);

  const b = await open(t, '/checkout/', (r, p) => json(r, receipt(p)));
  await b.page.evaluate((k) => localStorage.setItem(k, '[]'), CART); // หน้าอื่นในแท็บนี้สั่งสำเร็จไปแล้ว
  await comeBack(b.page);
  assert.equal(await b.page.locator('[data-co-form]').isVisible(), false);
  assert.equal(await b.page.locator('[data-co-empty]').isVisible(), true);
});

test('กลับมาหน้าส่ง LINE ที่พักไว้ แต่รอบนั้นจบไปแล้ว: กลับไปที่ฟอร์ม ไม่ส่งรอบเก่าซ้ำ', async (t) => {
  const { page, calls } = await open(t, '/checkout/', (r) => json(r, { message: 'x' }, 503));
  await fill(page); await submit(page); await failed(page);
  await page.getByRole('button', { name: 'หรือส่งคำสั่งซื้อทาง LINE แทน' }).click();
  await comeBack(page);
  assert.equal(await page.locator('[data-co-done]').isVisible(), true, 'รอบยังไม่จบ: อยู่หน้าเดิม');
  await page.evaluate((k) => sessionStorage.removeItem(k), PEND);
  await comeBack(page);
  assert.equal(await page.locator('[data-co-done]').isVisible(), false);
  assert.equal(await page.locator('[data-co-form]').isVisible(), true);
  assert.equal(calls.length, 1);
});

test('เครื่องที่ไม่มี randomUUID: แตะครั้งเดียวผ่าน มีกุญแจ และเน็ตหลุดส่งซ้ำกุญแจเดิม', async (t) => {
  const { page, calls } = await open(t, '/checkout/', (r, p, n) => (n === 1 ? r.abort('connectionreset') : json(r, receipt(p))));
  await oldPhone(page); await page.reload();
  assert.equal(await page.evaluate(() => typeof crypto.randomUUID), 'undefined');
  await fill(page); await submit(page); await failed(page);
  assert.equal(calls.length, 1);
  assert.match(calls[0].idempotency_key, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  await page.reload(); await fill(page); await submit(page); await placed(page);
  assert.equal(calls[1].idempotency_key, calls[0].idempotency_key);
});

test('เครื่องเก่า: แนบสลิปได้ และขอหน้าจ่ายบัตรได้', async (t) => {
  const token = '00000000-0000-4000-8000-000000000001', id = 'BO-24A7K9';
  const { page } = await open(t, '/orders/', (r) => json(r, {}));
  await oldPhone(page);
  const sent = [];
  await page.route(/storage\/v1\/object\/payment-slips|rpc\/attach_slip/, (r) => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS }); sent.push(r.request().url()); return json(r, {}); });
  await page.evaluate((o) => localStorage.setItem('betaoil-orders-v1', JSON.stringify([o])), { id, at: Date.now(), status: 'placed', pay: 'promptpay', province: 'กรุงเทพมหานคร', token, total: 690, totalText: '฿690', items: [] });
  await page.goto(`${base}/orders/?id=${id}`); await page.locator('[data-d-id]').waitFor();
  const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 30; c.height = 40; return c.toDataURL('image/png').split(',')[1]; });
  await page.locator('[data-sl-file]').setInputFiles({ name: 'slip.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await page.locator('[data-sl].sent').waitFor(); assert.equal(sent.length, 2);

  const c = await openCard(t, true, (what) => (what === 'card' ? { state: 'waiting', url: PAY_URL } : { state: 'ready' }));
  await oldPhone(c.page); await c.page.reload(); await c.page.locator('input[name=pay][value=card]:enabled').waitFor();
  await fill(c.page); await pickCard(c.page); await submit(c.page); await closePay(c.page);
  const go = c.page.locator('[data-cpay-go]', { hasText: 'ไปหน้าชำระเงิน' }); await go.waitFor();
  const [tab] = await Promise.all([c.page.context().waitForEvent('page'), go.click()]);
  await tab.waitForURL(PAY_URL);
});

test('เครื่องเก่า: เช็กยอดเกิน 10 วินาที ยังรู้ว่าหมดเวลา ไม่ใช่เน็ตหลุด', async (t) => {
  const { page } = await openCard(t, true, () => ({ state: 'again' }));
  await oldPhone(page); await page.reload(); await page.locator('input[name=pay][value=card]:enabled').waitFor();
  await fill(page); await pickCard(page); await submit(page); await closePay(page);
  const again = page.locator('[data-cpay-go]', { hasText: 'สั่งใหม่' }); await again.waitFor();
  await page.context().route('**/functions/v1/chat-pay', () => { /* ไม่ตอบ */ });
  await again.click();
  await page.locator('[data-cpay-m]', { hasText: 'ตอนนี้เช็กยอดไม่ได้ ลองแตะอีกครั้ง' }).waitFor({ timeout: 13000 });
});

test('รีเฟรชระหว่างภาพรถออกตัว: ออเดอร์อยู่ในเครื่อง ตะกร้าไม่มีของที่สั่งแล้ว และฟอร์มไม่หายกลางภาพ', async (t) => {
  const { page, calls } = await open(t, '/checkout/', (r, p) => json(r, receipt(p)));
  await fill(page); await submit(page);
  await until(async () => (await ordersOf(page)).length === 1, 'บันทึกออเดอร์');
  assert.equal(await page.locator('[data-co-done]').isVisible(), false, 'ภาพรถยังเล่นอยู่');
  assert.deepEqual(await cartOf(page), []);
  assert.equal(await page.evaluate((k) => sessionStorage.getItem(k), PEND), null);
  assert.equal(await page.locator('[data-co-form]').isVisible(), true);
  await page.reload();
  assert.deepEqual(await cartOf(page), []);
  assert.equal((await ordersOf(page))[0].id, calls[0].order_no); assert.ok((await ordersOf(page))[0].token);
  assert.equal(calls.length, 1);
});

test('เก็บออเดอร์ลงเครื่องไม่ได้ แล้วรีเฟรชระหว่างภาพ: กุญแจและตะกร้ายังอยู่ สั่งอีกครั้งได้ใบเดิม', async (t) => {
  const { page, calls } = await open(t, '/checkout/', (r, p) => json(r, receipt(p)));
  await page.context().addInitScript(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'betaoil-orders-v1') throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); }; });
  await page.reload(); await fill(page);
  const [back] = await Promise.all([page.waitForResponse('**/rpc/place_order'), submit(page)]); await back.finished(); await page.waitForTimeout(200);
  assert.equal(await page.locator('[data-co-done]').isVisible(), false, 'ภาพรถยังเล่นอยู่');
  assert.equal((await cartOf(page)).length, 1);
  await page.reload(); await fill(page); await submit(page); await placed(page);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].idempotency_key, calls[1].idempotency_key);
  assert.equal(await text(page, '[data-r-id]'), calls[0].order_no);
  assert.deepEqual(await cartOf(page), []);
  assert.equal(await page.evaluate((k) => sessionStorage.getItem(k), PEND), null);
});

test('เขียน sessionStorage ไม่ได้: ยังสั่งได้ และเน็ตหลุดในหน้าเดิมใช้กุญแจเดิม · ที่เก็บในแท็บไม่มีข้อมูลลูกค้า', async (t) => {
  const answer = (r, p, n) => (n === 1 ? r.abort('connectionreset') : json(r, receipt(p)));
  const { page, calls } = await open(t, '/checkout/', answer);
  await page.context().addInitScript(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (this === sessionStorage) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); }; });
  await page.reload(); await fill(page); await submit(page); await failed(page); await submit(page); await placed(page);
  assert.equal(calls[0].idempotency_key, calls[1].idempotency_key); assert.deepEqual(await cartOf(page), []);

  const b = await open(t, '/checkout/', answer);
  await fill(b.page); await submit(b.page); await failed(b.page);
  assert.deepEqual(Object.keys(await b.page.evaluate((k) => JSON.parse(sessionStorage.getItem(k)), PEND)).sort(), ['id', 'key']);
});

test('แท็บสำเนาถือกุญแจของรอบที่จบแล้ว: สั่งเพิ่มได้ออเดอร์ใหม่ ไม่ใช่ใบเดิม', async (t) => {
  const { page, calls } = await open(t, '/checkout/', (r, p, n) => (n === 1 ? r.abort('connectionreset') : json(r, receipt(p))), [{ sku: FOUR, qty: 1 }]);
  await fill(page); await submit(page); await failed(page);
  const copy = await tabOf(page, '/checkout/');
  await submit(page); await placed(page);
  await addFour(page);
  await fill(copy); await submit(copy); await placed(copy);
  assert.equal(calls[1].idempotency_key, calls[0].idempotency_key);
  assert.notEqual(calls[2].idempotency_key, calls[0].idempotency_key); assert.notEqual(calls[2].order_no, calls[0].order_no);
  assert.equal((await ordersOf(copy)).length, 2); assert.deepEqual(await cartOf(copy), []);
});

test('ปุ่มสั่งเป็นออเดอร์ใหม่จากหน้าเก่า: ไม่ทิ้งกุญแจของรอบอื่นที่ค้างในแท็บ', async (t) => {
  const { page, calls } = await open(t, '/checkout/', (r, p, n) => (n === 1 ? json(r, { code: 'P0001', message: 'already_placed' }, 400) : json(r, receipt(p))));
  await fill(page); await submit(page); await failed(page);
  const other = { id: 'BO-35B8M2', key: '00000000-0000-4000-8000-0000000000bb' };
  await page.evaluate(([k, v]) => sessionStorage.setItem(k, JSON.stringify(v)), [PEND, other]);
  await comeBack(page);
  await page.getByRole('button', { name: 'สั่งเป็นออเดอร์ใหม่อีก 1 รายการ' }).click(); await placed(page);
  assert.equal(calls[1].idempotency_key, other.key); assert.equal(calls[1].order_no, other.id);
});

test('เก็บตะกร้าลงเครื่องไม่ได้ แล้วกลับมาหน้าที่พักไว้: ของในหน้านี้ไม่หาย', async (t) => {
  const { page } = await open(t, '/cart/', (r) => json(r, {}));
  await page.evaluate((key) => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === key) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); }; }, CART);
  const row = page.locator(`li[data-sku="${SKU}"]:visible`);
  await row.locator('[data-act=inc]').click(); assert.equal(await row.locator('output').textContent(), '2');
  await comeBack(page); assert.equal(await row.locator('output').textContent(), '2');
});
