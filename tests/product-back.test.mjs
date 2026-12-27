// ปุ่มกลับในหน้าสินค้า (src/components/product/ProductTop.astro): กลับไปหน้าที่มา ตรงที่อ่านค้างไว้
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
async function open(t, path, options = PHONE) {
  const ctx = await browser.newContext({ ...options, locale: 'th-TH' });
  t.after(() => ctx.close());
  await ctx.route((u) => !u.href.startsWith(base), (r) => r.abort());
  const page = await ctx.newPage();
  await page.goto(base + path);
  return page;
}
const toProduct = async (page) => {
  await page.evaluate(() => [...document.querySelectorAll('main a[href="/products/beta-oil/"]')].find((a) => a.getClientRects().length).click());
  await page.waitForURL('**/products/beta-oil/');
};

test('มือถือ: มาจากหน้าแรก กดกลับแล้วอยู่ที่เดิมในหน้าแรก', async (t) => {
  const page = await open(t, '/?q=low');
  await page.evaluate(() => scrollTo({ top: 3000, behavior: 'instant' }));
  await page.waitForTimeout(500);
  const y = await page.evaluate(() => scrollY);
  assert.ok(y > 1000);
  await toProduct(page);
  assert.equal((await page.locator('.ph-back').innerText()).trim(), 'กลับหน้าแรก');
  await page.locator('.ph-back').click();
  await page.waitForURL(`${base}/?q=low`);
  await page.waitForTimeout(1000);
  const now = await page.evaluate(() => scrollY);
  assert.ok(Math.abs(now - y) < 60, `เดิม ${y} กลับมาที่ ${now}`);
});

test('มือถือ: เลื่อนลงไปในหน้าสินค้าแล้วยังมีปุ่มกลับบนหัวเว็บ', async (t) => {
  const page = await open(t, '/?q=low');
  await toProduct(page);
  assert.equal(await page.locator('.hback').isVisible(), false);
  await page.evaluate(() => scrollTo({ top: 1500, behavior: 'instant' }));
  await page.locator('.hback').click();
  await page.waitForURL(`${base}/?q=low`);
});

test('คอม: มีปุ่มกลับหน้าแรกข้างเส้นทางหน้า', async (t) => {
  const page = await open(t, '/?q=low', { viewport: { width: 1280, height: 800 } });
  await toProduct(page);
  assert.equal((await page.locator('.pt-back').innerText()).trim(), 'กลับหน้าแรก');
  // ปุ่มสำหรับมือถือไม่แสดง และปุ่มบนหัวเว็บยังชิดขวาเหมือนเดิม
  assert.equal(await page.locator('.hback').isVisible(), false);
  const gap = await page.evaluate(() => document.querySelector('header.site .dealer').getBoundingClientRect().left - document.querySelector('header.site .home').getBoundingClientRect().right);
  assert.ok(gap > 200, `ห่างจากโลโก้ ${gap}px`);
  await page.locator('.pt-back').click();
  await page.waitForURL(`${base}/?q=low`);
});

test('เปิดหน้าสินค้าตรงๆ (ลิงก์จาก LINE/Google): ปุ่มพาไปหน้าสินค้าทั้งหมด', async (t) => {
  const page = await open(t, '/products/beta-oil/');
  assert.equal((await page.locator('.ph-back').innerText()).trim(), 'สินค้าทั้งหมด');
  await page.locator('.ph-back').click();
  await page.waitForURL('**/products/');
});
