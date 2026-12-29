// กดหัวใจแล้วลูกค้ากลับมาดู เอาออก และใส่ตะกร้าได้ (src/lib/favs.ts · หน้า /favorites/)
// ใช้: npm run build && npm run test:e2e
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const DIST = new URL('../dist/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2' };
const FAV = 'betaoil-fav-sets', CART = 'betaoil-cart-v2', SHOTS = process.env.SHOTS; // โฟลเดอร์เก็บภาพ (ไม่ตั้ง = ไม่ถ่าย)
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, DESK = { viewport: { width: 1440, height: 900 } };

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
// บัญชีจำลอง: ทำงานเหมือน sync_my_favorites ในฐานข้อมูล · down = ต่อไม่ได้
const account = (list = []) => ({ list, calls: [], down: false });
async function open(t, path, { size = PHONE, favs = null, user = null, accounts = {} } = {}) {
  const ctx = await browser.newContext({ ...size, locale: 'th-TH', ...(SHOTS && { deviceScaleFactor: 2 }) });
  t.after(() => ctx.close());
  await ctx.route((u) => !u.href.startsWith(base), (r) => r.abort());
  await ctx.route('**/rpc/sync_my_favorites', (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    const a = accounts[r.request().headers().authorization.replace('Bearer ', '')], { p } = JSON.parse(r.request().postData());
    a.calls.push(p);
    if (a.down) return r.fulfill({ status: 500, headers: CORS, body: '{}' });
    a.list = a.list.filter((x) => !p.remove.includes(x)); a.list.push(...p.add.filter((x) => !a.list.includes(x)));
    return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(a.list) });
  });
  await ctx.addInitScript(([k, v, u]) => {
    localStorage.setItem('betaoil-consent-v1', 'granted');
    if (u && !sessionStorage.getItem('seeded')) localStorage.setItem('betaoil-session', JSON.stringify({ access_token: u, refresh_token: 'r', expires_at: 9999999999999, email: 'a@example.com', user_id: u }));
    if (v && !sessionStorage.getItem('seeded')) localStorage.setItem(k, JSON.stringify(v));
    sessionStorage.setItem('seeded', '1');
  }, [FAV, favs, user]);
  const page = await ctx.newPage();
  await page.goto(base + path);
  return page;
}
const stored = (page, k = FAV) => page.evaluate((x) => JSON.parse(localStorage.getItem(x) || '[]'), k);
const listed = (page) => page.locator('[data-fv-list] li').evaluateAll((l) => l.map((x) => x.dataset.sku));
const shot = async (page, name) => { if (SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: join(SHOTS, `${name}.png`) }); } };
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('header.site .top > *')].every((e) => { const r = e.getBoundingClientRect(); return !r.width || (r.left >= 0 && r.right <= innerWidth); }));

test('กดหัวใจในหน้าสินค้า แล้วกดดูรายการได้ทันที กดชื่อกลับไปเจอชุดเดิม', async (t) => {
  const page = await open(t, '/products/beta-life/?pack=4');
  assert.equal(await page.locator('[data-fav-link]').isVisible(), false);
  await page.waitForFunction(() => document.querySelector('.cd.on').dataset.boxes === '4');
  await page.locator('[data-sku="beta-life:4"] [data-fav]').click();
  await page.locator('[data-fav-toast].on').waitFor();
  assert.equal(await page.locator('.hbtn.fav [data-fav-count]').innerText(), '1');
  await shot(page, 'phone-toast');
  await page.locator('[data-ft-see]').click();
  await page.waitForURL('**/favorites/');
  assert.deepEqual(await listed(page), ['beta-life:4']);
  await page.locator('[data-fv-list] h2 a').click();
  await page.waitForURL('**/products/beta-life/?pack=4');
  await page.waitForFunction(() => document.querySelector('.cd.on').dataset.boxes === '4');
  assert.equal(await page.locator('.cd.on [data-fav]').getAttribute('aria-pressed'), 'true');
});

test('หัวใจที่เคยกดไว้ก่อนมีหน้านี้ยังอยู่ ล่าสุดอยู่บน ชุดที่ไม่มีขายไม่แสดง', async (t) => {
  const page = await open(t, '/favorites/', { favs: ['beta-oil:4', 'gone:9', 'beta-life:8'] });
  assert.deepEqual(await listed(page), ['beta-life:8', 'beta-oil:4']);
  assert.equal(await page.locator('.hbtn.fav [data-fav-count]').innerText(), '2');
  await shot(page, 'phone-list');
});

test('เอาออก เลิกทำได้ที่เดิม เอาออกหมดแล้วบอกว่ายังไม่มี', async (t) => {
  const page = await open(t, '/favorites/', { favs: ['beta-oil:1', 'beta-oil:4', 'beta-life:8'] });
  await page.locator('li[data-sku="beta-oil:4"] [data-rm]').click();
  assert.deepEqual(await stored(page), ['beta-oil:1', 'beta-life:8']);
  await page.locator('[data-ft-undo]').click();
  assert.deepEqual(await stored(page), ['beta-oil:1', 'beta-oil:4', 'beta-life:8']);
  for (let i = 0; i < 3; i++) await page.locator('[data-rm]').first().click();
  assert.deepEqual(await stored(page), []);
  assert.ok(await page.locator('[data-fv-empty]').isVisible());
  assert.equal(await page.locator('[data-fav-link]').isVisible(), false);
  await shot(page, 'phone-empty');
});

test('ใส่ตะกร้าจากรายการที่ชอบ', async (t) => {
  const page = await open(t, '/favorites/', { favs: ['beta-oil:4'] });
  await page.locator('[data-fv-list] [data-add]').click();
  await page.locator('[data-cart-drawer][open]').waitFor();
  assert.deepEqual(await stored(page, CART), [{ sku: 'beta-oil:4', qty: 1 }]);
});

test('หน้าแรกบนมือถือ: เข้าจากเมนู ☰ ได้ และหัวใจบนการ์ดเปิดปิดได้', async (t) => {
  const page = await open(t, '/', { favs: ['beta-oil:8'] });
  await page.locator('[data-menu-btn]').click();
  const link = page.locator('#site-nav a[href="/favorites/"]');
  assert.equal(await link.locator('[data-fav-count]').innerText(), '1');
  await shot(page, 'phone-menu');
  await page.locator('[data-menu-btn]').click();
  const heart = page.locator('#order [data-sku="beta-oil:8"] [data-fav]');
  assert.equal(await heart.getAttribute('aria-pressed'), 'true');
  await heart.evaluate((b) => b.click());
  assert.equal(await heart.getAttribute('aria-pressed'), 'false');
  assert.deepEqual(await stored(page), []);
});

test('หัวเว็บไม่ล้นจอเมื่อมีปุ่มหัวใจและปุ่มคำสั่งซื้อพร้อมกัน', async (t) => {
  const page = await open(t, '/favorites/', { favs: ['beta-oil:4', 'beta-life:8', 'beta-oil:24'] });
  await page.evaluate(() => localStorage.setItem('betaoil-orders-v1', JSON.stringify([{ id: 'X' }])));
  for (const path of ['/favorites/', '/en/favorites/', '/']) {
    await page.goto(base + path);
    await page.evaluate(() => { document.querySelector('[data-orders-link]').hidden = false; });
    for (const width of [320, 360, 390, 720, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      assert.ok(await fits(page), `${path} กว้าง ${width}`);
    }
  }
});

test('คอม: รายการเรียงสองคอลัมน์', async (t) => {
  const page = await open(t, '/favorites/', { size: DESK, favs: ['beta-oil:4', 'beta-life:8', 'beta-oil:24'] });
  assert.equal((await listed(page)).length, 3);
  await shot(page, 'desktop-list');
});

// ---------- ล็อกอิน: รายการอยู่ในบัญชี ----------
const login = (page, u) => page.evaluate((id) => (id ? localStorage.setItem('betaoil-session', JSON.stringify({ access_token: id, refresh_token: 'r', expires_at: 9999999999999, email: 'a@example.com', user_id: id })) : localStorage.removeItem('betaoil-session')), u);
const saved = (page) => page.locator('[data-fv-sub]', { hasText: 'บัญชีของคุณ' }).waitFor();

test('ไม่ล็อกอิน: ไม่ส่งอะไรออกจากเครื่อง และชวนเข้าสู่ระบบแล้วกลับมาหน้านี้', async (t) => {
  const accounts = { a: account() }, page = await open(t, '/favorites/', { favs: ['beta-oil:4'], accounts });
  assert.equal(await page.locator('[data-fv-guest] a').getAttribute('href'), '/login/?next=%2Ffavorites%2F');
  await page.waitForTimeout(600);
  assert.equal(accounts.a.calls.length, 0);
  await shot(page, 'phone-guest');
});

test('ล็อกอิน: ของในเครื่องรวมกับในบัญชี และอีกเครื่องเห็นเหมือนกัน', async (t) => {
  const accounts = { a: account(['beta-oil:1']) };
  const phone = await open(t, '/favorites/', { favs: ['beta-life:8'], user: 'a', accounts });
  await saved(phone);
  assert.deepEqual(await listed(phone), ['beta-life:8', 'beta-oil:1']);
  await shot(phone, 'phone-signed-in');
  const desk = await open(t, '/favorites/', { size: DESK, user: 'a', accounts });
  await saved(desk);
  assert.deepEqual(await listed(desk), ['beta-life:8', 'beta-oil:1']);
  await desk.locator('li[data-sku="beta-oil:1"] [data-rm]').click();
  await desk.waitForTimeout(700);
  await phone.reload(); await saved(phone);
  assert.deepEqual(await listed(phone), ['beta-life:8']);
});

test('ออกจากระบบแล้วยังเห็นในเครื่องนี้ · อีกคนล็อกอินเครื่องเดียวกัน ของคนก่อนไม่เข้าบัญชีเขา', async (t) => {
  const accounts = { a: account(), b: account(['beta-oil:24']) };
  const page = await open(t, '/favorites/', { favs: ['beta-life:8'], user: 'a', accounts });
  await saved(page);
  await login(page, null); await page.reload();
  assert.deepEqual(await listed(page), ['beta-life:8']);
  await login(page, 'b'); await page.reload(); await saved(page);
  assert.deepEqual(await listed(page), ['beta-oil:24']);
  assert.deepEqual(accounts.b.list, ['beta-oil:24']);
  assert.deepEqual(accounts.a.list, ['beta-life:8']);
});

test('ต่อบัญชีไม่ได้: หัวใจยังใช้ได้ กลับมาต่อได้แล้วส่งให้เอง', async (t) => {
  const accounts = { a: account() }; accounts.a.down = true;
  const page = await open(t, '/favorites/', { favs: ['beta-oil:4', 'beta-life:8'], user: 'a', accounts });
  await page.locator('[data-fv-sub]', { hasText: 'ยังเชื่อมกับบัญชีไม่ได้' }).waitFor();
  await page.locator('li[data-sku="beta-oil:4"] [data-rm]').click();
  accounts.a.down = false;
  await page.reload(); await saved(page);
  assert.deepEqual(accounts.a.list, ['beta-life:8']);
  assert.deepEqual(await listed(page), ['beta-life:8']);
});
